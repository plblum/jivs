# Error Codes
Each `Validator` has an error code that is used to align it with the [ErrorMessagesService](../JivsServices/ErrorMessagesService.md) and other features. Its value can be set in the `Validator's` `errorCode` configuration property, but is usually omitted due to it taking on a default.
```ts
builder.field('FirstName', LookupKey.String, { label: 'First name'} )
   .requiredText()  // errorCode defaults to ConditionType.RequireText
   .notEqualTo('LastName', {
        errorCode: 'SameNameWarning',
   });
```
The error code is used like this:
- To lookup the error message with the [`ErrorMessagesService`](../JivsServices/ErrorMessagesService.md).
- It is included in the `IssueFound object` that is passed to the UI along with the error message to allow your UI to recognize it.
- When business logic provides errors, its error codes can align with Jivs validators. See [Reporting Business Validation Issues and Operational Failures](./External_Issues_Found.md#describing-an-issue).

Assign the `errorCode` property in these cases:
- When using any of these conditions if you need to align it with error message lookup:
    - `WhenCondition`
    - `NotCondition`
    - `AllMatchCondition`
    - `AnyMatchCondition`
    - `CountMatchesCondition`
- The same condition type is used more than once.
- To clarify the purpose of the error.
- To conform with a business logic error code.
- To provide multiple localized error messages for the same condition type.

## API References
- [Validator class](http://jivs.peterblum.com/TypeDoc/classes/jivs-engine_Validation_ConcreteClasses.Validator.html)
- [ValidatorConfig type](http://jivs.peterblum.com/TypeDoc/interfaces/jivs-engine_Validation_Types.ValidatorConfig.html)
- [IssueFound type](http://jivs.peterblum.com/TypeDoc/interfaces/jivs-engine_Validation_Types.IssueFound.html)
- [ErrorMessagesService class](http://jivs.peterblum.com/TypeDoc/classes/jivs-engine_Services_ConcreteClasses_ErrorMessagesService.ErrorMessagesService.html)

---
Go to [Validators Home](./Home.md)

Go to [API Home](../Home.md)