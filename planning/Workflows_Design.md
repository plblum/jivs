# Jivs Workflows Design

## Purpose and status

This document develops an implementation-ready design for Jivs workflow assistance across `jivs-engine`, `jivs-dom`, and Node.js server usage. It translates the workflows in [Workflows_vision.md](./Workflows_vision.md) into defined responsibilities, APIs, lifecycle behavior, and implementation requirements.

Jivs accompanies application-owned workflows. Applications retain ownership of requests, operations, responses, success behavior, and technical diagnostics. Jivs provides validation, Model preparation, validation-issue handling, and related workflow assistance without taking over those application responsibilities.

The vision is a source of workflow examples and candidate names, not a finalized API specification. [Submission_planning.md](./Submission_planning.md) records prior decisions and discussion outcomes. This design distinguishes accepted decisions from proposals and items that remain open.

## Table of contents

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

Convert all input before changing existing external issues; if conversion fails, throw and leave those issues unchanged. Preserve the existing `determinedLocally` behavior. `options.group` controls which existing issues are cleared, not which converted issues are applied. The converter sets `IssueFound.type` to `Failure` when the source is a non-validation error; the manager does not infer it from externality.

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

### Workflow type inventory

The table lists workflow types to design, not application subclasses. Names, signatures, and package placement marked as proposals can change. Completed engine tasks above are not requests to reimplement their types.

| Type | Role | Package / status |
| --- | --- | --- |
| `ISubmitter` | Shared workflow implementation attached to one manager; its operations receive the attempt they modify. | jivs-engine; planned |
| `ISubmission<TModel>` | Public handle for one client attempt. | jivs-engine; planned |
| `Submission<TModel>` | Holds one attempt's state and delegates to the shared submitter. | jivs-engine; planned |
| `SubmitterBase<TModel>` | Shared attachment, preparation, freshness, and attempt coordination. | jivs-engine; planned |
| `ApiSubmitterBase<TModel>` | Shared API response handling; applies non-Jivs server issues through a converter and inherits local error recording. | package proposed; W05 |
| `NodeJsApiSubmitterBase<TModel>` | Specializes API response handling for Jivs Validation Payloads returned by a Node.js server. | package proposed; W04 |
| `NativePostSubmitterBase<TModel>` | Client preparation for an application-owned native post. | jivs-dom or engine; proposed name and placement |
| `INodeJsServerSubmission<TModel>` | Request-scoped server preparation, operation-issue, payload, and cleanup contract. | package undecided; W07 proposal |
| `NodeJsServerSubmissionBase<TModel>` | Request-scoped implementation with application customization hooks. | package undecided; W07 proposal |
| `SubmissionSettings` | Retry and user-facing failure-message settings for workflow assistance. | jivs-engine; proposed shape |
| `IssueFoundArrayIssuesConverter` | Converts application-supplied `IssueFound[]` through the common converter contract. | planned in Q60; name proposed |
| `PageInitializerBase` | Creates a manager from ValueHost rules and coordinates page initialization without requiring a DOM. | jivs-builder likely; Q89 |
| `DomPageInitializerBase` | Installs jivs-dom and initializes editor values. | jivs-dom; vision proposal |
| `ServerPageInitializerBase` | Initializes an initial server-generated page and prepares captured-state transport. | jivs-dom; vision proposal |
| `RestoredPageInitializerBase` | Restores captured state and applies supplied non-Jivs server issues. | jivs-dom; vision proposal |
| `DomChangedInitializerBase` and `EditorReaderDomChangedInitializer` | Reinstall replaced DOM while retaining the manager. | jivs-dom; under consideration, not a commitment |
| Jivs-payload restored-page initializer | Restores a server-generated page using a Jivs Validation Payload. | deferred W09; type and hierarchy not decided |

Existing types to extend or use:

| Existing type | Workflow role |
| --- | --- |
| `IValueHostsManager` / `ValueHostsManager` | Add `setSubmitter()` and `startSubmission<TModel, TContext>()`; retain the submitter non-publicly. |
| `JivsGlobalSettings` | Add workflow failure-message and retry settings; their exact shape is proposed below. |
| `IExternalIssuesConverter` / `ExternalIssuesConverterBase` | Convert application errors; already part of the engine. Business and server formats may need separate converters. |
| `ChangeTracker` / `IChangeTracker` | Track host identities and counters during submission preparation. |
| `ValidationState` / `ValidationRunOutcome` | Distinguish an obsolete manager run from a manager-observed failure. |
| `IssueFound`, `IReader`, `IWriter`, `FormInstaller` | Existing issue, value-transfer, and DOM-installation facilities used by workflow types. |
| `IJivsDomServices` | A DOM-container-to-manager lookup is planned; its lifecycle is open. |

## 3. Client API submission

The signatures below are design proposals unless a decision is identified.

### Manager-owned submission attachment

The manager retains one shared Submitter non-publicly and creates a fresh Submission for each attempt. Configure it with `setSubmitter()`; use the `ISubmission` returned by `startSubmission()` for submission operations:

```ts
vhm.setSubmitter(new PersonSubmitter());

async function submitPerson(applicationContext?: unknown): Promise<void>
{
    const submission = vhm.startSubmission<Person>(applicationContext);
    try {
        if (submission.doNotSave)
            return;
        await submission.tryResolveValidatedModel();
        if (!submission.doNotSave)
            await savePerson(submission.model);
    }
    finally {
        submission.finish();
    }
}
```

`setSubmitter()` establishes the Submitter-to-manager attachment. It rejects a second Submitter and rejects a Submitter already attached to another manager. `startSubmission()` requires an attached Submitter and returns a new attempt-bound handle. The manager does not expose a public submitter getter or property; the application uses the `ISubmission` returned by `startSubmission()`. This supersedes Q46–Q47's property-based direction; see [Q85 in Submission planning](./Submission_planning.md#q85--submitter-attachment-and-visibility).

