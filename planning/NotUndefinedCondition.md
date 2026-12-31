# NotUndefinedCondition

## Issue

`DataTypeCheckCondition` now returns `Undetermined` for an `undefined` native
value, allowing other validators to evaluate it. A required non-string field
therefore needs its own way to reject `undefined`. This surfaced in the Expo
demo, where `ModelReader` skips undefined model values and the empty model
leaves fields unassigned.

## Solution

Introduce `NotUndefinedCondition` as a companion to `NotNullCondition`:

- `NotUndefinedCondition` returns `NoMatch` for `undefined`.
- Restore `NotNullCondition` to return `NoMatch` for `null` and `Undetermined`
  for `undefined`.
- Use `.notUndefined().notNull()` when both values should be rejected.
- Keep `RequireTextCondition` rejecting `undefined`, `null` by default, and
  the empty string. Its `nullValueResult` still applies only to `null`.

These are separate validators and may have separate messages. A field must be
nullable for `NotNullCondition` to report an ordinary required issue for
`null`; otherwise the native data-type guard rejects it first.

`ModelReader` still skips missing and undefined properties by default. On a
reused manager, that can leave a previous value in place; the new condition
does not change reader behavior.

## Work

1. Implement and document the new condition, condition type, builder methods,
   factory registrations, and usable error and summary messages. Restore the
   previous `NotNullCondition` behavior. Review existing `notNull()` uses and
   add `notUndefined()` where both checks are intended, including examples and
   the Expo payment rules. Review the code before proceeding.
2. Update and add focused tests for both conditions, the builder, and their
   use together in validation. Cover parser-error precedence, conditional
   validation, and required versus optional undefined fields. Review the
   tests before proceeding.
3. Reassess the Expo model's `initialValue: null` settings with the new
   behavior, including model writing and the payment dialog, which does not
   initially read a payment model. Update user documentation with the author.

## Open detail

Decide whether `NotUndefinedCondition` returns `Match` or `Undetermined` for
`null`. Neither reports an error, but the result matters when the condition is
used inside a composite condition.
