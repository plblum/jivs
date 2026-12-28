# Illegal Input Reporting

## Status and scope

This design adds an illegal-input classification to issues and a ranked issue
type to manager validation state. It is intended for systems that validate
values received from an external model, such as a server deciding how to
respond to untrusted or corrupted input.

The classification does not change validation, determine whether a model is
saved, or select an HTTP status. The application decides how to respond. An
application may map illegal input to HTTP 400, but that is not an engine rule.

## Proposed contract

Add `IllegalInput` to `IssueType`. A `DataTypeCheckCondition` can classify its
`NoMatch` issue as `IllegalInput` when it rejects a defined native value,
including a non-nullable `null`. Other conditions may also specify any
`IssueType`, and an external issue may be assigned `IllegalInput`.

Add `rankedIssueType` to the manager's `ValidationState`. It summarizes the
types of the issues in that state, using this ranking from highest to lowest:

1. `IssueType.IllegalInput`
2. `IssueType.Failure`
3. `IssueType.Validation`

An issue with an undefined `type` ranks as `Validation`; its own `type` remains
undefined. If there are no issues, `rankedIssueType` is undefined. It is
independent of issue severity, `isValid`, `doNotSave`, and validation run
outcome.

The aggregate is manager-level. Do not add it to `ValidationStateCommon` or
`ValueHostValidationState`. Callers can inspect `issuesFound` to find the
individual issues and their types.

### Null and undefined

`undefined` means there is no native value, not that an incompatible native
value was supplied. It does not produce an `IllegalInput` issue, whether the
condition returns `NoMatch` or returns `Undetermined` because an
`InjectedError` is present.

`null` follows the field's declared nullability:

- If `nullable` is `true`, `DataTypeCheckCondition` accepts `null`; it does not
  produce an illegal-input issue.
- If `nullable` is `false` or omitted, the condition rejects `null` and
  classifies its issue as `IllegalInput`.