### Shared Submitter and per-attempt Submission

The Client API distinguishes the lifecycle-long shared `ISubmitter` from the attempt-specific `ISubmission`. The shared object owns the executable workflow and coordination; the returned handle owns one attempt's public state and delegates each operation back to the shared Submitter with itself as the attempt argument.

The following public API incorporates Q51, Q67–Q70, Q75–Q80, Q93, and the later clarifications recorded in Q94–Q97. `doNotSave` is the public stop signal; an overlapping attempt starts blocked without a separate overlap property.

```ts
/**
 * Owns the client submission workflow and coordinates attempts for one
 * ValueHostsManager. Application submission code uses ISubmission instead.
 * The manager attaches this object through setSubmitter().
 */
export interface ISubmitter {
    /**
     * Attaches the manager. Called by ValueHostsManager.setSubmitter().
     * A submitter already attached to another manager cannot be attached again.
     */
    attachValueHostsManager(manager: IValueHostsManager): void;

    /**
     * Creates a new attempt for ValueHostsManager.startSubmission(). If no
     * attempt is active, this attempt acquires the guard. Otherwise, return
     * an attempt with doNotSave set without disturbing the active attempt.
     * TModel must agree with the configured submitter.
     * The type argument is not checked at runtime. Throws if no manager is attached.
     * Correct installation through ValueHostsManager.setSubmitter() is the caller's responsibility.
     */
    startSubmission<TModel, TContext = unknown>(
        context?: TContext
    ): ISubmission<TModel, TContext>;

    /**
     * Run preparation for the specified attempt and update that attempt's state.
     * The attempt is created by this Submitter and must be the current guard
     * owner; an overlapping attempt is blocked by its doNotSave state.
     * Call once per attempt; repeated calls are a programming error and
     * are not guarded internally.
     */
    tryResolveValidatedModel(submission: ISubmission): Promise<void>;

    /**
     * Apply the response contract and any validation issues to this attempt.
     */
    applyResponse(
        submission: ISubmission,
        response: unknown
    ): Promise<void>;

    /** Record an application request error on this attempt; does not throw. */
    applyError(
        submission: ISubmission,
        error: unknown
    ): void;

    /**
     * Finish this attempt. Only the guard-owning attempt may release the guard.
     */
    finish(submission: ISubmission): void;
}

/**
 * State and operations for one client submission attempt.
 * Send this attempt's model only after preparation permits saving.
 */
export interface ISubmission<TModel = unknown, TContext = unknown> {
    /** Optional application context supplied to startSubmission(). */
    context: TContext | undefined;

    /** True when the application must not continue with the operation. */
    doNotSave: boolean;

    /**
     * Error caught by a Jivs-owned submission operation, or null when none
     * was caught. An overlap is not recorded as an error. Errors handled
     * inside manager validation are not repeated here.
     */
    error: Error | null;

    /**
     * The resolved model. Throws until a model has been resolved; it remains
     * available after a later response blocks the attempt.
     */
    model: TModel;

    /**
     * Validate the whole manager and prepare the model and optional business
     * checks. Context is per attempt and must remain stable across retries.
     * Call once per attempt; repeated calls are a programming error.
     * Failures caught by submission preparation resolve with doNotSave and
     * a failure issue. Manager validation retains its own error handling.
     */
    tryResolveValidatedModel(): Promise<void>;

    /**
     * Apply the application's API response contract and any validation issues.
     * The application owns the request and its success action.
     */
    applyResponse(response: unknown): Promise<void>;

    /**
     * Record an operational error from the application's API call.
     * Response extraction is application-owned; this method records the
     * error and blocks saving without throwing.
     */
    applyError(error: unknown): void;

    /**
     * Call from a finally block covering the entire attempt, including
     * preparation and early returns. Only this attempt's guard is released.
     */
    finish(): void;
}
```

`SubmitterBase` implements the shared workflow and creates a `Submission` for each attempt. The `Submission` holds that attempt's state, including optional context; its methods pass the `Submission` itself to the corresponding Submitter method. The Submitter updates only that attempt's state. There is no separate attempt record or Jivs-owned context wrapper; application context is stored directly on `Submission.context`. Jivs-owned catches record the `Error` on the attempt, while `doNotSave` communicates that the caller must not continue with the API call. An overlapping attempt starts with `doNotSave` true, does not acquire or release the active attempt's guard, and is not assigned an `Error` or issue. `error` does not distinguish every failure: manager-handled validation failures need not provide an `Error`.

The manager-side additions have this conceptual shape:

```ts
export interface IValueHostsManager {
    /**
     * Attach the shared submitter. Throws if one is already attached or if
     * the submitter is attached to another manager.
     */
    setSubmitter(submitter: ISubmitter): void;

    /**
     * Creates a new attempt using the attached submitter.
     * Throws when no submitter has been attached.
     */
    startSubmission<TModel, TContext = unknown>(
        context?: TContext
    ): ISubmission<TModel, TContext>;
}
```

Add these methods to both `IValueHostsManager` and `ValueHostsManager`. `setSubmitter()` attaches the manager to the new submitter before retaining it non-publicly. Reject a second submitter and reject a submitter attached to another manager. The implementation must not retain a submitter if attachment fails. This method does not replace or detach a submitter.

The `ISubmitter` workflow methods are Submitter-facing implementation operations, not the application submission API. `ISubmission` is the application's attempt-bound wrapper; it delegates to these operations with its own identity. Non-public manager storage alone does not prevent calls on a Submitter reference retained by its creator; correct installation is the caller's responsibility and is not checked by `startSubmission()` (Q98).

