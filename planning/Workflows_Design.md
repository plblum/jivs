# Jivs Workflows Design

## Purpose and status

This document develops an implementation-ready design for Jivs workflow assistance across `jivs-engine`, `jivs-dom`, and Node.js server usage. It translates the workflows in [Workflows_vision.md](./Workflows_vision.md) into defined responsibilities, APIs, lifecycle behavior, and implementation requirements.

Jivs accompanies application-owned workflows. Applications retain ownership of requests, operations, responses, success behavior, and technical diagnostics. Jivs provides validation, Model preparation, validation-issue handling, and related workflow assistance without taking over those application responsibilities.

The vision is a source of workflow examples and candidate names, not a finalized API specification. [Submission_planning.md](./Submission_planning.md) records prior decisions and discussion outcomes. This design will distinguish accepted decisions from proposals and items that remain open. It is intended to be developed part by part with Peter's direction; the outline below is a proposed order, not a commitment to design every workflow at once.

## Suggested table of contents

1. **Changes to existing `jivs-engine` parts**
   - Existing manager, validation, payload, issue, and writer behavior
   - Workflow-required additions to existing engine types and settings
   - Compatibility requirements and focused tests
2. **Workflow boundaries and ownership**
   - Application-owned versus Jivs-owned responsibilities
   - Shared terms, lifecycle, and outcome conventions
3. **Client API submission**
   - Shared Submitter attachment and per-attempt Submission
   - Whole-manager validation, Model resolution, and business validation
   - Freshness checks, retries, overlapping attempts, and attempt cleanup
   - Preparation failures and the attempt's error information
   - Response and error processing; application success handoff
4. **Native form-post submission**
   - Preparation and captured-state handoff
   - `requestSubmit()` integration and guard lifetime
   - Application-owned post and returned-page behavior
5. **Server-generated page initialization and restoration**
   - Initial page setup
   - Captured-state restoration and editor reconciliation
   - Applying server validation issues
6. **Node.js server submission**
   - Request-scoped submission and manager ownership
   - Request Model preparation, validation, and business issues
   - Operation issues and validation-payload creation
   - Error propagation and caller-controlled disposal
7. **Configuration, localization, logging, and diagnostics**
8. **Public API and usage examples**
   - End-to-end examples for the first-class approaches
   - Direct composition with existing Jivs APIs
9. **Implementation, documentation, and validation plan**
10. **Remaining open design decisions**

## 1. Changes to existing `jivs-engine` parts

Each task has its own ID. Workflow APIs are covered in Section 3.

### TK01 — Persist manager behaviors: COMPLETED

Update `ValueHostsManager` captured state to save and restore every `behaviors` property. Continue to load older captured states that omit behaviors.

1. captureState() must include any defined member of behaviors that it writes out, with name + value.
2. state rebuilding must respect those new items and restore behaviors.

### TK02 — Report validation run outcomes: COMPLETED

**Purpose:** The Submitter's preparation loop must distinguish an obsolete manager validation
run from a manager-observed failure. Both currently return a blocking `ValidationState`, but
only the obsolete run is an ordinary candidate for retry. This outcome describes the manager
run, not whether the user's data passed validation.

Add `runOutcome?: ValidationRunOutcome` to `ValidationState`. Every result returned
by `ValueHostsManager.validate()` must assign it:

```ts
export enum ValidationRunOutcome {
    Completed,
    Failed,
    Obsolete,
    FailedAndObsolete
}
```

- `Completed`: the manager run completed normally. The Submitter checks `doNotSave` and issues
  as usual; ordinary validation issues can still block submission.
- `Failed`: the manager observed an unexpected failure. Stop preparation rather than retrying it
  as ordinary stale work.
- `Obsolete`: the run became obsolete before its result could be used. Retry preparation with
  current values, subject to the retry limit.
- `FailedAndObsolete`: both occurred. Stop for the failure rather than automatically retrying
  it as an ordinary obsolete run.

The outcome is deliberately limited to failures observed by the manager's existing validation
flow, such as a thrown host call, a rejected host completion, or an error creating the final
snapshot or notifying the final callback. Validators and ValueHosts continue to handle their
own errors as they do today. In particular, an async validator can handle a failure by returning
a failure issue and a blocking validation state; that does not by itself make the manager
outcome `Failed`. Do not add failure propagation through those systems for this task or use
`IssueFound.type` or a retained host status as a substitute for a manager-run outcome.

The outcome supplements `isValid`, `doNotSave`, and `issuesFound`; it does not replace them or
introduce a second reporting path for validation errors. It may be omitted from
`currentValidationState()` and intermediate notifications, which do not necessarily represent
the completion of a manager validation run.

