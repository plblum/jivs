# jivs-ui-demos planning

We are building the jivs-ui-demos package. It reflects user facing web demos that reflect the features of jivs-dom and other jivs modules.
[Jivs-dom](../../planning/Jivs-DOM_Implementation_Design.md) is the main source of documentation for jivs-dom itself.
This document - planning.md - is the work for jivs-ui-demo itself.

## Goals
- Show jivs-dom HTML and CSS driven by the real Jivs engine.
- Let visitors change configuration (state, messages, editor, presentation) and see the result.
- Show popup error presentations (`PopupErrorMessageDisplayPresentation`) with a real `IPopupMechanism` (Tippy).
- Demonstrate the complete submission lifecycle, including client-side pre-submit work and server-side validation.
- Positioning of popups is the job of Tippy/Popper. We only verify it happens.

## Decisions
1. **Separate workspace** (`packages/jivs-ui-demos`, private), not inside jivs-dom, so jivs-dom has no reference to Tippy.
2. **CSS SSOT**: import `@plblum/jivs-dom/assets/jivs-dom.css` through the workspace symlink. No duplicate to sync.
3. **Starter code is copied, not synced**: `src/jivs-setup/create_JivsServices.ts` and `configureJivsDom.ts`. The files have a header saying they diverge; edits are marked `DEMO:`. Changes to the originals in `starter_code/` are applied manually. (The user has already cleaned up eslint issues in both the originals and these copies.)
4. **Multi-page Vite site**: one HTML entry per area so React and Angular pages can be added.
5. **SimpleDom** is used for jivs-dom (`SimpleDomElementCollector`, `FormInstaller`).
6. **Vite 6.3.5 pinned**: Vite 8 (rolldown) fails on Node v22.1.0.
7. **jivs-dom publishing**: `files` whitelist (`build`, `assets`, `Implementing_IPopupMechanism.md`) added to jivs-dom's package.json. No `exports` map, since other packages deep-import `build/...`.
8. **No automated browser tests** (Playwright declined). Unit tests skipped for now.

## Hosting plan
- **Web deployment**: Create a GitHub Actions workflow that builds the web app and deploys its production files to a designated folder on the IIS server. Use [the TypeDoc deployment workflow](../../.github/workflows/github-action-typedoc.yml) as a reference for transferring files. IIS setup may be separate from this deployment work; confirm the target folder and protect unrelated server files during synchronization.
- **Submission simulation**: use a clearly identified local server stand-in, allowing the site to remain static on shared IIS hosting.
- Dev: `vite.config.ts` proxies `/api` to `http://localhost:3000`.

## Engine notes found while building
- Each validator on a field needs a unique `errorCode`; error messages are cached by errorCode.
- All Error-severity validators run. Only Severe stops the chain.
- Editor presentation names are the library defaults (`inputEditor`, `checkboxEditor`, `radiobuttonsEditor`, `selectEditor`, `textareaEditor`, `fileInputEditor`, `wrapped*Editor`).
- `FormInstaller.install(vhm, collector, useTextValue = true, useNativeValue = false)`. Roles via `data-jivs-role`: editor, error, label, required, container, summary, submit, aria-error. `data-jivs-presentation` names a registered presentation.

## Status
- Done: scaffold, setup copies with Tippy, playground with 11 specimens (6 inline, 5 popup).
- Playground editor issues are fixed and verified in a browser for all 5 editors x invalid/validated/corrected. Lessons:
  - Stale messages: the cause was `ValueHostRulesBase` caching, which retained the previous builder config. It is fixed in `PlaygroundRules`. Per-rebuild fresh services were only a workaround that masked it and have been removed. JivsServices and JivsDomServices are stateless.
  - Radio buttons of a group must share one parent (siblings with the same name). Use `<input>` + `<label for>` pairs, never inputs nested in labels.
  - The checkbox text value is the input's `value` attribute, so the playground sets `value="true"` for a Boolean field.
  - `corrected` is set only by the validation that moves Invalid to Valid. Do not call `validate()` again after the valid entry, because it clears the flag. The editor's change event already validates.
  - `regExp` defaults to Severe (Category DataTypeCheck), which stops later validators. The playground sets `severity: ValidationSeverity.Error` so multiple messages show.
  - `::after` indicators (jivs-validated, jivs-corrected, jivs-required) do not render on input/select/textarea. The playground puts validated/corrected on the Required Indicator (empty span, content from `::after` only), placed between editor and error. Wrapped editor presentations are the alternative.
- Open: the top controls (state/messages/editor) may become a presentation-name or description picker.
- Old emulated playground at `packages/jivs-dom/website/playground-preview/` is still present. Retire once the live playground is accepted.

