# Submitting to an API

`ApiSubmitterBase` helps an application prepare a validated Model and handle validation issues returned by an API. The application still sends the request, understands the API's response, and decides what to do on success.

This guide covers creating an API Submitter and adapting it to your application. For the shared submission concepts and the submit handler that runs the workflow, see [Submission](./Home.md#submission) and [Create a Submission workflow](./Home.md#create-a-submission-workflow).

## What your API Submitter needs to know

`ApiSubmitterBase` handles the common preparation and response-processing steps, but it cannot know your application's business rules or API response format. Your Submitter supplies that knowledge:

- **Business Model validation** — Are there additional checks to run on the prepared Model? If they find issues, how should Jivs interpret them?
- **Response issues** — How to retrieve any validation issue data from the response? How to convert those issue into Jivs own IssueFound object?

Business Model validation is optional. For both business and response issues, your error data needs to be converted into the [IssueFound](../Validators/Validation_State.md#issuefound) object used by Jivs.

### The response object

Jivs does not define your response object. It could be a [Response](https://developer.mozilla.org/en-US/docs/Web/API/Response) from the [fetch API](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch), JSON, or an object of your own design. Your application reads it, decides what it means, and tells Jivs only what Jivs needs:

- **Validation errors found** — Pass them to `submission.applyResponse(errorData)`. The data can be in the API's own format, as long as your Submitter supplies a converter for it.
- **No validation errors** — Call `submission.applyResponse(null)`.
- **Anything else (an HTTP 500, an unrecognized body)** — Throw an `Error` and pass it to `submission.applyError(error)`.

## Create an API Submitter

Create a subclass of `ApiSubmitterBase` for your application. Several methods are abstract to force you to declare exactly how to address them. Other methods have defaults and can be overridden when you need different behavior.

The following calls out some of the touch points as you develop your Submitter. You'll get more detail later.

```ts
abstract class ApiSubmitterBase extends SubmitterBase
{
// supporting tryResolveValidatedModel: before submission 
    protected abstract validateBusinessModelWorker(submission: ISubmission, model: object): Promise<unknown | null>;
    protected abstract createBusinessIssueConverter(submission: ISubmission): IExternalIssuesConverter | null;
    protected emptyModel(): object { ... }

// supporting applyResponse: converting the application's errors
    protected abstract createResponseIssuesConverter(): IExternalIssuesConverter | null;
}
```

The table connects the [submission workflow](./Home.md#submission) to these responsibilities and the abstract methods that address them. The snippets show where the application invokes the Submitter's work through a Submission; see the [workflow example](./Home.md#create-a-submission-workflow) for the complete handler.

| Workflow step | What happens | Abstract methods |
| --- | --- | --- |
| Start Submission | `const submission = vhm.startSubmission<Model>();` creates an attempt using the installed Submitter. | — |
| Validate and prepare Model | `await submission.tryResolveValidatedModel();` validates the `ValueHostsManager`, builds a Model, and runs business Model validation. | `validateBusinessModelWorker()` runs the checks; `createBusinessIssueConverter()` supplies a converter when needed. |
| Application sends request | Outside of your Submitter, the application sends `submission.model` to its API. | — |
| Apply response | The application extracts validation errors from its response and calls `submission.applyResponse(errorData);` (`null` when there are none). It calls `submission.applyError(error);` for operational failures. | `createResponseIssuesConverter()` supplies a converter when needed. |
| Application handles success | Outside of your Submitter, the application decides what to do when the attempt can continue. | — |

### Example: validate an address and handle a response

This example checks the completed Model's address before the save request. The address service is deliberately faked: it treats the string `unknown` as an address it cannot find. Replace it with an application service that performs the real check.

The example assumes the manager has an `Address` ValueHost configured with `propertyName: 'address'`. Its API returns a `PersonSaveResponse` containing HTTP status information, server issues already converted to `IssueFound` objects, and an application-owned outcome. `extractErrors()` and `PersonModelRules` are application-provided.

```ts
import { ApiSubmitterBase } from '@plblum/jivs-engine/build/Workflows/ApiSubmitterBase';
import { ValueHostsManager } from '@plblum/jivs-engine/build/Validation/ValueHostsManager';
import type { ISubmission } from '@plblum/jivs-engine/build/Interfaces/Submitter';
import type { IExternalIssuesConverter, IssueFound } from '@plblum/jivs-engine/build/Interfaces/Validation';

type Person = {
    address: string;
};

const addressApi = {
    async exists(address: string): Promise<boolean> {
        return address.trim().toLowerCase() !== 'unknown';
    }
};

class PersonSaveResponse {
    constructor(
        public readonly status: number,
        public readonly issues: IssueFound[],
        public readonly outcome: 'saved' | 'pending-review'
    ) {}
}

// Application code: interprets the response contract.
// Returns issues, or null for none. Throws for anything unexpected.
function extractErrors(response: unknown): IssueFound[] | null {
    if (!(response instanceof PersonSaveResponse))
        throw new Error('Unexpected person save response.');
    if (response.status !== 200 && response.status !== 422)
        throw new Error(`Unexpected HTTP status ${response.status}`);
    if (response.status === 422 && response.issues.length === 0)
        throw new Error('Missing validation issues.');
    return response.issues.length > 0 ? response.issues : null;
}

class PersonSubmitter extends ApiSubmitterBase {
    protected async validateBusinessModelWorker(
        submission: ISubmission,
        model: object
    ): Promise<IssueFound[] | null> {
        if (!('address' in model) || typeof model.address !== 'string')
            throw new Error('Person Model is missing its address.');

        if (await addressApi.exists(model.address))
            return null;

        return [{
            valueHostName: 'Address',
            errorMessage: 'The address could not be found.'
        }];
    }

    protected createBusinessIssueConverter(
        submission: ISubmission
    ): IExternalIssuesConverter | null {
        return null; // Business validation already returns IssueFound objects.
    }

    protected createResponseIssuesConverter(): IExternalIssuesConverter | null {
        return null; // The response already contains IssueFound objects.
    }
}
```

Business validation can run again if preparation is retried, so the address check should be safe to repeat. If it finds an issue, Jivs adds it to the manager and the validation UI can show it. A failure of the check itself is handled as an operational error, not as an invalid address.

The application's `extractErrors()` recognizes the example's contract. An unexpected response throws, so the application passes it to `applyError()` rather than treating it as a successful save. Later sections describe the methods and alternatives in more detail.

### Install it when creating the manager

Attach a new Submitter as part of creating the `ValueHostsManager`. Here, `services` is the application's configured Jivs services and `PersonModelRules` defines the manager's rules.

```ts
const rules = new PersonModelRules(services);
const vhm = new ValueHostsManager(rules.configure());
vhm.setSubmitter(new PersonSubmitter());
```

Each manager can have one Submitter, and a Submitter cannot be attached to another manager. With this installed, use the [submit handler on Workflows home](./Home.md#create-a-submission-workflow) to start and run each attempt.

## Adapt preparation to your application

Preparation first validates the manager and builds a Model, then gives the subclass an opportunity to run additional business checks. The following methods let you adapt those steps.

### Business validation

- **`validateBusinessModelWorker(submission, model)`** — Run additional checks against the completed Model. Return the issues found, or `null` when there are none. If no business validation is needed, implement it to return `null`.
- **`createBusinessIssueConverter(submission)`** — Provide an `IExternalIssuesConverter` when the business checks return an application-specific issue format. Return `null` when they return `IssueFound` objects or when business validation is not used.

Jivs adds business issues as locally determined external issues and uses the resulting manager validation state to decide whether preparation can continue. See [Reporting Business Validation Issues and Operational Failures](../Validators/External_Issues_Found.md).

### Model creation and validation options

By default, preparation uses `ModelWriter` to copy values from the manager into a new plain object. Configure Model property names and any value adapters on the ValueHosts, just as when using `ModelWriter` directly. See [Readers and Writers](../Readers_and_Writers/Home.md).

- **`emptyModel()`** — Supply a different initial Model, such as a class instance or an object with child objects.
- **`resolveWriterOptions(submission)`** — Supply options for the default `ModelWriter`.
- **`resolveModel(submission)`** — Replace the Model creation and value-transfer step when the application uses another approach.
- **`resolveValidateOptions(submission)`** — Supply options for the manager's validation.

Make sure required destination properties and child objects exist. A missing `ModelWriter` destination is logged and may be skipped, rather than automatically preventing submission.

Optional application context can be passed to `startSubmission()` and read by the subclass through `submission.context`. Keep it stable during preparation because a preparation step can run again after a value change.

## Handle the response and failures

After the application sends the Model, it examines the response and tells Jivs what it found. Jivs brings relevant issues into the UI; the application owns the response contract and the success action.

The application extracts the validation errors before calling `submission.applyResponse(errorData)`, so Jivs never reads your response object. If an HTTP client throws for a response containing validation errors, extract them from that response and apply them.

- `null` means there are no validation errors. `canProceed` is unchanged.
- Any other `errorData` is converted and applied to the manager. If it produces issues, the attempt stops. Warnings also stop the attempt so they can be shown to the user. An empty result leaves `canProceed` unchanged.
- Operational failures are not validation errors. Throw an `Error` for an unexpected status or response and pass it to `submission.applyError(error)`.

### Required response method

- **`createResponseIssuesConverter()`** — Provide an `IExternalIssuesConverter` for the API's error format, or return `null` when `errorData` is already an array of `IssueFound` objects. Jivs adds the results as externally determined issues and updates the validation UI.

### Other response method

- **`handleIssuesFound(submission, errorData)`** — Change how `errorData` is applied when the default converter step does not fit your response contract.

For an operational error, `submission.applyError(error)` records the error and logs it while presenting a general message instead of technical details. Configure the localized message code and fallback through `JivsServices.settings.submissionWorkflow.failureErrorCode` and `failureErrorMessage`. Your application remains responsible for its own diagnostics.

## API References

The source comments provide the detailed contracts and extension points used by TypeDoc:

- [`ApiSubmitterBase`](../../../packages/jivs-engine/src/Workflows/ApiSubmitterBase.ts)
- [`SubmitterBase`](../../../packages/jivs-engine/src/Workflows/SubmitterBase.ts)
- [`ISubmission`, `ISubmitter`, and `SubmissionWorkflowSettings`](../../../packages/jivs-engine/src/Interfaces/Submitter.ts)
- [`IExternalIssuesConverter`](../../../packages/jivs-engine/src/Interfaces/Validation.ts)

---
Go to [Workflows Home](./Home.md)

Go to [API Home](../Home.md)
