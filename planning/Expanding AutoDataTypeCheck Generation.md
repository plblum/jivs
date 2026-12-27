# Expanding AutoDataTypeCheck Generation

## Status and scope

This plan records the current design, implementation status, and remaining work.
Steps 1–3 are implemented. The service and field-host changes in steps 4–5
are implemented and have focused tests, with the top-level guard distinction
noted in step 5 still to be verified. The server-side scenario in step 6 and
the user-facing documentation overhaul remain open.

The goal is to make native-value type validation effective when values are
assigned directly or read from a model. `DataTypeCheckCondition` is the native-
value check; other conditions may add constraints but do not replace it.
Validation should reject an incompatible native value before other validation
logic can treat it as valid.

The field host owns this guard: the requirement is to ensure an enabled,
top-level `DataTypeCheckCondition` validator and place it first within the
DataTypeCheck category. This does not depend on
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
operate. See step 5 for the remaining verification of this distinction.

Relevant implementation:

- [`FieldValueHost.generateValidators()`](../packages/jivs-engine/src/ValueHosts/FieldValueHost.ts)
- [`RegExpDataTypeCheckExtension`](../packages/jivs-engine/src/DataTypes/DataTypeCheckExtensions.ts)
- [`StringConditionBase`](../packages/jivs-engine/src/Conditions/StringConditionBase.ts)
- [`Validator.validate()`](../packages/jivs-engine/src/Validation/Validator.ts)

## Current support and remaining verification

Focused tests cover direct native values, nullability, configured and fallback
identifiers, unresolved keys, an explicit RegExp or numeric validator alongside
the guard, extension-service behavior, guard ordering, severity, and
customization. See [`Conditions.test.ts`](../packages/jivs-engine/tests/Conditions/Conditions.test.ts),
[`FieldValueHost.test.ts`](../packages/jivs-engine/tests/ValueHosts/FieldValueHost.test.ts),
[`DataTypeCheckExtensions.test.ts`](../packages/jivs-engine/tests/DataTypes/DataTypeCheckExtensions.test.ts),
and [`DataTypeCheckExtensionService.test.ts`](../packages/jivs-engine/tests/Services/DataTypeCheckExtensionService.test.ts).

The condition-level test confirms that an undefined value with an
`InjectedError` returns `Undetermined` so the injected-error validator can
report the parser failure. The manager-level no-duplicate-issue path remains
to be confirmed.
The end-to-end `ModelReader` to manager save-gate scenario also remains open.

The guard normally has Severe severity and runs first in the DataTypeCheck
category, after Require validators. An explicitly configured severity retains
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
- An incompatible defined, non-null value returns `NoMatch`.
- `null` returns `NoMatch` by default. It returns `Match` when the field is
  explicitly declared nullable.
- An undefined value with an `InjectedError` returns `Undetermined`; the
  injected-error validator reports the parser error.
- An undefined value without an `InjectedError` returns `NoMatch`.
- A configured but unresolvable Lookup Key throws for a defined, non-null
  value, as described above.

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

- The required guard is top-level; a nested `DataTypeCheckCondition` does not
  count as that guard. Rejecting nested conditions was considered and will
  not be implemented.
- `Validator.enabled` and `setEnabled(false)` quietly keep a
  `DataTypeCheckCondition` enabled. This rule is based on the actual
  condition, not the category of another condition.
- Within the DataTypeCheck category, the guard precedes other validators;
  Require remains ahead of the category.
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
- [ ] Complete the user-facing documentation overhaul.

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
- [X] Place the explicit or generated guard before other DataTypeCheck
  validators and keep Require validators ahead of that category. The field
  moves the guard to the front before the stable category sort.
- [X] Preserve the guard's existing message resolution, default Severe
  behavior, explicitly configured severity, and customization behavior.
- [X] Test explicit/category-only validators, enabled/disabled/unmatched
  service paths, supplemental conditions, ordering, messages, severity, and
  generated-condition logging in `FieldValueHost` and validator-order tests.
- [X] Complete the user-facing documentation overhaul.

### 6. Verify the server-side protection path

- [ ] Add the missing end-to-end case: `ModelReader` supplies an incompatible
  native value, manager validation reports the guard issue, and the manager's
  save gate blocks progression.
- [ ] Confirm the parser `InjectedError` path does not produce a duplicate
  native-type issue.
- [ ] Run the focused engine and builder tests, compile both packages, and
  search for stale generator/service names and the removed option.

- [ ] Finish user-facing documentation.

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
