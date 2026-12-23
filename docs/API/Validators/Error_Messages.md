# Error Messages
Error messages may seem pretty basic. What's so hard about writing one?

`'This field requires a value'`

`'Invalid input'`

However, there are a lot more aspects to them, and that's because we want to make it easy for the user to consume them! _Guideline: make the message clear enough for the user to quickly take the correct action._

Jivs has a lot of depth in its error message support.

- Validators have two error messages. Its `errorMessage` property, designed for proximity to the UI widget, is succinct, focusing on the issue without field context.  

  `Requires a value.`

  Its `summaryMessage` property, intended for a Validation Summary widget displayed elsewhere on the screen, includes the field name for clarity. 
  
  `First name requires a value.`
  
- Error messages can contain tokens. Let's look at this one which represents a range validation rule evaluating a date input:

    `The {Label} must be between {Minimum:AbbrevDate} and {Maximum:AbbrevDate}. You entered {Value:AbbrevDate}.`

  - Tokens can show the configuration of the validation rule. Here is gets the field's name in {Label} and being a Range validation rule, its minimum and maximum.
  - The `{Value}` token uses the native value when it is defined. Otherwise, it uses a nonempty text value, or a localized placeholder when text is also missing or empty. The placeholder defaults to `[NO VALUE]` and can be registered with `ErrorMessagesService` using the key `NoValueForToken`.
  - Values may not already be strings. A formatter is used to convert a native value (like a Date object) into a localized string. If written as {Minimum}, it would use a default formatter (short date pattern). But here the user wants the abbreviated date pattern, so the token allows for {tokenName:formatter}.

  The message as its displayed to the user:
  
    `The Event Date must be between Jan 1, 2025 and Mar 30, 2025. You entered Jun 6, 2025.`
  
- You can setup default error message templates also with the [ErrorMessagesService](#using-the-errormessagesservice).
- Error messages are localizable with the [ErrorMessagesService](#using-the-errormessagesservice).

## Using the ErrorMessagesService
The `ErrorMessagesService` is so useful that you may put all of your error messages in it, until the default you supply fails to meet our guideline: _make the message clear enough for the user to quickly take the correct action_. See [ErrorMessagesService](../JivsServices/ErrorMessagesService.md).

It provides:
- a reusable library of default strings, avoiding the need to configure the same messages on every `Validator`.
- localized versions of those strings
- localized versions of label names and data type names used in {Label}, {SecondLabel}, and {DataType} tokens found in error messages.

Configure your error messages within your in the `createErrorMessagesService()` function of your `create_JivsServices.ts` file.

```ts
let tls = vhm.services.errorMessagesService;    
// defaults for RequireTextConditions
tls.registerErrorMessage(ConditionType.RequireText, null, {
    '*': 'This field requires a value.'
});
tls.registerSummaryMessage(ConditionType.RequireText, null, {
    '*': '{Label} requires a value.'
});    
```
See [ErrorMessagesService](../JivsServices/ErrorMessagesService.md) for much more.


## API References
- [ErrorMessagesService class](http://jivs.peterblum.com/TypeDoc/classes/jivs-engine_Services_ConcreteClasses_ErrorMessagesService.ErrorMessagesService.html)

---
Go to [Validators Home](./Home.md)

Go to [API Home](../Home.md)