# Expanding AutoDataTypeCheck Generation

## Status and scope

These notes capture the current design discussion. They are not an implementation
plan or a final decision.

The goal is to make native-value type validation effective when values are
assigned directly or read from a model. `DataTypeCheckCondition` is the native-
value check; other conditions may add constraints but do not replace it.
Validation should reject an incompatible native value before other validation
logic can treat it as valid.

This does not address calculations or callbacks that may use a malformed value
before validation runs.

## Current behavior

`FieldValueHost.generateValidators()` currently auto-generates DataTypeCheck
conditions only when no configured validator has a condition in the
DataTypeCheck category. It uses category as evidence that the configured
validators handle the data type. It also takes no action when
`dataTypeCheckGeneratorService` is disabled.

`RegExpCondition` evaluates string native values. A non-string value resolves
to `Undetermined`. An explicitly configured RegExp validator in the
DataTypeCheck category can therefore suppress the automatic native-value
check without rejecting that value. RegExp remains a useful additional
constraint, but it does not represent the native-value check. Documentation
should not recommend assigning `Category=DataTypeCheck` to RegExp or other
conditions.

For example, `IntegerCondition`, `PositiveCondition`, and
`MaxDecimalsCondition` use [`NumberConditionBase`](../packages/jivs-engine/src/Conditions/NumberConditionBase.ts)
and have the DataTypeCheck category. `NumberConditionBase` attempts to convert
non-number values to a number; if conversion fails, it returns `Undetermined`.
These conditions need a companion `DataTypeCheckCondition` to reject a native
value that is not supported by the field's declared type. Their category does
not make them native-value checks. Their own `NoMatch` results, such as a
numeric `1.5` failing `IntegerCondition`, are business-rule failures, not
native-type failures.

`RegExpDataTypeCheckGenerator` already adds a `DataTypeCheckCondition` by
default, in addition to its RegExp condition. The gap is primarily the explicit
validator case, where that generator is bypassed, and any path where automatic
generation is disabled or its companion condition is explicitly omitted.

There is a related conditional-validation case. `Validator` unwraps a
`WhenCondition` to its child condition, so the child category participates in
the field's auto-generation decision. During validation, however, the enabler
is evaluated before the child condition. A disabled or gated DataTypeCheck
validator can therefore suppress auto-generation without running its
condition. The intended fix is to reject enablers on DataTypeCheck-category
validators and reject nesting `DataTypeCheckCondition` inside `WhenCondition`.

Relevant implementation:

- [`FieldValueHost.generateValidators()`](../packages/jivs-engine/src/ValueHosts/FieldValueHost.ts)
- [`RegExpDataTypeCheckGenerator`](../packages/jivs-engine/src/DataTypes/DataTypeCheckGenerators.ts)
- [`StringConditionBase`](../packages/jivs-engine/src/Conditions/StringConditionBase.ts)
- [`Validator.validate()`](../packages/jivs-engine/src/Validation/Validator.ts)

## Use cases and current support

“Supported” below means the current implementation has the behavior and a
focused test. “Partial” means the underlying behavior exists but the end-to-end
scenario or its intended contract is not fully covered. “Needs work” identifies
a gap in behavior or a design decision that is still open.

### Supported