`setSubmitter()` and generic `startSubmission<TModel>()` are proposed additions, not current interface members. Per Q79, `ISubmitter` remains nongeneric; a concrete Submitter implementation may use `TModel`, while the application supplies `TModel` to `vhm.startSubmission<TModel>()`. That type argument is a compile-time contract with the configured Submitter and does not provide runtime verification. `dispose()` remains a concrete `ValueHostsManager` method; the Node.js submission retains that concrete manager internally and owns its disposal call.

### Required invariants

- One manager has at most one attached Submitter; attachment is not replacement.
- One Submitter cannot be attached to multiple managers.
- Each `startSubmission()` returns a distinct `Submission` holding its own attempt state.
- An overlapping attempt starts with `doNotSave` set, without a separate overlap property, synthetic error, or issue.
- Every attempt returned by `startSubmission()` must call `finish()` in a `finally` block covering preparation and all early exits, including overlapping attempts.
- Call `tryResolveValidatedModel()` once per attempt; repeated calls are a programming error and are not guarded internally.
- At most one `Submission` owns the shared Submitter's guard. The Submitter records that active attempt from creation until its guard is released.
- Attempt state and `Error` information do not live in a shared “current attempt” slot.
- Attempt cleanup may release only the guard owned by that attempt. Detailed ordering and post-finish behavior remain open.
- Manager disposal remains caller-controlled for the Node.js companion; behavior for repeated disposal or later calls is deferred to implementation (Q74).

### TK14 — Add a shared workflow failure message setting

Configure a localizable failure code and fallback message in `JivsGlobalSettings` for workflow failures outside validation evaluation.

### TK15 — Limit stale submission preparation retries

Add a shared setting for client submission freshness/revalidation, with a default of five retries after the initial preparation attempt. This limit applies before the API call or native post; it does not retry the application's request or save operation.

### `Submission<TModel>` and attempt state

The public handle delegates to the shared Submitter. This is a proposed declaration, not a second shared Submitter:

```ts
/**
 * A handle bound to one submission attempt.
 * Obtain instances through ValueHostsManager.startSubmission().
 */
export declare class Submission<TModel = unknown, TContext = unknown> implements ISubmission<TModel, TContext> {
    get context(): TContext | undefined;
    set context(value: TContext | undefined);
    
    /** Whether the application must stop instead of continuing the operation. */
    get doNotSave(): boolean;
    set doNotSave(value: boolean);

    /** The error caught by Jivs submission code, if any. */
    get error(): Error | null;
    set error(value: Error | null);

    /** The model prepared for this attempt; throws if none was resolved. */
    get model(): TModel;
    set model(value: TModel);

    /** Delegate preparation to the Submitter, passing this attempt. */
    tryResolveValidatedModel(): Promise<void>;

    /** Delegate response handling to the Submitter, passing this attempt. */
    applyResponse(response: unknown): Promise<void>;

    /** Delegate request-error handling to the Submitter, passing this attempt. */
    applyError(error: unknown): void;

    /** Ask the Submitter to finish this attempt and release its guard if owned. */
    finish(): void;
}
```

The `Submission` holds its Model, blocking state, error, context, and other per-attempt information. Each method delegates to the corresponding `ISubmitter` method and passes `this`; the shared workflow must not infer the attempt from a shared mutable current-attempt slot. Another `Submission` cannot overwrite its state or release its guard. The application supplies optional context to `startSubmission()`, where it becomes `Submission.context`; preparation hooks read it from that attempt. The properties are writable so Submitter implementations can update attempt state.

### `SubmitterBase<TModel>`

The following protected methods are a proposed API for the shared preparation workflow. Attempt-aware delegation is the agreed direction; exact signatures and the non-public state-update mechanism remain implementation details. The `attempt` parameter is the existing `Submission`; application context is read from its `context` property.

```ts
/**
 * Coordinates client preparation and one-at-a-time submission attempts.
 * The application attaches a constructed instance to a ValueHostsManager.
 */
export declare abstract class SubmitterBase
    implements ISubmitter {
    /** The attached manager. Throws before attachment. */
    protected get valueHostsManager(): IValueHostsManager;

    /** Attach this submitter to one manager; called by setSubmitter(). */
    attachValueHostsManager(manager: IValueHostsManager): void;

    /** Create an attempt, acquiring the guard or setting doNotSave when occupied. */
    startSubmission<TModel, TContext = unknown>(
        context?: TContext
    ): ISubmission<TModel, TContext>;

    /** Run the public attempt operation against the identified Submission. */
    tryResolveValidatedModel(
        attempt: ISubmission
    ): Promise<void>;

    /** Apply a response to the identified Submission. */
    applyResponse(
        attempt: ISubmission,
        response: unknown
    ): Promise<void>;

    /** Apply a request error to the identified Submission. */
    applyError(
        attempt: ISubmission,
        error: unknown
    ): void;

    /** Finish only the identified Submission; release the guard if it owns it. */
    finish(attempt: ISubmission): void;

    /** Prepare the identified attempt without making an application request. */
    protected prepareAttempt(attempt: ISubmission<TModel>): Promise<void>;

    /** Release the shared guard only if it belongs to the identified attempt. */
    protected finishAttempt(attempt: ISubmission<TModel>): void;

    /**
     * Resolve the Model for this attempt. The default creates a Model and
     * populates it with a Writer. Override to replace the whole resolution step.
     */
    protected resolveModel(attempt: ISubmission<TModel>): TModel | Promise<TModel>;

    /**
     * Create a fresh Model for a preparation pass. The default is a plain
     * object; override when the application requires a specific Model shape.
     */
    protected createModel(attempt: ISubmission<TModel>): TModel;

    /** Create the Writer used to populate the Model. The default is ModelWriter. */
    protected createModelWriter(model: TModel, attempt: ISubmission<TModel>): IWriter;

    /**
     * Run optional business checks on the resolved Model.
     * Return application errors, or null when there are none.
     * The default performs no business checks and returns null.
     */
    protected validateBusinessModel(
        attempt: ISubmission<TModel>,
        model: TModel
    ): Promise<string | unknown[] | object | null>;

    /**
     * Supply the converter for business errors when business checks return them.
     * A missing required converter is a configuration error.
     */
    protected createBusinessIssueConverter(): IExternalIssuesConverter;
}
```

