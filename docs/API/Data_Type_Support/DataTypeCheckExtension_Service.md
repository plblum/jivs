# DataTypeCheckExtensionService
When you create a [Lookup Key](../Data_Type_Support/Home.md#lookup-keys), consider extending the [Data Type Check Validator](../Validators/DataTypeCheck_validators.md) rules to further constrain legal values.

Some examples:
- Email address requires an email address pattern.
- An enumerated string type only permits a specific list of strings.
- An enumerated integer type only permits a specific list of numbers.
- An Integer type ensures that the number is actually an integer. (This case is already configured in Jivs.)

Use the `DataTypeCheckExtensionService` to register your additional constraints.

## DataTypeCheckExtensionService class
The `DataTypeCheckExtensionService` already handles `LookupKey.Integer`. For your own Lookup Keys, there is some setup. 

- [Lookup Key preparation](#lookup-key-preparation)
- [Register with registerDataType](#registerdatatype)
- [Register your own DataTypeCheckExtension](#add-your-own-datatypecheckextension)
### Lookup Key Preparation
Many Lookup Keys are variations of existing data types, such as Email is actually a String.
- Ensure that you have mapped your Lookup Key to fallback to the existing data type.
    ```ts
    const emailLookupKey = 'Email';
    services.lookupKeyFallbackService.register(emailLookupKey, LookupKey.String);
    ```
In rare cases, you may add an entirely new structure for a data type, like a class.
- Add a `DataTypeIdentifier` through the [DataTypeIdentifierService](DataTypeIdentifiers_Service.md).

### registerDataType
```ts
registerDataType(dataType: string, rule: RegExp | Array<string> | Array<ConditionConfig>): void;
```
Use `registerDataType()` for these _use cases_:
- [String with a strong pattern](#string-with-a-strong-pattern)
- [Enumerated type using strings](#enumerated-type-using-strings)
- [One or more Conditions handle the constraint](#one-or-more-conditions-handle-the-constraint)

#### String with a strong pattern
The native value is a string with a strong pattern. Supply a regular expression for that pattern in the _rule_ parameter.
```ts
services.dataTypeCheckExtensionService.registerDataType('Email', 
    /^([\w\.!#\$%\-+.'_]+@[A-Za-z0-9\-]+(\.[A-Za-z0-9\-]{2,})+)$/i);
// also use services.lookupKeyFallbackService.register('Email', LookupKey.String);
```
#### Enumerated type using strings
The native value is a string that has a fixed list of possible values. Supply an array of those strings to the _rule_ parameter. This will use a case sensitive match.
```ts
services.dataTypeCheckExtensionService.registerDataType('PhoneType', 
    ['Landline', 'Mobile', 'Satellite']);
// services.lookupKeyFallbackService.register('PhoneType', LookupKey.String);
```
#### One or more Conditions handle the constraint
The native value needs additional Validators to validate its the Lookup Key. We supply each of those `Conditions` using their `ConditionConfig` objects as an array to the _rule_ parameter.
```ts
let intConfig = <IntegerConditionConfig>{
    conditionType: ConditionType.Integer,
    valueHostName: null
};
let posConfig = <PositiveConditionConfig>{
    conditionType: ConditionType.Positive,
    valueHostName: null
};
services.dataTypeCheckExtensionService.registerDataType('PosInteger',
    [intConfig, posConfig]);
// also use services.lookupKeyFallbackService.register('PosInteger', LookupKey.Integer);    
```
### Add your own DataTypeCheckExtension
For cases not covered by `registerDataType()`, you will implement a class that implements `IDataTypeCheckExtension` or extends `DataTypeCheckExtensionBase`. Then call `register()`.
```ts
export const ShortStringLookupKey = 'ShortString';
class ShortStringDataTypeCheckExtension extends DataTypeCheckExtensionBase {
    constructor() {
        super(ShortStringLookupKey);
    }
    protected addConditions(conditions: ICondition[], valueHost: IFieldValueHost, dataTypeLookupKey: string,
        conditionFactory: IConditionFactory): void {
        conditions.push(conditionFactory.create({
            conditionType: ConditionType.StringLength,
            category: ConditionCategory.DataTypeCheck,  // always add this
            valueHostName: valueHost.getName(),
            maximum: 255
        } as StringLengthConditionConfig));
    }
}
```
```ts
services.dataTypeCheckExtensionService.register(new ShortStringDataTypeCheckExtension());
// also use services.lookupKeyFallbackService.register(ShortStringLookupKey, LookupKey.String);
```
#### Use multiple Conditions for different failures
A data type may need different checks and a different message for each kind of failure. Let's take a LookupKey.Integer as an example as it may have as many as 3 checks, and 3 separate error messages.
1. Text values go through a Parser first. We supply the `NumberParser` for LookupKey.Integer. It converts string to a number (without stripping off decimals) but does not care about it being an integer. If the parser has failed, it provides its own error which fully covers Data Type Check requirement.
    - Parser reports `That is not a number.`
2. `DataTypeCheckCondition` is used next. This step will catch directly injected native values that do not match the expected data type, such as assigning a string to a number field. For Integer, it will use the `DataTypeIdentifier` for `LookupKey.Number` to test like this: `typeof value === 'number'`.
    - Validator reports `Invalid value`
3. `IntegerCondition` confirms the native value is actually an integer.
    - Validator reports `Enter a whole number`

## API References
- [IDataTypeCheckExtension interface](http://jivs.peterblum.com/TypeDoc/interfaces/jivs-engine_DataTypes_Types_IDataTypeCheckExtension.IDataTypeCheckExtension.html)
- [IntegerDataTypeCheckExtension class](http://jivs.peterblum.com/TypeDoc/classes/jivs-engine_DataTypes_ConcreteClasses_DataTypeCheckExtensions.IntegerDataTypeCheckExtension.html)
- [DataTypeCheckExtensionService class](http://jivs.peterblum.com/TypeDoc/classes/jivs-engine_Services_ConcreteClasses_DataTypeCheckExtensionService.DataTypeCheckExtensionService.html)
- [ConditionConfig interface](http://jivs.peterblum.com/TypeDoc/interfaces/jivs-engine_Conditions_Types.ConditionConfig.html)
- [DataTypeIdentifierService](http://jivs.peterblum.com/TypeDoc/classes/jivs-engine_Services_ConcreteClasses_DataTypeIdentifierService.DataTypeIdentifierService.html)
- [registerDataType](http://jivs.peterblum.com/TypeDoc/classes/jivs-engine_Services_ConcreteClasses_DataTypeCheckExtensionService.DataTypeCheckExtensionService.html#registerdatatype)


---
Go to [Data Type Support Home](./Home.md)

Go to [API Home](../Home.md)