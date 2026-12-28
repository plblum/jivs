# Validation State and Issues Found
**Validation State** describes the _results of a validation action_. Use it to know how to adjust your user interface and make decisions like whether the user can submit the page.

Your user interface will receive a `ValidationState object` through its `onValidationStateChanged` callback. You will use its data to determine if there are any validation issues, and to show its issues. Those issues are within `IssueFound objects`. See [Setup onValidationStateChanged](./Handling_ValidationState_Changes.md#setup-onvalidationstatechanged).

It will receive a `ValueHostValidationState object` through its `onValueHostValidationStateChanged` callback. Its data is specific to a single `FieldValueHost`, and identifies if there are validation issues. Use those issues, found in `IssueFound objects`, to display error messages. See [Setup onValueHostValidationState](./Handling_ValidationState_Changes.md#setup-onvaluehostvalidationstatechanged).

## ValidationState
The `ValidationState object` is associated with `ValueHostsManager.validate()`, covering the validation results across the form. You will receive it within the `onValidationStateChanged` callback and as the Promise result of `validate()`.
It is also available from `ValueHostsManager.currentValidationState(options)`.

```ts
interface ValidationState {
    isValid: boolean;
    doNotSave: boolean;
    issuesFound: null | IssueFound[];
    asyncProcessing: boolean;
    group?: string;
    rankedIssueType?: IssueType;
    runOutcome?: ValidationRunOutcome;
}
```
- `isValid` - When true, there is nothing known to block validation. However, there are other factors
    to consider: there may be warning issues found or an async validator is still running. 
    So check `doNotSave` to confirm its safe to submit.
    When false, there is at least one validation error.
- `doNotSave` - When true, do not allow submission or saving, as the data is not in a state to be saved.
    It is true when there are:
    - validators yet to be validated
    - validators marked Invalid
    - validators still running asynchronously
- `issuesFound` - All [`IssueFound objects`](#issuefound), each supplying an error message, source `FieldValueHost` name, and other supporting data. See it below. They come from several sources:
    - Validators that ran validation and identified an `IssueFound`, which includes when `severity=Warning`.
    - Added through the `ValueHostsManager.addExternalIssuesFound()` function.
- `asyncProcessing` - When true, an asynchronous validation process is still running.
- `group` - The validation group name that was passed into the `validate()` call. When undefined, none was used.
- `rankedIssueType` - The highest-ranked issue type in `issuesFound`: `IllegalInput` ranks above
    `Failure`, followed by `Validation`. When there are no issues, this property is undefined.
- `runOutcome` - The outcome of a `ValueHostsManager.validate()` run: `Completed`, `Failed`,
    `Obsolete`, or `FailedAndObsolete`. Because `validate()` is asynchronous, another call can begin before it finishes. That makes the earlier run obsolete. The user can also make a run obsolete by editing a value involved in that validation.

    `doNotSave` is true if the run failed or became obsolete. Check runOutcome when you need to distinguish those outcomes.

```ts
let vhm = new ValueHostsManager(rules.configure()); // assume fully setup with validators
vhm.onValidationStateChanged = formValidated;
...
let valState = await vhm.validate();
if (!valState.doNotSave)
    // save your data

function formValidated(valueHostsManager: IValueHostsManager, valState: ValidationState)
{
    if (valState.issuesFound?.length > 0)
    {
        // create error message content
        let errors: string = '';
        for (let i = 0, valState.issuesFound.length - 1, i++)
        {
            let issueFound = valState.issuesFound[i];
            errors += '<br >' + issueFound.errorMessage;
        }
        // show that content
    }
    else
    {
        // remove error message content
    }
}
```
## ValueHostValidationState
The `ValueHostValidationState object` is generated when each `FieldValueHost.validate()` function runs. It is passed through the `ValueHostsManager.onValueHostValidationStateChanged` callback to your UI.
```ts
interface ValueHostValidationState extends ValidationStateCommon
{
    corrected: boolean;    
    status: ValidationStatus;
}
```
- `isValid`, `doNotSave`, `issuesFound`, `asyncProcessing`, and `group` are shown above.
- `corrected` - Set to true when the user has fixed all invalid validators on this `FieldValueHost`.
- `status` - Reports the current `ValidationStatus`.
    - `NotAttempted` - Indicates that `validate()` has yet to be attempted
    - `NeedsValidation` - Indicates that either native value or text value was changed
        but has yet to be validated.
    - `Undetermined` - Validation was attempted, but the Condition's `evaluate()` function returned `Undetermined`.
    - `Valid` - Validation completed and the Condition's `evaluate()` function returned `Match`.
    - `Invalid` - Validation completed and the Condition's `evaluate()` function returned `NoMatch`.
    - `Disabled` - `ValueHost` is disabled, thus so is validation.

## IssueFound
An `IssueFound object` can be reported by a Validator or supplied by the application as an
[external issue](./External_Issues_Found.md). Most reports are for invalid data.
Those with `severity=Warning` are considered valid.
`IssueFound objects` are the source of error messages.

```ts
interface IssueFound {
    errorMessage: string;
    summaryMessage?: string;
    severity?: ValidationSeverity;
    errorCode?: string;
    valueHostName?: string;
    doNotSave?: boolean;
    type?: IssueType
}
```
- `errorMessage` - The error message, with all tokens and localization already applied. See [Error Messages](../Validators/Error_Messages.md) for extensive details on setting these up.
    > When building an HTML-based UI, always follow these prerequisites: [Jivs Presentation Prerequisites](../../Learning_Jivs/Presentation/Jivs_Presentation_Prerequisites.md).
- `summaryMessage` - A companion error message that is ideal for the Validation Summary widget. 
  If null or undefined, use `errorMessage` as no `summaryMessage` was supplied.
- `severity` - Determines how a `Validator` behaves if there was an issue:
    - `Error` (or null/undefined) - Normal error
    - `Severe` - When there are multiple validators, normally they all get a chance to validate. With `Severe`,
      validation stops, leaving the remaining validators set to `ValidationStatus.Undetermined`.
    - `Warning` - The issue isn't enough to block saving. Its informative. For example,
      "Person is under age 18. Please confirm with Parent."
- `errorCode` - Identifies the issue type so the consumer can align it with a specific validator or business rule.
    It is essential when using the `ErrorMessagesService`.
    Its value is initially the Condition's ConditionType. You can override it using the Validator's `errorCode` configuration property
    If supplied through `ValueHostsManager.addExternalIssueFound()`, it can be null/undefined and the system will generate one. In doing so, the developer opts out of validator alignment. See [Using the errorCode](../Validators/ErrorCodes.md) for more.
- `type` - Most issues are validation based. However, you can add them due to operational failures
and any types of exceptions thrown. The `IssueType` enum has these values:
    - `Validation` - The typical validation error. You can leave it undefined when its a validation error if you like.
    - `Failure` - For operational failures and exceptions. For example, network and server errors.
    - `IllegalInput` - For values rejected as outside its native-value contract or otherwise identified as illegal by the application. The application decides how to respond. Example usage: HTTP response with status code 400 for bad request.

    Some use-cases for `IssueType.Failure`:
    - To show an operational failure to the user through the UI.
    - If you don't use the Validation Summary normally, install it and filter
    by `type === IssueType.Failure` to appear only when there are operational failures allowing for a consistent way to communicate issues with the user through Issue Found objects.
    - Use the `ValidateOption.retainFailureIssues` option to persist failure issues even when clearing other external issues.

    When reporting operational failures, its unwise to show detailed technical information to the user,
    as its details may confuse or overwhelm the user, and expose sensitive information.
    Instead, provide one or more user-friendly messages that express there is a problem 
    like 'An unexpected error occurred. Please try again later.'
---

## API Reference
- [ValidationState type](http://jivs.peterblum.com/TypeDoc/interfaces/jivs-engine_Validation_Types.ValidationState.html)
- [ValueHostValidationState type](http://jivs.peterblum.com/TypeDoc/interfaces/jivs-engine_ValueHosts_Types_ValidatableValueHostBase.ValueHostValidationState.html)
- [IssueFound type](http://jivs.peterblum.com/TypeDoc/interfaces/jivs-engine_Validation_Types.IssueFound.html)
- [FieldValueHost class](http://jivs.peterblum.com/TypeDoc/classes/jivs-engine_ValueHosts_ConcreteClasses_FieldValueHost.FieldValueHost.html)
- [ValueHostsManager class](http://jivs.peterblum.com/TypeDoc/classes/jivs-engine_ValueHostsManager_ConcreteClasses.ValueHostsManager.html)

Go to [Validators Home](./Home.md)

Go to [API Home](../Home.md)