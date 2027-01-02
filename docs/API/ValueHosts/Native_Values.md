# Exploring Native Values
A **Native Value** is the value intended for the model's property. A native value can be anything you assign in JavaScript, numbers, string, Date objects, `null`, `undefined` and more. Validation determines whether it is compatible with the field.

However there are special cases:
- `undefined` - In Jivs, this means "has no value". It does not mean "unassigned" which is represented by another value, like null as described next. When you set the native value to unassigned, it means you need a value from the user.
- `null` - A native value of null must be configured to be nullable if that value is allowed.
- value representing "unassigned". For non-nullable types, often a single value is delegated to indicate "unassigned". For example, a number may require 1 or higher and uses 0 to indicate unassigned.
## DataTypeCheckCondition: a Validator to catch illegal values
The [`DataTypeCheckCondition`](../Conditions/Conditions_Included_with_Jivs.md#datatypecheck) is intended to prevent any value that does not match the model property's type from getting through. Its really a defense against hackers who substitute their own values into your properties. 
> Jivs ensures this validator is always setup. You don't have to declare it when configuring your `FieldValueHost`.

- It rejects `null` unless you configure the `FieldValueHost` to be nullable:
    ```ts
    builder.field('fieldname', nullable(datatype));
    // or
    builder.field('fieldname', datatype, { nullable: true });
    ```
- It takes no action on `undefined`. 
- If the native value is anything else, its value is validated for the correct type defined in the `FieldValueHost's` data type.

## RequiredCondition: Require the user to input a value
The [`RequiredCondition`](../Conditions/Conditions_Included_with_Jivs.md#required) can handle all 3 special cases:
- `undefined` is always considered invalid. You want the user to establish a value.
- `null` is considered invalid by default but can be treated as valid like this:
    ```ts
    builder.field('fieldname', nullable(LookupKey.Integer))
        .required({ nullValueResult: ConditionEvaluateResult.Match });
     ```
- _unassigned value_ is represented within its `unassignedValue` configuration property:
    ```ts
    builder.field('fieldname', LookupKey.Integer).required({ unassignedValue: 0 });
     ```
In addition, [RequiredCondition] considers empty strings as invalid.

## Enabling and disabling ValueHosts
A disabled `ValueHost` will always return undefined through its `getValue()` and `getTextValue()` functions.
If it had a value prior to disabling, that value will be retained internally and restored upon re-enabling.

For more, see [Disabling a ValueHost](Disabling_a_ValueHost.md).