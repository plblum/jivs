# Enabled State and ModelWriter Planning

## Purpose and status

Explore two related but independent features prompted by the MarketingLife Expo Registration form:

1. Notify field presentations when a ValueHost's effective enabled state changes, so an application can hide or show a field container without a custom value-change callback.
2. Treat disabled values as unavailable and define how ModelWriter handles `undefined`.

This is a working plan for discussion. API names, defaults, and unresolved behavior are not approved implementation decisions. The two features can be designed and implemented separately; neither should require the other.

## The Expo use case

[`ExpoFormRules`](../packages/jivs-ui-demos/dom/marketinglife-expo/ExpoFormRules.ts) gives `HomeState` an enabler condition based on `HomeCountry`. A United States address enables the state field; an unknown or non-US country disables it.

Today [`installHomeStateBehavior`](../packages/jivs-ui-demos/dom/marketinglife-expo/expoRegistration.ts) listens for country changes, hides or shows the state row, and resets the disabled state value to `null`. The reset prevents a previously entered state from being transferred to the model. The desired Jivs story is to express the dependency through configuration, have a field presentation handle visibility, and control model output independently through ModelWriter.

These are different responsibilities: disabling a ValueHost does not have to erase its value, and hiding a field should not itself determine what is written to a model.

## 1. Enabled-state notifications and presentation

### Current behavior

- [`isEnabled()`](../packages/jivs-engine/src/ValueHosts/ValueHostBase.ts) evaluates the enabler condition on demand. An explicit `setEnabled(false)` overrides the enabler; `setEnabled(true)` allows the enabler to determine the effective state. The enabler's result does not itself update instance state or send a notification.
- [`validationStatus`](../packages/jivs-engine/src/ValueHosts/ValidatableValueHostBase.ts) reports `ValidationStatus.Disabled` when the ValueHost is disabled. `setEnabled(false)` also calls `clearValidation()`, which notifies only if validation data changed. Enabling does not guarantee a field validation notification.
- The manager notifies other validatable ValueHosts after a value change, but [`otherValueHostChangedNotification()`](../packages/jivs-engine/src/ValueHosts/ValidatableValueHostBase.ts) is oriented toward validator dependencies and can return before checking them. The ValueHost's own enabler is not currently a reliable source of enabled-state notifications.
- [`FieldPresentationInstaller`](../packages/jivs-dom/src/FieldPresentations/FieldPresentationInstaller.ts) applies the current validation state on installation. Later, [`FieldValidationDispatcher`](../packages/jivs-dom/src/Dispatchers/FieldValidationDispatcher.ts) routes validation-state callbacks to field presentations.
- [`FieldContainerPresentation`](../packages/jivs-dom/src/FieldPresentations/FieldContainerPresentation.ts) already targets a field container, but currently manages validation-related classes; it does not hide a disabled field.

### Proposed direction

Use the existing field validation-state notification, including its computed `Disabled` status, as the candidate route to presentations. Notify when the **effective** enabled state changes, whether caused by `setEnabled()` or by an enabler dependency. Avoid duplicate callbacks when another part of the same operation already reports the resulting state.

For `setEnabled()`, compare the effective state before and after the operation. In particular, setting it to `true` does not necessarily enable the host if its enabler still returns disabled. Preserve the existing validation-clearing behavior unless a separate design decision changes it.

For enablers, identify the fields whose changes affect a host and arrange for the affected host to re-evaluate and report its state. The earlier suggestion was a `dependencyValueHostNames` list on the changed field naming dependents. Existing uses of that name, such as a [`CalcValueHost`](../packages/jivs-engine/src/Interfaces/CalcValueHost.ts), instead name the *inputs* a host depends on. Decide whether to use that existing direction, a differently named reverse list, condition dependency gathering, or another approach; do not silently give the existing name the opposite meaning.