- Validate the entire manager and await its result; do not pre-check for running async validators.
- Capture host identity and `changeCounter` with the existing `ChangeTracker`. Compare only captured hosts. Check freshness after manager validation, Model preparation, business validation, and callbacks that can change values.
- Retry obsolete work from manager validation, up to the configured limit. An obsolete manager run is retryable; `Failed` or `FailedAndObsolete` stops preparation. Do not retry a manager-observed failure as ordinary stale work. A Jivs-caught operational error also stops retries even if inputs changed; ordinary validation-blocked results may be retried when their inputs became stale.
- Add converted client business issues as locally determined. Continue when the resulting whole-manager state permits saving, including non-blocking warnings.
- Each retry needing a Model uses a fresh Model. A missing ModelWriter destination remains a logged developer error; it does not stop submission.
- `startSubmission()` synchronously creates an attempt and checks the shared guard. If free, it marks that `Submission` as the active owner before returning. If already owned, it returns a distinct `Submission` with `doNotSave` set; that blocked attempt is not the owner and receives no synthetic error or issue.
- Every attempt returned by `startSubmission()` must be finished in a `finally` block that includes preparation and all early returns. A blocked or overlapping attempt remains represented until `finish()`; only the guard-owning attempt releases the shared guard.
- Unexpected failures caught by submission preparation and retry exhaustion resolve with `doNotSave` and a shared failure issue. Errors caught in submission code are exposed through `error`.
- A manager-observed validation failure also stops preparation. The manager owns its error handling and any issue reporting; do not create a competing failure issue or manufacture an `Error` for the attempt.

The shared Submitter methods receive the `ISubmission` they operate on; the wrapper methods pass themselves when delegating. The Submitter tracks the active guard-owning `Submission`, not a collection of current-attempt state. Exact method signatures and the non-public mechanism for updating attempt properties remain implementation details; they must not introduce another attempt-state structure. The application supplies context on `startSubmission()` and must keep it stable across retries; editor changes must reach Jivs. Edits after the request is sent do not retry that request; do not add special suppression of returned server issues for those edits.

### API response handling

`ApiSubmitterBase` extends `SubmitterBase` with shared API response handling and the non-Jivs converter path. It inherits the synchronous, non-throwing `applyError()` handler for recording operational errors. `NodeJsApiSubmitterBase` extends it and replaces the non-Jivs issue path with Jivs Validation Payload handling (Q86). Package placement and hook signatures remain proposals.

```ts
/**
 * Accompanies an application-owned API call. Response hooks must recognize
 * the application's contract; an unknown response must not become success.
 */
export declare abstract class ApiSubmitterBase<TModel extends object = object>
    extends SubmitterBase<TModel> {
    /** Process the response for the identified attempt. */
    protected applyAttemptResponse(
        attempt: ISubmission<TModel>,
        response: unknown
    ): Promise<void>;

    /**
     * Handle a non-validation failure recognized in the response.
     * Return true after reporting it so response processing stops.
     */
    protected handleResponseFailure(
        attempt: ISubmission<TModel>,
        response: unknown
    ): boolean | Promise<boolean>;

    /**
     * Extract, convert, and apply non-Jivs validation results from this response.
     * Return true when the response blocks saving, even if its issue collection
     * is empty. Return false for no issues or non-blocking issues.
     * Reject an unrecognized response rather than treating it as success.
     */
    protected handleIssuesFound(
        attempt: ISubmission<TModel>,
        response: unknown
    ): Promise<boolean>;

    /**
     * Extract the application's server errors, or null when its response
     * contract establishes there are none. Reject unrecognized responses.
     * The default throws; non-Jivs API subclasses supply their response contract.
     */
    protected extractServerErrors(
        response: unknown
    ): Promise<string | unknown[] | object | null>;

    /**
     * Supply the converter for server errors, separate from business errors.
     * The default throws when conversion is needed but no converter is supplied.
     */
    protected createServerIssueConverter(): IExternalIssuesConverter;

    /**
     * Report a non-validation failure with the configured message, block this
     * attempt, and log that reporting occurred without logging technical details.
     */
    protected reportSubmissionFailure(
        attempt: ISubmission<TModel>
    ): void;

    /**
     * Check a status against configured accepted statuses and report a failure
     * if it is not accepted. Acceptance alone does not establish success.
     */
    protected isHttpStatusError(
        attempt: ISubmission<TModel>,
        status: number
    ): boolean;
}

/**
 * Client API submitter for a response carrying a Jivs Validation Payload.
 */
export declare abstract class NodeJsApiSubmitterBase<TModel extends object = object>
    extends ApiSubmitterBase<TModel> {
    /** Extract and apply a Jivs Validation Payload; return true if it blocks saving. */
    protected handleIssuesFound(
        attempt: ISubmission<TModel>,
        response: unknown
    ): Promise<boolean>;

    /**
     * Extract the payload, or null when the response contract establishes
     * that none is present. Reject unrecognized responses.
     */
    protected abstract extractValidationPayload(response: unknown): Promise<string | null>;
}
```

