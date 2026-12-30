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

  - Tokens can show the configuration of the validation rule. Here it gets the field's name in {Label} and being a Range validation rule, its minimum and maximum.
  - The `{Value}` token uses the native value when it is defined. 
  
    If the value is undefined, it has two fallbacks. First, it tries the `FieldValueHost's` text value. If that is an empty string or undefined, it looks to the `ErrorMessagesService` using the localization key `NoValueForToken`. That defaults to `[NO VALUE]`.
  - Values may not already be strings. A formatter is used to convert a native value (like a Date object) into a localized string. If written as {Minimum}, it would use a default formatter (short date pattern). But here the user wants the abbreviated date pattern, so the token allows for {tokenName:formatter}.

  The message as its displayed to the user:
  
    `The Event Date must be between Jan 1, 2025 and Mar 30, 2025. You entered Jun 6, 2025.`
  
- You can setup default error message templates also with the [ErrorMessagesService](#using-the-errormessagesservice).
- Error messages are localizable with the [ErrorMessagesService](#using-the-errormessagesservice).

## How to declare error messages
A validator's error message can be established in several ways:
1. Supplied directly when configuring the field.
    ```ts
    builder.field('FirstName', LookupKey.String).requireText('Fill in the field.');
    // or 
    builder.field('FirstName', LookupKey.String).requireText({
        errorMessage: 'Fill in the field.'
    });
    ```
    _For the summary message:_
    ```ts
    builder.field('FirstName', LookupKey.String).requireText(
        'Fill in the field.', 'Fill in the {Label} field.');
    // or 
    builder.field('FirstName', LookupKey.String).requireText({
        errorMessage: 'Fill in the field.',
        summaryMessage: 'Fill in the {Label} field.'
    });        
    ```
2. Supplied as a localization key that uses the `ErrorMessagesService` to localize.
    ```ts
    builder.field('FirstName', LookupKey.String).requireText({
        errorMessagel10n: 'Message.FirstName'
    });
    // register with the ErrorMessageService
    services.errorMessagesService.register('Message.FirstName', {
        '*': 'Fill in the field.',
        'fr-FR': 'Veuillez renseigner le champ.'
    });
    ```
    _For the summary message:_
    ```ts
    builder.field('FirstName', LookupKey.String).requireText({
        summaryMessagel10n: 'SummaryMessage.FirstName'
    });
    // register with the ErrorMessageService
    services.errorMessagesService.register('SummaryMessage.FirstName', {
        '*': 'Fill in the {Label} field.',
        'fr-FR': 'Veuillez renseigner le champ {Label}.'
    });
    ```
3. Supplied by the [Message Library of the ErrorMessagesService](../JivsServices/ErrorMessagesService.md#using-the-message-library), determined by the validator's error code and data type. See [Using the ErrorMessagesService](#using-the-errormessagesservice). Don't setup any message related properties when configuring the field. That will defer to the `ErrorMessagesService`.
    ```ts
    builder.field('Quantity', LookupKey.Number).greaterThan(0);
    // register with the ErrorMessageService
    service.registerErrorMessage(ConditionType.GreaterThan, null, {
        '*': 'Must be {DataType} greater than {CompareTo}.',
        'fr-FR': 'La valeur doit être {DataType} et supérieure à {CompareTo}.'
    });  
    service.registerErrorMessage(ConditionType.GreaterThan, LookupKey.Number, {
        '*': 'Must be a number greater than {CompareTo}.',
        'fr-FR': 'La valeur doit être un nombre supérieur à {CompareTo}.',
    });    
    ```
    _For the summary message:_
    ```ts
    // register with the ErrorMessageService
    service.registerSummaryMessage(ConditionType.GreaterThan, null, {
        '*': '{Label} must be {DataType} greater than {CompareTo}.',
        'fr-FR': 'La valeur de {Label} doit être {DataType} et supérieure à {CompareTo}.'
    });  
    service.registerSummaryMessage(ConditionType.GreaterThan, LookupKey.Number, {
        '*': '{Label} must be a number greater than {CompareTo}.',
        'fr-FR': 'La valeur de {Label} doit être un nombre supérieur à {CompareTo}.',
    });    
    ```
## How Validators resolve error messages
Now that we know there are several sources for error messages, let's clarify how it selects amongst them.

> NOTE: Where the data type is involved in the process, the `LookupKeyFallbackService` is used to try fallback data types.

> NOTE: The resolution process can be overridden to fallback to explicitly supplied error messages by prefixing the error message with `~~`, such as `~~{Label} has an invalid value.`.

_For the error message:_
1. If the validator's `errorMessagel10n` property is assigned, lookup the value supplied by `ErrorMessagesService.register()`. If not found, continue.
2. If the validator's `errorMessage` property is assigned and _is not_ prefixed with `~~`, it is used.
3. Retrieve an entry from the [Message Library of the ErrorMessagesService](../JivsServices/ErrorMessagesService.md#using-the-message-library), using both the error code and data type to match. If not found continue.
4. Retrieve an entry from the Message Library, using the error code alone to match. If not found continue.
5. If the validator's `errorMessage` property is prefixed with `~~`, it is used after removing the prefix.
6. Expect to see `***ERROR MESSAGE MISSING***`.

_For the summary message:_
1. If the validator's `summaryMessagel10n` property is assigned, lookup the value supplied by `ErrorMessagesService.register()`. If not found, continue.
2. If the validator's `summaryMessage` property is assigned and _is not_ prefixed with `~~`, it is used.
3. Retrieve an entry from the [Message Library of the ErrorMessagesService](../JivsServices/ErrorMessagesService.md#using-the-message-library), using both the error code and data type to match. If not found continue.
4. Retrieve an entry from the Message Library, using the error code alone to match. If not found continue.
5. If the validator's `summaryMessage` property is prefixed with `~~`, it is used after removing the prefix.
6. Fallback to using the error message based on the rules above.

## Using the ErrorMessagesService
The `ErrorMessagesService` is so useful that you may put all of your error messages in its [Message Library](../JivsServices/ErrorMessagesService.md#using-the-message-library), until the default you supply fails to meet our guideline: _make the message clear enough for the user to quickly take the correct action_.

It provides:
- a reusable library of default strings, avoiding the need to configure the same messages on every `Validator`.
- localized versions of those strings
- localized versions of label names and data type names used in {Label}, {SecondLabel}, and {DataType} tokens found in error messages.

Configure your error messages in the `createErrorMessagesService()` function of your `create_JivsServices.ts` file.

```ts
let tls = services.errorMessagesService;    // services = jivsServices object
// defaults for RequireTextConditions
tls.registerErrorMessage(ConditionType.RequireText, null, {
    '*': 'This field requires a value.'
});
tls.registerSummaryMessage(ConditionType.RequireText, null, {
    '*': '{Label} requires a value.'
});

// for {DataType} token
tls.registerDataTypeLabel(LookupKey.String, {
    '*': 'text',
    'es': 'texto'
});
tls.registerDataTypeLabel(LookupKey.Date, {
    '*': 'a date',
    'es': 'una fecha'
});
// for {Label} token, supply a localization key on the field configuration's labell10n property.
// Register that localization key with the ErrorMessagesService
tls.register('Label.FirstName', {
    '*': 'First Name',
    'es': 'Nombre de pila'
});
```
See [ErrorMessagesService](../JivsServices/ErrorMessagesService.md) for much more.


## API References
- [ErrorMessagesService class](http://jivs.peterblum.com/TypeDoc/classes/jivs-engine_Services_ConcreteClasses_ErrorMessagesService.ErrorMessagesService.html)

---
Go to [Validators Home](./Home.md)

Go to [API Home](../Home.md)