| Use case | Current support |
| --- | --- |
| With the generator service enabled, a field with no configured validators receives a native-value DataTypeCheck. | `FieldValueHost` auto-generates the condition, and validation rejects an undefined value without an injected error. This is covered in [`FieldValueHost.test.ts`](../packages/jivs-engine/tests/ValueHosts/FieldValueHost.test.ts). |
| With the generator service enabled, a field with validators outside the DataTypeCheck category still receives the generated check. | Covered by the `FieldValueHost` validation tests. |
| An explicit `DataTypeCheckCondition` checks the native value even when text is undefined or differs from it. | Covered in [`Conditions.test.ts`](../packages/jivs-engine/tests/Conditions/Conditions.test.ts), including direct assignments and falsy native values. |
| A `DataTypeIdentifier` registered for the field's data type Lookup Key, or one found through a Lookup Key fallback, checks the native value. | Currency-to-Number and custom identifier/fallback behavior are tested in [`Conditions.test.ts`](../packages/jivs-engine/tests/Conditions/Conditions.test.ts) and [`DataTypeIdentifierService.test.ts`](../packages/jivs-engine/tests/Services/DataTypeIdentifierService.test.ts). |
| An undefined native value with an `InjectedError` does not produce a second DataTypeCheck issue. | The condition returns `Undetermined`, leaving the injected-error validator to report the parser failure; covered in [`Conditions.test.ts`](../packages/jivs-engine/tests/Conditions/Conditions.test.ts). |
| A generator-created RegExp check includes a separate DataTypeCheck condition by default. | `RegExpDataTypeCheckGenerator` and its tests cover this. This is complete only when the lookup key resolves to an identifier; custom keys without one remain unresolved. See [`DataTypeCheckGenerators.test.ts`](../packages/jivs-engine/tests/DataTypes/DataTypeCheckGenerators.test.ts). |

### Partial

| Use case | Current support and remaining gap |
| --- | --- |
| A server reads a malformed native value with `ModelReader`, validates the manager, and blocks saving. | The condition checks directly assigned native values, and ordinary field validation can run the generated check. There is not yet a focused end-to-end test covering `ModelReader` input through the manager's save gate. |

### Needs work

| Use case | Current gap |
| --- | --- |
| A configured condition other than `DataTypeCheckCondition` has a companion native-type check. | Category alone currently suppresses auto-generation. This affects explicit RegExp validators and numeric conditions such as `IntegerCondition`; their own `Undetermined` result for unsupported native types does not provide the required protection. Only an explicit `DataTypeCheckCondition` should suppress generation, regardless of the category of other validators. |
| With `dataTypeCheckGeneratorService` disabled, the field still has a native-type check or reports missing configuration. | The current field code takes no action when the service is disabled. The intended contract is to require an explicitly supplied `DataTypeCheckCondition` and throw a configuration error if none is present. |
| An explicit RegExp validator rejects a non-string native value before applying its pattern. | `RegExpCondition` returns `Undetermined` for a non-string native value. The existing explicit-RegExp test checks a string that fails the pattern, not a malformed native type. RegExp is the motivating example, not the only affected condition. |
| A DataTypeCheck validator configured with `enabled: false` or an enabler is rejected. | These settings can otherwise skip the check or its precheck. The intended behavior is for `Validator.validate()` to throw for either configuration. |
| A custom data type Lookup Key without a resolvable `DataTypeIdentifier` is rejected as a configuration problem. | `supports()` currently returns `undefined`, and `DataTypeCheckCondition` consequently returns `Undetermined`. The design decision is to throw after resolution fails; determine the exact point during implementation and test that failure path. |
| A generator cannot silently omit the companion DataTypeCheck condition. | `RegExpDataTypeCheckGenerator` allows `addDataTypeCheckCondition: false`. This option may omit its generated condition only when an explicit `DataTypeCheckCondition` provides coverage; otherwise, generation must produce a configuration error. |
| Null handling follows an explicit nullable declaration. | The current condition returns `Match` for every null value and has no nullability setting. The proposed behavior is `NoMatch` by default and `Match` when the field is declared nullable. |

## Design alternatives

### In-validator precheck (not the current direction)

This alternative would run `DataTypeCheckCondition` before a configured
condition based on its category. It is not the current direction: another
condition's category does not make that condition the native-value check, and
the design requires `DataTypeCheckCondition` to be present as its own
condition. Do not recommend using category assignment to create this behavior.

### A separate, automatically generated DataTypeCheck validator

Generate an unconditional native-value check for the field independently of
other validators' categories. This keeps the type guard active when a pattern
or business rule is disabled or gated, and gives the type failure its own
DataTypeCheck message.

