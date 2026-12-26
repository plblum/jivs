# Expanding AutoDataTypeCheck Generation

## Status and scope

These notes capture the current design and recommended implementation checklist.
Items explicitly left open are called out below.

The goal is to make native-value type validation effective when values are
assigned directly or read from a model. `DataTypeCheckCondition` is the native-
value check; other conditions may add constraints but do not replace it.
Validation should reject an incompatible native value before other validation
logic can treat it as valid.

The field host owns this guard: it always ensures an enabled, top-level
`DataTypeCheckCondition` validator is present and places it first within the
DataTypeCheck category. This does not depend on
`AutoAttachConditionsService`, which only supplies additional conditions
associated with Lookup Keys.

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

In the target design, `FieldValueHost` ensures `DataTypeCheckCondition`
independently of the generator service. The service will no longer create that
condition or supply a default condition when no Lookup Key generator matches.
Instead, it will generate only additional Lookup-Key-associated conditions.
Disabling the service suppresses those additional conditions, not the native-
value guard.

There is a related conditional-validation case. `Validator` unwraps a
`WhenCondition` to its child condition, so the child category participates in
the field's auto-generation decision. During validation, however, the enabler
is evaluated before the child condition. A disabled or gated DataTypeCheck
validator can therefore suppress auto-generation without running its
condition. The target design rejects enablers on a `DataTypeCheckCondition`
validator and rejects nesting `DataTypeCheckCondition` inside `WhenCondition`.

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
| With the generator service enabled, a field with no configured validators receives a native-value DataTypeCheck. | The current service supplies the condition. In the target design, `FieldValueHost` supplies it independently. Validation rejects an undefined value without an injected error; this is covered in [`FieldValueHost.test.ts`](../packages/jivs-engine/tests/ValueHosts/FieldValueHost.test.ts). |
| With the generator service enabled, a field with validators outside the DataTypeCheck category still receives the generated check. | Covered by the `FieldValueHost` validation tests. |
| An explicit `DataTypeCheckCondition` checks the native value even when text is undefined or differs from it. | Covered in [`Conditions.test.ts`](../packages/jivs-engine/tests/Conditions/Conditions.test.ts), including direct assignments and falsy native values. |
| A `DataTypeIdentifier` registered for the field's data type Lookup Key, or one found through a Lookup Key fallback, checks the native value. | Currency-to-Number and custom identifier/fallback behavior are tested in [`Conditions.test.ts`](../packages/jivs-engine/tests/Conditions/Conditions.test.ts) and [`DataTypeIdentifierService.test.ts`](../packages/jivs-engine/tests/Services/DataTypeIdentifierService.test.ts). |
| An undefined native value with an `InjectedError` does not produce a second DataTypeCheck issue. | The condition returns `Undetermined`, leaving the injected-error validator to report the parser failure; covered in [`Conditions.test.ts`](../packages/jivs-engine/tests/Conditions/Conditions.test.ts). |
| A generator-created RegExp check includes a separate DataTypeCheck condition by default. | This is the current behavior of `RegExpDataTypeCheckGenerator`; in the target design, the generator supplies only the RegExp condition and `FieldValueHost` independently ensures the native-value guard. See [`DataTypeCheckGenerators.test.ts`](../packages/jivs-engine/tests/DataTypes/DataTypeCheckGenerators.test.ts). |

### Partial

| Use case | Current support and remaining gap |
| --- | --- |
| A server reads a malformed native value with `ModelReader`, validates the manager, and blocks saving. | The condition checks directly assigned native values, and ordinary field validation can run the generated check. There is not yet a focused end-to-end test covering `ModelReader` input through the manager's save gate. |

### Needs work