## Playground rework (done, items 5 and 6 deferred)
1. Done: control panel starts with an example dropdown (grouped Inline / Popup). One example at a time. URL-hash selection is undecided.
2. Done: action buttons Reset (rebuilds the form, clearing editors and validation), Enter invalid value, Enter valid value (both go through the editor change event, so invalid then valid gives Corrected), Validate (`ValueHostsManager.validate()`), Preliminary validate (`validate({ preliminary: true })`, which skips the Require validator).
3. Done: "Allow multiple messages" checkbox.
4. Done: Side by side / Stacked radios, default side by side. Switching only swaps the CSS class.
5. Deferred: popup cleanup still removes `[data-tippy-root]` nodes. It should use presentation `dispose()`. Problem: removing an element does not invoke `dispose()` on the presentation owned through `IJivsElement`, and no suitable DOM event exists. Needs brainstorming.
6. Deferred: debug-level logging option with a new `ILoggingService` that writes to the DOM (a log panel).

Open question: Validate on an untouched empty Text editor shows no "Requires a value." message. Check whether that is engine behavior (field never edited) or a rules issue.

## Demo page design (in progress)

The demo index and separate playground already exist. The four previously planned form examples are replaced by one tradeshow registration and order/payment demo. One form and one `ValueHostsManager` cover the registration and order parts, with a Validation Group for each part. A separate payment dialog has its own form and `ValueHostsManager`.

### Submission lifecycle

The demo should present the complete lifecycle, rather than stopping after client-side validation:

1. The submit button fires an event requesting pre-submit work. That phase includes client-side Jivs validation and other pre-submission actions; it must finish successfully before submitting to the server.
2. The local server stand-in receives the submitted data and validates it using the applicable shared model and business rules. In a real application, client-side success does not replace server-side validation; this simulation does not provide actual server-side security.
3. The client handles the response, including success, field validation errors, and form-level errors, using the existing field presentations and Validation Summary.

Use the implemented submission workflow for this phase. Clearly identify the local stand-in as a simulation, not a network request. The details of the tradeshow request/response contract, stand-in implementation, and other pre-submit actions remain to be designed.

The combined form has one final submission after group validation and demonstrates the full Jivs submission workflow. Promote the shell fixture's split Submit control to reusable demo support so any demo, including Expo, can use it. Its main button runs normal submission; the dropdown immediately runs **Bypass client validation** or **Simulate server error**, as in the fixture. The payment dialog remains a separate form and simulated payment-service transaction, with its own manager and the previously agreed approval/decline and field-error behavior. It validates its manager and calls the simulated processor directly, without mixing card data into the parent order model. Create one application-wide JivsServices instance at startup and share it with the main form, payment dialog, and local server stand-in managers.

**Agreed example scenarios:** a tradeshow attendee event registration and order/payment. The registration model will include first name, last name, job title, home state, home country, company name, company email, business type (`Retail sales`, `Wholesaler`, `Distributor`, `Producer`), and role (`Senior management`, `Sales / business development`, `Marketing`, `Procurement / buying`, `Operations`, `Product / category management`, `Other`). Home state and country represent the attendee's residence, not the business location, to personalize the badge. Both country and state are text inputs. Home state is shown and enabled only for a US home country; an enabler rule will disable its `FieldValueHost` otherwise. State validation accepts case-insensitive two-character codes for the 50 US states, and `reformatTextValue` with a formatter normalizes the state to uppercase. A custom case-insensitive country parser maps supported country forms to full country names for US, CA, MX, and GB. Accepted aliases: `US`, `USA`, `United States`, `United States of America`; `CA`, `Canada`; `MX`, `Mexico`; `GB`, `UK`, `Great Britain`, `United Kingdom`. First name, last name, home country, company name, company email, business type, and role are required; job title is required only when role is `Senior management`, using a `WhenCondition` whose `when` checks the role and whose `then` is `RequireTextCondition`; home state is required only for a US home country. Company email validation checks syntax only.

In the attendee section, place the home country text input after job title, followed by home state; hide and disable state when the country is not US. Clear a previously entered state when the country changes away from the United States; if the visitor returns to the United States, they enter the state again. Use dropdowns for business type and role.

The order/payment scenario is a single registration for a two-day event, with simulated—not real—payment. Each day costs US$10 and has its own checkbox. Both days start selected, and at least one is required. Selecting both gives a 10% discount on the full price, so the two-day total is US$18 before any code discount. Store, display, and process payment amounts in USD. The demo does not convert currency or switch culture based on home country.

Add a form-only `discountCode` field accepting uppercase letters and digits, up to six characters. It demonstrates how the form adapter adds a field with its own validation without adding it to the shared model. After local field validation succeeds, a change handler calls a simulated asynchronous lookup. The example codes are `EXPO5`, `LIFE5`, and `SHOW5`; show them in the field's code-explorer topic. Each returns `{ success: true, value: 5 }`. An unsupported code returns `{ success: false }` and produces a field-specific external issue. The shared model stores the returned amount as `discountFromCode`, not the code itself; the simulated server does not independently verify the code. That amount is `0` when no code discount applies; pending and rejected lookup status is tracked separately. Its ordinary `FieldValueHost` supplies value-change notifications to the dependent calculated fields.

The combined discount is the two-day discount plus `discountFromCode`; total due is the full amount minus that combined discount. For both days and a supported code, the amount is US$20, the combined discount is US$7, and the total due is US$13. Store the day price and two-day discount rate (`0.10`) in `StaticValueHost` constants read by the calculations. The code lookup is not an async Jivs validator: immediately clear the previous discount when the code is edited, ignore earlier responses, and look up a nonempty code after it passes local validation. Manage pending lookups and clearing in the application, and prevent normal submission while the current lookup is unresolved or rejected. The demo-only split Submit alternatives remain available. Retain a rejection until the code changes, and restore its message if later validation clears it without repeating the lookup. The fixed code discount does not need another lookup when the day selection changes; the other calculations still update.