- `NodeJsApiSubmitterBase` replaces the non-Jivs issue-handling path; it does not require the non-Jivs extraction and converter hooks. Its name identifies the server producing the Jivs payload, not the client runtime.
- `applyResponse()` runs the configured response checks, applies issues, and permits success only when the application contract does. Accepted HTTP statuses and their configuration/defaults remain open (Q77). Validation statuses must be allowed through to the validation handler.
- Apply non-Jivs errors through `addExternalIssuesFound()` as externally determined. Apply a Jivs payload through `fromValidationPayload()` with the encoder selected for the runtime environment. Its boolean result reports state change, not operation success.
- In the vision's default response contract, a supplied payload or error collection represents a blocking response, even when empty. Applications whose successful responses carry warnings can override issue handling to follow their contract.
- Report a general failure without inadvertently replacing unrelated external issues; the existing single-issue API is a possible way to add it. Whether later validation should retain that failure using `ValidateOptions.retainFailureIssues` remains open.
- `applyError()` is a local, synchronous, non-throwing handler. It records the operational error and reports a blocking failure issue; it does not inspect or extract a response. If an HTTP client puts a response on a thrown error, the application extracts it and calls `applyResponse()` instead.
- Response inspection must not consume a Fetch response body needed by the application; reading a clone is one approach. Fetch-specific detection belongs in an environment that supports it; engine contracts do not require a DOM.
- The application owns technical diagnostics. Jivs records errors caught by its own submission functions on the attempt and logs an Info entry when it reports a general API failure. Whether all response-processing operations are non-throwing remains open; failures must be explicit.

### Example: application-owned API call

```ts
vhm.setSubmitter(new PersonSubmitter());

async function submitPerson(applicationContext?: unknown): Promise<void>
{
    const submission = vhm.startSubmission<Person>(applicationContext);
    try {
        if (submission.doNotSave)
            return;
        await submission.tryResolveValidatedModel();
        if (submission.doNotSave)
            return;

        try {
            const response = await savePerson(submission.model); // app specific function
            await submission.applyResponse(response);
            if (!submission.doNotSave)
                showSaved(submission.model);    // app specific function
        }
        catch (error) {
            submission.applyError(error);
        }
    }
    finally {
        submission.finish();
    }
}
```

The application's catch may also receive an error from its success action. If an HTTP-client error carries a response, the application recognizes and extracts it before calling `applyResponse()`; other operational errors go to the non-throwing `applyError()`.

## 4. Native form-post submission

The application initiates the post; the Submitter performs client preparation only. A dedicated native-post base is a proposal, not a decision about its package or exact hierarchy.

```ts
/**
 * Prepares a native form post without initiating it or handling the returned page.
 * The application owns form submission and server-side validation.
 */
export declare abstract class NativePostSubmitterBase<TModel extends object = object>
    extends SubmitterBase<TModel> {
    /**
     * Whether client business validation is configured.
     * The proposed default is false. When false, a native post does not need
     * a Model; subclasses enabling business validation override this hook.
     */
    protected isBusinessValidationEnabled(): boolean;
}
```

The proposed hook is one way to express Q61; its name and configuration mechanism are open. If business validation is enabled, resolve the Model and run it using the same freshness and blocking rules as client API submission. Otherwise skip Model creation. A ready native-post attempt without a Model must not require access to `submission.model`; that getter still throws when no Model was resolved.

```ts
async function postPerson(): Promise<void>
{
    const submission = vhm.startSubmission();
    try {
        if (submission.doNotSave)
            return;
        await submission.tryResolveValidatedModel();
        if (submission.doNotSave)
            return;

        // When this page uses captured state, populate its reserved input here.
        form.requestSubmit();
    }
    finally {
        submission.finish();
    }
}
```

- The application ensures editor values reach Jivs, manages submission triggers, and supplies a submit button to `requestSubmit()` when its name or overrides are needed.
- When needed, capture the latest manager state immediately before posting. The exact integration for filling `_jivsCapturedState` remains open; it is not server-response processing.
- Hold the attempt guard through `requestSubmit()`. Call `finish()` in a `finally` block covering overlap checks, preparation, and post initiation, including early exits. The browser does not deliver the post response to this Submitter. Server processing and returned-page initialization are separate.
- The browser sends controls, not the Model used by business validation. The application is responsible for any differences.
- Automatic submit-event interception, a shared form binding, and `NativeSubmitPresentation` are earlier exploration, not required by the current application-owned post direction.

## 5. Page initialization and restoration

These are API proposals based on W01–W03. Initializers accept already-configured services, return the manager, and throw initialization failures to the application. Applications can instead compose existing manager, installer, Reader, and Writer APIs directly.

### `PageInitializerBase`

These workflows are built around ValueHost rules and jivs-builder. `PageInitializerBase` is likely to live in jivs-builder, with DOM specializations in jivs-dom; jivs-dom can depend on jivs-builder (Q89). The initializer obtains rules from the application and calls `configure()` to produce the manager configuration.

```ts
/**
 * Creates and initializes a ValueHostsManager for a page.
 * Subclasses supply rules and any initial-value source they need.
 */
export declare abstract class PageInitializerBase {
    /** Use services already configured by the application. */
    constructor(services: IJivsServices);

    /** Services supplied by the application. */
    protected get services(): IJivsServices;

    /**
     * Create and initialize the manager, then return it for the page lifecycle.
     * Initialization errors propagate to the caller.
     */
    execute(): ValueHostsManager;

    /**
     * Create the application rules used to configure the manager.
     * Use the services supplied for this initialization.
     */
    protected abstract createRules(): IValueHostRules;

    /**
     * Prepare configuration before manager construction. The default returns
     * it unchanged; restoration can supply captured state here.
     */
    protected prepareManagerConfig(config: ValueHostsManagerConfig): ValueHostsManagerConfig;

    /** Construct the manager from the prepared configuration. */
    protected createManager(config: ValueHostsManagerConfig): ValueHostsManager;

    /**
     * Create a shared submitter when the page uses one, or return null.
     * The initializer attaches it through the manager's setSubmitter() method.
     * Each subclass must explicitly decide whether to supply a submitter.
     */
    protected abstract createSubmitter(): ISubmitter | null;

    /** Prepare the environment before reading values. The default does nothing. */
    protected beforeInitializeValues(manager: IValueHostsManager): void;

    /** Initialize values from the source chosen by the application subclass. */
    protected abstract initializeValues(manager: IValueHostsManager): void;

    /** Finish page-specific setup after values are initialized. */
    protected afterInitializeValues(manager: IValueHostsManager): void;
}
```