This requires refining the current category-based suppression rule. Only an
explicit `DataTypeCheckCondition` counts as coverage; no other condition
counts, regardless of its category. If automatic generation is disabled, the
user must supply `DataTypeCheckCondition` explicitly or receive a
configuration error. An explicitly disabled DataTypeCheck validator throws
rather than counting as coverage.

## Current assessment

The current direction is to require a separate `DataTypeCheckCondition`
validator, either supplied explicitly or generated automatically. It is the
only condition that represents the native-value check. Other validators, such
as RegExp or numeric conditions, may impose additional constraints but do not
replace it. Future user documentation should describe these as additional
validators alongside the native-value guard, not recommend assigning
`Category=DataTypeCheck` to them. The `DataTypeCheckCondition` issue uses its
existing error-message resolution rules. Within the `DataTypeCheck` category,
it must run before other validators in that category. The overall category
order remains `Require`, `DataTypeCheck`, then other categories.

DataTypeCheck-category validators configured with `enabled: false` or an
enabler are intended to throw.

The category's default severity remains Severe, but an explicitly configured
severity should retain its existing meaning. The type-check mechanism does not
need to force Severe.

## Lookup-key resolution

The native-value check can only determine compatibility when it can resolve a
`DataTypeIdentifier` for the field's data type Lookup Key, directly or through
its fallback chain. A `DataTypeIdentifier` is registered with the
`DataTypeIdentifierService` and identifies the values supported by its Lookup
Key. For example, `Currency` can resolve through its fallback to the
`DataTypeIdentifier` registered for `Number`. Custom lookup keys therefore
need a registered `DataTypeIdentifier` or a fallback to a Lookup Key with one.

`DataTypeIdentifierService.supports()` currently returns `undefined` when no
identifier or fallback is found. `DataTypeCheckCondition` is its direct
consumer. `identify()` resolves a lookup key from a value, while parser and
formatter lookup have separate fallback behavior; strict DataTypeCheck
resolution should not inadvertently change those APIs.

An unresolved expected type is a configuration problem, not evidence that the
value is valid. The DataTypeCheck resolution path should throw after lazy
loading and fallback resolution fail to find an identifier. The exact point
when the error is surfaced will be determined during implementation. It must
propagate as a configuration error rather than being converted to an
`Undetermined` validation result.

Relevant implementation:

- [`DataTypeIdentifierService`](../packages/jivs-engine/src/Services/DataTypeIdentifierService.ts)
- [`IDataTypeIdentifierService`](../packages/jivs-engine/src/Interfaces/DataTypeIdentifierService.ts)
- [`LookupKeyFallbackService`](../packages/jivs-engine/src/Services/LookupKeyFallbackService.ts)
- [`DataTypeCheckCondition`](../packages/jivs-engine/src/Conditions/ConcreteConditions.ts)

## Expected condition results
The `DataTypeCheckCondition` is required on every ValueHost to be validated. It is always the native-value check.

For the proposed native-value check (DataTypeCheckCondition):

- A compatible defined value returns `Match`.
- An incompatible defined value returns `NoMatch`.
- `null` returns `NoMatch` by default. It returns `Match` when the field is
  explicitly declared nullable.
- An undefined value with an `InjectedError` returns `Undetermined`; the
  injected-error validator reports the parser error.
- An undefined value without an `InjectedError` returns `NoMatch`.
- An unknown lookup key throws the configuration error described above.

This supersedes the earlier proposal that null should return `Undetermined` in
[DataTypeCheck native value check](./DataTypeCheck%20native%20value%20check.md).

## Nullability

Null is rejected by default. `DataTypeCheckCondition` returns `NoMatch` when
the field is not nullable and `Match` when the field is explicitly declared
nullable. Users must expressly declare nullable data rather than relying on
null being accepted implicitly. This is part of the current work because an
`Undetermined` result would leave null unblocked when no other validator
rejects it.

