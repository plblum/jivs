# DataTypeCheck native value type validation

## Peter's thoughts
The DataTypeCheckCondition was designed several years back and the software has changed quite a bit.
Its original intent was partially wrong: confirm that the text value could be 
successfully converted (via parser) into a native value. When native value is undefined,
the Condition returns NoMatch.

That covered one use case:
- Native value assignment comes through setting the text value
The use case missed:
- A defined value in Native value contains a structure that is correct for the data type.
For example, LookupKey.Number should have a value of typeof "number".

Since incarnation, we've added the InjectedError feature, which a parser uses to report
a conversion failure. So when we run the DataTypeCheckCondition, it has access to:
- text value (function parameter)
- native value (valueHost.getValue())
- injected error
- and even whether the ValueHost requires a value (valueHost.required) which I think may help us.

Our goal is to change DataTypeCheckCondition to handle both use cases. 
Concern: it inherits from TextValueConditionBase, which won't execute the evaluateTextValue
function every time. evaluateTextValue is used here.

Let's suppose we can get it to evaluate every time validation is run, regardless of text value and native value. Here are the proposed rules.
- valueHost.getValue() !== undefined:
    - If null, we return Match    
    - Other values are tested by using a DataTypeIdentifier for the ValueHost.dataType. It has a supportsValue() function. Return true and the condition is Match. Return false and the condition is NoMatch.
    - If DataTypeIdentifier does not exist for the Data Type after fallbacks, return Undetermined.
- Everything else processes getValue() === undefined:
    - If InjectedError exists, our validation engine already creates a validator reporting NoMatch for it, along with its own error messages. So that will handle this, and this condition returns Undetermined.
    Confirmed that InjectedError validation reporting occurs even if a severe error stops further validation. See ValidatorsValueHostbase.resolveInjectedErrorValidator.
    - Return NoMatch.


The DataTypeIdentifierService and LookupKeyFallbackService both play a role when dealing with getting a DataTypeIdentifier for the given DataType. DataTypeIdentifierService needs to be enhanced to find a match using the LookupKeyFallbackService, much like we see in the DataTypeParserService.

Need to change DataTypeCheckCondition from TextValueConditionBase to OneConditionBase and 
reimplementing the evaluate() method within it, requiring FieldValueHost.
We may no longer need TextValueConditionBase at all. Consider removing it.

## Use cases

### A native value is assigned directly

A FieldValueHost can receive a native value through `setValue()`, `setValues()`,
or a reader. Validation should check the value against the field's data type,
not assume it is correct because it is defined.

For example, a Currency field accepts `10.50` because Currency falls back to
Number and the Number identifier supports the value. It rejects `"invalid"`
because that identifier does not support a string. This applies regardless of
whether the field has a text value.

### A server reads a model

The Expo registration server receives a JSON model whose `discountFromCode`
property is configured as a Currency field. TypeScript declares it as a
number, but the incoming JSON can contain a string. `ModelReader` assigns the
native value to the FieldValueHost, and the server validates the manager.

When the value is `"invalid"`, the field should report a DataTypeCheck issue.
The manager's `doNotSave` should be true, the server should not save the model,
and the response should include the field's issue. Values such as `0` and
`10.50` should pass this type check.

This example uses an enabled field with the default DataTypeCheck. It does not
establish that disabled fields, fields with custom validation, or properties
outside the manager are validated before the original model is saved.

### Text is parsed into a native value

When parsing succeeds, check the resulting native value using its data type
identifier. When parsing fails, the parser should supply an InjectedError.
Validation reports that error through its injected-error validator, with the
parser's message, rather than producing a second DataTypeCheck issue.

If the native value is undefined and no InjectedError is present, the proposed
condition returns NoMatch, regardless of the text value. This includes an
undefined value for an untouched field and an undefined result intentionally
returned for empty text. An empty field intended to pass this check needs a
defined native value, such as null, supplied by the parser, reader rule, or
initial value.

