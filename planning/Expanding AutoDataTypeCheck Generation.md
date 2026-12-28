# Expanding AutoDataTypeCheck Generation

## Status and scope

This plan records the design and completed implementation. Steps 1–6 and
the original user-facing documentation updates are complete. The later
illegal-input classification and the revised handling of `undefined` are
reflected below.

The goal is to make native-value type validation effective when values are
assigned directly or read from a model. `DataTypeCheckCondition` is the native-
value check; other conditions may add constraints but do not replace it.
Validation should reject an incompatible native value before other validation
logic can treat it as valid.

The field host owns this guard: the requirement is to ensure an enabled,
top-level `DataTypeCheckCondition` validator and place it before Require
validators and other DataTypeCheck validators. This does not depend on
`DataTypeCheckExtensionService`, which only supplies additional conditions
associated with Lookup Keys.

This does not address calculations or callbacks that may use a malformed value
before validation runs.

## Background and current behavior

Previously, `FieldValueHost` relied on the DataTypeCheck category as evidence
that a native-value check was present, and disabling the generation service
could also prevent the check from being created. A category alone does not
provide that guarantee. For example, `RegExpCondition` returns `Undetermined`
for a non-string value; it is an additional constraint, not a native-value
check.

Likewise, `IntegerCondition`, `PositiveCondition`, and
`MaxDecimalsCondition` use [`NumberConditionBase`](../packages/jivs-engine/src/Conditions/NumberConditionBase.ts)
and have the DataTypeCheck category. `NumberConditionBase` attempts to convert
non-number values to a number; if conversion fails, it returns `Undetermined`.
Their own `NoMatch` results, such as a numeric `1.5` failing
`IntegerCondition`, are additional rule failures, not native-type failures.

`FieldValueHost` now ensures a `DataTypeCheckCondition` independently of
`DataTypeCheckExtensionService`. The service supplies only supplemental
Lookup-Key-associated conditions; the field does not attach those conditions
when the service is disabled, and an unmatched key supplies none. Neither
case is intended to suppress the guard. An existing explicit guard is reused.
A condition merely assigned the DataTypeCheck category does not replace it.

The required guard must be top-level. A `DataTypeCheckCondition` inside a
`WhenCondition` or another composite is not authoritative and does not
replace that guard. Nested conditions are not rejected; they may still
operate. See step 5 for verification of this distinction.

Relevant implementation:

- [`FieldValueHost.generateValidators()`](../packages/jivs-engine/src/ValueHosts/FieldValueHost.ts)
- [`RegExpDataTypeCheckExtension`](../packages/jivs-engine/src/DataTypes/DataTypeCheckExtensions.ts)
- [`StringConditionBase`](../packages/jivs-engine/src/Conditions/StringConditionBase.ts)
- [`Validator.validate()`](../packages/jivs-engine/src/Validation/Validator.ts)

## Current support and verification

Focused tests cover direct native values, nullability, configured and fallback
identifiers, unresolved keys, an explicit RegExp or numeric validator alongside
the guard, extension-service behavior, guard ordering, severity, and
customization. See [`Conditions.test.ts`](../packages/jivs-engine/tests/Conditions/Conditions.test.ts),
[`FieldValueHost.test.ts`](../packages/jivs-engine/tests/ValueHosts/FieldValueHost.test.ts),
[`DataTypeCheckExtensions.test.ts`](../packages/jivs-engine/tests/DataTypes/DataTypeCheckExtensions.test.ts),
and [`DataTypeCheckExtensionService.test.ts`](../packages/jivs-engine/tests/Services/DataTypeCheckExtensionService.test.ts).

Tests also cover `undefined` with and without an `InjectedError`, manager
validation of required and optional fields, and an undefined calculation
result followed by a number. The manager-level parser test confirms that an
injected error produces no duplicate type issue. An end-to-end `ModelReader`
test confirms that an incompatible native value blocks saving. See
[`FieldValueHost.Calculation.test.ts`](../packages/jivs-engine/tests/ValueHosts/FieldValueHost.Calculation.test.ts)
and [`Reader.test.ts`](../packages/jivs-engine/tests/ReaderWriter/Reader.test.ts).

The guard normally has Severe severity and runs after the injected-error
validator and before Require validators. Other DataTypeCheck-category
validators remain after Require. An explicitly configured severity retains
its existing meaning. A `Validator` with a `DataTypeCheckCondition` quietly
forces `enabled` to true rather than throwing for `enabled: false`.

