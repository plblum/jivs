# ErrorMessagesService

`ErrorMessagesService` supports the `errorMessage` and `summaryMessage` properties of `Validators` in two ways:

- Its **Message Library** provides reusable default messages, avoiding the need to configure the same messages on every `Validator`.
- It provides localized versions of those strings and of text used to replace tokens within them, including `{DataType}` and `{Label}`.

For example, the Message Library allows this:

```ts
builder.field('FirstName', LookupKey.String)
    .requireText();
```

Instead of:

```ts
builder.field('FirstName', LookupKey.String)
    .requireText('This value is required.', '{Label} is required.');
```

The service can also localize text supplied by other parts of Jivs:

- `ValueHostConfig.label`, used by `{Label}` and `{SecondLabel}` tokens
- `ValueHostConfig.dataType`, used to select the text for the `{DataType}` token
- `DataTypeParsers` when they report invalid input

## Working with Validator error message and summary message
A Validator can supply an error or summary message directly, request one using a localization key, or use the `ErrorMessagesService` library. 

- [Supply `errorMessage` and `summaryMessage` directly](#using-the-configuration-properties) for Validator-specific messages..
- Leave them undefined to use the [`ErrorMessagesService` library feature](#using-the-message-library). 
- [Combine the library and configuration properties](#combining-the-message-library-and-configuration-properties) using a prefix on the message.
- [Provide localization specifically for the validator](#using-localization-keys-with-error-messages) using the `errorMessagel10n` and `summaryMessagel10n` properties.

See [How Validators resolve error messages](../Validators/Error_Messages.md#how-validators-resolve-error-messages) for the selection rules.

### Using the configuration properties
```ts
builder.field('AccountName', LookupKey.String).requireText('An account name is required.','{Label} requires an account name.');
// or when you use other optional properties
builder.field('AccountName', LookupKey.String).requireText({
    errorMessage: 'An account name is required.',
    summaryMessage: '{Label} requires an account name.',
    errorCode: 'AccountRequired'
});
```

### Using the Message Library
`ErrorMessagesService` provides a localized library of messages designed around the needs of a `Validator`. When a `Validator` configuration does not supply an error or summary message, Jivs looks for the corresponding message in the Message Library. If no summary message is found in the Library, Jivs falls back to the resolved error message.

```ts
// will use the library for both because neither are declared here
builder.field('AccountName', LookupKey.String).requireText();
// will use the library for summary, falling back to errormessage if not in the library
builder.field('AccountName', LookupKey.String).requireText('An account name is required.');
```

Use the `createErrorMessagesService()` function of your `create_JivsServices.ts` file to review and expand these registrations to support the `Validators`, data types, and cultures used by your application.

Use `registerErrorMessage()` and `registerSummaryMessage()` to register the two forms of an error message:

```ts
service.registerErrorMessage(errorCode, dataTypeLookupKey, cultureToText);
service.registerSummaryMessage(errorCode, dataTypeLookupKey, cultureToText);
```

- `errorCode` matches the `Validator's` `errorCode`. When one is not supplied, the Validator uses its `ConditionType`.
- `dataTypeLookupKey` optionally provides strings tailored to a particular data type.
- `cultureToText` maps culture codes to localized strings. Its keys can be language-region codes such as `en-GB`, language codes such as `en`, or `'*'`. Including `'*'` is strongly recommended because it provides a string when neither the language-region nor language code has been registered.

For example, `DataTypeCheck` can provide region-specific instructions for entering a date:

```ts
service.registerErrorMessage(ConditionType.DataTypeCheck, LookupKey.Date, {
    '*': 'Invalid value. Enter a date.',
    'en-US': 'Invalid value. Enter a date in this format: MM/DD/YYYY',
    'en-GB': 'Invalid value. Enter a date in this format: DD/MM/YYYY'
});

service.registerSummaryMessage(ConditionType.DataTypeCheck, LookupKey.Date, {
    '*': '{Label} has an invalid value. Enter a date.',
    'en-US': '{Label} has an invalid value. Enter a date in this format: MM/DD/YYYY',
    'en-GB': '{Label} has an invalid value. Enter a date in this format: DD/MM/YYYY'
});
```
To select from the Message Library, Jivs searches by error code and the `ValueHost's` data type. If there is no match, it tries the data type’s Lookup Key fallbacks through the [`LookupKeyFallbackService`](LookupKeyFallbackService.md), then the error code without a data type.

For each Lookup Key, Jivs searches for the complete language-region code, such as `en-GB`, then the language code, such as `en`, and finally `'*'`.

The following examples use the `DataTypeCheck` error code. Each row has its own registrations, shown as data type / culture; `null` means no data type was registered. `Currency` falls back to `Number`.

| Match | ValueHost data type | Active culture | Available registrations | Selected registration |
|---|---|---|---|---|
| Exact match | `Date` | `en-GB` | `Date` / `en-GB`, `Date` / `en` | `Date` / `en-GB` |
| Data type | `Date` | `en-GB` | `Date` / `'*'`, `null` / `en-GB` | `Date` / `'*'` |
| Data type fallback | `Currency` | `en-US` | `Number` / `en-US`, `null` / `'*'` | `Number` / `en-US` |
| No data type | `Date` | `en-US` | `null` / `'*'` | `null` / `'*'` |
| Culture fallback | `Date` | `en-CA` | `Date` / `en`, `Date` / `'*'` | `Date` / `en` |

### Combining the Message Library and configuration properties
Suppose that you want to supply an `errorMessage` directly in the Validator, but only use it if the Message Library cannot supply it. Add your messages prefixed by `~~` like this:
```ts
builder.field('AccountName', LookupKey.String).requireText({
    errorMessage: '~~An account name is required.',
    summaryMessage: '~~{Label} requires an account name.',
});
```

### Using localization keys with Error Messages
A `Validator` can localize without using the Message Library. It requests specific localized messages using its `errorMessagel10n` and `summaryMessagel10n` configuration properties. Register those messages with `ErrorMessagesService.register()`.

Register each string with a unique localization key:

```ts
service.register('AccountNameRequired', {
    '*': 'An account name is required.',
    'es': 'Se requiere un nombre de cuenta.'
});

service.register('AccountNameRequiredSummary', {
    '*': '{Label} requires an account name.',
    'es': '{Label} requiere un nombre de cuenta.'
});
```

Then assign those localization keys to the `Validator`:

```ts
builder.field('AccountName', LookupKey.String).requireText({
    errorMessagel10n: 'AccountNameRequired',
    summaryMessagel10n: 'AccountNameRequiredSummary'
});
```

The `errorMessage` and `summaryMessage` properties will provide fallback strings, when the localization key has no matching string. 
```ts
builder.field('AccountName', LookupKey.String).requireText({
    errorMessage: 'An account name is required.',
    errorMessagel10n: 'AccountNameRequired',
    summaryMessage: '{Label} requires an account name.',
    summaryMessagel10n: 'AccountNameRequiredSummary'
});
```
## Working with ValueHostConfig.label

The `label` property supplies the text used by the `{Label}` and `{SecondLabel}` tokens in error messages. Use its companion `labell10n` property when that text needs to be localized.

For example, configure a `ValueHost` with both a fallback label and a localization key:

```ts
builder.field('FirstName', LookupKey.String, {
    label: 'First Name',
    labell10n: 'FirstName'
});
```

Register the localized strings for that key within `createErrorMessagesService()`:

```ts
service.register('FirstName', {
    '*': 'First Name',
    'es': 'Nombre',
    'fr': 'Prénom'
});
```

When resolving `{Label}` or `{SecondLabel}`, Jivs uses `labell10n` to request the localized label. If no matching string is found, it uses `label` as the fallback.

Register application-defined localization keys with:

```ts
errorMessagesService.register(localizationKey, cultureToText);
```

- `localizationKey` matches the value assigned to `labell10n`.
- `cultureToText` maps culture codes to localized strings. Its keys can be language-region codes such as `en-GB`, language codes such as `en`, or `'*'`. Including `'*'` is strongly recommended because it provides a string when neither the language-region nor language code has been registered.

Jivs searches `cultureToText` in this order:

1. language and region, such as `en-GB`
2. language, such as `en`
3. `'*'`
4. the fallback supplied by `label`

### Working with ValueHostConfig.dataType

The `{DataType}` token is primarily used by the `Validator` for `DataTypeCheckCondition`. It allows one error message to describe invalid input for every data type:

```text
Invalid value. Expects {DataType}.
```

The ValueHost’s `dataType` determines the text that replaces the token. For a `ValueHost` using `LookupKey.Integer`, the resulting error message might be:

```text
Invalid value. Expects an integer number.
```

Configure the `ValueHost's` data type as usual:

```ts
builder.field('Age', LookupKey.Integer);
```

Then register the localized text for that Lookup Key within `createErrorMessagesService()`:

```ts
service.registerDataTypeLabel(LookupKey.Integer, {
    '*': 'an integer number',
    'es': 'un número entero',
    'fr': 'un nombre entier'
});
```

The supplied `create_JivsServices.ts` file registers labels for several standard Lookup Keys. Add registrations for other Lookup Keys used by your application.

```ts
errorMessagesService.registerDataTypeLabel(dataTypeLookupKey, cultureToText);
```

- `dataTypeLookupKey` identifies the data type associated with the text.
- `cultureToText` maps language-region codes, language codes, and `'*'` to localized strings.

Write each label to fit naturally within the complete error message. For example, the supplied labels include articles such as “a” or “an” because the default message uses `Expects {DataType}`.

Jivs searches for a label for the `ValueHost's` data type, then its Lookup Key fallbacks using the [`LookupKeyFallbackService`](LookupKeyFallbackService.md). 
For each key, it tries the active language-region, language, and `'*'` in that order. If no label matches, Jivs uses the original Lookup Key as the `{DataType} `text.

## Localizing DataTypeParser Error Messages

When a `DataTypeParser` cannot convert a text value, it reports an error for validation. The parser can supply a message directly or defer to messages registered within the Message Library. They can also combine the two approaches as described [here](#combining-the-message-library-and-configuration-properties).

Most supplied parsers use the error code from this constant: `DataTypeParserBase.ParserErrorCode`. Registering strings for individual data types allows the same parser error code to provide more useful guidance:

```ts
service.registerErrorMessage(DataTypeParserBase.ParserErrorCode, LookupKey.Date, {
    '*': 'Invalid value. Enter a date.'
});

service.registerSummaryMessage(DataTypeParserBase.ParserErrorCode, LookupKey.Date, {
    '*': '{Label} has an invalid value. Enter a date.'
});

service.registerErrorMessage(DataTypeParserBase.ParserErrorCode, LookupKey.Number, {
    '*': 'Invalid value. Enter a number.'
});

service.registerSummaryMessage(DataTypeParserBase.ParserErrorCode, LookupKey.Number, {
    '*': '{Label} has an invalid value. Enter a number.'
});
```

A parser can use a more specific error code when it needs to distinguish one parsing failure from another. For example, the supplied date parser can report `DatePatternParserBase.invalidDateErrorCode` when the text matches a date pattern but does not represent a real date:

```ts
service.registerErrorMessage(DatePatternParserBase.invalidDateErrorCode, LookupKey.Date, {
    '*': 'Invalid date.'
});

service.registerSummaryMessage(DatePatternParserBase.invalidDateErrorCode, LookupKey.Date, {
    '*': '{Label} has an invalid date.'
});
```

The supplied `create_JivsServices.ts` file includes registrations for the standard parser error codes. Add registrations when introducing custom parsers, error codes, or Lookup Keys.

## Determining the active culture
The culture code (e.g. 'en-US', 'fr-FR', etc) resides in `ValueHostsManager.behaviors.activeCultureId`. It is already setup when you create the `ValueHostsManager` and
`ErrorMessagesService` uses it.

If you change it and are using jivs-dom, this will notify jivs-dom participants to refresh using the latest culture code.
```ts
vhm.behaviors.activeCultureId = 'fr-CA';
service.domServices.getElementRegistry(vhm).cultureChanged();
```

## API References
- [ErrorMessagesService class](http://jivs.peterblum.com/TypeDoc/classes/jivs-engine_Services_ConcreteClasses_ErrorMessagesService.ErrorMessagesService.html)

---
Go to [JivsServices Home](./Home.md)

Go to [API Home](../Home.md)