The proposed `execute()` sequence is: create rules and configure them; prepare the configuration; create the manager; attach a configured Submitter; run `beforeInitializeValues()`, `initializeValues()`, and `afterInitializeValues()` in order; return the manager. The base constructor does not require a Model, DOM element, or other initial-value source. A subclass accepts its source in its own constructor. `IReader.read()` is synchronous and normally completes value initialization itself.

### `DomPageInitializerBase`

```ts
/**
 * Initializes a page's Jivs DOM elements for a newly created manager.
 * The application supplies services configured for jivs-dom.
 */
export declare abstract class DomPageInitializerBase extends PageInitializerBase {
    /** Install the DOM and attach dispatchers before initializing values. */
    protected beforeInitializeValues(manager: IValueHostsManager): void;

    /** Select the collector; the common default is SimpleDomElementCollector. */
    protected createElementCollector(): IElementCollector;

    /** Create the installer for the manager and selected collector. */
    protected createFormInstaller(
        manager: IValueHostsManager,
        collector: IElementCollector
    ): FormInstaller;

    /** Install editors and presentations for this manager. */
    protected installForm(installer: FormInstaller): void;

    /** Attach DOM dispatchers after installation. */
    protected attachDispatchers(manager: IValueHostsManager): void;

    /**
     * Choose the Reader for initial values. A subclass supplies any Model,
     * dictionary, form data, or other source that its Reader requires.
     */
    protected abstract createReader(manager: IValueHostsManager): IReader;

    /** Read initial values and complete initialization through the Reader. */
    protected initializeValues(manager: IValueHostsManager): void;
}
```

The default installation is equivalent to creating a `FormInstaller`, calling `install()`, then attaching dispatchers. These are separate hooks so applications can customize each step. The manager's configured container remains the root for collection.

### `ServerPageInitializerBase`

```ts
/**
 * Initializes an initial server-generated page whose editors contain values.
 * A native form must contain the configured container.
 */
export declare abstract class ServerPageInitializerBase extends DomPageInitializerBase {
    /** Resolve the native form and perform the inherited DOM installation. */
    protected beforeInitializeValues(manager: IValueHostsManager): void;

    /**
     * Find the native form: use the configured container if it is a form,
     * otherwise its closest form ancestor. Throw when none is available.
     */
    protected resolveForm(manager: IValueHostsManager): HTMLFormElement;

    /** Create the Reader that initializes values from server-rendered editors. */
    protected createReader(manager: IValueHostsManager): IReader;

    /**
     * Create or reuse the reserved _jivsCapturedState input and initialize it
     * empty. The application populates it before a post when state is needed.
     */
    protected prepareCapturedStateInput(form: HTMLFormElement): void;

    /** Prepare the empty captured-state input after values are initialized. */
    protected afterInitializeValues(manager: IValueHostsManager): void;
}
```

The default Reader is `ServerPageValuesReader`. Resolve the manager and container, install jivs-dom, read editors, and prepare the hidden input. If the input is absent, create it as an immediate child of the form. Server issues are not put into a `_jivsServerIssues` input.

### `RestoredPageInitializerBase`

```ts
/**
 * Restores a server-generated page using captured Jivs state and optional
 * issues supplied by a non-Jivs server.
 */
export declare abstract class RestoredPageInitializerBase
    extends ServerPageInitializerBase {
    /**
     * Captured state is required and must be non-empty. The server returns it
     * unchanged; serverIssues is null when no issues were supplied.
     */
    constructor(services: IJivsServices, capturedState: string, serverIssues: string | null);

    /** Supply captured state to manager construction without changing shared configuration. */
    protected prepareManagerConfig(config: ValueHostsManagerConfig): ValueHostsManagerConfig;

    /**
     * Supply the converter for this server's issue format. The subclass must
     * provide one even when a particular returned page has no issues.
     */
    protected abstract createExternalIssuesConverter(): IExternalIssuesConverter;

    /**
     * Apply supplied server issues as externally determined after restoration
     * and editor reconciliation. Conversion failures propagate to the caller.
     */
    protected applyServerIssues(manager: IValueHostsManager): void;

    /** Prepare the next post's input, then apply any supplied server issues. */
    protected afterInitializeValues(manager: IValueHostsManager): void;
}
```

- Add captured state to the configuration used to create the manager. Rules may return cached configuration; do not mutate a shared configuration as a per-page override. Use an appropriate copy or disable caching for configuration that will be modified.
- Empty or malformed captured state throws; it does not select initial-page initialization.
- Restore behaviors, including culture, before reading editors. For older states without captured culture, use the rules culture, then the culture-service default.
- `ServerPageValuesReader` retains restored state for unchanged editors and resets/revalidates changed editors. Apply supplied server issues after reconciliation.
- The server safely serializes returned strings for their transport into page code. Empty server issues do not establish that the operation succeeded.
- W09's Jivs-payload restored-page variation is deferred. Its relationship to the required external converter hook is not decided.

### Reinitializing changed DOM — under consideration

W08 already supports direct composition. These optional workflow classes are proposed, not required for W01–W03. If provided, `DomChangedInitializerBase` is independent of `DomPageInitializerBase` because reinitialization receives an existing manager and must not construct another (Q88). The workflows can share installation logic.