## Lookup-key resolution

The native-value check can only determine compatibility when it can resolve a
`DataTypeIdentifier` for the field's data type Lookup Key, directly or through
its fallback chain. A `DataTypeIdentifier` is registered with the
`DataTypeIdentifierService` and identifies the values supported by its Lookup
Key. For example, `Currency` can resolve through its fallback to the
`DataTypeIdentifier` registered for `Number`. Custom lookup keys therefore
need a registered `DataTypeIdentifier` or a fallback to a Lookup Key with one.

`DataTypeIdentifierService.supports()` returns `undefined` when no identifier
or fallback is found. For a defined, non-null value with a configured Lookup
Key, `DataTypeCheckCondition` logs and throws a configuration error when
`supports()` cannot resolve the key. It does not change `supports()` or
`identify()` for other callers.

An absent data type is a separate case. If `identify()` recognizes a defined,
non-null value, the condition returns `Match` with a warning that compatibility
with an expected type was not verified. If it cannot identify the value, the
condition logs and throws.

Relevant implementation:

- [`DataTypeIdentifierService`](../packages/jivs-engine/src/Services/DataTypeIdentifierService.ts)
- [`IDataTypeIdentifierService`](../packages/jivs-engine/src/Interfaces/DataTypeIdentifierService.ts)
- [`LookupKeyFallbackService`](../packages/jivs-engine/src/Services/LookupKeyFallbackService.ts)
- [`DataTypeCheckCondition`](../packages/jivs-engine/src/Conditions/ConcreteConditions.ts)

## Expected condition results

The `DataTypeCheckCondition` is required on every `FieldValueHost` to be
validated. It is always the native-value check.

For the native-value check (`DataTypeCheckCondition`):

- A compatible defined, non-null value returns `Match`.
- An incompatible defined, non-null value returns `NoMatch` and classifies
  the issue as `IllegalInput`.
- `null` returns `NoMatch` by default. It returns `Match` when the field is
  explicitly declared nullable. A rejected null is `IllegalInput`.
- `undefined` returns `Undetermined`, regardless of whether an
  `InjectedError` is present. It does not produce a type issue.
- A configured but unresolvable Lookup Key throws for a defined, non-null
  value, as described above.

These rules supersede the earlier proposals for null and undefined in
[DataTypeCheck native value check](./DataTypeCheck%20native%20value%20check.md)
and the undefined behavior in [Illegal Input Reporting](./illegal%20input%20reporting.md).

## Undefined and parser errors

Before `InjectedError` existed, `DataTypeCheckCondition` treated an undefined
native value as `NoMatch`: a parser could set the text and leave the native
value undefined to indicate a conversion failure. When native-value type
validation was expanded, that rule was retained for undefined values without
an injected error. This also reported legitimate absences, including a
calculation that intentionally has no result, as type errors.

The condition now checks type compatibility rather than inferring a parsing
failure from absence. `undefined` means there is no native value to check; it
is different from `null` and the empty string. A parser that cannot resolve a
value is responsible for providing an `InjectedError`. Its validator runs
first and reports that error and its message. Code performing conversion
outside the parser can likewise supply an injected error when assigning the
value.

`Undetermined` does not itself produce an issue or establish that a value is
valid. `RequireTextCondition` and `NotNullCondition` also return `Undetermined`
for undefined; they continue to evaluate null and, for RequireText, the empty
string according to their existing rules. If no other issue or blocking state
exists, an undefined field can therefore leave `doNotSave` false, even when a
Require validator is configured. To reject absence through validation, use a
condition specifically designed to check for it.

An unreported parser or calculation failure, or a direct assignment of
undefined without an error, is not distinguishable from intentional absence
by the native-value guard. Applications must report such failures separately
when they need to block saving. Likewise, a server requiring model-property
presence needs a separate presence check: `ModelReader` can leave an initial
or existing value unchanged when a property is missing or undefined without
a reader rule. The type guard still rejects an incompatible defined value,
such as a string assigned to a Currency field.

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

- The required guard is top-level; a nested `DataTypeCheckCondition` does not
  count as that guard. Rejecting nested conditions was considered and will
  not be implemented.
- `Validator.enabled` and `setEnabled(false)` quietly keep a
  `DataTypeCheckCondition` enabled. This rule is based on the actual
  condition, not the category of another condition.
- The injected-error validator precedes the guard, which precedes Require.
  Other DataTypeCheck-category validators remain after Require.