| Use case | Current gap |
| --- | --- |
| A configured condition other than `DataTypeCheckCondition` has a companion native-type check. | Category alone currently suppresses guard generation. This affects explicit RegExp validators and numeric conditions such as `IntegerCondition`; their own `Undetermined` result for unsupported native types does not provide the required protection. Only an existing `DataTypeCheckCondition` prevents creating a duplicate guard, regardless of the category of other validators. Supplemental Lookup-Key conditions are generated independently. |
| With the Lookup Key condition generator service disabled, the field still has a native-type check. | Currently, the field takes no action when `dataTypeCheckGeneratorService` is disabled. In the target design, the guard is always supplied by `FieldValueHost`; disabling the service only omits additional Lookup-Key-associated conditions. An explicit `DataTypeCheckCondition` is not required just because the service is disabled. |
| An explicit RegExp validator rejects a non-string native value before applying its pattern. | `RegExpCondition` returns `Undetermined` for a non-string native value. The existing explicit-RegExp test checks a string that fails the pattern, not a malformed native type. RegExp is the motivating example, not the only affected condition. |
| A `DataTypeCheckCondition` validator configured with `enabled: false` or an enabler is rejected. | These settings could otherwise skip the required native-value guard. The intended behavior is for `Validator.validate()` to throw for either configuration. |
| A custom data type Lookup Key without a resolvable `DataTypeIdentifier` is rejected as a configuration problem. | `supports()` currently returns `undefined`, and `DataTypeCheckCondition` consequently returns `Undetermined`. The design decision is to throw after resolution fails; determine the exact point during implementation and test that failure path. |
| The Lookup Key condition generator service supplies only additional conditions. | Today, `DataTypeCheckGeneratorBase` adds `DataTypeCheckCondition`, and `registerLookupKey` exposes `addDataTypeCheckCondition`. The target design removes that responsibility and option; the service no longer creates a guard or a default condition when no generator matches. |
| Null handling follows an explicit nullable declaration. | The current condition returns `Match` for every null value and has no nullability setting. The proposed behavior is `NoMatch` by default and `Match` when the field is declared nullable. |

## Design alternatives

### In-validator precheck (not the current direction)

This alternative would run `DataTypeCheckCondition` before a configured
condition based on its category. It is not the current direction: another
condition's category does not make that condition the native-value check, and
the design requires `DataTypeCheckCondition` to be present as its own
condition. Do not recommend using category assignment to create this behavior.

### A FieldValueHost-owned DataTypeCheck validator

`FieldValueHost` ensures an unconditional native-value check independently of
other validators' categories and independently of whether the Lookup Key
condition generator service is enabled. This keeps the type guard active when
a pattern or business rule is disabled or gated, and gives the type failure its
own DataTypeCheck message.

Only a validator whose `conditionType` is `DataTypeCheck` counts as the guard;
another condition does not count, regardless of its category. If no such
validator exists, `FieldValueHost` creates one. The guard is ordered first
within the DataTypeCheck category, while Require remains ahead of that
category.

`AutoAttachConditionsService` only adds other conditions associated
with a Lookup Key. It does not provide or control the guard. Its base generator
and registration APIs will no longer have an `addDataTypeCheckCondition`
option.

## Current assessment

The current direction is for `FieldValueHost` to ensure a separate,
top-level `DataTypeCheckCondition` validator, either using an explicitly
configured one or creating one if absent. It is the only condition that
represents the native-value check. Other validators, such as RegExp or numeric
conditions, may impose additional constraints but do not replace it. Future
user documentation should describe these as additional validators alongside
the native-value guard, not recommend assigning `Category=DataTypeCheck` to
them. The guard uses its existing error-message resolution rules and runs
first within the DataTypeCheck category; the overall category order remains
`Require`, `DataTypeCheck`, then other categories.

The `DataTypeCheckCondition` validator configured with `enabled: false` or an
enabler is intended to throw. This restriction applies to the required guard,
not to another condition merely because it has category `DataTypeCheck`.

`AutoAttachConditionsService` supplies only additional Lookup-Key-associated
conditions. Its enabled state does not affect the native-value guard. If no
generator matches a Lookup Key, it supplies no additional conditions.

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
The `DataTypeCheckCondition` is required on every FieldValueHost to be validated. It is always the native-value check.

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

The preferred builder shorthand is `nullable(dataType) -> dataType + '?'`.
For example, `nullable(LookupKey.String)` appends `?` to the String Lookup Key.
Field setup must normalize that form to the canonical Lookup Key and set
`ValueHostConfig.nullable` before passing the key to services.