The changed source value has already been updated by the time other hosts are notified. Evaluating the enabler only at that point cannot establish its previous result. A transition-based design therefore needs a reliable earlier baseline or another notification strategy. Consider initialization, restored state, suppressed notifications, repeated changes, and conditions affected by inputs other than a ValueHost value.

Add or configure an **opt-in** field presentation behavior that hides the container when disabled and shows it when enabled. Decide whether that belongs in the existing container presentation, a specialized presentation, or another existing extension point. Disabling a field must not hide every container by default. Initial installation and later transitions must agree, while preserving the container's existing validation presentation behavior.

### Why not reuse `lastStatus`?

[`lastStatus`](../packages/jivs-engine/src/Interfaces/ValidatableValueHostBase.ts) currently supports the corrected flag. In practice, [`setInstanceStateStatus()`](../packages/jivs-engine/src/ValueHosts/ValidatableValueHostBase.ts) retains the last completed validation status while the current status is `NeedsValidation`, then consumes it when another status is set.

Storing the pre-disabled status there would conflict with that lifecycle. In addition, `clearValidation()` clears issues, corrected state, and pending validation data; restoring only an earlier `Invalid` status would not restore the associated issues. The computed status plus notification approach avoids treating a validation result as a saved enabled-state snapshot. If that approach proves unsuitable, revisit the state model as a deliberate design decision rather than overloading `lastStatus`.

### Decisions and checks

- How are enabler dependencies declared or discovered, and how are their notifications routed without interfering with existing validation or calculation dependencies?
- How is a previous effective state established and refreshed, including initial installation, restored state, suppressed notifications, explicit overrides, and changes with no actual transition?
- Should dependency-driven disablement clear validation as `setEnabled(false)` does, or retain today's different behavior? What should happen on re-enabling, including pending async validation and external issues?
- How should notification ordering, re-entrant changes, repeated calls, and cycles be handled? Preserve existing callback suppression and manager-level notification contracts.
- Which opt-in presentation mechanism best supports the Expo container while preserving existing presentation classes and customizations?

## 2. Disabled values in ModelWriter

This section records the earlier proposal. The revised direction in section 3 supersedes its proposed option and related decisions.

### Current behavior

[`ModelWriter`](../packages/jivs-engine/src/ReaderWriter/Writer_classes.ts) uses [`ValueRulesWriterBase`](../packages/jivs-engine/src/ReaderWriter/WriterBase.ts). It reads the FieldValueHost's retained native value regardless of whether the host is enabled, then applies its `writerRule` if present. Without a rule, an `undefined` native value is skipped.

[`WriterOptions.filter`](../packages/jivs-engine/src/Interfaces/ReaderAndWriter.ts) filters the bulk `write()` operation, but not a direct `writeField()` call. A filter can skip disabled fields, but cannot by itself write `undefined` instead, and using the single `writerRule` for disabled handling would displace other value adaptation rules.

Expo has a concrete precedence concern: `DiscountCode` is UI-only and uses an `always` / `skip` writer rule in [`ExpoFormRules`](../packages/jivs-ui-demos/dom/marketinglife-expo/ExpoFormRules.ts). An unconditional disabled-field override must not accidentally defeat an exclusion without that consequence being an explicit decision.

### Proposed option

Offer a ModelWriter option with three behaviors for disabled fields:

| Behavior | Intended effect |
| --- | --- |
| Write actual value | Write the retained value using the normal writer-rule behavior. |
| Write `undefined` | Assign `undefined` rather than the retained value. |
| Skip | Do not write the property; leave any existing destination value untouched. |

Enabled fields continue to use their existing writer rules. The option should not require an array of `readerRule` or `writerRule` entries. The exact option name, owning options interface, and default remain open. No external users depend on the present behavior, but repository consumers still need to be considered.

Writing `undefined` is not the same as skipping: it can replace an existing value or create an own property on a plain object. JSON serialization commonly omits object properties whose value is `undefined`, but that does not make the in-memory results identical. Nor is `undefined` the `null` currently written by Expo's reset: confirm the intended submitted-model and server behavior before removing the reset.