- `DataTypeCheckCondition` does not implement
  `IEvaluateConditionDuringEdits`. During-edit validation skips it; ordinary
  validation evaluates it.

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
- [X] Document in user guides (subject to the final documentation overhaul).

### 2. Implement native-value check semantics and strict type resolution

- [X] Make `DataTypeCheckCondition` read nullability from its `FieldValueHost`:
  `null` is `NoMatch` by default and `Match` when nullable.
- [X] Initially preserve the existing `undefined` behavior; subsequently
  revise it to return `Undetermined` whether or not an `InjectedError` is
  present, as described above.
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
- [X] Document in user guides (subject to the final documentation overhaul).

### 3. Enforce the required guard's validator constraints

- [X] Keep a `DataTypeCheckCondition` enabled: the `enabled` getter and
  `setEnabled(false)` quietly ensure it remains true. Do not apply this rule
  to other conditions merely because of their category.
- [X] Keep the guard out of during-edit evaluation; verify that ordinary
  validation evaluates it and `duringEdit` skips it.
- [X] Test enabled-state handling and during-edit behavior.
- [X] Document in user guides (subject to the final documentation overhaul).

### 4. Refactor the Lookup-Key condition-attaching service

- [X] Rename `DataTypeCheckGeneratorService` to `DataTypeCheckExtensionService`
  and `DataTypeCheckGenerator` to `DataTypeCheckExtension`.
- [X] Remove automatic `DataTypeCheckCondition` creation from the service and
  built-in extensions, including the no-match default. No matching extension
  returns no supplemental conditions.
- [X] Remove the `addDataTypeCheckCondition` option from registration methods,
  extension constructors, and interfaces.
- [X] Keep `enabled` scoped to supplemental conditions. Preserve Lookup-Key
  registration, lazy loading, and the behavior of the attached conditions.
- [X] Update service wiring and references, including `IJivsServices`,
  `JivsServices`, minimal/testing service factories, built-in registrations,
  and `starter_code/create_JivsServices.ts`. Remove old names rather than
  retaining compatibility aliases.
- [X] Test extension outputs, registration, lazy loading, disabled/no-match
  behavior, and the absence of generated native guards.
- [X] Complete the user-facing documentation overhaul.

### 5. Make `FieldValueHost` own guard creation and ordering

- [X] Replace category-based guard detection with a
  `DataTypeCheckCondition` instance check. Reuse an explicit guard or create
  one when absent, independently of other validators' categories and service
  state.
- [X] Verify that only a top-level guard counts. `FieldValueHost` checks
  `validator.condition`, while `Validator.condition` unwraps a
  `WhenCondition` to its child. A child is not authoritative under the
  agreed rule; do not reject nested conditions as a substitute.
- [X] Request and attach supplemental Lookup-Key conditions independently of
  the guard. A disabled service or unmatched key adds no supplemental
  conditions and never removes the guard.
- [X] Place the explicit or generated guard before Require and the other
  DataTypeCheck validators, with the injected-error validator first. This
  ordering supersedes the original Require-before-guard design.
- [X] Preserve the guard's existing message resolution, default Severe
  behavior, explicitly configured severity, and customization behavior.
- [X] Test explicit/category-only validators, enabled/disabled/unmatched
  service paths, supplemental conditions, ordering, messages, severity, and
  generated-condition logging in `FieldValueHost` and validator-order tests.
- [X] Complete the user-facing documentation overhaul.

### 6. Verify the server-side protection path

- [X] Add the missing end-to-end case: `ModelReader` supplies an incompatible
  native value, manager validation reports the guard issue, and the manager's
  save gate blocks progression.
- [X] Confirm the parser `InjectedError` path does not produce a duplicate
  native-type issue.
- [X] Run the focused engine and builder tests, compile both packages, and
  search for stale generator/service names and the removed option.

- [X] Finish user-facing documentation.

The removed names remain in the historical changelog, this plan's rename
checklist, and the explicitly obsolete `docs/Jivs_API.md`.

## Illegal-input classification

The subsequent [Illegal Input Reporting](./illegal%20input%20reporting.md)
design added `IssueType.IllegalInput` and the manager snapshot's
`rankedIssueType`. An incompatible defined value, including non-nullable
null, is classified as `IllegalInput`; undefined produces no type issue.
Ordinary failures such as a RegExp mismatch or an `IntegerCondition` failure
are not classified as illegal input by the native-value guard. The
application, not the engine, decides how to respond to an issue.