The preferred builder shorthand is `Nullable(dataType)`:

```ts
builder.field('name', Nullable(LookupKey.String));
```

`ValueHostConfig.nullable` is also available, including through the builder's
options:

```ts
builder.field('name', LookupKey.String, { nullable: true });
```

`ValueHostConfig.nullable` defaults to `false` when it is undefined. This
intentionally changes behavior for existing fields that relied on null being
accepted; those fields must be explicitly marked nullable. Tests and fixtures
that intentionally use null must also declare the field nullable.
Documentation should make this requirement clear.

`Nullable(dataType)` marks the type nullable. Supplying `nullable: true`
alongside the helper is redundant but harmless; explicitly supplying
`nullable: false` alongside it is a conflict and throws.

## DataTypeCheck condition constraints

The current design direction is:

- A `Validator` throws if its condition category is `DataTypeCheck` and an
  enabler is assigned or `enabled: false` is configured. This applies to any
  condition in that category, not only `DataTypeCheckCondition`; these checks
  will be tested in `Validator.validate()`.
- `DataTypeCheckCondition` must be a top-level validator condition, not a
  child of `WhenCondition`, `AllMatchesCondition`, `AnyMatchesCondition`,
  `CountMatchesCondition`, or another composite condition. Conditions with
  children should reject a `DataTypeCheckCondition` child.
- Within the `DataTypeCheck` category, `DataTypeCheckCondition` runs before
  other validators in that category. `Require` remains ahead of the entire
  `DataTypeCheck` category.
- `DataTypeCheckCondition` must not implement
  `IEvaluateConditionDuringEdits` or provide `evaluateDuringEdits()`.
  `Validator.validate()` skips conditions that do not support during-edit
  evaluation when `duringEdit` is true, so the native-value check runs only
  when `duringEdit` is not true.

## Open items

### Illegal-input signal

Separately consider adding a machine-readable result, such as an
`illegalInput` indicator in `ValidationState`, when the native-value type check
rejects a value. A server could use that signal when deciding how to respond
to untrusted or corrupted input. Keep this separate from ordinary validation
failures, such as a RegExp mismatch or a numeric value failing
`IntegerCondition`; the application, not the engine, chooses the HTTP status.

## Decisions to make

1. **Unknown Lookup Key timing:** The engine should throw when no
   `DataTypeIdentifier` can be resolved. At what point after lazy loading and
   fallback lookup should it surface that configuration error? This timing can
   be settled during implementation.

## Focused test cases

- An explicitly configured RegExp validator does not let a non-string native
  value pass unnoticed.
- A validator condition other than `DataTypeCheckCondition` does not suppress
  automatic generation, even if its category is `DataTypeCheck`; only an
  explicit `DataTypeCheckCondition` counts as coverage.
- An explicitly configured numeric condition such as `IntegerCondition`
  receives its companion type check first: an incompatible native value is
  rejected by `DataTypeCheckCondition`, while a compatible numeric non-integer
  passes the guard and reaches the integer rule.
- With the generator service disabled, missing an explicit
  `DataTypeCheckCondition` produces the selected configuration error.
- Assigning an enabler to a validator whose condition category is
  `DataTypeCheck` throws.
- Setting `enabled: false` on a validator whose condition category is
  `DataTypeCheck` throws in `Validator.validate()`.
- Nesting `DataTypeCheckCondition` inside `WhenCondition` or another composite
  condition throws.
- A non-nullable field rejects null; a nullable field accepts null and allows
  later validators to run.
- `Nullable(dataType)` with `nullable: true` is accepted; explicitly supplying
  `nullable: false` alongside it throws.
- A custom data type Lookup Key resolves to its registered `DataTypeIdentifier`
  directly or through a fallback; an unresolved key throws after the selected
  resolution steps.
- The generated and explicitly configured paths retain the selected message,
  severity, and customization behavior.
- During-edit validation skips `DataTypeCheckCondition`; ordinary validation
  evaluates it.