### Calculated fields and read-only displays

The previously planned direct formatting/editor support on `StaticValueHost` and `CalcValueHost` has been superseded. The implemented solution uses a **calculated `FieldValueHost`** for the formatted, validated UI value, backed by a separate `CalcValueHost`. See the as-built [Calculated FieldValueHost Implementation Design](../../planning/Calculated_FieldValueHost_Implementation_Design.md) for full details. The demo has not yet been implemented; this is the integration design:

- Keep the order calculation in a `CalcValueHost`. Its `calcFn` reads the relevant numeric ValueHosts through the manager and returns the total, or `undefined` when it cannot calculate. `getValue()` on the calc evaluates the function on demand; the calculated field's `getValue()` returns its last stored result.
- Give each displayed calculation its own `FieldValueHost` with `calculation: { sourceValueHostName: '...' }` naming the source calc. The field owns the formatter, text value, UI notifications, label, and any validators. It is read-only to ordinary setter calls while still enabled and validatable; `overrideReadOnly: true` is a public escape hatch, not the normal update path. The calculation itself updates the field via its existing formatter/setter flow.
- Configure the source calc's `dependencyValueHostNames` explicitly with the exact, case-sensitive names of **every** host it reads in every conditional branch. Use the config-object overload to supply these dependencies. A changed field named in that list causes its calculated field to recalculate before normal dependent validation; omitted or empty dependency lists do not trigger this automatic refresh. Avoid self-dependencies and reactive cycles.
- The model's `discountFromCode` is an ordinary field updated by the lookup, not a mutable static host. Its value-change notification triggers dependent calculations. The static day price and two-day rate are constants; changing a static host after initialization is not guaranteed to notify calculated fields.
- The combined discount calculation reads the full amount, day selections, two-day rate, and code discount; the total calculation reads the day selections, full amount, and combined discount. If neither day is selected, Amount and Discount are zero, while the total is `undefined` and its placeholder editor displays `n/a` via `calculation.textForUndefined`. Retain any valid discount code and its stored discount amount for when a day is selected again. Use USD for these model values. Do not assume a `CalcValueHost` dependency itself pushes notifications merely because its result would change.
- A calculated field's `calculation.textForUndefined` and `textForUndefinedl10n` configure optional display-only fallback text. When formatting is enabled, an undefined result clears the stored native/text values; the adapter displays the fallback or an empty string, without storing it as field text. Deliberate formatting opt-outs retain prior text, so avoid them for these displays unless that behavior is wanted.
- Use an initially empty or whitespace-only `<span>` with the normal Jivs `editor` role for a non-editable display. The existing `PlaceholderAdapterDefinition`, `PlaceholderTextValueAdapter`, and `PlaceholderPresentation` write formatted text through `textContent` and do not send editor changes; no new `TextValueAdapter` is needed. The UI demos' `configureJivsDom.ts` already registers the placeholder adapter and `placeholderEditor` presentation. Alternatively use a text input supporting native `readonly`; `readonly` is not sufficient for checkbox, radio, or select controls.
- The calculated model fields for amount, combined discount, and total due are displayed and written as USD business properties. Use `writerRule: { when: 'always', then: 'skip' }` for the UI-only code-entry field so it does not extend the shared model.
- Initialize source values and install the display callbacks/editors, then ensure `ValueHostsManager.valuesInitialized()` runs so even an initially undefined calculation is published. Readers normally suppress intermediate notifications and call it on completion; `initializingValues: false` skips that step, so manual initialization must invoke it. This operation calculates fields in configuration order, publishes with reset semantics, then performs preliminary validation. Configure any calculated provider before its calculated consumer; initialization is not topologically sorted. Avoid an unnecessary extra initialization when the reader already performed it.
- The simulated server's `ModelReader` also initializes the calculated fields. Use the manager's recalculated values for validation and subsequent processing; the original submitted model is not modified.
- Use an Expo-specific fixed-US USD formatter for the displayed amounts. It may use `Intl.NumberFormat` with `en-US` formatting and the USD currency code, even while Jivs text localization uses `fr-US` or `es-US`. Home country affects registration rules, not pricing or currency.

Implementation verification should cover initial/undefined display, each day-selection change, discount success/change/removal and stale asynchronous responses, correct USD total and formatting, read-only display, calculated-field ordering, model-output exclusions, and the interaction between the main form and payment dialog managers. Define the expected discount and payment behavior before writing those scenarios.

The agreed fixed prices and discounts produce whole-dollar totals; a general-purpose rounding policy is outside this scenario. Revising a previous payment when the payable total changes is outside this demo's scope.