This separates data-type acceptance from a user-facing non-null requirement.
When `null` should be accepted as a native value but should still produce a
validation error, configure the field as nullable and use `NotNullCondition`.
The existing [NotNull documentation](../docs/API/Conditions/Conditions_Included_with_Jivs.md#notnull)
already shows this combination; update it as needed to explain the new
classification.

### Examples

Each row assumes the described issue is the only issue in the snapshot.

| Field configuration and native value | Validation result | `rankedIssueType` |
| --- | --- | --- |
| Number field; value is `"not a number"` | Data type check returns `NoMatch` | `IllegalInput` |
| Non-nullable field; value is `null` | Data type check returns `NoMatch` | `IllegalInput` |
| Nullable field; value is `null` | Data type check returns `Match`; no issue | `undefined` |
| Nullable field with `NotNullCondition`; value is `null` | NotNull reports a validation issue | `Validation` |
| Any field; value is `undefined`, without an `InjectedError` | Data type check returns `NoMatch` | `Validation` |
| String field with a RegExp mismatch | Ordinary validation issue | `Validation` |
| Number field with `1.5` and `IntegerCondition` | Ordinary validation issue | `Validation` |

With an `InjectedError`, the type check returns `Undetermined` and the
injected-error validator reports the parser failure separately.

## Snapshot scope

`rankedIssueType` summarizes exactly the `issuesFound` in its manager state
snapshot, including external issues and any retained issues. It is not limited
to conditions evaluated in the latest run. This replaces the earlier proposal
for a boolean based only on the latest run's evaluated guards.

Rank the same issue list used by the snapshot, including its existing group
behavior. Currently, `getIssuesFound(group)` filters validator issues by group
but includes external issues regardless of group, even when their hosts do not
match the selected group. Consequently, those external issues also contribute
to the rank. This feature does not change issue filtering.

The aggregate does not claim that every field was evaluated or that a run
completed successfully; callers must also consider `runOutcome` and the
existing save gate. Disabled hosts and during-edit runs are examples where
the native-value guard may not evaluate.

## Validator ordering

For field hosts, change the validation order to:

1. The injected-error validator, when present.
2. The required top-level `DataTypeCheckCondition` guard.
3. Require-category validators.
4. Remaining validators in their existing category order.

Only the native-value guard moves ahead of Require. Other DataTypeCheck-category
validators, such as RegExp and Integer conditions, remain after Require. This
preserves required-field messages ahead of supplemental pattern and numeric
checks while allowing the guard to classify a rejected native value first.
Keep existing `ConditionCategory` numeric values and preserve relative ordering
within categories.

With the guard's normal Severe severity, a non-nullable `null` now produces an
illegal-input issue before `NotNullCondition` or `RequireTextCondition` can
report a required issue. A nullable `null` passes the guard, allowing a
configured Require validator to report an ordinary validation issue. An
explicitly configured non-Severe guard retains its existing severity semantics
and may allow later validators to run.

This also changes preliminary validation: a non-nullable `null` can now
produce the guard's illegal-input issue where a preceding Require failure
would previously have been suppressed. The injected-error validator stays
first so parser errors retain their existing precedence.

## Implementation

### 1. Extend issue classification

- Add `IssueType.IllegalInput` and document its meaning on `IssueType` and
  `IssueFound.type`. Preserve the existing convention that an omitted type
  means `Validation`.
- Leave `retainFailureIssues` specific to `IssueType.Failure`; do not
  implicitly treat `IllegalInput` as an operational failure.

### 2. Report the type from a condition evaluation

- Add an optional `evaluatedIssueType` property to `ICondition`. It reports
  the type for the most recent evaluation's `NoMatch`; an absent value means
  ordinary validation. Conditions may report any `IssueType`. Define the
  property as read-only to consumers; implementations manage their own state.
- Store this property as transient condition-instance state, not in the
  ValueHost's instance state. Its purpose is to transfer the classification
  from an evaluation to the validator creating that evaluation's issue.
  Once copied to `IssueFound.type`, the issue carries the classification;
  ranking does not read the condition's property.
- A condition instance used for this purpose must belong to one usage. Custom
  condition creators should return a separate instance for each usage rather
  than sharing one between validators.
- Keep `evaluate()` returning `ConditionEvaluateResult`. A condition that uses
  `evaluatedIssueType` must assign or reset it on every evaluation so a previous
  result cannot classify a later one. This also applies to
  `evaluateDuringEdits()` for conditions that implement that interface.
- Have `DataTypeCheckCondition` set `IllegalInput` when it rejects a defined
  native value, including non-nullable `null`. Its `undefined` `NoMatch` must
  remain ordinary validation. Preserve all existing `Match`, `NoMatch`,
  `Undetermined`, and configuration-error behavior; reset the type before
  evaluation so an exception cannot leave a previous result as the latest
  classification.
- In `Validator.validate()`, when the condition returns `NoMatch`, use its
  just-evaluated type when creating the issue. Capture it immediately after
  the synchronous `evaluate()` or `evaluateDuringEdits()` call, before
  logging, message resolution, or other callbacks can reenter validation and
  change the condition's state. Leave ordinary validation issues' `type` unset
  when no type is supplied. Do not use the property for `Match`,
  `Undetermined`, or skipped validation.
- Use the type from the condition actually evaluated by the validator.
  `Validator.condition` unwraps `WhenCondition` to its child. Do not add
  automatic propagation from arbitrary child conditions through composite
  conditions as part of this feature.
- Do not infer the type from a condition's category, issue message, error
  code, severity, or `doNotSave`.

### 3. Preserve external issue alignment semantics

- An external issue that remains external contributes its declared type to
  the aggregate, including `IllegalInput`.
- When a standard synchronous validator replaces an external issue with a
  validator-aligned issue, retain the existing alignment behavior: the
  external type is not carried across. The replacement does not evaluate the
  condition, so treat its type as `Validation` instead of reading a
  potentially stale `evaluatedIssueType`.
- Preserve `AsyncValidator.tryValidatorSwap()` behavior: it copies the
  external issue's type to the aligned issue. This includes `Failure` and
  `IllegalInput`; do not change async alignment to the synchronous policy.
- Preserve existing alignment behavior for messages, severity, and
  `doNotSave`.

### Issue state across restoration

`evaluatedIssueType` itself does not need to survive condition disposal or
manager state restoration. A retained `IssueFound.type` provides the
classification for an existing issue, and a later evaluation supplies a new
classification.

Existing ValueHost state cleanup matches stored issues to configured
validators. An automatically generated data type guard may not appear in
`validatorConfigs`, so its stored issue may be discarded during restoration.
Verify both configured and automatically generated guards. Do not assume that
persisting the condition property would address issue cleanup; if a generated
issue is discarded, the snapshot ranks the issues that remain, and a
subsequent validation can produce the issue again. Resolving any broader
restoration-policy change is separate from this transient property.

### 4. Order the native-value guard before Require

- Update field validator ordering so the top-level native-value guard is
  before Require validators, independently of the remaining DataTypeCheck
  category. Preserve the stable category ordering of all other validators.
- Keep the injected-error validator first; it is inserted separately after
  the configured validators are sorted.
- Change `FieldValueHost.required` to detect the presence of a Require-category
  validator without assuming it is first. Preserve its existing interpretation
  of a Require validator rather than making its enabled state a new criterion.
  This also keeps required indicators and ARIA behavior aligned with the host.
- Update affected ordering and API documentation. The former ordering in
  [Expanding AutoDataTypeCheck Generation](./Expanding%20AutoDataTypeCheck%20Generation.md)
  records the prior design and is superseded by this one.

### 5. Rank manager issues

- Add `rankedIssueType?: IssueType` to `ValidationState`, with the ranking and
  no-issue behavior documented above. Its optional form accommodates existing
  callers and test doubles that construct state objects.
- Add a `ValueHostsManager` member to calculate and return the ranked issue
  type. Its public contract should support the manager's current issues and
  group filtering, while state creation should rank its already retrieved
  issue list. Use an explicit ranking rather than relying on the string
  enum's declaration or lexical order.
- Build the aggregate from the same group-filtered `issuesFound` used in the
  snapshot, avoiding a separate retrieval that could produce a different
  list. Populate it consistently for `validate()`, `currentValidationState()`,
  and manager validation-state notifications, including blocking snapshots.
- The minimal blocking fallback in `ValueHostsManagerValidationOperation`
  has `issuesFound: null`; its ranked type is therefore undefined. A failed
  run does not by itself imply an `IssueType.Failure` issue.
- Preserve `isValid`, `doNotSave`, `runOutcome`, issue collection, and existing
  validation behavior.

### 6. Documentation and verification

- Update the relevant API comments and user documentation, including the
  `nullable` plus `NotNullCondition` pattern. Explain that applications decide
  how to respond to illegal input and that the ranking summarizes issues,
  not whether validation ran successfully.
- Test incompatible defined values, non-nullable and nullable `null`, and
  `undefined` with and without an `InjectedError`. Verify transitions between
  those results do not leak a previous `evaluatedIssueType`, including
  transitions involving evaluation errors.
- Test a custom condition with a non-default type, including during-edit
  evaluation, and ensure the type is captured before a reentrant callback can
  change it.
- Test state capture and restoration for explicitly configured and
  automatically generated guards. Check whether each issue is retained by the
  existing cleanup and, when retained, that its type contributes to the rank.
  Confirm that revalidation classifies a newly produced issue without relying
  on restored condition-instance state.
- Test ordinary RegExp and Integer failures, and `NotNullCondition` on a
  nullable field. They do not become illegal-input issues merely because
  another condition uses the DataTypeCheck category.
- Test ordering with an injected error, the guard, Require validators, and
  supplemental RegExp or Integer validators. Verify that non-nullable `null`
  reaches the guard first, nullable `null` reaches NotNull, and an empty
  required string reports the Require issue before a pattern failure. Cover
  explicitly configured non-Severe guard behavior and preliminary validation.
- Verify `FieldValueHost.required` remains correct with the guard first and
  with an injected-error validator present, as well as when no Require
  validator is configured.
- Test the ranking for no issues, untyped and explicit validation issues,
  failures, illegal-input issues, and mixed types. Include group filtering,
  retained issues, and external issues, including an external issue on a host
  outside the selected group.
- Test external-issue alignment separately: an unaligned external
  `IllegalInput` contributes to the rank; synchronous alignment uses
  `Validation`, not a stale condition result; and async alignment preserves the
  external issue type.
- Verify that snapshots and notifications agree with their own issue lists,
  including the minimal blocking fallback, and that existing issue, save-gate,
  and run-outcome behavior is preserved.

## Configuration policy

Do not add a global opt-in/opt-out setting initially. The classification
follows the field's existing `nullable` contract, and the caller decides what
to do with the result. If a concrete use case later requires manager-specific
classification policy, consider `ValueHostsManager.behaviors` rather than a
flag on `DataTypeCheckCondition`.
