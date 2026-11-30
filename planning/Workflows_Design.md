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

### TK01 — Persist manager behaviors

Update `ValueHostsManager` captured state to save and restore every `behaviors` property. Continue to load older captured states that omit behaviors.

1. captureState() must include any defined member of behaviors that it writes out, with name + value.
2. state rebuilding must respect those new items and restore behaviors.

### TK02 — Report validation run outcomes

Update `ValueHostsManager.validate()` to populate `ValidationState.validationRunOutcome` with these values:

```ts
export enum ValidationRunOutcome {
    Completed,
    Failed,
    Obsolete,
    FailedAndObsolete
}
```

- `Completed`: the manager run completed normally. Ordinary validation issues may still be present.
- `Failed`: the manager run encountered an unexpected failure.
- `Obsolete`: the run became obsolete before its result could be used.
- `FailedAndObsolete`: both conditions occurred.

Ordinary validation results remain in `ValidationState.isValid`, `doNotSave`, and `issuesFound`.

### TK03 — Clear external issues at validation start

In `ValueHostsManager.validate()`, clear prior external issues unless `ValidateOptions.preliminary` is `true`. 

### TK04 — Apply group rules when clearing external issues

Update `ValueHostsManager.clearExternalIssuesFound()` and `addExternalIssuesFound()` replacement behavior to honor `options.group`. Unspecified, empty, or `'*'` groups match all; ungrouped hosts match a named group. Do not filter newly supplied issues by group.
1. Ensure clearExternalIssuesFound takes the validateOptions parameter.
2. Use validateOptions.group to determine which ValueHosts are cleared if setup. FieldValueHost has a groupMatch member to assist.


### TK05 — Decide whether to expose external-issue clearing

`clearExternalIssuesFound()` currently exists on `ValueHostsManager`, but not `IValueHostsManager`. Decide whether to add it to the interface.

### TK06 — Extract freshness tracking from `PendingContext`

Refactor `PendingContext.inputChanged()` to use a reusable engine utility for host identity and `changeCounter` comparisons. Reuse it for manager and submission freshness checks; only hosts in the initial snapshot trigger a retry.

1. New class, ChangeTracker, adapted from code within PendingContext. Class is a member of ValueHosts.
2. Extend to support no list of valuehost names, which means capture all. PendingContext uses a list whereas Submission re-validation loop will use all.

### TK07 — Encode both payload message fields

In `ValueHostsManager.fromValidationPayload()`, apply the optional encoder to both `errorMessage` and supplied `summaryMessage`. Keep the existing summary fallback when it is absent.

### TK08 — Classify IssueFound type: COMPLETED

Add optional `IssueFound.type` with `Validation` and `Failure` values. An omitted `type` means `Validation`; omit it for ordinary validation issues to keep payloads compact. Set it to `Failure` when creating an `IssueFound` from a non-validation error. An explicit `Validation` value is equivalent to omission, so consumers such as a Validation Summary must treat both as validation and identify failures by checking for `Failure`.


### TK09 — Add external issue converters

Define the converter contract:

```ts
export interface IExternalIssueConverter {
    convert(
        externalErrors: string | unknown[] | object,
        valueHostsManager: IValueHostsManager
    ): IssueFound[];
}
```

Add a testable generic base class for application converters and a built-in converter for `IssueFound[]`.

Document the message contract on `IExternalIssueConverter`: input messages are plain text. For client HTML presentation, converters encode both `errorMessage` and `summaryMessage` exactly once; the generic base class and built-in converter must apply this behavior. Server-side output remains plain text, and consumers do not encode converter output again. Custom implementations must follow the same contract.

Expose both overloads on `IValueHostsManager` and implement them in `ValueHostsManager`. Keep the existing `IssueFound[]` overload and add one that accepts serialized, array, or object input with an `IExternalIssueConverter`:

```ts
addExternalIssuesFound(
    errors: IssueFound[] | null,
    determinedLocally: boolean,
    options?: ValidateOptions
): boolean;

addExternalIssuesFound(
    externalErrors: string | unknown[] | object,
    externalIssueConverter: IExternalIssueConverter,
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