### Null and custom data types

Null is a defined native value and passes DataTypeCheck. A separate validator
such as NotNullCondition can reject it.

For a custom lookup key, use its identifier if one is registered; otherwise
follow its registered fallback chain to find an identifier. If no identifier
is found, the condition returns Undetermined. A custom DataTypeCheck generator
can still supply specialized conditions, such as a pattern check for a string.

## Work to be done

1. Enhance DataTypeIdentifierService with fallback-aware identifier lookup.
   Start with the requested lookup key and follow the fallback chain until an
   identifier is found. Preserve custom registrations, lazy loading, and
   protection against fallback loops. Keep existing exact-key lookup behavior
   available to its current callers.
2. Change DataTypeCheckCondition to evaluate the native value even when the
   text value is undefined. Use OneValueConditionBase, retain the requirement
   for a FieldValueHost, and apply the rules above for null, defined values,
   missing identifiers, undefined, and InjectedError.
3. Preserve the existing DataTypeCheck generator and validator customization
   hooks. A generator or explicitly configured DataTypeCheck validator may
   choose not to use the default condition.
4. Review the built-in lookup keys and their fallback registrations for
   identifier coverage, including DateTime, LocalDate, and TimeOfDay. Decide
   how to handle keys without an identifier or fallback without inadvertently
   changing unrelated parser and formatter behavior.
5. Update the directly affected API comments, and decide whether to retain or
   remove TextValueConditionBase.
6. Add focused tests for the condition and identifier lookup, including
   direct and fallback identifiers, custom identifiers, missing identifiers,
   null, undefined with and without InjectedError, and defined values with
   undefined text. Cover the server-style ModelReader validation and save gate,
   plus existing custom generator behavior.

Validation cannot by itself prevent calculations or callbacks that run before
validation from seeing a malformed native value. Protecting those operations
requires separate consideration.

## Open issues

1. **Explicit RegExp validator (P50).** An explicitly configured RegExp
   validator in the DataTypeCheck category prevents automatic generation of
   DataTypeCheckCondition. RegExpCondition returns Undetermined for non-string
   native values, so it does not reject them. Decide whether one RegExp
   validator should handle both string patterns and non-string values, or
   whether to abandon that single-validator approach. See the Email example in
   [Data Type Check Validators](../docs/API/Validators/DataTypeCheck_validators.md#about-error-messages).
2. **Custom Lookup Key identification (P51).** Even when a
   DataTypeCheckCondition is present, it returns Undetermined for a defined
   value if its Lookup Key has neither an identifier nor a fallback to one.
   Consider this alongside P50 and decide how to address it in the custom
   Lookup Key guidance.
3. **Built-in Lookup Key guidance (P53).** Revise the automatic-validation
   section to clarify that readers do not need to register generators for
   built-in Lookup Keys. Suggested wording: "Built-in Lookup Keys are handled
   by default and by the supplied starter code. Register generators for your
   own Lookup Keys when they need additional checks."
4. **Custom generator condition categories (P56).**
   ListOfConditionsDataTypeCheckGenerator assigns the DataTypeCheck category,
   but DataTypeCheckGeneratorBase does not assign it to conditions added by a
   subclass. The ShortString example therefore produces a StringLength
   condition in the Comparison category. Decide whether the base class should
   assign the category automatically or the example should assign it.
5. **Captured state and native objects.** ValueHostsManager.captureState()
   serializes state as JSON, and restoration uses JSON.parse() without
   reconstructing native objects. A restored Date becomes a string and is
   rejected by the new type check; nested Dates and custom class instances
   also lose their native types. Assess how state should preserve or restore
   these values, including the failing ValueHostsManager state-restoration test.
6. **Full engine test suite.** Rerun the suite after addressing the captured
   state issue. The calculation test failure was fixed and its focused tests
   passed, but the full suite has not been rerun since then.