**Recommended changes in `ValueHostsManager.validate()`:**

1. Keep separate per-run `failed` and `obsolete` flags. The existing code already sets `failed`
   for a caught host error or rejected completion, and checks for obsolescence using manager and
   host generations and input freshness. Preserve those checks and the blocking results.
2. Record failures from snapshot creation and the final notification as well. If building a
   blocking snapshot itself fails and falls back to the minimal state, record that failure
   before selecting the outcome.
3. At each existing obsolete return path, mark the run obsolete and select `Obsolete` or
   `FailedAndObsolete` according to the failure flag. For a current run, select `Failed` or
   `Completed`. A call made after disposal is a failure; disposal during a run makes it obsolete.
4. Put the outcome on the returned run snapshot. For a current run, include it in the final
   notification as well, while preserving the existing callback and debounce behavior. Avoid
   putting a run-specific outcome on the shared cached snapshot used by `currentValidationState()`.
   If the final callback throws or makes the run obsolete, it has already received the earlier
   snapshot; return a separate blocking result with the resulting outcome.

The Submitter still needs its own freshness tracking across Model resolution and business
validation (TK06); the manager outcome only describes the manager's validation run. Add focused
tests for each outcome, including a failure combined with obsolescence and changes during the
final callback. Also verify that ordinary validation issues and internally handled async
failures retain their existing behavior.

### TK03 — Clear external issues at validation start: COMPLETED

Make `ValueHostsManager.validate()` clear external issues by default, except when the existing `ValidateOptions.preliminary` is `true`. Do not add a separate retain option; this updates the earlier Q20 direction. Cover preliminary retention, non-preliminary clearing, and a restored external issue on an unchanged field in tests. Group scope is addressed in Q21; manager validation itself does not run application business rules.

### TK04 — Apply group rules when clearing external issues: COMPLETED

Update `ValueHostsManager.clearExternalIssuesFound()` and `addExternalIssuesFound()` replacement behavior to honor `options.group`. Unspecified, empty, or `'*'` groups match all; ungrouped hosts match a named group. Do not filter newly supplied issues by group.
1. Ensure clearExternalIssuesFound takes the validateOptions parameter.
2. Use validateOptions.group to determine which ValueHosts are cleared if setup. FieldValueHost has a groupMatch member to assist.


### TK05 — Decide whether to expose external-issue clearing: COMPLETED

`clearExternalIssuesFound()` currently exists on `ValueHostsManager`, but not `IValueHostsManager`. Decide whether to add it to the interface.

### TK06 — Extract freshness tracking from `PendingContext`: COMPLETED

NOTE: Same idea is also found in ValueHostsManager as ManagerValidationRule+ValidationValidationInput. Should solve for both.

Refactor `PendingContext.inputChanged()` to use a reusable engine utility for host identity and `changeCounter` comparisons. Reuse it for manager and submission freshness checks; only hosts in the initial snapshot trigger a retry.

1. New class, ChangeTracker, adapted from code within PendingContext. Class is a member of ValueHosts.
2. Extend to support no list of valuehost names, which means capture all. PendingContext uses a list whereas Submission re-validation loop will use all.

---
Part 2: 
ValueHostsmanager.beginValidationRun:
participatingHosts seems to be overlapping with inputs.values. Should they be combined?


### TK07 — Encode both payload message fields: COMPLETED

In `ValueHostsManager.fromValidationPayload()`, apply the optional encoder to both `errorMessage` and supplied `summaryMessage`. Keep the existing summary fallback when it is absent.

### TK08 — Classify IssueFound type: COMPLETED

Add optional `IssueFound.type` with `Validation` and `Failure` values. An omitted `type` means `Validation`; omit it for ordinary validation issues to keep payloads compact. Set it to `Failure` when creating an `IssueFound` from a non-validation error. An explicit `Validation` value is equivalent to omission, so consumers such as a Validation Summary must treat both as validation and identify failures by checking for `Failure`.


### TK09 — Add external issue converters: COMPLETED

Define the converter contract:

```ts
export interface IExternalIssuesConverter {
    convert(
        externalErrors: string | unknown[] | object,
        valueHostsManager: IValueHostsManager
    ): IssueFound[];
}
```

Add a testable generic base class for application converters and a built-in converter for `IssueFound[]`.

Document the message contract on `IExternalIssuesConverter`: input messages are plain text. For client HTML presentation, converters encode both `errorMessage` and `summaryMessage` exactly once; the generic base class and built-in converter must apply this behavior. Server-side output remains plain text, and consumers do not encode converter output again. Custom implementations must follow the same contract.

Expose both overloads on `IValueHostsManager` and implement them in `ValueHostsManager`. Keep the existing `IssueFound[]` overload and add one that accepts serialized, array, or object input with an `IExternalIssuesConverter`:

```ts
addExternalIssuesFound(
    errors: IssueFound[] | null,
    determinedLocally: boolean,
    options?: ValidateOptions
): boolean;

addExternalIssuesFound(
    externalErrors: string | unknown[] | object,
    externalIssueConverter: IExternalIssuesConverter,
    determinedLocally: boolean,
    options?: ValidateOptions
): boolean;
```

The parameter order for the new overload remains to be resolved. Convert all input before changing existing external issues; if conversion fails, throw and leave those issues unchanged. Preserve the existing `determinedLocally` behavior. `options.group` controls which existing issues are cleared, not which converted issues are applied. The converter sets `IssueFound.type` to `Failure` when the source is a non-validation error; the manager does not infer it from externality.

### TK10 — Add a runtime usage setting: COMPLETED

Initialize `JivsGlobalSettings` from the `usage` passed to `createJivsServices()`. This setting will allow encoding on fromValidationPayload to setup with or without html encoding.
1. JivsGlobalSettings.environment property, defaults to all. Usage parameter renamed to environment. Real enum for both.
2. Assign in createJivsServices()

### TK11 — Format messages according to runtime usage: COMPLETED

In AsyncValidator.resolveErrorMessage, skip encoding html on the message when jivsGlobalSettings.environment !== 'client'

### TK12 — Fix ModelWriter write results: COMPLETED

Return `false` when destination assignment fails. Log success only after assignment. Submission still continues after these developer errors.

1. ValueRulesWriterBase.setValueIntoExternalData return boolean.
2. setValueWithRule uses that result for logging and its own result.

```ts
const success = this.setValueIntoExternalData(fieldName, fieldValue, source);
if (success)
{
   this.logger.message(LoggingLevel.Info, () => `Field '${ fieldName }' value was assigned from ValueHost '${ source.getName() }'.`);
   return true;
}
return false;
```

### TK13 — Add ModelWriter destination hooks: COMPLETED

Extend ValueRulesWriterBase to allow better configuration of setValueIntoExternalData. We expect subclasses and they may have different needs.
1. findDestination - returns ObjectFinderResolution, which is what the default services.objectFinderService.find does. It replaces the direct call to services.objectFinderService.find.
Replacement means that the user doesn't have to create an external IObjectFinderService when something is so much easier to wire up in the subclass.
2. canCreateMissingProperty - determines if the desired property that was missing can be added. Right now, there is no way to inject a missing property. Again, likely for a subclass to need.

```ts
protected findDestination(fieldName: string): ObjectFinderResolution {
    return this.services.objectFinderService.find(this.externalData, fieldName);
}

protected canCreateMissingProperty(
    target: object | Array<any>,
    propertyName: string
): boolean {
    return target.constructor === Object;
}
```

The write method uses those hooks while preserving current defaults:

```ts
protected setValueIntoExternalData(
    fieldName: string,
    value: any,
    valueHost: IFieldValueHost
): boolean {
    const destination = this.findDestination(fieldName);
    const { object, propertyName } = destination;

    if (object === undefined || propertyName === undefined) {
        this.logger.message(LoggingLevel.Warn, () =>
            `Field '${propertyName}' does not exist in the external data.`);
        return false;
    }

    const missing = !(propertyName in object);
    if (missing && !this.canCreateMissingProperty(object, propertyName)) {
        this.logger.message(LoggingLevel.Error, () =>
            `Specified field '${propertyName}' does not exist in the external data. It will not be set.`);
        return false;
    }

    if (missing) {
        this.logger.message(LoggingLevel.Info, () =>
            `Specified field '${propertyName}' does not exist in the external data. It will be created.`);
    }

    (object as any)[propertyName] = value;
    return true;
}
```

The boolean return shown here is TK12’s write-result change; TK13 is the two overridable hooks. A subclass could override destination lookup to create a known missing parent, then retry:

```ts
interface Person {
    address?: { city?: string };
}

class PersonWriter extends ModelWriter<Person> {
    protected override findDestination(fieldName: string): ObjectFinderResolution {
        let destination = super.findDestination(fieldName);

        if (destination.object === undefined && fieldName === 'address.city') {
            this.externalData.address ??= {};
            destination = super.findDestination(fieldName);
        }

        return destination;
    }
}
```

## 2. Workflow boundaries and ownership

Applications retain ownership of requests, operations, responses, success behavior, and technical diagnostics. Jivs accompanies those workflows by preparing and validating Models and by handling validation-related issues.

## 3. Client API submission

The following is draft material moved from the engine section; it is not a finalized signature.

### Manager-owned submission attachment

