# Data Type Check Validators
Every field in your model must be validated with a Data Type Check. That means:

1. The value's type is legal. For example, the field expects a JavaScript number, but a hacker has delivered a string. That's an invalid type.
    > The [`DataTypeCheckCondition`](../Conditions/Conditions_Included_with_Jivs.md#datatypecheck) handles this.
2. Some data types have specific constraints on the content. For example, an email address not only must be a string, but its content must match a specific format.
    > For strings, we use regular expressions with the [`RegExpCondition`](../Conditions/Conditions_Included_with_Jivs.md#regexp). For an Integer, JavaScript's type is number and needs another constraint, which Jivs sets up.

Jivs ensures that all of the built-in [Lookup Keys](../Data_Type_Support/Home.md#lookup-keys) have the native-type check.

More importantly, it ensures that every `FieldValueHost` always runs one or more Data Type Check `Validators`, _without requiring anything from you_. Take this field:
```ts
builder.field('FirstName', LookupKey.String);
```
It already has a `DataTypeCheckCondition`. But you are welcome to add that validator explicitly, especially if you want to override the default error messages.
```ts
builder.field('FirstName', LookupKey.String).dataTypeCheck('The first name of a person please.');
```
## Parsers play a role in Data Type Checks
When receiving a text value, it gets run through a parser. Parsers are data type sensitive. If parsing fails, it records an [`InjectedError`](Injecting_errors_on_demand.md). During validation, a validator reports that error before the other validators.

If you create a Parser outside of Jivs, be sure to call `FieldValueHost.setValues()` to assign both native and text values. Use this pattern for when the parser returns an error.
```ts
vhm.vh.field('name').setValues(undefined, textValue, {
    injectedError: { errorMessage: 'Parser error message goes here' }
});
```
## Set up error messages for automatically generated Validators
Automatically generated `Validators` get their error messages from the [Message Library of the ErrorMessagesService](../JivsServices/ErrorMessagesService.md#using-the-message-library).

Here's a sample setup for the `DataTypeCheckCondition`. This setup is typically found in the `createErrorMessagesService()` function of your `create_JivsServices.ts` file.
```ts
services.errorMessagesService.registerErrorMessage(ConditionType.DataTypeCheck, null, {
    '*': 'Invalid value. Enter {DataType}.'
});    
services.errorMessagesService.registerErrorMessage(ConditionType.DataTypeCheck, LookupKey.Date, {
    '*': 'Invalid value. Enter a date.'
});
```
## Adding your own Lookup Keys
A custom [Lookup Key](../Data_Type_Support/Home.md#lookup-keys) may need two kinds of setup: identifying the native value's type and, optionally, adding rules specific to that Lookup Key.

### Identify the native value

`DataTypeCheckCondition` always uses a [`DataTypeIdentifier`](../Data_Type_Support/DataTypeIdentifiers_Service.md) to verify the native type. Most likely your Lookup Key has one of these native types:
string, number, boolean, or JavaScript Date object.

In the `createLookupKeyFallbackService()` function of your `create_JivsServices.ts` file, give your lookup key a fallback to the existing Lookup Key.
```ts
services.lookupKeyFallbackService.register('UnitMeasurement', LookupKey.Number);
services.lookupKeyFallbackService.register('EventDate', LookupKey.Date);
services.lookupKeyFallbackService.register('Email', LookupKey.String);
```
See these examples: 
- [EmailAddressDataType](../../../packages/jivs-examples/src/EmailAddressDataType.ts)
- [CreditCardNumberDataType](../../../packages/jivs-examples/src/CreditCardNumberDataType.ts)

In the rare case you have defined an object for your data, create and register a [`DataTypeIdentifier`](../Data_Type_Support/DataTypeIdentifiers_Service.md).

See this example: [TimeSpan class](../../../packages/jivs-examples/src/TimeSpan_class.ts)

### Add Constraint Conditions

Additional conditions can enforce rules shared by fields using the Lookup Key: an email pattern, an allowed list of phone types, or a positive integer requirement. These supplement the native type check; they do not replace it.

- For a string with a strong pattern, use the [`registerDataType()`](../Data_Type_Support/DataTypeCheckExtension_Service.md#registerdatatype) function together with your Lookup Key and regular expression.
    ```ts
    services.dataTypeCheckExtensionService.registerDataType('Email', /^([\w\.!#\$%\-+.'_]+@[A-Za-z0-9\-]+(\.[A-Za-z0-9\-]{2,})+)$/i);
    // also use services.lookupKeyFallbackService.register('Email', LookupKey.String)
    ```
    This results in your Lookup Key auto generating a `RegExpCondition`. Be sure to add default errors messages. See [Set up error messages](#set-up-error-messages-for-automatically-generated-validators).
-  With an enumerated type (or list) of string values, use the [`registerDataType()`](../Data_Type_Support/DataTypeCheckExtension_Service.md#registerdatatype) function together with your Lookup Key and an array of strings. Those strings will require a case sensitive match.
    ```ts
    services.dataTypeCheckExtensionService.registerDataType('PhoneType', ['Landline', 'Mobile', 'Satellite']);
    // also use services.lookupKeyFallbackService.register('PhoneType', LookupKey.String)
    ```
    This results in your Lookup Key auto generating a `RegExpCondition` with an expression based on your input. Be sure to add default errors messages. See [Set up error messages](#set-up-error-messages-for-automatically-generated-validators).
- For one or more Conditions, use the [`registerDataType()`](../Data_Type_Support/DataTypeCheckExtension_Service.md#registerdatatype) function together with your Lookup Key 
    and array of `ConditionConfig` objects.

    This requires you to work with the raw `ConditionConfig` objects. Each `Condition` class has one and it's actually what the Builder creates.

    ```ts
    let intConfig = <IntegerConditionConfig>{
        conditionType: ConditionType.Integer,
        valueHostName: null
    };
    let posConfig = <PositiveConditionConfig>{
        conditionType: ConditionType.Positive,
        valueHostName: null
    };
    services.dataTypeCheckExtensionService.registerDataType('PosInteger', [intConfig, posConfig]);
    // also use services.lookupKeyFallbackService.register('PosInteger', LookupKey.Integer)
    ``` 
## Deeper look at the DataTypeCheckCondition
[`DataTypeCheckCondition`](../Conditions/Conditions_Included_with_Jivs.md#datatypecheck) is extremely important in defenses against hacking. As a result:
- It gets added automatically for each `FieldValueHost` if you don't explicitly configure it otherwise.
- You cannot disable validator using `DataTypeCheckCondition`; it is always active for each `FieldValueHost`.
- It runs before Require validators and normally stops validation of the field when it finds an issue.
- When it gets a value other than null or undefined, it checks the compatibility of the value with the `FieldValueHost's` data type using the [`DataTypeIdentifierService`](../Data_Type_Support/DataTypeIdentifiers_Service.md).
- It accepts null when the `FieldValueHost` is configured as nullable; otherwise, it rejects null:
    ```ts
    builder.field('FirstName', nullable(LookupKey.String));
    // or
    builder.field('FirstName', LookupKey.String, { nullable: true });
    ```
- A rejected defined value, including a non-nullable null, reports `IssueType.IllegalInput`.
  An undefined value without an injected error reports an ordinary validation issue. See
  [Validation State](./Validation_State.md) for issue types.
- When a parser supplies an `InjectedError`, it handles the Data Type Check fully. The field's `DataTypeCheckCondition` will not be used.

## API References
- [DataTypeCheckExtensionService class](http://jivs.peterblum.com/TypeDoc/classes/jivs-engine_Services_ConcreteClasses_DataTypeCheckExtensionService.DataTypeCheckExtensionService.html)
- [ConditionConfig interface](http://jivs.peterblum.com/TypeDoc/interfaces/jivs-engine_Conditions_Types.ConditionConfig.html)
- [IDataTypeCheckExtension interface](http://jivs.peterblum.com/TypeDoc/interfaces/jivs-engine_DataTypes_Types_IDataTypeCheckExtension.IDataTypeCheckExtension.html)
- [FieldValueHost class](http://jivs.peterblum.com/TypeDoc/classes/jivs-engine_ValueHosts_ConcreteClasses_FieldValueHost.FieldValueHost.html)

---
Go to [Validators Home](./Home.md)

Go to [API Home](../Home.md)