**Payment dialog design:** move payment entry into its own modern HTML `<dialog>` modal with Submit and Cancel buttons. It is a separate form with its own `ValueHostsManager`; its model contains only the three card-entry fields (number, expiry, security code). The separate simulated payment service handles the entire transaction. The order model represents `pending`, `approved`, and `denied`; an approved or denied transaction has an ID, while pending or undefined payment state has none. In the demo, opening, processing, denial, retries, and cancellation leave the parent payment fields unchanged; only approval updates them. On approval, the dialog closes and returns a fake transaction ID, and the order's `paid` value is set to the amount passed to the dialog. That value remains the amount actually paid if the order later changes. A denial stays in the dialog and its status and ID are not returned to the parent. Card details are not part of the order model. Clearly label the card data as fake/demo-only.

**Localization and language switching:** register `en-US`, `fr-US`, and `es-US` for the Expo's three languages. Use a header language control to switch the active culture on both the main and payment managers. After assigning `activeCultureId`, call that manager's `ElementRegistry.cultureChanged()` so `SelfNamingLabelPresentation` and `LocalizeTextPresentation` refresh immediately and validation rebuilds localized messages. Switching may show untouched required fields, clear external validation issues, and retain external failure issues; those behaviors are intentional for this demo. Canonical model values and business option values do not change with culture. Localize labels, static text, validation messages, buttons, summary text, confirmation text, and documentation UI. Do not imply that the culture controls USD number formatting: Expo uses a fixed US-formatted USD presentation even when the text culture is French or Spanish.

The dialog will explain its Jivs features and provide buttons along the bottom that fill all three fields with safe fake values for an accepted card, a denied card, and a Luhn violation. Its purpose is to demonstrate a second manager and additional data types and validators with a simple simulated processor. The fake card number determines approval or denial; the Luhn-violation sample fails local validation before reaching the processor. There is no separate response selector. The dialog displays the USD amount passed by the order page, without adding it to the three-field card model. Reuse the `CreditCardNumberParser` and `CreditCardNumberCondition` in `jivs-examples`: the parser removes spaces and hyphens and rejects other non-digits, while the condition checks Luhn and optional configured card-type rules. Add a separate 12–19 digit rule for this demo, not as a universal card-network rule. Security code validation requires 3 or 4 digits. Expiry is a single month-first text field, using `ExpiryParser` configured with `/`; the input hint makes clear that two- or four-digit years are accepted. After local validation, Submit invokes the simulated payment service asynchronously, with a 3-second delay and visible processing state; while pending, disable both Submit and Cancel. Show local validation issues on the fields. Place the dialog's Validation Summary below Submit and Cancel and customize it to filter by processor error codes, excluding local validation errors. Explain this customization in the code explorer. Keep the dialog open on decline for correction/retry or cancellation. Clear the decline message when any card field changes, including through a sample-fill button; a retry can show a new response. Cancel returns no new transaction ID and clears the card-entry values. After approval, return the transaction ID, then clear the dialog's fields and validation state before reuse.

**Expiry parsing and formatting:** `jivs-examples/src/ExpiryDataType.ts` now provides an `ExpiryParser` that returns a UTC `Date` on the first of the month and a `StringPatternedExpiryParser` for a templated string. The implementation uses subclasses rather than the earlier proposed injected conversion interface. Interpret a two-digit input year as `20YY`; trim surrounding whitespace and accept both zero-padded `MM/YY` and non-padded `M/YY` input. Configure the parser for that input order and separator rather than assuming the example's default registration does so. Add an official `ExpiryFormatter` to that file, following the date formatter patterns in `DataTypeFormatters.ts`, and use UTC for the demo's month/year display. A separate expiry validation rule must allow the current month through its end.

**Supporting data-type tooling precedes the forms.** Reuse/copy the existing `EmailAddressDataType`, `CreditCardNumberDataType`, and `ExpiryDataType` examples from `packages/jivs-examples/src`. Use `StringMappingParser` for state codes and country aliases, alongside the uppercase formatter for state. Each mapping group is an array of strings: the first is the canonical value, and the rest are accepted input aliases. Matching is case-insensitive; a match returns the exact first string, preserving its canonical casing. Unmatched nonempty input is rejected with configured error-message/localization information through the parser's data-type resolution error. Register data-type checks for the canonical country and state values as business rules; Jivs generates the checks without repeating them in the builder. Register all required custom data-type support before building the forms.

The attendee experience will use the fictional event name **MarketingLife Expo** and a playful, colorful logo/wordmark on the demo screens. Avoid `MarketBridge`, which the user notes is a real company name.

The demo uses popup field-error messages with mouseover enabled. Visitors will interact with the main form itself rather than use playground-style sample-value controls.

The registration form will be presented in two clear sections: attendee information and company information. The detailed semantic markup and responsive CSS are delegated to implementation design.

The Validation Summary remains inline near the top of the form.

The final submit button requests the shared pre-submit lifecycle for the combined form. After successful client-side validation and other pre-submit work, submit for server-side validation and handling; show a simulated confirmation only after success. No persistence is required.

The registration form will not add a UI-only confirmation field; it will use the shared registration model shape directly.

All registration data rules (requiredness, conditional title/state requirements, email syntax, and country/state normalization) belong to the shared model rules so the server can reuse them. The form-specific rules subclass will adapt labels/messages and add genuinely form-specific configuration, including the UI-only discount-code field, which is excluded from model output.

