# Data Type Check Validators
Simply by specifying a data type [Lookup Key](../Data_Type_Support/Home.md#lookup-keys) on your `FieldValueHost`, you may need a `Validator` installed.
```ts
builder.field('Quantity', LookupKey.Integer);
```
The data type describes a specification of a value. If that specification is not met, it is an invalid value.

Jivs provides a category of `Validators` called **Data Type Check Validators** that focuses on this problem.

There are several `Conditions` already built to detect invalid values:
- [`DataTypeCheckCondition`](../Conditions/Conditions_Included_with_Jivs.md#datatypecheck) - Checks whether the native value is compatible with the field's data type. For example, a Currency field accepts a number but rejects a string. It reports an error when the native value is undefined. It also uses the `ValueHost` configuration property `nullable` to handle null values.

    > Jivs ensures there is a validator for this condition on every `FieldValueHost`. This is especially important on the server side. A hacker can inject an unexpected data type into the JSON your server receives. `DataTypeCheckCondition` should catch that.

    Some considerations when using this condition:
    - You cannot disable validator using `DataTypeCheckCondition`; it is always active for each `FieldValueHost`.
    - It gets added automatically for each `FieldValueHost` if you don't explicitly configure it otherwise.
    - When it has a value other than null or undefined, it checks the compatibility of the value with the `FieldValueHost's` data type using the [`DataTypeIdentifierService`](../Data_Type_Support/DataTypeIdentifiers_Service.md).

- [`RegExpCondition`](../Conditions/Conditions_Included_with_Jivs.md#regexp) - When your value is a string and must follow a strong pattern, you will use a regular expression to validate it.
- Special requirements applied to the native value
    - An integer is a special form of a number. The `LookupKey.Integer` is supported by the [`IntegerCondition`](../Conditions/Conditions_Included_with_Jivs.md#integer). 
    - A positive number uses [`PositiveCondition`](../Conditions/Conditions_Included_with_Jivs.md#positive). 
    - A decimal number with a limit of decimal characters uses [`MaxDecimalCondition`](../Conditions/Conditions_Included_with_Jivs.md#maxdecimals).

## Parsers play a role in Data Type Checks
When receiving a text value, it gets run through a parser. Parsers are data type sensitive. If parsing fails, they immediately report a data type check error using an [`InjectedError`](Injecting_errors_on_demand.md). In fact, Jivs creates a distinct validator just for the `InjectedError` and runs it PRIOR to any others, including `DataTypeCheckCondition`.

If you create a Parser outside of Jivs, be sure to call `FieldValueHost.setValues()` to assign both native and text values. Use this pattern for when the parser returns an error.
```ts
vhm.vh.field('name').setValues(undefined, textValue, {
    injectedError: { errorMessage: 'Parser error message goes here' }
});
```
## Configuring the ValueHost rules
You can declare them as part of configuring your `FieldValueHost`:
```ts
builder.field('Quantity', LookupKey.Integer)
    .dataTypeCheck().integer();
builder.field('Email', 'Email')
    .dataTypeCheck().regExp(/^([\w\.!#\$%\-+.'_]+@[A-Za-z0-9\-]+(\.[A-Za-z0-9\-]{2,})+)/i);
```
### Automatic Data Type Check Validation
Jivs can add these automatically through [`DataTypeCheckExtensionService`](../Data_Type_Support/DataTypeCheckExtension_Service.md). With
generators registered for Integer and Email, your configuration can look like this:
```ts
builder.field('Quantity', LookupKey.Integer);
builder.field('Email', 'Email');
```
> Most of the built-in LookupKeys are already registered with the `DataTypeCheckExtensionService`.
### About error messages
Automatically generated `Validators` get their error messages from the [`ErrorMessagesService`](../JivsServices/ErrorMessagesService.md).

To provide the best error messages for the situation:
1. Usually you can review and customize the error messages used by the `ErrorMessagesService`. See [ErrorMessagesService](../JivsServices/ErrorMessagesService.md).
    ```ts
    service.registerErrorMessage(ConditionType.DataTypeCheck, null, {
        '*': 'Invalid value. Enter {DataType}.'
    });    
    service.registerErrorMessage(ConditionType.DataTypeCheck, LookupKey.Date, {
        '*': 'Invalid value. Enter a date.'
    });
    ```
2. Add the `Validator` directly during configuration with its desired messages. When present, the `DataTypeCheckExtensionService` is not used. Just make sure the `category` property is set to `ConditionCategory.DataTypeCheck`.
    ```ts
    builder.field('Quantity', LookupKey.Integer)
        .dataTypeCheck('Invalid value') // replaces the auto generated DataTypeCheckCondition
        .integer('Must be an integer'); // replaces the auto generated IntegerCondition
    builder.field('Email', 'Email')
        .regExp(/^([\w\.!#\$%\-+.'_]+@[A-Za-z0-9\-]+(\.[A-Za-z0-9\-]{2,})+)/i, 
            { 
                errorMessage: 'Expecting an email address',
                category: ConditionCategory.DataTypeCheck    // tells Jivs you handled DataTypeChecks
            });    
    ```

### Adding your own Lookup Keys
A custom [Lookup Key](../Data_Type_Support/Home.md#lookup-keys) may need two kinds of setup: identifying the native value's type and, optionally, adding rules specific to that Lookup Key.

#### Identify the native value

`DataTypeCheckCondition` needs a `DataTypeIdentifier` for the Lookup Key. Choose the approach that fits your data:

- **A variation of an existing type:** register a fallback. For example, an Email value is a string:

    ```ts
    services.lookupKeyFallbackService.register('Email', LookupKey.String);
    ```

- **A type needing its own identification:** implement and register a [DataTypeIdentifier](../Data_Type_Support/DataTypeIdentifiers_Service.md).

A fallback or identifier handles the native type check. It does not, by itself, check whether a string is a valid email address.

#### Add Lookup Key-specific rules

Additional conditions can enforce rules shared by fields using the Lookup Key: an email pattern, an allowed list of phone types, or a positive integer requirement. These supplement the native type check; they do not replace it.

- For a string with a strong pattern, use the [`registerLookupKey()`](../Data_Type_Support/DataTypeCheckExtension_Service.md#registerlookupkey) function together with your Lookup Key and regular expression.
    ```ts
    services.dataTypeCheckExtensionService.registerLookupKey('Email', /^([\w\.!#\$%\-+.'_]+@[A-Za-z0-9\-]+(\.[A-Za-z0-9\-]{2,})+)/i);
    ```
    This results in your Lookup Key auto generating two validators based on `DataTypeCheckCondition` and `RegExpCondition`.
-  With an enumerated type (or list) of string values, use the [`registerLookupKey()`](../Data_Type_Support/DataTypeCheckExtension_Service.md#registerlookupkey) function together with your Lookup Key and an array of strings. Those strings will require a case sensitive match.
    ```ts
    services.dataTypeCheckExtensionService.registerLookupKey('PhoneType', ['Landline', 'Mobile', 'Satellite']);
    ```
    This results in your Lookup Key auto generating two `Validators` based on `DataTypeCheckCondition` and `RegExpCondition` using an expression built from your array.
- For one or more Conditions, use the [`registerLookupKey()`](../Data_Type_Support/DataTypeCheckExtension_Service.md#registerlookupkey) function together with your Lookup Key 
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
    services.dataTypeCheckExtensionService.registerLookupKey('PosInteger',
        [intConfig, posConfig]);
    ```

- Implement a class that extends `DataTypeCheckExtensionBase` and use the `register()` function.
    ```ts
    export const ShortStringLookupKey = 'ShortString';
    class ShortStringDataTypeCheckExtension extends DataTypeCheckExtensionBase {
        constructor() {
            super(ShortStringLookupKey);
        }
        protected addConditions(conditions: ICondition[], valueHost: IFieldValueHost,dataTypeLookupKey: string,
            conditionFactory: IConditionFactory): void {
            conditions.push(conditionFactory.create({
                conditionType: ConditionType.StringLength,
                valueHostName: valueHost.getName(),
                maximum: 255
            } as StringLengthConditionConfig));
        }
    }
    ```
    ```ts
    services.dataTypeCheckExtensionService.register(new ShortStringDataTypeCheckExtension());
    ```    

## API References
- [DataTypeCheckExtensionService class](http://jivs.peterblum.com/TypeDoc/classes/jivs-engine_Services_ConcreteClasses_DataTypeCheckExtensionService.DataTypeCheckExtensionService.html)
- [ConditionConfig interface](http://jivs.peterblum.com/TypeDoc/interfaces/jivs-engine_Conditions_Types.ConditionConfig.html)
- [IDataTypeCheckExtension interface](http://jivs.peterblum.com/TypeDoc/interfaces/jivs-engine_DataTypes_Types_IDataTypeCheckExtension.IDataTypeCheckExtension.html)
- [FieldValueHost class](http://jivs.peterblum.com/TypeDoc/classes/jivs-engine_ValueHosts_ConcreteClasses_FieldValueHost.FieldValueHost.html)

---
Go to [Validators Home](./Home.md)

Go to [API Home](../Home.md)