```ts
/**
 * Reinstalls changed DOM for an existing manager and initializes selected values.
 * It does not create a manager or replace its attached submitter.
 */
export declare abstract class DomChangedInitializerBase {
    /** Use the manager that remains associated with the page. */
    constructor(manager: IValueHostsManager);

    /** Install changed elements and initialize the values selected by the subclass. */
    execute(): void;

    /** Select the collector for the manager's container. */
    protected createElementCollector(): IElementCollector;

    /** Initialize from the chosen Reader, Writer, or application source. */
    protected abstract initializeValues(manager: IValueHostsManager): void;
}

/**
 * Reinitializes from replacement editors using EditorReader and the
 * onlyReplacedEditors filter.
 */
export declare class EditorReaderDomChangedInitializer extends DomChangedInitializerBase {
    /** Read replacement editors and finish value initialization once. */
    protected initializeValues(manager: IValueHostsManager): void;
}
```

When a Reader finishes initialization, do not call `valuesInitialized()` again. A Writer does not finish it, so the workflow must do so once. Applications may instead choose the manager, a Model, dictionary, form data, or another source. Reinstallation may update ARIA and calculated values on otherwise untouched editors.

### DOM manager lookup

Extend `IJivsDomServices` with the planned DOM-container-to-manager lookup (Q91). Attachment timing, replacement, cleanup, and nested-container behavior remain open:

```ts
export interface IJivsDomServices {
    /** Associate a manager with its configured DOM container. */
    attachToContainer(valueHostsManager: IValueHostsManager): void;

    /** Find the nearest associated container, starting at the supplied element. */
    getValueHostsManager(element: Element): IValueHostsManager | undefined;
}
```

This is not required for callers that retain the manager directly. Do not treat it as a settled global registry or as a requirement for API submission.

## 6. Node.js server submission

The server companion is distinct from the shared client Submitter. Create a new instance for each request. The application supplies the request Model, performs its operation, chooses its response, and handles unexpected errors.

### `INodeJsServerSubmission<TModel>`

The W07 public contract is a proposal; exact method names and signatures remain open.

```ts
/**
 * Request-scoped Jivs preparation and issue handling for a Node.js server.
 * The application owns the operation and HTTP response.
 */
export interface INodeJsServerSubmission<TModel> {
    /** The request Model supplied when this submission was constructed. */
    readonly model: TModel;

    /**
     * True when validation, business issues, or operation issues block
     * the application from continuing or reporting a successful operation.
     */
    readonly doNotSave: boolean;

    /**
     * Create and initialize the request's manager, validate the Model,
     * and run any configured business validation.
     * Unexpected failures propagate to the application's error handling.
     */
    tryResolveValidatedModel(): Promise<void>;

    /**
     * Convert issues returned by the application's operation and add them to
     * this request's issue collection. Earlier business issues are retained.
     */
    addOperationIssues(errors: string | unknown[] | object): void;

    /**
     * Create an opaque Jivs Validation Payload from manager validation and
     * the accumulated business and operation issues.
     */
    toValidationPayload(): string;

    /**
     * Dispose the internal manager when the application has finished using
     * the submission, including creating any required payload.
     */
    dispose(): void;
}
```

### `NodeJsServerSubmissionBase<TModel>`

This class and its protected hooks are a proposed shape. It obtains server rules through `createRules()` and configures them to create its request-scoped manager (Q92); its package must have access to jivs-builder. It does not derive from the client Submitter in this sketch; their relationship and package placement remain open.

```ts
/**
 * Base for a single request's server-side validation and issue handling.
 * Do not share an instance between requests.
 */
export declare abstract class NodeJsServerSubmissionBase<TModel extends object>
    implements INodeJsServerSubmission<TModel> {
    /** Use server-configured services and the Model prepared by the application. */
    constructor(services: IJivsServices, model: TModel);

    /** The services supplied when the request-scoped instance was created. */
    protected get services(): IJivsServices;

    /** The request Model supplied by the application. */
    get model(): TModel;

    /** Whether validation or returned application issues block saving. */
    get doNotSave(): boolean;

    /** Validate the request Model and run optional business checks. */
    tryResolveValidatedModel(): Promise<void>;

    /** Convert and accumulate issues returned by the application's operation. */
    addOperationIssues(errors: string | unknown[] | object): void;

    /** Package Jivs and accumulated application issues for the response. */
    toValidationPayload(): string;

    /** Release the internal manager when the application is finished. */
    dispose(): void;

    /**
     * Create the independent server validation rules using the configured
     * server services. The submission configures them to create its manager.
     */
    protected abstract createRules(): IValueHostRules;

    /** Create the Reader that loads the request Model into the manager. */
    protected createReader(manager: IValueHostsManager): IReader;

    /** Run optional business checks on the request Model; the default returns null. */
    protected validateBusinessModel(): Promise<string | unknown[] | object | null>;

    /** Supply the converter for business issues when business checks are used. */
    protected createBusinessIssueConverter(): IExternalIssuesConverter;

    /** Supply the converter for issues returned by the operation. */
    protected createOperationIssueConverter(): IExternalIssuesConverter;
}
```