The main form has registration and order/payment tabs, with one `ValueHostsManager` and a Validation Group for each tab. A visitor can select either tab, but switching in either direction validates the current tab's group and is blocked if that group fails validation. Submit is always visible but enabled only when both groups are valid, including an approved payment transaction; Submit validates all groups. One shared Validation Summary will be visible across both tabs; a `ValidationSummaryPresentation` `IssueClicked` handler will switch to the tab containing the clicked issue's field and focus the associated editor. Coordinate issue-click navigation with the tab-switch validation rule during implementation design.

Both main-form tabs and the payment dialog use `PopupErrorMessageDisplayPresentation` for field errors, with `popupOnHover` enabled. The Validation Summary remains inline.

On the order tab, a separate payment action opens the payment dialog. Approval sets the transaction ID in the parent order model and closes the dialog; the main form's Submit remains a separate action that validates all groups. A denial stays in the dialog and leaves the parent payment fields unchanged. Cancel returns no new transaction ID; Escape behaves like Cancel when the dialog is not processing. Cancel and approval both clear the dialog's card-entry values, validation state, and processor errors so reopening starts fresh. The shell's Credit card topic explains the dialog outside the modal; the explorer need not be accessible while the dialog is open.

Each approved simulated payment generates a new fake transaction ID, shown when payment is approved and again in the final order confirmation.

The demo is expected to include a control panel, readable HTML form, Validation Summary, the complete submission lifecycle with simulated server validation, a UI-independent model, model-level rules in a `ValueHostRulesBase` subclass, and form-specific rules that adapt or extend those model rules. Any UI-only model extensions belong to the form layer, not the shared model. Data may be fictional and need not be persisted; make clear that submission uses a local stand-in.

### Contextual documentation

The audience is software developers evaluating Jivs or learning to use it through an interactive demo. The form, explanations, and code examples should make those visitors comfortable exploring the features and understanding how to apply them.

The demo shell owns the responsive layout, documentation header and buttons, topic display, and info-icon navigation. Each demo supplies its own form, Jivs setup, and documentation blocks. Keep the existing playground separate.

The documentation panel is also a code explorer: it can show HTML and TypeScript drawn from the MarketingLife Expo demo's own files. Those source files are therefore part of the visitor's learning experience, not just implementation. Write and organize them with readable names, formatting, and useful comments so the code shown in the explorer is approachable. Explain Jivs concepts and non-obvious choices without narrating obvious code.

Keep the demo's form and documentation blocks in a separate HTML content file. The demo page loads that content into the shell before initializing Jivs and attaching shell behavior. Do not rely on scripts embedded in the loaded HTML executing automatically.

Each demo has its own small entry page with a shell placeholder. Shared shell code loads and arranges that demo's separate HTML content; the demo's TypeScript then initializes Jivs. This fits the existing multi-page site without a shared demo-selection router.

The content file has three recognizable sections: the demo form, its standard documentation buttons, and its documentation topic blocks. The shell places these in the form area and documentation panel. The shell does not depend on Jivs; the demo initializes the form after its content has loaded.

The documentation header uses side-by-side topic buttons, not a dropdown. The tradeshow demo's standard topics are Intro, Loading the page, ValueHostRules class implementation, HTML for attendee form, HTML for order form, Credit card, and Submission code + ApiSubmitter class. The demo supplies these topics rather than requiring every demo to use this list.

The demo's HTML declares its standard topic buttons and their order. The shell places them in the documentation header and supplies their styling and navigation behavior; it also supplies the fixed selected-topic button.

An additional button identifies the content selected by an info icon. The selected icon changes color, matched by a background or other styling on that button. Each topic is a complete HTML block. One icon can select multiple reusable topics; in that case, show their blocks stacked together in the selected-topic view. Standard topics and the selected-topic view are alternatives, rather than all being visible at once.

Declare the connections between info icons and topics in the loaded HTML, not in TypeScript. For example, `<jivs-demo-hint topic="first-name required"></jivs-demo-hint>` names blocks identified by `data-demo-topic="first-name"` and `data-demo-topic="required"`. The hint uses Shadow DOM to render its fixed "i" button and accessible name; the shell displays the named blocks in order when it is selected.

Place info icons on approximately every field, on the tabs and submit buttons, and on other relevant features. Particularly interesting features, such as the tabs and credit-card-number validation, may have more visually prominent icons.

The documentation explains what happens and how to implement it. Each topic uses `h1` for its title, `h2` for subtopics, and subsequent heading levels for deeper sections. The shared shell supplies default topic typography and element styling across demos. At a minimum, field topics show the relevant builder lines and field-specific HTML with SimpleDom attributes. Omit shell-only `jivs-demo-hint` elements from displayed HTML examples. Use formatted TypeScript for code snippets, following the playground's Prism highlighting approach. Comments marked `/*** ... ***/` remain in TypeScript source but are omitted from the shell's displayed TypeScript examples; ordinary comments stay visible. Examples should show ideal, understandable application code; they do not have to reproduce demo-specific code generation. Screen scraping is one possible way to obtain field HTML, not a settled implementation. A link to the complete source is optional.