```ts
builder.field('name', nullable(LookupKey.String));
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

Supplying `nullable: true` alongside the helper is redundant but harmless;
explicitly supplying `nullable: false` alongside it is a conflict and throws.

## DataTypeCheck condition constraints

The current design direction is:

- A `Validator` throws if its condition is `DataTypeCheckCondition` and an
  enabler is assigned or `enabled: false` is configured. The restriction is
  about the required guard, not any condition merely assigned category
  `DataTypeCheck`; these checks will be tested in `Validator.validate()`.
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

## Big picture of the work
- Add `ValueHostConfig.nullable`, apply it in `DataTypeCheckCondition`, accept a trailing `?` on data types, and provide the global `nullable()` helper.
- Validator.validate() will throw when condition is DataTypeCheckCondition and enabled=false or enabler is assigned.
- Rename DataTypeCheckGeneratorService to AutoAttachConditionsService.
- Rename `DataTypeCheckGeneratorBase` to `ConditionAttacherBase`; generators attach only supplemental Lookup-Key conditions, never the required `DataTypeCheckCondition`. Remove the `addDataTypeCheckCondition` option.
- Finish connecting AutoAttachConditionsService based on API changes.
- Update registration of old generators. We may see several get discarded.
- Rename FieldValueHost.tryAutoGenerateDataTypeCheckCondition to FieldValueHost.attachSpecializeConditions() or something similar
- Make attachSpecializeConditions guarantee there is a DataTypeCheckCondition first in the list of validators before sorting.
- When `DataTypeCheckCondition` cannot resolve a `DataTypeIdentifier`, it logs and throws.

## Recommended implementation checklist

Tests are included with each change rather than held for a separate test phase.
Within each phase, work one class at a time and compile the engine after engine
changes.

### 1. Add nullable configuration and syntax

- [X] Add optional `nullable` to `ValueHostConfig` and define its semantics:
  omitted means `false`; `true` permits `null`.
- [X] Add and export a global `nullable(dataType)` helper in the API.
  It returns the Lookup Key with a trailing `?`, including for custom keys.
- [X] Normalize a trailing `?` at the configuration boundary for both builder
  and direct-config inputs. Store the canonical Lookup Key in `dataType` and
  set `nullable` before passing the key to any data-type service.
- [X] Allow `nullable: true` with the helper/suffix; throw when an explicitly
  supplied `nullable: false` conflicts with it.
- [X] Preserve `nullable` through builder parameters, config merging, and form
  overrides.
- [X] Test the helper, suffixed direct configs, built-in and custom keys,
  default/nullability behavior, conflicts, and config merging.
- [X] Document in user guides (could occur later)  

### 2. Implement native-value check semantics and strict type resolution

- [X] Make `DataTypeCheckCondition` read nullability from its `FieldValueHost`:
  `null` is `NoMatch` by default and `Match` when nullable.
- [X] Preserve the existing `undefined` behavior: return `Undetermined` when
  an `InjectedError` is present; otherwise return `NoMatch`.
- [X] For defined values, retain `Match`/`NoMatch` from the resolved
  `DataTypeIdentifier`. If a configured Lookup Key has no identifier after
  lazy loading and fallback resolution, log and throw a configuration error.
  Do not change the general `supports()` or `identify()` behavior for unrelated
  callers.
- [X] Keep an absent data type distinct from an unresolvable configured key;
  preserve the intended no-type behavior rather than treating absence as an
  unknown key.
- [X] Test nullability, injected errors, supported/unsupported values, direct
  and fallback identifiers, unresolved keys, and the required error logging.
- [X] Document in user guides (could occur later)  

### 3. Enforce the required guard's validator constraints

- [X] In `Validator.validate()`, reject a `DataTypeCheckCondition` validator
  with `enabled: false` or an assigned enabler. Apply this rule to the actual
  condition type, not to other conditions with the `DataTypeCheck` category.
  PETER'S REVISION: get enabled will always return true and setEnabled will always ensure it sets to true
  for DataTypeCheckCondition, no logging involved.
- [WILL NOT IMPLEMENT] Reject `DataTypeCheckCondition` when nested under `WhenCondition` or
  another composite condition, including nested composite configurations.
  PETER'S REVISION: No need because we are enforcing that one is created at the top level. 
  Any left under are going to operate, but the top level one has already done the check.
- [X] Keep the guard out of during-edit evaluation; verify that ordinary
  validation evaluates it and `duringEdit` skips it.
  PETER'S NOTE: DataTypeCheckCondition does not implement IEvaluateConditionDuringEdits
- [ ] Test the validator restrictions and composite-condition rejection at
  their owning classes.
- [ ] Document in user guides (could occur later)  

### 4. Refactor the Lookup-Key condition-attaching service

- [ ] Rename `DataTypeCheckGeneratorService` to `AutoAttachConditionsService`
  and update its interface, generator contract, base class, subclasses, and
  public methods to use condition-attaching terminology.
- [ ] Remove `DataTypeCheckCondition` creation from the service and generators,
  including the no-match default. No matching generator returns no supplemental
  conditions.
- [ ] Remove the `addDataTypeCheckCondition` option from registration methods,
  generator constructors, and interfaces.
- [ ] Keep `enabled` scoped to supplemental conditions. Preserve Lookup-Key
  registration, lazy loading, and the behavior of the attached conditions.
- [ ] Update service wiring and all references, including `IJivsServices`,
  `JivsServices`, minimal/testing service factories, built-in registrations,
  and `starter_code/create_JivsServices.ts`. Remove old names rather than
  retaining compatibility aliases.
- [ ] Test generator outputs, registration, lazy loading, disabled/no-match
  behavior, and the absence of generated native guards.
- [ ] Document in user guides (could occur later)  

### 5. Make `FieldValueHost` own guard creation and ordering

- [ ] Replace category-based guard detection with an actual
  `DataTypeCheckCondition` check. Reuse an explicitly configured guard; create
  one when absent, regardless of service state or other validators' categories.
- [ ] Request and attach supplemental Lookup-Key conditions independently of
  the guard. A disabled service or unmatched key adds no supplemental
  conditions and never removes the guard.
- [ ] Ensure the guard is first among `DataTypeCheck` validators whether it was
  explicit or generated. Keep `Require` validators ahead of that category.
  Ensure ordering does not depend solely on insertion order before sorting.
- [ ] Preserve the guard's existing message resolution, default Severe
  behavior, explicitly configured severity, and customization behavior.
- [ ] Test explicit/category-only validators, enabled/disabled/unmatched
  service paths, supplemental conditions, ordering, messages, severity, and
  generated-condition logging in `FieldValueHost` and validator-order tests.
- [ ] Document in user guides (could occur later)  

### 6. Verify the server-side protection path

- [ ] Add the missing end-to-end case: `ModelReader` supplies an incompatible
  native value, manager validation reports the guard issue, and the manager's
  save gate blocks progression.
- [ ] Confirm the parser `InjectedError` path does not produce a duplicate
  native-type issue.
- [ ] Run the focused engine and builder tests, compile both packages, and
  search for stale generator/service names and the removed option.

[ ] Finish User-facing documentation.

## Open items

### Illegal-input signal

Separately consider adding a machine-readable result, such as an
`illegalInput` indicator in `ValidationState`, when the native-value type check
rejects a value. A server could use that signal when deciding how to respond
to untrusted or corrupted input. Keep this separate from ordinary validation
failures, such as a RegExp mismatch or a numeric value failing
`IntegerCondition`. A failed `DataTypeCheckCondition` is the issue that
identifies an illegal native value and can be mapped by the application to
HTTP 500; any additional `ValidationState.illegalInput` signal remains a
separate decision. The application, not the engine, chooses the HTTP status.

## Decisions to make

1. **Unknown Lookup Key timing:** The engine should throw when no
   `DataTypeIdentifier` can be resolved. At what point after lazy loading and
   fallback lookup should it surface that configuration error? This timing can
   be settled during implementation.

## Focused test cases

- An explicitly configured RegExp validator does not let a non-string native
  value pass unnoticed.
- A validator condition other than `DataTypeCheckCondition` does not suppress
  guard generation, even if its category is `DataTypeCheck`; only an existing
  `DataTypeCheckCondition` prevents creating a duplicate guard.
- An explicitly configured numeric condition such as `IntegerCondition`
  receives its companion type check first: an incompatible native value is
  rejected by `DataTypeCheckCondition`, while a compatible numeric non-integer
  passes the guard and reaches the integer rule.
- `DataTypeCheckCondition` runs first among DataTypeCheck-category validators,
  whether explicitly configured or automatically created; Require validators
  remain ahead of it.
- With the Lookup Key condition generator service disabled and no explicit
  `DataTypeCheckCondition`, `FieldValueHost` still creates the native-value
  guard; no supplemental conditions are generated.
- With the service enabled, its Lookup-Key-specific conditions are added
  independently of whether the guard was explicit or automatically created.
- With no matching Lookup Key generator, the service returns no supplemental
  conditions while `FieldValueHost` still ensures the guard.
- The service and its base generators never create a
  `DataTypeCheckCondition`; the obsolete `addDataTypeCheckCondition` option is
  removed.
- Assigning an enabler to a validator whose condition is
  `DataTypeCheckCondition` throws.
- Setting `enabled: false` on a validator whose condition is
  `DataTypeCheckCondition` throws in `Validator.validate()`.
- Nesting `DataTypeCheckCondition` inside `WhenCondition` or another composite
  condition throws.
- A non-nullable field rejects null; a nullable field accepts null and allows
  later validators to run.
- `nullable(dataType)` with `nullable: true` is accepted; explicitly supplying
  `nullable: false` alongside it throws.
- A custom data type Lookup Key resolves to its registered `DataTypeIdentifier`
  directly or through a fallback; an unresolved key throws after the selected
  resolution steps.
- The generated and explicitly configured paths retain the selected message,
  severity, and customization behavior.
- During-edit validation skips `DataTypeCheckCondition`; ordinary validation
  evaluates it.
