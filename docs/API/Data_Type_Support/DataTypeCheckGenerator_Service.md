# DataTypeCheckGeneratorService
**Data Type Check Validator** is a `Validator` that can determine if the value supplied is fully compatible with the expected data type [Lookup Key](../Data_Type_Support/Home.md#lookup-keys). For details, see [DataTypeCheck Validators](../Validators/DataTypeCheck_validators.md).

Jivs uses the `DataTypeCheckGeneratorService` to automatically supply Data Type Check Validators so you don't have to include them while configuring.

Consider this `FieldValueHost` configuration:
```ts
builder.field('Quantity', LookupKey.Integer);
```
Without the service, your configuration requires `dataTypeCheck()` and `integer()`:
```ts
builder.field('Quantity', LookupKey.Integer)
    .dataTypeCheck().integer();
```
With the service, those are generated for you.

Since [DataTypeCheck Validators](../Validators/DataTypeCheck_validators.md) describes how to configure and declare your Data Type Check Validators, this section will focus on the `DataTypeCheckGeneratorService` itself.


## DataTypeCheckGeneratorService class
The `DataTypeCheckGeneratorService` already handles the built-in [Lookup Keys](./Home.md#lookup-keys) by applying a `Validator` that uses `DataTypeCheckCondition`. It also maps `LookupKey.Integer` to the `IntegerCondition`. 

For your own Lookup Keys, there is some setup. 

- [Lookup Key preparation](#lookup-key-preparation)
- [Register with registerLookupKey](#registerlookupkey)
- [Register your own DataTypeCheckGenerator](#add-your-own-datatypecheckgenerator)
### Lookup Key Preparation
Many Lookup Keys are variations of existing data types, such as Email is actually a String.
- Ensure that you have mapped your Lookup Key to fallback to the existing data type.
    ```ts
    const emailLookupKey = 'Email';
    services.lookupKeyFallbackService.register(emailLookupKey, LookupKey.String);
    ```
In rare cases, you may add an entirely new structure for a data type, like a class.
- Add a `DataTypeIdentifier` through the [DataTypeIdentifierService](DataTypeIdentifiers_Service.md).

### registerLookupKey
```ts
registerLookupKey(lookupKey: string, data: RegExp | Array<string>,
    addDataTypeCheckCondition: boolean = true
): void;
```
Use `registerLookupKey()` for these _use cases_:
- The native value is a string with a strong pattern. Supply a regular expression for that pattern in the _data_ parameter.
    ```ts
    services.dataTypeCheckGeneratorService.registerLookupKey('Email', 
        /^([\w\.!#\$%\-+.'_]+@[A-Za-z0-9\-]+(\.[A-Za-z0-9\-]{2,})+)/i);
    ```
- The native value is a string that has a fixed list of possible values, such as an Enumerated Type. Supply an array of those strings to the _data_ parameter. This will use a case sensitive match.
    ```ts
    services.dataTypeCheckGeneratorService.registerLookupKey('PhoneType', 
        ['Landline', 'Mobile', 'Satellite']);
    ```
- The native value needs additional validators to validate its the Lookup Key. We supply each of those Conditions using their ConditionConfig objects as an array to the _data_ p    
    ```ts
    let intConfig = <IntegerConditionConfig>{
        conditionType: ConditionType.Integer,
        valueHostName: null
    };
    let posConfig = <PositiveConditionConfig>{
        conditionType: ConditionType.Positive,
        valueHostName: null
    };
    services.dataTypeCheckGeneratorService.registerLookupKey('PosInteger',
        [intConfig, posConfig]);
    ```
### Add your own DataTypeCheckGenerator
For cases not covered by `registerLookupKey()`, you will implement a class that extends `IDataTypeCheckGenerator` or extend `DataTypeCheckGeneratorBase`. Then call `register()`.

```ts
export const ShortStringLookupKey = 'ShortString';
class ShortStringDataTypeCheckGenerator extends DataTypeCheckGeneratorBase {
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
services.dataTypeCheckGeneratorService.register(new ShortStringDataTypeCheckGenerator());
```    
#### Use multiple Conditions for different failures
A data type may need different checks and a different message for each kind of failure. Let's take a LookupKey.Integer as an example as it may have as many as 3 checks, and 3 separate error messages.
1. Text values go through a Parser first. We supply the `NumberParser` for LookupKey.Integer. It converts string to a number (without stripping off decimals) but does not care about it being an integer. If the parser has failed, it provides its own error which fully covers Data Type Check requirement.
    - Parser reports `That is not a number.`
2. `DataTypeCheckCondition` is used next. This step will catch directly injected native values that do not match the expected data type, such as assigning a string to a number field. For Integer, it will use the DataTypeIdentifier for LookupKey.Number to test like this: `typeof value === 'number'`.
    - Validator reports `Invalid value`
3. `IntegerCondition` confirms the native value is actually an integer.
    - Validator reports `Enter a whole number`
```ts
builder.field('Quantity', LookupKey.Integer)
    .dataTypeCheck()    // checks the native value's data type
    .integer();         // checks the number is an integer
```
You can register your own `DataTypeCheckGenerator` that creates both of the conditions. We've done that with LookupKey.Integer with the `IntegerDataTypeCheckGenerator` class, which ensures that `LookupKey.Integer` results in both `dataTypeCheck()` and `integer()`.

## API References
- [IDataTypeCheckGenerator interface](http://jivs.peterblum.com/TypeDoc/interfaces/jivs-engine_DataTypes_Types_IDataTypeCheckGenerator.IDataTypeCheckGenerator.html)
- [IntegerDataTypeCheckGenerator class](http://jivs.peterblum.com/TypeDoc/classes/jivs-engine_DataTypes_ConcreteClasses_DataTypeCheckGenerators.IntegerDataTypeCheckGenerator.html)
- [DataTypeCheckGeneratorService class](http://jivs.peterblum.com/TypeDoc/classes/jivs-engine_Services_ConcreteClasses_DataTypeCheckGeneratorService.DataTypeCheckGeneratorService.html)
- [ConditionConfig interface](http://jivs.peterblum.com/TypeDoc/interfaces/jivs-engine_Conditions_Types.ConditionConfig.html)
- [DataTypeIdentifierService](http://jivs.peterblum.com/TypeDoc/classes/jivs-engine_Services_ConcreteClasses_DataTypeIdentifierService.DataTypeIdentifierService.html)
- [registerLookupKey](http://jivs.peterblum.com/TypeDoc/classes/jivs-engine_Services_ConcreteClasses_DataTypeCheckGeneratorService.DataTypeCheckGeneratorService.html#registerlookupkey)


---
Go to [Data Type Support Home](./Home.md)

Go to [API Home](../Home.md)