The manager retains one shared Submitter and creates a fresh Submission for each attempt. The public usage direction recorded in planning Q46–Q47 uses the `submitter` property:

```ts
const submitter = new PersonSubmitter();
vhm.submitter = submitter;

const submission = vhm.startSubmission();
await submission.tryResolveValidatedModel(applicationContext);
```

The manager setter establishes the Submitter-to-manager attachment. It rejects a second Submitter and rejects a Submitter already attached to another manager. `startSubmission()` requires an attached Submitter and returns a new attempt-bound handle. The existing attachment and ownership decisions are in [Submission_planning.md](./Submission_planning.md#q42--accessing-the-manager-and-shared-submitter-instance) and [Submission_planning.md](./Submission_planning.md#q46--submission-retrieval-api).

There is a source inconsistency to resolve in the API section: W10 still shows `setSubmitter()`, while the later Q46–Q47 decisions specify the public `submitter` property. This draft follows Q46–Q47 and treats the W10 call as stale.

### Shared Submitter and per-attempt Submission

The Client API should distinguish the lifecycle-long shared `ISubmitter` from the attempt-specific `ISubmission`. The W10 sketch makes `Submission` implement `ISubmitter`; this draft separates those roles so the shared object owns coordination while the returned handle owns one attempt's public state.

```ts
export interface ISubmitter {
    attachValueHostsManager(manager: IValueHostsManager): void;
    startSubmission(): ISubmission<unknown>;
}

export interface ISubmission<TModel = unknown> {
    readonly doNotSave: boolean;
    readonly error: Error | null;
    readonly model: TModel; // throws if preparation has not resolved a Model

    tryResolveValidatedModel(context?: unknown): Promise<void>;
    applyResponse(response: unknown): Promise<void>;
    applyError(error: unknown): Promise<void>;
    finish(): void;
}
```

`SubmitterBase` implements the shared workflow and returns an attempt handle. Each handle is bound to a private per-attempt record; delegated calls identify their record directly instead of consulting shared mutable “current attempt” state. Jivs-owned catches record the `Error` on that attempt, while `doNotSave` communicates that the caller must not continue with the API call.

The manager-side additions have this conceptual shape:

```ts
export interface IValueHostsManager {
    submitter: ISubmitter | null;
    startSubmission<TModel>(): ISubmission<TModel>;
}
```

`submitter` and generic `startSubmission<TModel>()` are proposed additions, not current interface members. Per Q47 and Q79, `ISubmitter` remains nongeneric; a concrete Submitter implementation may use `TModel`, while the application supplies `TModel` to `vhm.startSubmission<TModel>()`. That type argument is a compile-time contract with the configured Submitter and does not provide runtime verification. `dispose()` remains a concrete `ValueHostsManager` method; the Node.js submission retains that concrete manager internally and owns its disposal call.

### Required invariants

- One manager has at most one attached Submitter; attachment is not replacement.
- One Submitter cannot be attached to multiple managers.
- Each `startSubmission()` returns a distinct attempt handle and private attempt record.
- Attempt state and `Error` information do not live in a shared “current attempt” slot.
- Attempt cleanup may release only the guard owned by that attempt. Detailed ordering and post-finish behavior remain open.
- Manager disposal remains caller-controlled for the Node.js companion; behavior for repeated disposal or later calls is deferred to implementation (Q74).

### TK14 — Add a shared workflow failure message setting

Configure a localizable failure code and fallback message in `JivsGlobalSettings` for workflow failures outside validation evaluation.

### TK15 — Limit stale submission preparation retries

Add a shared setting for the Client API submission freshness/revalidation loop, with a default of five retries after the initial preparation attempt. This limit applies before the API call; it does not retry the application's request or save operation.

### Q79 — Preserving the Model type on an attempt

**Peter's direction:** Keep `ISubmitter` nongeneric. The concrete Submitter implementation may be generic, and `vhm.startSubmission<TModel>()` supplies the Model type for the returned `ISubmission<TModel>`.

### Q80 — Model availability after blocked preparation

**Peter's decision:** Use a non-nullable `model: TModel` getter that throws if preparation has not resolved a Model. The caller checks `doNotSave` before accessing it. After successful preparation, the Model remains available even if response handling later sets `doNotSave`.

```ts
const submission = vhm.startSubmission<Person>();
await submission.tryResolveValidatedModel();
if (submission.doNotSave)
    return;

await savePerson(submission.model);
```

### Q81 — Manager disposal in the interface

`dispose()` remains on the concrete `ValueHostsManager`. Do not add it to `IValueHostsManager`; the Node.js server submission owns the concrete manager it creates and disposes it through `INodeJsServerSubmission.dispose()`.
