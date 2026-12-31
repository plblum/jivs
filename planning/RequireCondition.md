# RequireCondition

## Idea

Rework `RequireTextCondition` into a general `RequireCondition` that supports
both string and non-string native values. This provides one required rule for
most fields rather than requiring `.notUndefined().notNull()` for non-strings.

Introduce `NotUndefinedCondition` as a separate, more specific condition for
cases that only need to reject `undefined`. Keep `NotNullCondition` for cases
that specifically need to reject `null`.

This is an alternative to the combined approach in
[NotUndefinedCondition](./NotUndefinedCondition.md), not an additional rule
to apply alongside it.

## Proposed behavior

For native-value evaluation:

| Value | Proposed result |
| --- | --- |
| `undefined` | `NoMatch` |
| `null` | `nullValueResult`, defaulting to `NoMatch` |
| Empty string | `emptyStringResult`, proposed to default to `NoMatch` |
| Non-empty string | `Match` |
| Other non-null values, including `0` and `false` | `Match` |

`emptyStringResult` would offer the same result choices as `nullValueResult`,
independently of it. Type compatibility remains the responsibility of
`DataTypeCheckCondition`. In a FieldValueHost, the native-value guard runs
first; a non-nullable `null` is rejected there before a required condition
can apply its `nullValueResult`.

`NotUndefinedCondition` rejects `undefined` without also rejecting `null`.
The result it returns for `null` remains an open detail in the earlier plan.

## Decisions

- **Trimming:** The existing `trim` option applies only during editing. Decide
  whether the new condition also trims native strings before applying
  `emptyStringResult`; doing so changes the current result for whitespace-only
  native strings.
- **During editing:** Jivs evaluates text without parsing it during an edit, so
  the native value may be stale or undefined. Decide how `emptyStringResult`
  applies to edit text, including for fields whose native values are not
  strings and when `nullValueResult` differs from `emptyStringResult`.
- **Naming and compatibility:** Decide the builder name, condition type, and
  migration strategy for existing `RequireText` classes, configurations,
  builder calls, error codes, message registrations, and applications.
- **Existing plan:** Decide how required non-string fields and Expo examples
  should use `RequireCondition` versus the separate conditions. `ModelReader`
  still skips missing and undefined properties; this proposal does not change
  its behavior.

## Work

1. Resolve the decisions above, then implement the conditions, builder support,
   registrations, messages, and affected call sites. Review the documented code.
2. Update and add focused tests for native and edit values, both configurable
   results, type-guard and parser-error precedence, conditional validation,
   and builder integration. Review the tests.
3. Reassess Expo's initial values and update user documentation with the author.
