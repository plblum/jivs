# ApiSubmitterBase: Submitting with an API

`ApiSubmitterBase` helps an application prepare a validated Model and report validation issues returned by an API. It is one part of the [Submission workflow](./Home.md#submission): Jivs handles preparation and issue reporting, while the application sends the request and decides what to do with the response.

API submission workflows generally look the same regardless of the tooling. Jivs provides the validation-related parts; the application sends the request and handles success:
- Validate the inputs
- Create a model
- Validate the model if there are additional business rules
- Call the API
- Work with the response
    - When the API returns validation errors, report them in the UI
    - When the API fails or returns operational errors, report "An unexpected error occurred" in the UI
    - Otherwise, update the UI for success

There are several steps, but each has a focused job. Most of the workflow is already provided by Jivs; the application fills in what Jivs cannot know about the Model, the API, and their validation issues.

## The big picture

To use this workflow:

1. [**Ensure your API is ready**](#the-person-api-example)
2. [**Create a Submitter**](#create-a-submitter) by subclassing `ApiSubmitterBase` for the Model and API. _Its abstract methods will start with stubs to be filled in later._
3. [**Install the Submitter**](#install-the-submitter) on the `ValueHostsManager` when creating the manager. One Submitter is used by that manager.
4. [**Write a Submission handler**](#write-a-submission-handler) that is built around a `Submission` object. It starts an attempt, prepares the Model, sends it to the API, and applies the response.
5. [**Fill in the Submitter's parts**](#fill-in-the-submitters-parts): optional business Model validation, [response preparation](#resolveresponse), and converters for their issues when needed.
6. [**Invoke the handler**](#invoke-the-handler) from the application's submit action.

Each attempt has its own `Submission`, but uses the Submitter installed on the manager. Calling methods on the `Submission` brings the Submitter into the workflow; the handler does not call its protected methods directly.

## The Person API example

Before getting into the Jivs workflow, let's establish the application code it will use. The example submits this `Person` Model:

```ts
type Person = {
    firstName: string;
    lastName: string;
    address1?: string;
    address2?: string;
    city: string;
    state: string;
    email?: string;
};
```

We'll also apply additional business logic validation. A fake third-party address verification API checks whether the address exists. It has its own response format, separate from the site's `ApiResponse`.

### Our example API's architecture

Our example API accepts a model as JSON and returns HTTP 200 with a JSON body when it processes the request, whether the save succeeds or validation fails. Any other status is considered an operational error, not a validation error. Here are this API's response types:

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

The application sends the Model using [fetch](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch):

```ts
async function savePerson(person: Person): Promise<Response> {
    return fetch('/api/people', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(person)
    });
}
```

## Create a Submitter

Subclass `ApiSubmitterBase`. We are using `Person` as the Model, so we'll name this `PersonSubmitter`. It has several abstract methods that must be supplied. For now, provide stubs that throw 'Not implemented yet'.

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

    protected async resolveResponse(
        submission: ISubmission,
        response: unknown
    ): Promise<unknown | null> {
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

For this example, `PersonModelRules` configures FieldValueHosts for the Model properties.

## Write a Submission handler

The handler uses the installed Submitter through a `Submission` object. Assume the `ValueHostsManager` values are up to date. The application provides the `savePerson()` function shown above.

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
            await submission.applyResponse(response);
        }
        catch (error) {
            submission.applyError(error);
            // Application-specific diagnostics or other failure handling.
            return;
        }
/* Jivs has finished. App provides its own handling of the response
        if (submission.canProceed)
            saveSuccessful();    // determined by the app
        else
            saveFailed();   // determined by the app
*/
    }
    finally {
        submission.finish();
    }
}
```

`tryResolveValidatedModel()` prepares the Model and stops the attempt when it cannot proceed. After the request, `applyResponse()` calls the Submitter's `resolveResponse()` and, when needed, its response converter. The `finally` block finishes every attempt, including one stopped by validation or an overlapping submission.

## Fill in the Submitter's parts

Replace the four stubs in `PersonSubmitter` with the methods below.
- [`validateBusinessModelWorker()`](#validatebusinessmodelworker) - Validate any business logic against the Model. If there is none, return `Promise.resolve(null)`.
- [`createBusinessIssueConverter()`](#createbusinessissueconverter) - Return a converter for business logic validation errors, or `null` when one is not needed.
- [`resolveResponse()`](#resolveresponse) - Evaluate the response to determine whether it succeeded, failed with validation errors, or failed with an operational error.
- [`createResponseIssuesConverter()`](#createresponseissuesconverter) - Return a converter for response validation errors, or `null` when they are already `IssueFound` objects.

### validateBusinessModelWorker

Business Model validation is optional, but this example checks the address using an application-provided service. Before we look at our example, this is how you implement `validateBusinessModelWorker()` without any validation:
```ts
protected validateBusinessModelWorker(submission: ISubmission, model: object): Promise<unknown | null> {
    return Promise.resolve(null);
}
```
Since our example uses a fake third-party API, let's establish its requirements:
- Pass JSON with an object in the shape `{ address1?: string, address2?: string, city: string, region: string, country: string }`
- It returns HTTP 200 with a response of `{ success: boolean }`

```ts
protected async validateBusinessModelWorker(submission: ISubmission, model: object): Promise<unknown | null> {
    const person = model as Person;
    const address = {
        address1: person.address1 ?? '',
        address2: person.address2,
        city: person.city ?? '',
        region: person.state ?? '',
        country: 'United States'
    }
    const response = await fetch('https://universaladdress.io/api/address', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(address)
    }); // it may throw an error - to be caught in submission workflow
    if (response.status !== 200)
        throw new Error(`https://universaladdress.com/api/address failure: ${response.status}`);
    const result = await response.json();
    if (result.success === false)
    {
        // we'll create an IssueFound object here.
        return Promise.resolve([{
            errorCode: 'InvalidAddress',
            errorMessage: 'Invalid address supplied'
        }]);
    }
    return Promise.resolve(null);
}
```

### createBusinessIssueConverter
Business logic validation can provide errors in a different shape than Jivs' [`IssueFound`](../Validators/Validation_State.md#issuefound) object. In that case, create a subclass of `ExternalIssuesConverterBase` to convert your native error data into `IssueFound` objects.

In this case, `validateBusinessModelWorker()` creates `IssueFound` objects directly, so our function returns `null`:
```ts
protected createBusinessIssueConverter(): IExternalIssuesConverter | null
{
    return null;
}
```
If you need a converter, see [`createResponseIssuesConverter()`](#createresponseissuesconverter) for guidance.

### resolveResponse
`resolveResponse()` evaluates the response object for one of these results:
- No errors: return `null`.
- Validation errors: return the error data in its native format for the response converter.
- An operational failure or unexpected response: throw an `Error`. The handler catches it and calls `submission.applyError()`.

For our example API, this implementation can be shared across Models. It throws when the HTTP status is not 200, returns `null` for success, and otherwise returns validation errors.
```ts
protected async resolveResponse(submission: ISubmission, response: unknown): Promise<unknown | null> {
    const apiResponse = response as Response;
    if (apiResponse.status !== 200)
        throw new Error(`Unexpected HTTP status ${apiResponse.status}`);

    const body: ApiResponse<unknown> = await apiResponse.json();
    if (body.success)
        return null;
    if (body.errors?.length)
        return body.errors; // the ResponseIssuesConverter will support this data
    throw new Error('Validation failure has no errors.');
}
```
### createResponseIssuesConverter
This method supplies a converter that takes native error data and outputs [`IssueFound`](../Validators/Validation_State.md#issuefound) objects. In this case, our native error format is within `ApiResponse.errors`.

A converter inherits from `ExternalIssuesConverterBase`.
```ts
class ApiResponseIssueConverter extends ExternalIssuesConverterBase {
    protected toIssuesFound(externalErrors: string | unknown | object,
        valueHostsManager: IValueHostsManager): Array<IssueFound>
    {
        if (!Array.isArray(externalErrors))
            throw new Error('Unexpected response issues.');
        const errors = externalErrors as Array<ApiError>;
        const issues: Array<IssueFound> = [];
        for (let error of errors)
        {
            let valueHostName: string | undefined = undefined;
            if (error.field != null)
            {
                const field = valueHostsManager.getFieldByPropertyName(error.field) ??
                    valueHostsManager.getValueHost(error.field);
                if (field)
                    valueHostName = field.getName();
            }
            issues.push({
                errorCode: error.errorId.toString(),
                errorMessage: error.message ?? 'Unknown',
                valueHostName: valueHostName
            });
        }
        return issues;
    }
}
```

The converter looks up each field by Model property name, then by ValueHost name. If neither matches, or the API error has no field, the issue is reported at Model level.

Then return it from `createResponseIssuesConverter()`:
```ts
protected createResponseIssuesConverter(): IExternalIssuesConverter | null {
    return new ApiResponseIssueConverter();
}
```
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

Use `writerRule` on a FieldValueHost to adapt its value when writing to the Model. For example, this rule writes an empty string as `null`:
```ts
builder.field('FirstName', LookupKey.String, {
    propertyName: 'firstName',
    writerRule: {
        when: 'emptystring',
        then: 'null'
    }
});
```
Override `emptyModel()` if the Model needs a different initial structure, such as a class instance or child objects. Missing child objects and missing properties on class instances can prevent values from being written; they are not automatically created.

For other needs, `resolveWriterOptions()` adjusts the default writer, while `resolveModel()` replaces Model creation and transfer. `resolveValidateOptions()` adjusts manager validation.


## API References

The source comments provide detailed contracts and extension points:

- [`ApiSubmitterBase`](../../../packages/jivs-engine/src/Workflows/ApiSubmitterBase.ts)
- [`SubmitterBase`](../../../packages/jivs-engine/src/Workflows/SubmitterBase.ts)
- [`ISubmission` and `ISubmitter`](../../../packages/jivs-engine/src/Interfaces/Submitter.ts)
- [`IExternalIssuesConverter` and `IssueFound`](../../../packages/jivs-engine/src/Interfaces/Validation.ts)
- [`ExternalIssuesConverterBase`](../../../packages/jivs-engine/src/Validation/ExternalIssuesConverterBase.ts)
- [`ValueHostsManager`](../../../packages/jivs-engine/src/Validation/ValueHostsManager.ts)
- [`ModelWriter`](../../../packages/jivs-engine/src/ReaderWriter/Writer_classes.ts)

---
Go to [Workflows Home](./Home.md)

Go to [API Home](../Home.md)