### Decisions and checks

- Does disabled-field handling take precedence over `writerRule`, or can a rule still exclude a field? In particular, define the behavior of an always-skip rule and rules that transform or skip `undefined`. Avoid describing “write `undefined`” as unconditional if a rule may override it.
- Should the option apply equally to bulk `write()`, direct `writeField()`, and the public `setValueWithRule()` entry point? Clarify its relationship to the existing bulk-only filter.
- Choose the default and determine how [`SubmitterBase.resolveWriterOptions()`](../packages/jivs-engine/src/Workflows/SubmitterBase.ts) and Expo's separate bypass writer receive the intended setting.
- Check empty and prepopulated destinations, missing or nested properties, `null` and `undefined` source values, and existing rules. Respect the writer's existing destination resolution and logging contracts.
- Confirm that disabling retains the field value, that re-enabling makes it available again, and that the writer does not change the ValueHost.

## 3. Revised design: disabled values and ModelWriter

### Problem

A disabled ValueHost retains its value and currently exposes it through `getValue()` and `getTextValue()`. ModelWriter can therefore transfer a disabled field's value to the output model. Expo works around this by resetting HomeState in application code.

### Solution

- A disabled ValueHost has no available value: `getValue()` and `getTextValue()` return `undefined`, whether disabled explicitly or by an enabler. Retain the stored values so they are available again when enabled.
- An enabler cannot recursively evaluate its own ValueHost's enabled state, directly or through another ValueHost. Report a configuration error rather than recurse.
- ModelWriter never assigns `undefined`, even when a `writerRule` produces it. Skip the property instead, leaving any existing destination value or default untouched. No override is planned without a concrete need.
- Treat `undefined` alike regardless of why the value is unavailable. Decide whether a writer rule can transform an incoming `undefined`, such as to `null`, before the skip decision.
- Item 1 covers enabled-state transitions, including restoring a retained value to an editor if it was cleared while disabled. Expo can then use configuration for visibility and model output rather than its custom callback. Its output model or writer rule can supply `null` if needed.

### Checklist of work

- [x] Add and test the `isEnabled()` recursion guard and the comparison condition's handling of recursion and a missing second value.
- [ ] Update `getValue()` and `getTextValue()` and their API documentation; review the code, then add focused tests for disabled, enabled, and retained values.
- [ ] Review affected conditions, calculations, and DOM value consumers for the new unavailable-value behavior.
- [ ] Decide writer-rule ordering for incoming `undefined`; update ModelWriter and its API documentation, review the code, then test rules and empty and initialized destinations.
- [ ] Address editor restoration when designing item 1's enabled-state notifications.
- [ ] Revisit Expo's visibility and submission paths after both features are ready, including whether the output should contain `null`.

## Candidate implementation sequence

Work one step at a time and review it before proceeding. Resolve the relevant decisions above before implementation.

1. Agree on the enabled-state notification and dependency design, including validation and async effects.
2. Implement the agreed engine notification behavior and its library API documentation; review the code before adding focused tests.
3. Implement and review the opt-in DOM presentation behavior; then add focused tests for initial and changed states.
4. Implement the revised value and ModelWriter behavior in section 3, reviewing code before adding focused tests.
5. Once both features are ready, revisit Expo's HomeState behavior and submission paths. Verify country changes, retained and submitted values, validation, and both normal and bypass submissions before removing the application callback.
6. Return to the Registration topic's dependent-field examples in [Expo Step 18](../packages/jivs-ui-demos/MarketLife_Expo_Implementation.md). Review user-facing documentation with the owner; the Order topic remains separate.

Tests should cover actual state transitions and non-transitions, dependency-driven and explicit changes, callback behavior, writer-rule precedence, and destination contents. Follow the repository's testing guidance before writing or reviewing tests.