On wider screens, the documentation section sits beside the demo with a draggable, keyboard-accessible divider to adjust their widths. On smaller screens, the form sits above the documentation and the horizontal divider adjusts the form's height; the form scrolls when constrained. The visible divider bar is 4px thick. In both layouts, documentation grows to at most the screen height and scrolls vertically when needed. Collapsing the panel and preserving its width and selected topic across tab changes remain ideas for later. The Credit card standard topic explains the payment dialog outside the modal; the explorer need not be accessible while the modal is open.

#### Explore the code improvements

These are ideas to work through one at a time. The comments are initial suggestions; record the actual design for each as it is discussed.

1. **Remember the topic.** Retain the topic selected from the buttons in the URL so a refresh restores it. Whether to do this for Info-button topics is undecided.

   **P03:** A `?topic=` parameter would preserve a standard topic without competing with section anchors. Info buttons can open multiple topics, so initially leave those out and clear the parameter when one is selected rather than restoring a misleading topic on refresh.

   **Design:** Store the standard topic ID in `topic` using `history.replaceState`, preserving other query parameters, the fragment, and the current history state without adding a Back entry for each selection. Restore a matching standard topic on load; with no parameter, start at Intro. An invalid or nonstandard topic is logged, removed from the URL, and falls back to Intro. Links to standard topics update the parameter too. Selecting an Info icon or a link to a topic without a standard button clears it; those views are not restored on refresh. Browser history changes restore the topic when the parameter changes; section-anchor navigation within the same topic does not reset the view.

2. **Position the explorer (done).** In stacked layout, selecting a topic near the bottom of the viewport can leave little of its content visible. Rather than scroll automatically on selection, add a titlebar button like a maximize button that positions the explorer at the top.

   **P04:** A "Show explorer at top" button could position the explorer at the top of the window without resizing either pane. Topic selection should not do this automatically.

   **Design:** The titlebar button was implemented and then removed: the floating button in P05 also positions the explorer at the top, so a separate control is unnecessary. Selecting a topic still does not reposition the page automatically.

3. **Floating scroll-to-top button.** Add a somewhat large, slightly transparent button near the bottom right of the explorer. It should scroll the explorer to its top and position it like the titlebar button.

   **P05:** This is useful for longer topics. Show it only when needed and give it the same action as the titlebar button, resetting the explorer's internal scroll position as well as positioning it in the window.

   **Design:** A translucent, keyboard-accessible arrow floats near the bottom right of the visible explorer in both layouts. It appears when the explorer is displaced from the window top or its content is scrolled, and hides when the explorer is out of view or already at the top. It follows the visible explorer area while scrolling and resizing. Its action uses the shell's one-second interruptible animation and honors reduced motion, returning both the explorer's content and the page position to the top without changing the selected topic or form. If the page is too short to reach that position, it adds only the space needed below the layout.

4. **Single-row topic buttons.** Consider keeping the topic buttons on one horizontally scrollable row, without a scrollbar, using left and right buttons fixed at the sides.

   **P06:** Try this last. It saves vertical space but makes hidden topics less discoverable. Fixed arrows, touch scrolling, and keeping the selected topic visible would help.

   **Design:** Standard topics stay on one horizontally scrollable row. When they overflow, fixed left and right arrows scroll 75% of the visible row per click, with overlap; they are disabled at their respective ends and hidden when all topics fit. The selected Info button remains fixed at the right, immediately before the right arrow when present, and appears only while its Info topic is active. Touch scrolling and keyboard navigation remain available. When a standard topic is selected, restored, or reached through a topic link, bring its button into view without moving the page or changing the topic selection.

#### Shell contract and initialization

The following illustrates the implemented content file's three sections and their connections:

```html
<section data-demo-form>
    <!-- The demo's form -->
    <jivs-demo-hint topic="first-name required"></jivs-demo-hint>
</section>

<nav data-demo-buttons aria-label="Documentation topics">
    <button type="button" data-demo-show-topic="intro">Intro</button>
    <button type="button" data-demo-show-topic="loading">Loading the page</button>
</nav>

<section data-demo-topic-list>
    <article data-demo-topic="intro">...</article>
    <article data-demo-topic="loading">...</article>
    <article data-demo-topic="first-name">...</article>
    <article data-demo-topic="required">...</article>
</section>
```

Each topic name is unique within the demo. A standard button names one topic; an info icon names one or more topics in display order. A topic can be reused by several icons or a standard button.

1. The entry page supplies a shell placeholder and starts the demo's TypeScript.
2. The shell loads the content, arranges its sections, checks topic references, and attaches documentation navigation.
3. The shell initially displays the standard topic named in the URL, or Intro when none is specified. The selected-topic button is visible only while an info icon's topics are shown.
4. The demo initializes Jivs after the content is available.

Selecting a standard button shows its topic and hides the circular selected-topic button. Selecting an info icon updates the selected styling and shows its ordered topics stacked. Select the info icon again to return to those topics. Switching topics scrolls the documentation to the top without resetting the form.

