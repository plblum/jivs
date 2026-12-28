# DataTypeIdentifiers
Jivs uses implementations of `IDataTypeIdentifier` to associate data type names with specific types. For example "Date" means a JavaScript Date object and "Number" means typeof value === 'number'.

Identifiers serve several purposes. 
- [`Data Type Check Validation`](../Validators/DataTypeCheck_validators.md) uses them to ensure the native value of a `ValueHost` is the correct type. It will catch a case like the user has maliciously assigned a string to a property that was expecting a number.
- Identifiers also serialize and restore object values when `ValueHostsManager` state is captured. For custom objects, implement and register an identifier.
- Jivs can identify a value when it needs a data
type name, such as for a label when `ValueHostConfig.dataType` is not assigned.

These come preinstalled: `LookupKey.String`, `LookupKey.Number`, `LookupKey.Boolean`, and `LookupKey.Date`. When another Lookup Key uses one of these native types, give it a fallback to the corresponding Lookup Key. For example, this makes an Email Lookup Key use the `DataTypeIdentifier` for string.
```ts
const emailLookupKey = 'Email';
services.lookupKeyFallbackService.register(emailLookupKey, LookupKey.String);
```

Add your own when you have a class representing some data together with its own [Lookup Key](./Home.md#lookup-keys).

## Creating your own DataTypeIdentifiers
Use these resources to help when implementing a `DataTypeIdentifier`:
- [jivs-examples/src/TimeSpan_class.ts](https://github.com/plblum/jivs/blob/main/packages/jivs-examples/src/TimeSpan_class.ts) defines the class TimeSpan and an associated `DataTypeIdentifier`.

## Registering a DataTypeIdentifier
Register `DataTypeIdentifiers` with the `DataTypeIdentifierService`.
Like all services, this is part of the `JivsService` and can be configured in the `registerDataTypeIdentifiers()` function of your `create_JivsServices.ts` file.
```ts
services.dataTypeIdentifierService.register(new MyDataTypeIdentifier());
```

## API References
- [IDataTypeIdentifier interface](http://jivs.peterblum.com/TypeDoc/interfaces/jivs-engine_DataTypes_Types_IDataTypeIdentifier.IDataTypeIdentifier.html)
- [DataTypeIdentifierService class](http://jivs.peterblum.com/TypeDoc/classes/jivs-engine_Services_ConcreteClasses_DataTypeIdentifierService.DataTypeIdentifierService.html)

---
Go to [Data Type Support Home](./Home.md)

Go to [API Home](../Home.md)