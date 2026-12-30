# Injecting errors on demand
When you handle parsing outside of Jivs, your parser may report an error. You need to supply the original
text and that error message to Jivs. Upon receipt of an error like this, Jivs knows to create a validator for it.

The `FieldValueHost` functions `setValue()`, `setValues()`, `setTextValue()`, and `setValueToUndefined()` can take in your error message like this:

```ts
vhm.getFieldValueHost('field1').setValues(
    undefined, // indicates the native value was unresolved
    text, // value prior to parsing
    { injectedError: { errorMessage: 'message'}});  // error resulting from the parser
```
You can also supply it separately:
```ts
vhm.getFieldValueHost('field1').setInjectedError({ errorMessage: 'message'});
```
Its state remains until the next call to `setValue()` and its peers, `clearValidation()`, and ondemand with this:
```ts
vhm.getFieldValueHost('field1').clearInjectedError();
```
## InjectedError type
The `InjectedError` object is designed to support localization:
```ts
interface InjectedError
{
    errorMessage: string | null; // the only value that is required. Use null to defer to the Message Library
    errorMessagel10n?: string;  // a localization key
    summaryMessage?: string;  
    summaryMessagel10n?: string;
    errorCode?: string;     // helps setup discrete localized error messages by using different error codes
}    
```
### Example
```ts
let firstNameFld = document.getElementById('FirstName');
firstNameFld.attachEventListener('onchange', (evt)=> {
    let textValue = evt.target.value;
    let { nativeValue, parserError } = runYourParser(textValue);  
    let injectedError: InjectedError | undefined = undefined;
    if (parserError)
    {
        injectedError = { 
            // always supply an errorCode to allow proper localization and handling
            errorCode: 'MyParserErrorCode',
            // The "~~" prefix allows localization by error code to be attempted before
            // falling back to the provided errorMessage if localization by error code fails.
            errorMessage: '~~' + parserError            
        };
        nativeValue = undefined;    // indicates native value is not available
    }
    vhm.vh.field('FirstName').setValues(nativeValue, textValue, { 
        injectedError: injectedError
    });
});	
```
## Localizing your injected error
Setup all localization in the `createJivsService()` function, with code associated
with `ErrorMessagesService`. See [ErrorMessagesService](../JivsServices/ErrorMessagesService.md) for more.

`InjectedError` objects are used to create a `Validator` object, meaning its properties will be used as described in [ErrorMessages](Error_Messages.md).
> The `InjectedError.errorMessage` property requires a value. If you want the error message to come from [Message Library](../JivsServices/ErrorMessagesService.md#using-the-message-library), assign `errorMessage` to null.

Here is an example to setup the messages when you don't supply the error code.
```ts
let tls = vhm.services.errorMessagesService;    
tls.registerErrorMessage(InjectedErrorValidatorErrorCode, null, {
        '*': 'Invalid value.',
        'fr-FR': 'Valeur invalide.' 
    });
tls.registerSummaryMessage(InjectedErrorValidatorErrorCode, null, {
    '*': '{Label} has this invalid value.',
    'fr-FR': '{Label} contient une valeur invalide.'
});    
```
Now using your own supplied error code (InjectedError.errorCode = 'MyParserErrorCode'):
```ts
let tls = vhm.services.errorMessagesService;    
tls.registerErrorMessage('MyParserErrorCode', null, {
        '*': 'Invalid value.',
        'fr-FR': 'Valeur invalide.' 
    });
tls.registerSummaryMessage('MyParserErrorCode', null, {
    '*': '{Label} has this invalid value.',
    'fr-FR': '{Label} contient une valeur invalide.'
});    
```

## API Reference
- [InjectedError type](http://jivs.peterblum.com/TypeDoc/interfaces/jivs-engine_ValueHosts_Types_ValidatorsValueHostBase.InjectedError.html)
- [ErrorMessagesService class](http://jivs.peterblum.com/TypeDoc/classes/jivs-engine_Services_ConcreteClasses_ErrorMessagesService.ErrorMessagesService.html)
---
Go to [Validators Home](./Home.md)

Go to [API Home](../Home.md)