Use actual buttons with accessible names and keyboard operation for documentation navigation. Info icons have descriptive names but are not in the tab order. Show a clear error if content cannot be loaded or the content's topic names or references are invalid; do not silently display an incomplete example. HTML examples in topics must be escaped so they display as code. Highlight TypeScript with Prism.

### Temporary shell test form

Before building the tradeshow form, use a temporary development fixture to exercise the shell; it is not another public demo. It has first-name and last-name fields using real Jivs required validation, plus its own inline/popup presentation switch. Each field's info icon selects a field-specific builder/HTML topic followed by a shared required-validation topic. Standard buttons show the form HTML, the complete rules class, and the submission code. Submission uses `ApiSubmitterBase` and a local mock API; there is no server or payment code.

The shell and fixture are implemented and committed. Start the package's Vite dev server and open `/dom/shell-fixture/`; the fixture is not a production build entry. Its presentation switch replaces and disposes the error presentations, then reinstalls the form using the existing manager so values and validation remain in place.

**Shell verification:** Browser checks covered topic navigation and selection, preserved form values, wide and stacked layouts, divider dragging and keyboard controls, scrolling, hint tab order, and filtered HTML and TypeScript examples. With client and server validation errors visible, switching inline to popup and back preserved values and remaining messages; correcting the fields cleared their errors and allowed submission. Form HTML and both field examples tracked the selected presentation. A simulated form-level server failure also remained in the inline summary when switching.

In the tested layout, an open first-name popup overlapped the last-name error icon and intercepted a click at its center. This is a fixture observation, not a presentation-switching failure. Missing-content and invalid-topic failure scenarios were not tested; the user does not need those checks for now.

The package type-check, targeted ESLint, and production build passed. The fixture is excluded from that production build; a separate in-memory fixture build also succeeded. These checks are not a complete accessibility audit.

#### Submission demonstration revision

Replace the fixture's hard-coded `Test` rejection with a local mock API that creates a separate `ValueHostsManager` using the same `NameRules`, reads the submitted model, and runs validation. Jivs is a stand-in for the application's own server-side validation. Convert its results into an external response format, not a Jivs validation payload or `IssueFound`; the client's response converter maps the external errors back to Jivs. Also simulate an operational error in the response with no field name, shown in the Validation Summary. The mock makes no network request.

Use a split submit button: its main button always performs normal client and server validation. Its menu immediately executes either **Bypass client validation** or **Simulate server error**, then the main button remains normal Submit. Both alternatives bypass client submission validation even when field validation has already displayed an error; they do not suppress validation during editing.

For these demo-only alternatives, the actual submission code skips `tryResolveValidatedModel()` and prepares the request model separately. Normal submission continues to use the standard workflow. The Submission code topic shows a separate recommended application example, not the demo-only bypass, and explains that distinction. Explain the server stand-in and external error conversion in the inline documentation.

Verification scenarios include normal invalid submission stopping before the mock API, bypass sending invalid data and displaying returned field errors, server-error mode displaying a field-independent error even with invalid data, valid submissions succeeding, and the menu returning to normal Submit. Also exercise keyboard interaction, presentation switching, and retries.

**Verification:** Normal submission, bypassed server validation, and the simulated form-level server error work in the fixture. The model-level dispatcher issue below is fixed. The fixture now passes validator codes through its server response and converter; the previously observed duplicate messages and stale field presentation no longer occur in the scenarios below.

#### Fixed: model-level validation notifications were dispatched as field notifications

The dispatcher now uses `toIFieldValueHost()` to identify field hosts before field dispatch. The report below preserves the original reproduction and observations.

**Current verification:** On a fresh fixture, choose **Simulate server error** from the Submit menu. The form-level "Failed to save" error appears in the Validation Summary without an exception. The jivs-dom suite passed 132 suites and 1,622 tests after the fix, including the model-level regression and field-host notification tests.

**Original impact:** An external issue without a field name caused a runtime exception in jivs-dom. This affected form-level errors such as a server's "Failed to save" response. The problem was not specific to API submissions, external issue converters, or the demo.

**Original independent reproduction:** Run this TypeScript in a browser page that includes the HTML below. It uses Jivs' testing services to avoid application-specific service setup; there is no need for a real server, submitter, ValueHost rules, editor, or Validation Summary. The `JivsDomServicesInstaller` import installs DOM services on `JivsServices`.

```html
<form id="issue-repro"></form>
```

```ts
import '@plblum/jivs-dom/build/Services/JivsDomServicesInstaller';
import { DispatcherService } from '@plblum/jivs-dom/build/Dispatchers/DispatcherService';
import { createJivsServicesForTesting } from '@plblum/jivs-engine/build/Support/createJivsServicesForTesting';
import { ValueHostsManager } from '@plblum/jivs-engine/build/Validation/ValueHostsManager';

const services = createJivsServicesForTesting();
const manager = new ValueHostsManager({
    services,
    containerIdentifier: '#issue-repro'
});
new DispatcherService(services.domServices).attach(manager);

// No valueHostName: this issue belongs to the form, not a field.
manager.addExternalIssuesFound([{ errorMessage: 'Failed to save.' }], false);
```

Before the fix, the last line threw `TypeError: valueHost.getElementIdentifier is not a function`. A normal `FormInstaller.install()` also attaches these dispatchers; the direct attachment above isolates the problem.

