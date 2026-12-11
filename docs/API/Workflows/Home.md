# Workflows

Jivs workflows help coordinate work that surrounds validation. They bring Jivs into an application's existing processes without requiring it to replace application-owned code.

## Submission

Submitting data involves more than validating fields. Jivs and the application participate in the same workflow, but each has different responsibilities:

- **Jivs** validates the values, prepares a Model, gathers and reports issues, and indicates whether the attempt can proceed. It can also report issues from a submission response.
- **The application** initiates submission, provides Model validation, sends the request, and decides what to do with the result.

The submission workflow follows these steps:

```mermaid
flowchart LR
    START["Start Submission"] --> PREPARE["Validate and prepare Model"]
    PREPARE --> REQUEST["Application sends request"]
    REQUEST --> RESPONSE["Apply response"]
    RESPONSE --> SUCCESS["Application handles success"]
```

An attempt can stop before the request or after its response, for example when validation finds issues. The application checks whether the attempt can continue before moving to the next step.

### Submitter and Submission

There are two parts involved:
- `ISubmitter` - Subclass a Submitter implementation to add application-specific steps.
    - `ApiSubmitterBase` - Subclass when using API calls. It handles validation and helps Jivs process issues in the response. See [Submitting to an API](./Submitting_to_an_API.md).
- `Submission` - Represents one submission attempt and provides its workflow methods.

One Submitter is shared by the `ValueHostsManager`, while each attempt gets its own Submission.

There are 4 tasks involved:
1. Create your `Submitter` class
    ```ts
    class PersonSubmitter extends ApiSubmitterBase
    {
        // details can be seen in "Submitting to an API"
    }
    ```
2. Register it with `ValueHostsManager` upon its creation.
    ```ts
    const rules = new PersonModelRules(services);
    const vhm = new ValueHostsManager(rules.configure());
    vhm.setSubmitter(new PersonSubmitter());
    ```
3. Code the Submission workflow, see below.
4. Invoke the workflow from one or more points in your application.
    > If there are overlapping attempts to execute, the SubmitterBase class blocks them.

### Create a Submission workflow

The following handler assumes a `Submitter` is already installed on `vhm` and its values are up to date. Application-specific code appears both in the `Submitter` and at the points called out below.

```ts
async function submitPerson(vhm: ValueHostsManager): Promise<void> {
    const submission = vhm.startSubmission<Person>();
    try {
        if (!submission.canProceed)
            return;
        // ValueHostsManager.validate + business logic validation + model creation
        await submission.tryResolveValidatedModel();   
        if (!submission.canProceed)
            return;

        try {
             // application submits to the server
            const response: PersonSaveResponse = await savePerson(submission.model); 
             // let Jivs report the server's validation errors back to the UI.
             // The application extracts them from its response; null when there are none.
            submission.applyResponse(extractErrors(response));
        }
        catch (error) {
            // let Jivs report this error back to the UI, if you like
            submission.applyError(error);
            // application specific actions here
            return;
        }

        if (!submission.canProceed) { // canProceed updated by applyResponse
            // jivs has already distributed the error messages to the current form.
            // application specific actions here
            return;
        }
        // success! Application wraps up

    }
    finally {
        submission.finish();
    }
}
```
### Submission properties

These properties provide the state and results of a submission attempt:

- `context` - Supplies application-specific information to the Submitter.
    For example, it could be an object with a _writer_ property that holds the IWriter instance used by the `ISubmitter` implementation during the submission process. A context is optional and will be undefined if not provided.

    It can be assigned directly or passed in like this:
    ```ts
    const submission = vhm.startSubmission<Person, ContextType>(context);
    ```
- `model` - The model gets created within the Submitter during the `tryResolveValidatedModel()` call. After that call, use it when submitting the data. Don't create another because only this model has been validated. 

    You control the shape and content assigned to the model in several ways:
    - `Submitter.emptyModel()` creates the initial object, which defaults to an empty object: `{}`
    - `Submitter.resolveModel()` encapsulates two steps: creating and populating the model. By default, it uses Jivs' `ModelWriter` to transfer values from `ValueHostsManager`.
    - `FieldValueHost's` configuration contains a rule for `ModelWriter` that adjusts values as they are copied into the model.
        ```ts
        builder.field('FirstName', LookupKey.String, {
            propertyName: 'firstName',
            writerRule: {
                when: 'emptystring',
                then: 'null'
            }
        });
        ```
- `canProceed` - Check after each step to determine if you can continue to the next step. If false, do not proceed. Even the call to create the `Submission` object can set it to false, due to another submission process already running.
    ```ts
    const submission = vhm.startSubmission<Person>();
    try {
        if (!submission.canProceed)
            return;
        // the rest...
    }
    finally
    {
        submission.finish();
    }    
    ```
- `error` - An `Error` object that was thrown within `tryResolveValidatedModel()` or passed into `applyError()`, effectively stopping the process.

### Submission methods

Use these methods to run and finish the submission workflow:

- `tryResolveValidatedModel(): Promise<void>` - Asynchronous process to validate and create the model.

    Upon completion, check `submission.canProceed`. If true, use `submission.model` for later steps.
- `applyResponse(errorData: unknown | null): void` - Call after your API call has finished, with the validation errors you extracted from the response, or `null` when there are none. The errors must match the converter your `Submitter` supplies.
- `applyError(error: unknown): void` - Call this from a catch block when Jivs should report the failure. It substitutes the text of the error. See [Global Customization](#global-customization).
- `finish(): void` - Always invoke at the end to let the `ValueHostsManager` know. Prior to this point, `ValueHostsManager.startSubmission()` will block further attempts by setting `submission.canProceed` to false.

### Global Customization

The `JivsServices.settings.submissionWorkflow` properties control preparation retries and the message shown for operational failures:

- `maxPreparationRetries` - If validation becomes obsolete or values change during preparation, Jivs can retry with the latest values. This sets the number of retries after the initial attempt; it defaults to five. It does not retry the application request.
- `failureErrorCode` - The error code used to look up a localized failure message through `ErrorMessagesService`. It defaults to `OperationalFailure`.
- `failureErrorMessage` - The message used when an Error was thrown to avoid showing internal and techincal details to the user. It can be supplied by the [`ErrorMessagesService`](../JivsServices/ErrorMessagesService.md) based on the `failureErrorCode`. It defaults to `An unexpected error occurred. Please try again later.`

---
Go to [API Home](../Home.md)