- Decode the request and construct its Model before creating the server Submission. The application handles malformed-request failures.
- Load the Model, validate with server rules, and run optional business validation. Server services must use the server environment so messages remain plain text.
- Accumulate converted business and operation issues together. Do not replace earlier business warnings when adding operation issues. Supply the final list to the existing manager payload API; no additive manager API is required.
- Evaluate blocking behavior after business and operation issues, before the caller decides whether to run the operation or create a response. Use the resulting Jivs issue behavior, including explicit `doNotSave` and validator alignment, not severity alone. A warning can be non-blocking; the application's response contract determines whether warnings are returned on success. How to keep the accumulated list and blocking state in sync remains to be designed.
- A converter sets `IssueFound.type` to `Failure` for a non-validation error, not merely because the issue came from an operation or is external.
- The application chooses when to call `dispose()` and must not dispose before adding needed operation issues and creating a payload. Repeated disposal and operations after disposal are left to implementation (Q74).
- Request-specific dependencies can be stored on the application subclass. Do not put them on shared services. Unexpected server submission failures propagate to application middleware rather than being converted to client-style failure issues.

### Example: server operation

```ts
const model = resolveRequestModel(request); // app specific function
const submission = new PersonServerSubmission(serverServices, model);
try {
    await submission.tryResolveValidatedModel();
    if (!submission.doNotSave) {
        const result = await savePerson(submission.model);  // app specific function
        if (result.issues !== null)
            submission.addOperationIssues(result.issues);
    }

    if (submission.doNotSave) {
        return validationResponse(submission.toValidationPayload()); // app specific function
    }
    return successResponse();
}
finally {
    submission.dispose();
}
```

The surrounding application handles decoding and any thrown error. This example explicitly disposes after payload creation; automatic disposal is not part of the contract.

## 7. Configuration, localization, logging, and diagnostics

### `SubmissionSettings` and `JivsGlobalSettings`

This settings shape and its member names are proposed. It extends the existing global settings; it is workflow configuration, not a change to existing validation behavior.

```ts
/** Defaults shared by client submission workflows. */
export interface SubmissionSettings {
    /**
     * Maximum stale-preparation retries after the initial pass.
     * The default is five. This does not retry the application's request.
     */
    maxPreparationRetries: number;

    /**
     * Error code used to localize the general workflow failure message
     * through ErrorMessagesService.
     */
    failureErrorCode: string;

    /** Fallback message when no localized failure message is available. */
    failureErrorMessage: string;
}

export interface JivsGlobalSettings {
    /** Settings for submission workflow assistance. */
    submission: SubmissionSettings;
    // Existing members remain unchanged.
}
```

Use the shared message for retry exhaustion and handled unexpected client preparation failures, as well as general API failures. Create a model-level `IssueFound` with `type` set to `Failure`; do not expose technical details in the message. Application-identified API failures receive an Info entry that reporting occurred; technical diagnostics are application-owned. Startup conversion and unexpected Node.js submission failures instead propagate to the application.

The settings location, fallback text, accepted HTTP-status configuration, and behavior for invalid retry settings remain open. The existing `JivsGlobalSettings.environment` controls environment-specific formatting; do not introduce a separate workflow usage setting.

### Existing converter contract

Use the implemented `IExternalIssuesConverter` contract and `ValueHostsManager.addExternalIssuesFound()` overload rather than redefining them. Converter input messages are plain text. Converters encode messages for client HTML presentation and leave them plain text for server use; browser helpers must not encode converted output again. This is separate from the Jivs Validation Payload path.

Planning Q60 calls for a Jivs-supplied converter for `IssueFound[]`. The current engine has `IExternalIssuesConverter` and `ExternalIssuesConverterBase`; the concrete `IssueFound[]` converter is not identified in the current engine source. Confirm its intended location or provide it as part of workflow work rather than assuming it exists.

```ts
/**
 * Converts application-supplied IssueFound arrays using the same plain-text
 * input and environment-specific message handling as other converters.
 */
export declare class IssueFoundArrayIssuesConverter extends ExternalIssuesConverterBase {
    /**
     * Prepare the supplied issues for base-class post-processing.
     * Reject inputs that are not a supported IssueFound array.
     */
    protected toIssuesFound(externalErrors: unknown): IssueFound[];
}
```

The class name, validation of array contents, and treatment of existing issue properties remain for design. Avoid double encoding: inputs must contain plain-text messages.

The implemented `ExternalIssuesConverterBase` encodes when the environment is not `Server`, including `All`. Selection of an encoder for the separate Jivs-payload workflow, especially for `All`, remains to be decided.

## 8. Public API and usage examples

The client API and native post examples are in Sections 3 and 4; the server operation example is in Section 6. Direct use of existing Readers, Writers, `FormInstaller`, validation, and payload APIs remains supported. The workflow helpers are optional and do not take ownership of application requests, success actions, or responses.

## 9. Implementation and documentation notes

- Implement against the actual engine interfaces and the completed engine work in Section 1. Keep jivs-engine independent of jivs-builder; the proposed jivs-dom initializers can depend on jivs-builder.
- Document whole-manager submission and recommend separate managers for independently saved Models. Validation groups remain available for other workflows.
- Document application responsibility for editor synchronization, stable per-attempt context, native-post triggers, request handling, and diagnostics.
- Update server-side guidance to configure services for the server environment. Explain server payload encoding separately from safe serialization into generated page code.
- Describe the caller-controlled lifetime of request-scoped server submissions and the native-post guard lifetime.

## 10. Remaining design decisions

The following are open; the proposed signatures above should not be mistaken for decisions:

- How Submitter-owned code updates read-only attempt properties without exposing application setters, including handling repeated or out-of-order attempt operations.
- Whether response processing is non-throwing for all handled errors, and the accepted HTTP-status defaults and configuration.
- Whether a workflow explicitly retains failure issues on later validation; the engine's existing `retainFailureIssues` option makes that a choice.
- How native-post preparation determines that business validation is enabled, and how the application fills captured state.
- Package placement and exact hierarchy of API, native-post, and Node.js server workflow classes.
- Initializer hook signatures, DOM-container manager lookup lifecycle, and whether DOM-change helpers are provided.
- The future W09 Jivs-payload restored-page variation and its relationship to the external converter hook.