**Original related clearing case:** With a fresh manager and the same setup, seed an issue without callbacks, then clear it with callbacks enabled:

```ts
manager.addExternalIssuesFound(
    [{ errorMessage: 'Failed to save.' }],
    false,
    { skipCallback: true }
);
manager.clearExternalIssuesFound(); // Before the fix, threw the same TypeError.
```

This second snippet intentionally suppresses callbacks only to arrange the starting state; it is not a proposed application workaround.

**Expected:** Adding or clearing a model-level issue should not be sent to a field-only dispatcher. The operation should complete, and an installed Validation Summary should receive the manager-level update and show or clear the issue. Existing `onValueHostValidationStateChanged` callbacks must still receive model-level notifications; ordinary field notifications must continue to reach field presentations.

**Actual before the fix:** The issue was inserted into the manager before the add threw; `manager.getIssuesFound()` could already contain it. In the clearing case the issue had already been removed when the exception was thrown. A manager-level notification was queued before the field callback ran and could still fire later, so the exact summary appearance depended on subsequent error handling and notification timing. In the fixture, attempting to handle the first exception by calling `applyError()` caused another exception while clearing the model-level issue; the summary remained empty and an alert displayed the TypeError.

**Observed path before the fix:**

1. `ValueHostsManager.addExternalIssueFound()` directs an issue without `valueHostName` to `ModelValidatorsValueHost`, creating it if needed. See [ValueHostsManager.ts](../jivs-engine/src/Validation/ValueHostsManager.ts).
2. The model-level host updates its state and invokes `onValueHostValidationStateChanged`, whose contract accepts `IValidatableValueHost`. See [ValidatableValueHostBase.ts](../jivs-engine/src/ValueHosts/ValidatableValueHostBase.ts).
3. `DispatcherService.attachValueHostValidationStateChanged()` invokes the previous callback, then casts every `IValidatableValueHost` to `IFieldValueHost` and calls the field dispatcher. See [DispatcherService.ts](../jivs-dom/src/Dispatchers/DispatcherService.ts).
4. `FieldValidationDispatcher.findElements()` calls `getElementIdentifier()` on that host. `ModelValidatorsValueHost` is not a field and does not provide it. See [FieldValidationDispatcher.ts](../jivs-dom/src/Dispatchers/FieldValidationDispatcher.ts).

This was separate from the fixture's error-code alignment problem below.

#### Fixed in fixture: server issue remained visible after a successful retry

Before the fixture passed error codes through the response converter, these steps left the field presentation stale:

1. On a freshly loaded fixture, leave both names empty and choose **Bypass client validation** from the Submit menu. The mock validates the names and returns required issues, displayed beside the fields and in the Validation Summary.
2. Enter `Ada` as the first name and `Lovelace` as the last name, then use normal **Submit**. The mock succeeds, and the Validation Summary clears.
3. Both old field errors and `aria-invalid="true"` remain even though the submission reports success.

**Current result:** Both server issues align with the client `RequireText` validators. After correction and normal Submit, both field messages and `aria-invalid` clear, as does the Validation Summary, and the mock reports success.

**Earlier observation:** Without aligned codes, after a successful retry the first field's `getIssuesFound()` returned `null` and its current validation state was valid, while its displayed message and `aria-invalid` remained. No clearing notification for that field was observed during submit. The fixture needed to supply the matching validator codes; this observation did not establish a separate Jivs bug.

#### Fixed in fixture: duplicate client and server messages

Before the fixture passed error codes through the response converter:

1. Reload the fixture, leave both names empty, and click normal **Submit**. Client required validation displays an issue for each field; the mock API is not called.
2. With the fields still empty, choose **Bypass client validation**. The server reports the same required failures, and each field displays both the client and server message.

[NameApi.ts](dom/shell-fixture/NameApi.ts) now includes the validator code in the response's `code` field, and [NameSubmission.ts](dom/shell-fixture/NameSubmission.ts) maps it to `IssueFound.errorCode`. In [ValidatorsValueHostBase.ts](../jivs-engine/src/ValueHosts/ValidatorsValueHostBase.ts), synchronous validator swapping is attempted when the incoming issue has a code or async identity; [ValidatorBase.ts](../jivs-engine/src/Validation/ValidatorBase.ts) matches a synchronous validator by error code. Repeating the steps now leaves one `RequireText` issue per field, using the client validator's message and blocking behavior. Using the client message is intentional: the UI developer decides how the user experiences the issue. An explicit external severity can override the validator severity.

## Next phases
1. Done: review the demo shell and temporary fixture and refine their general appearance. Continue with the real demo in a new chat.
2. Implement and register supporting data types, parsers, and formatters before implementing the registration form.
3. Use the implemented calculated-field and placeholder-adapter support for order displays; resolve the remaining lookup and payment-dialog details before implementing the order form.
4. Refine the submission lifecycle, contracts, simulated server validation and response handling.
5. Implement the agreed demo, contextual documentation, client-side behaviors, and submission lifecycle using shared models and rules.
6. Revisit deployment after the hosting question is resolved.
7. Consider React and Angular pages.
