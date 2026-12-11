# ApiSubmitterBase: For the Submitting with an API Workflow

`ApiSubmitterBase` helps an application prepare a validated Model and report validation issues returned by an API. It is one part of the [Submission workflow](./Home.md#submission): Jivs handles preparation and issue reporting, while the application sends the request and decides what to do with the response.

API submission workflows generally look the same regardless of the tooling. Jivs will provide implementations around validation.
- Validate the inputs
- Create a model
- Validate the model if there are additional business rules
- Call the API
- Work with the response
    - When the API returned validation errors, report them into the UI
    - When the API failed or returned operational errors, report "An unexpected error occurred" to the UI.
    - Otherwise, it was successful; update the UI.

There are several steps, but each has a focused job. Most of the workflow is already provided by Jivs; the application fills in what Jivs cannot know about the Model, the API, and their validation issues.

## The big picture

To use this workflow:

1. [**Ensure your API is ready**](#the-person-api-example)
2. [**Prepare the response for Jivs**](#prepare-the-response-for-jivs) as Jivs needs to know about the server's validation errors.
3. [**Create a Submitter**](#create-a-submitter) by subclassing `ApiSubmitterBase` for the Model and API. _Its abstract methods will start with stubs to be filled in later._
4. [**Install the Submitter**](#install-the-submitter) on the `ValueHostsManager` when creating the manager. One Submitter is used by that manager.
5. [**Write a Submission handler**](#write-a-submission-handler) that is built around a `Submission` object. It starts an attempt, prepares the Model, sends it to the API, and applies the response.
6. [**Fill in the Submitter's parts**](#fill-in-the-submitters-parts): optional business Model validation, a converter for its issues when needed, and a converter for response issues when needed.
7. [**Invoke the handler**](#invoke-the-handler) from the application's submit action.

Each attempt has its own `Submission`, but uses the Submitter installed on the manager. Calling methods on the `Submission` brings the Submitter into the workflow; the handler does not call its protected methods directly.

## The Person API example

Before getting into the Jivs workflow, let's establish the application code it will use. The example submits this `Person` Model:

```ts
type Person = {
    firstName: string;
    lastName: string;
    email: string;
    address: string;
};
```

We'll also apply additional business logic validation against address. That check uses a third-party address verification API with its own response format, separate from the site's `ApiResponse`.
> In a more realistic case, an address will be assembled from separate properties: street, city, region, country, postal code, in a format supported by the address API. If that is your actual use case, add a `CalcValueHost` to your `ValueHostsManager` that provides the formatted data.

### Our Example API's architecture

Our example API accepts a model as JSON and returns HTTP 200 with a JSON body when it processes the request, whether the save succeeds or validation fails. It returns 400 or higher for all other cases, and those are considered operational errors, not validation errors. Here are this API's response types:

```ts
type ApiError = {
    errorId: number;
    message: string;
    field?: string;
};

type ApiResponse<TModel> = {
    success: boolean;
    errors?: ApiError[];
    model?: TModel;
};
```

A successful save has `success: true`. A validation failure has `success: false` and at least one error.

The application sends the Model using `fetch`:

```ts
async function savePerson(person: Person): Promise<Response> {
    return fetch('/api/people', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(person)
    });
}
```

[fetch](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch) returns a [Response](https://developer.mozilla.org/en-US/docs/Web/API/Response).

## Prepare the Response for Jivs

Your API call connects with Jivs through the response. You will write a function to evalute the response, handling it like this:
- No errors: Return null.
- Validation errors: Return the error data in its native form to Jivs. Later we'll use a Converter for Jivs to consume it.
- Any HTTP status that does not reflect a successful call: throw an Error.
- Any information on the response that indicates a non-validation error: throw an Error.

```ts
async function resolveResponseForJivs(response: Response): Promise<unknown | null> {
    if (response.status !== 200)
        throw new Error(`Unexpected HTTP status ${response.status}`);

    const body: ApiResponse<unknown> = await response.json();
    if (body.success)
        return null;
    if (!body.errors?.length)
        throw new Error('Validation response contains no errors.');
    return body.errors;
}
```

The [Submission handler](#write-a-submission-handler) passes this result to `submission.applyResponse()`. If `resolveResponseForJivs()` throws, the handler catches the error and passes it to `submission.applyError()`. Jivs stops the attempt and, by default, reports "An unexpected error occurred. Please try again later." rather than exposing the technical details.

This example assumes the JSON follows the API's response type. An application can add the response validation its contract requires.

## Create a Submitter

Subclass `ApiSubmitterBase`. We are using `Person` as the model, so have elected to name this `PersonSubmitter`. It has several abstract methods that must be supplied. For now, provide stubs that throw 'Not implemented yet'.

```ts
export class PersonSubmitter extends ApiSubmitterBase {
    protected async validateBusinessModelWorker(
        submission: ISubmission,
        model: object
    ): Promise<unknown | null> {
        throw new Error('Not implemented yet.');
    }

    protected createBusinessIssueConverter(
        submission: ISubmission
    ): IExternalIssuesConverter | null {
        throw new Error('Not implemented yet.');
    }

    protected createResponseIssuesConverter(): IExternalIssuesConverter | null {
        throw new Error('Not implemented yet.');
    }
}
```

## Install the Submitter

Install the Submitter when creating the manager. Here, `PersonModelRules` and `services` are supplied by the application.

```ts
const rules = new PersonModelRules(services);
const vhm = new ValueHostsManager(rules.configure());
vhm.setSubmitter(new PersonSubmitter());
```

For this example, `PersonModelRules` configures FieldValueHosts for the Model properties, including an `Address` ValueHost with `propertyName: 'address'`.

## Write a Submission handler

The handler uses the installed Submitter through a `Submission` object. Assume the manager's values are up to date and the application provides `showSaved()` to handle a successful save.

```ts
async function submitPerson(vhm: ValueHostsManager): Promise<void> {
    const submission = vhm.startSubmission<Person>();
    try {
        if (!submission.canProceed)
            return;

        await submission.tryResolveValidatedModel();
        if (!submission.canProceed)
            return;

        try {
            const response = await savePerson(submission.model);
            const errorData = await resolveResponseForJivs(response);
            submission.applyResponse(errorData);
        }
        catch (error) {
            submission.applyError(error);
            // Application-specific diagnostics or other failure handling.
            return;
        }

        if (!submission.canProceed)
            return;

        showSaved(submission.model);
    }
    finally {
        submission.finish();
    }
}
```

`tryResolveValidatedModel()` validates the manager, creates the Model, and invokes the Submitter's business validation. If preparation can proceed, send `submission.model`: it is the Model that was prepared and validated for this attempt.

The application sends the request and extracts its validation errors. Jivs does not inspect the `Response`: `applyResponse()` passes the extracted errors to the Submitter for conversion and reporting. Check `canProceed` before the success action; an attempt can stop either during preparation or after the response. Always call `finish()`, including when the attempt starts blocked because another submission is active.

Operational failures, such as a network error or an unexpected response, are not validation issues. The handler passes them to `applyError()`, which stops the attempt and reports a general failure message instead of exposing technical details. The application remains responsible for its own diagnostics.

The Submitter still has stubs, so the handler is not ready to use until those are replaced.

## Fill in the Submitter's parts

Replace the three stubs in `PersonSubmitter` with the methods below. Business Model validation is optional, but this example checks the address using an application-provided service. The two converters translate the business check's issues and the API's response issues into [`IssueFound`](../Validators/Validation_State.md#issuefound) objects.

```ts
// The third-party address check uses a different issue format from the site's API.
type AddressVerificationIssue = { reason: string };
declare function checkAddress(address: string): Promise<AddressVerificationIssue | null>;

class PersonSubmitter extends ApiSubmitterBase {
    protected async validateBusinessModelWorker(
        submission: ISubmission,
        model: object
    ): Promise<AddressVerificationIssue | null> {
        if (!('address' in model) || typeof model.address !== 'string')
            throw new Error('Person Model is missing its address.');

        return await checkAddress(model.address);
    }

    protected createBusinessIssueConverter(
        submission: ISubmission
    ): IExternalIssuesConverter | null {
        return new AddressIssueConverter();
    }

    protected createResponseIssuesConverter(): IExternalIssuesConverter | null {
        return new ApiResponseIssueConverter();
    }
}
```

### Business Model validation

Business Model validation runs after the manager's validation and Model creation, before the API request. Use it for checks that need the completed Model and are not already covered by the ValueHosts. Here, the application-provided `checkAddress()` calls a third-party address service and returns an issue with a `reason`, or `null` when it finds no issue. This is not the site's `ApiError` format.

`createBusinessIssueConverter()` supplies a converter for the address service's format:

```ts
class AddressIssueConverter implements IExternalIssuesConverter {
    public convert(externalErrors: string | unknown[] | object): IssueFound[] {
        if (typeof externalErrors !== 'object' || externalErrors === null ||
            Array.isArray(externalErrors) ||
            !('reason' in externalErrors) || typeof externalErrors.reason !== 'string')
            throw new Error('Unexpected address check issue.');

        return [{
            valueHostName: 'Address',
            errorMessage: externalErrors.reason
        }];
    }
}
```

Jivs adds these as locally determined external issues and uses the manager's validation state to decide whether preparation can continue. If the check itself fails, throw an error rather than reporting an invalid address; Jivs handles it as an operational failure.

If there is no business validation, implement `validateBusinessModelWorker()` to return `null` and `createBusinessIssueConverter()` to return `null`. If the business check already returns an array of `IssueFound` objects, return `null` from the converter method as well.

*Note:* Preparation can run again if values change while it is in progress. Business checks should be safe to repeat.

### Response issues

The response converter receives the extracted errors, not the complete response. Unlike the address converter, this converter can be shared by Submitters for the site's other Models. The site's API identifies a field by its Model property name; the converter looks up the corresponding FieldValueHost on the current manager. An error without a field is reported at Model level.

```ts
class ApiResponseIssueConverter implements IExternalIssuesConverter {
    public convert(
        externalErrors: string | unknown[] | object,
        valueHostsManager: IValueHostsManager
    ): IssueFound[] {
        if (!Array.isArray(externalErrors))
            throw new Error('Unexpected response issues.');

        return externalErrors.map((issue: unknown) => {
            if (typeof issue !== 'object' || issue === null ||
                !('errorId' in issue) || typeof issue.errorId !== 'number' ||
                !('message' in issue) || typeof issue.message !== 'string')
                throw new Error('Unexpected response issue.');

            let valueHostName: string | undefined;
            if ('field' in issue) {
                if (typeof issue.field !== 'string' || issue.field.length === 0)
                    throw new Error('Unexpected response issue field.');
                const field = valueHostsManager.getFieldByPropertyName(issue.field);
                if (!field)
                    throw new Error(`No ValueHost for property ${issue.field}.`);
                valueHostName = field.getName();
            }

            return {
                valueHostName,
                errorMessage: issue.message
            };
        });
    }
}
```

The converter checks the `ApiError` fields it expects, but does not use `errorId` in this example. A field that cannot be matched is treated as an unexpected response rather than silently losing its association.

Jivs adds the converted response issues as externally determined issues so the validation UI can display them. Any response issues, including warnings, stop the attempt so they can be shown to the user. If conversion produces no issues, `canProceed` is unchanged. If the extracted data is already an array of `IssueFound` objects, `createResponseIssuesConverter()` can return `null`.

## Invoke the handler

With the Submitter installed and its methods implemented, invoke `submitPerson(vhm)` from the application's submit action. For example, an application-owned save action could call:

```ts
async function onSave(): Promise<void> {
    await submitPerson(vhm);
}
```

Connect that action to the form or framework used by the application. The manager should have the current values before the handler starts.

## Adjust Model preparation when needed

By default, the Submitter creates a plain object and uses `ModelWriter` to copy values from the manager. ValueHost configuration supplies property names and any value adapters. See [Readers and Writers](../Readers_and_Writers/Home.md).

Override `emptyModel()` if the Model needs a different initial structure, such as a class instance or child objects. Missing child objects and missing properties on class instances can prevent values from being written; they are not automatically created. For other needs, `resolveWriterOptions()` adjusts the default writer, while `resolveModel()` replaces Model creation and transfer. `resolveValidateOptions()` adjusts manager validation.

An application can also pass context to `startSubmission()` for the Submitter to use during an attempt. See [Submission properties](./Home.md#submission-properties).

## API References

The source comments provide detailed contracts and extension points:

- [`ApiSubmitterBase`](../../../packages/jivs-engine/src/Workflows/ApiSubmitterBase.ts)
- [`SubmitterBase`](../../../packages/jivs-engine/src/Workflows/SubmitterBase.ts)
- [`ISubmission` and `ISubmitter`](../../../packages/jivs-engine/src/Interfaces/Submitter.ts)
- [`IExternalIssuesConverter` and `IssueFound`](../../../packages/jivs-engine/src/Interfaces/Validation.ts)

---
Go to [Workflows Home](./Home.md)

Go to [API Home](../Home.md)
