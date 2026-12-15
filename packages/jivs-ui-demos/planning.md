# jivs-ui-demos planning

Working notes so the project can continue without the original chat.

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
- **Open**: whether the tradeshow demo needs an actual Node backend or can use a clearly identified local server stand-in. The user rents shared IIS hosting; if Node is needed, ask tech support whether Node processes or services are supported. A possible approach is an IIS reverse proxy (URL Rewrite + ARR) to a Node process run as a Windows service (NSSM, WinSW or pm2), serving the site and API from one origin with rate and body-size limits.
- Dev: `vite.config.ts` proxies `/api` to `http://localhost:3000`.

## Engine notes found while building
- `DataTypeParserService.isActive()` (and the formatter's) did not run the lazy loader, so the first `setTextValue` skipped parsing and the native value was unset. The playground works around it with one throwaway `parse('', LookupKey.String, 'en-US')` after creating services. The owner is fixing this in jivs-engine for all lazy-loaded services; remove the workaround in `ensureServices()` once that lands.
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
7. The parser lazy-load workaround was removed after the engine fix.

Open question: Validate on an untouched empty Text editor shows no "Requires a value." message. Check whether that is engine behavior (field never edited) or a rules issue.

## Demo page design (in progress)

The demo index and separate playground already exist. The four previously planned form examples are replaced by one tradeshow registration and order/payment demo. One form and one `ValueHostsManager` cover the registration and order parts, with a Validation Group for each part. A separate payment dialog has its own form and `ValueHostsManager`.

### Submission lifecycle

The demo should present the complete lifecycle, rather than stopping after client-side validation:

1. The submit button fires an event requesting pre-submit work. That phase includes client-side Jivs validation and other pre-submission actions; it must finish successfully before submitting to the server.
2. The server receives the submitted data and validates it using the applicable shared model and business rules. Client-side success does not replace server-side validation. Whether the tradeshow demo uses an actual Node server or a local stand-in is open.
3. The client handles the response, including success, field validation errors, and form-level errors, using the existing field presentations and Validation Summary.

Use the implemented submission workflow for this phase. A local stand-in must be clearly identified as a simulation, not presented as a network request. The details of the tradeshow request/response contract, server implementation, and other pre-submit actions remain to be designed.

The combined form has one final submission after group validation. The payment dialog remains a separate form and simulated payment-service transaction, with its own manager and the previously agreed approval/decline and field-error behavior; design how that service participates in the submission lifecycle without mixing card data into the parent order model. Whether and how the payment dialog shares the submission helper is still open.

**Agreed example scenarios:** a tradeshow attendee event registration and order/payment. The registration model will include first name, last name, job title, home state, home country, company name, company email, business type (`Retail sales`, `Wholesaler`, `Distributor`, `Producer`), and role (`Senior management`, `Sales / business development`, `Marketing`, `Procurement / buying`, `Operations`, `Product / category management`, `Other`). Home state and country represent the attendee's residence, not the business location, to personalize the badge. Both country and state are text inputs. Home state is shown and enabled only for a US home country; an enabler rule will disable its `FieldValueHost` otherwise. State validation accepts case-insensitive two-character codes for the 50 US states, and `reformatTextValue` with a formatter normalizes the state to uppercase. A custom case-insensitive country parser maps supported country forms to full country names for US, CA, MX, and GB. Accepted aliases: `US`, `USA`, `United States`, `United States of America`; `CA`, `Canada`; `MX`, `Mexico`; `GB`, `UK`, `Great Britain`, `United Kingdom`. First name, last name, home country, company name, company email, business type, and role are required; job title is required only when role is `Senior management`, using a `WhenCondition` whose `when` checks the role and whose `then` is `RequireTextCondition`; home state is required only for a US home country. Company email validation checks syntax only.

In the attendee section, place the home country code input after job title, followed by home state; hide and disable state when the country is not US.

The order/payment scenario is a single registration for a two-day event, with simulated—not real—payment. Either day costs US$10; both days together cost US$18 before any discount. The order form will demonstrate reading numeric values from multiple ValueHosts and using a `CalcValueHost` calculation for the total. Display the calculated total as well as a non-editable discount value. The attendee's country supplies the selected culture and a fixed illustrative conversion rate. Country-to-culture mapping: US → `en-US`, CA → `en-CA`, MX → `es-MX`, GB → `en-GB`. Label converted amounts as illustrative rather than live exchange rates. The previous single-price `FieldValueHost` display approach is superseded by the calculated-total design below.

Add a discount-code field with an asynchronous Jivs validator that simulates asking a server whether the code is valid and retrieving its discount value in USD. The field displays its own validation error. Convert the returned USD discount to the selected local currency on the client and write the value to a UI-specific `StaticValueHost`, making it available for display and the total calculation. Do not put this UI-specific host in the shared business model.

### Calculated fields and read-only displays

The previously planned direct formatting/editor support on `StaticValueHost` and `CalcValueHost` has been superseded. The implemented solution uses a **calculated `FieldValueHost`** for the formatted, validated UI value, backed by a separate `CalcValueHost`. See the as-built [Calculated FieldValueHost Implementation Design](../../planning/Calculated_FieldValueHost_Implementation_Design.md) for full details. The demo has not yet been implemented; this is the integration design:

- Keep the order calculation in a `CalcValueHost`. Its `calcFn` reads the relevant numeric ValueHosts through the manager and returns the total, or `undefined` when it cannot calculate. `getValue()` on the calc evaluates the function on demand; the calculated field's `getValue()` returns its last stored result.
- Give each displayed calculation its own `FieldValueHost` with `calculation: { sourceValueHostName: '...' }` naming the source calc. The field owns the formatter, text value, UI notifications, label, and any validators. It is read-only to ordinary setter calls while still enabled and validatable; `overrideReadOnly: true` is a public escape hatch, not the normal update path. The calculation itself updates the field via its existing formatter/setter flow.
- Configure the source calc's `dependencyValueHostNames` explicitly with the exact, case-sensitive names of **every** host it reads in every conditional branch. Use either `builder.calc(name, dataType, calcFn, dependencyValueHostNames)` or the config-object overload. A changed field named in that list causes its calculated field to recalculate before normal dependent validation; omitted or empty dependency lists do not trigger this automatic refresh. Avoid self-dependencies and reactive cycles.
- The discount's agreed storage remains a UI-specific `StaticValueHost`. Static hosts do not themselves format or update editors, and changing one is **not guaranteed** to notify calculated fields. A possible display bridge is a calc that reads the static discount and a calculated field backed by it; after changing the static value, explicitly call the relevant field's `calculate(options)` without a changed-name filter. Ensure the total is also recalculated, either through the resulting calculated-field notification when it is a dependency or explicitly in the correct order. Do not rely on `StaticValueHost.setValue()` alone to refresh either display. Confirm this integration with the final discount design.
- List the displayed discount field as a total dependency if the total reads that field; if the total reads the static discount instead, explicitly refresh the total after static changes. Choose one consistent data flow when implementing; make all inputs use the same currency before subtraction. Do not assume a `CalcValueHost` dependency itself pushes notifications merely because its result would change.
- A calculated field's `calculation.textForUndefined` and `textForUndefinedl10n` configure optional display-only fallback text. When formatting is enabled, an undefined result clears the stored native/text values; the adapter displays the fallback or an empty string, without storing it as field text. Deliberate formatting opt-outs retain prior text, so avoid them for these displays unless that behavior is wanted.
- Use an initially empty or whitespace-only `<span>` with the normal Jivs `editor` role for a non-editable display. The existing `PlaceholderAdapterDefinition`, `PlaceholderTextValueAdapter`, and `PlaceholderPresentation` write formatted text through `textContent` and do not send editor changes; no new `TextValueAdapter` is needed. The UI demos' `configureJivsDom.ts` already registers the placeholder adapter and `placeholderEditor` presentation. Alternatively use a text input supporting native `readonly`; `readonly` is not sufficient for checkbox, radio, or select controls. The placeholder adapter's undefined text is localized and cached at creation, so a live culture change requires a deliberate refresh/recreation strategy.
- Configure the calculated field with `writerRule: { when: 'always', then: 'skip' }` where it is UI-only and a model writer would otherwise include it. `EditorWriter` uses the field's text adapter without applying model writer rules, so this does not suppress display. The model's actual business properties and transaction ID remain separate; do not let displayed discount/total fields inadvertently extend the shared model. Decide independently whether any business total should be persisted.
- Initialize source values and install the display callbacks/editors, then ensure `ValueHostsManager.valuesInitialized()` runs so even an initially undefined calculation is published. Readers normally suppress intermediate notifications and call it on completion; `initializingValues: false` skips that step, so manual initialization must invoke it. This operation calculates fields in configuration order, publishes with reset semantics, then performs preliminary validation. Configure any calculated provider before its calculated consumer; initialization is not topologically sorted. Avoid an unnecessary extra initialization when the reader already performed it.
- Country/culture changes must update the local amounts **and** reformat/republish fields even when their numeric values do not change. `CurrencyFormatter` formats an amount but does not perform exchange conversion: configure its culture-to-currency mapping (the demo setup currently registers a USD default) and convert numeric USD amounts separately. Do not display a default currency for an unrecognized country. Verify refresh behavior, including the cached undefined placeholder, as part of implementation.

Implementation verification should cover initial/undefined display, each day-selection change, discount success/change/removal and stale asynchronous responses, country/currency changes, correct total and formatting, read-only display, calculated-field ordering, model-output exclusions, and the interaction between the main form and payment dialog managers. Define the expected discount and payment behavior before writing those scenarios.

Open order-design details include day-selection controls and whether selection is required; discount-code examples, timing and behavior for invalid, cleared, pending, or superseded requests; conversion rates and rounding; and how an existing payment approval is handled if the payable total changes. Do not assume answers until these are designed.

**Payment dialog design:** move payment entry into its own modern HTML `<dialog>` modal with Submit and Cancel buttons. It is a separate form with its own `ValueHostsManager`; its model contains only the three card-entry fields (number, expiry, security code). The separate simulated payment service handles the entire transaction. On approval, the dialog closes and returns a transaction ID, which is what the order model stores; card details are not part of the order model. Clearly label the card data as fake/demo-only.

The dialog will explain its Jivs features and provide annotated demo tools, including one sample-card button that fills all three fields with safe fake values and a compact simulated-response selector. The selector can exercise approval, payment decline, or field-specific server errors for card number, expiry, or security code; its default selection is Payment declined. The dialog displays the localized amount passed by the order page, without adding it to the three-field card model. Reuse the `CreditCardNumberParser` and `CreditCardNumberCondition` in `jivs-examples`: the parser removes spaces and hyphens and rejects other non-digits, while the condition checks Luhn and optional configured card-type rules. It does not impose a universal 12–19 digit limit; decide separately whether the demo needs an additional length rule. Security code validation requires 3 or 4 digits. Expiry is a single `MM/YY` text field, using `ExpiryParser` configured for month-first input with `/`. After local validation, Submit invokes the simulated payment service asynchronously, with a 3-second delay and visible processing state; while pending, disable both Submit and Cancel. Map server error codes to the dialog's field names so field issues appear both beside the relevant field and in its Validation Summary; a transaction-level decline appears in the summary only. This demonstrates server-reported errors, distinct from the asynchronous discount-code validator. Keep the dialog open on decline or field error for correction/retry or cancellation. Cancel closes without returning a transaction ID and clears the card-entry values. After approval, return the transaction ID, then clear the dialog's fields and validation state before reuse.

**Expiry parsing:** `jivs-examples/src/ExpiryDataType.ts` now provides an `ExpiryParser` that returns a UTC `Date` on the first of the month and a `StringPatternedExpiryParser` for a templated string. The implementation uses subclasses rather than the earlier proposed injected conversion interface. Interpret a two-digit input year as `20YY`; trim surrounding whitespace and accept both zero-padded `MM/YY` and non-padded `M/YY` input. Configure the parser for that input order and separator rather than assuming the example's default registration does so. A separate expiry validation rule must allow the current month through its end.

**Supporting data-type tooling precedes the forms.** Reuse/copy the existing `EmailAddressDataType`, `CreditCardNumberDataType`, and `ExpiryDataType` examples from `packages/jivs-examples/src`. Use `CleanUpStringParser` with `convertCase` for state-code normalization, alongside the uppercase formatter and validation against the 50 state codes. Reuse `StringMappingParser` from `jivs-examples` for state codes and country aliases. Each mapping group is an array of strings: the first is the canonical value, and the rest are accepted input aliases. Matching is case-insensitive; a match returns the exact first string, preserving its canonical casing. Unmatched nonempty input is rejected with configured error-message/localization information through the parser's data-type resolution error. Register all required custom data-type support before building the forms.

The attendee experience will use the fictional event name **MarketingLife Expo** and a playful, colorful logo/wordmark on the demo screens. Avoid `MarketBridge`, which the user notes is a real company name.

The demo's presentation control will switch field-level error messages between inline and popup. Visitors will interact with the main form itself rather than use playground-style sample-value controls.

The registration form will be presented in two clear sections: attendee information and company information. The detailed semantic markup and responsive CSS are delegated to implementation design.

The Validation Summary will remain inline near the top of the form in both display modes; the inline/popup switch changes field-level error presentation only.

The final submit button requests the shared pre-submit lifecycle for the combined form. After successful client-side validation and other pre-submit work, submit for server-side validation and handling; show a simulated confirmation only after success. No persistence is required.

The registration form will not add a UI-only confirmation field; it will use the shared registration model shape directly.

All registration data rules (requiredness, conditional title/state requirements, email syntax, and country/state normalization) belong to the shared model rules so the server can reuse them. The form-specific rules subclass will adapt labels/messages or add genuinely form-specific configuration, not UI-only model properties.

The main form has registration and order/payment tabs, with one `ValueHostsManager` and a Validation Group for each tab. A visitor can select either tab, but switching in either direction validates the current tab's group and is blocked if that group fails validation. Submit is always visible but enabled only when both groups are valid, including an approved payment transaction; Submit validates all groups. One shared Validation Summary will be visible across both tabs; a `ValidationSummaryPresentation` `IssueClicked` handler will switch to the tab containing the clicked issue's field and focus the associated editor. Coordinate issue-click navigation with the tab-switch validation rule during implementation design. The localized order price uses the current country value from the registration tab and updates if that value changes.

The form will have one shared inline/popup field-error presentation switch for both tabs. The Validation Summary remains inline, and the payment dialog's field errors remain inline.

On the order tab, a separate payment action opens the payment dialog. Approval sets the transaction ID in the parent order model and closes the dialog; the main form's Submit remains a separate action that validates all groups. The order group is invalid until a transaction ID has been returned. Cancel closes without a transaction ID and clears the dialog's card-entry values.

Each approved simulated payment generates a new fake transaction ID, shown when payment is approved and again in the final order confirmation.

Until a supported country is recognized, show inline text in place of the price rather than assuming a default currency. For example: “Enter a supported home country to see prices.”

The demo is expected to include a control panel, readable HTML form, Validation Summary, the complete client/server submission lifecycle, a UI-independent model, model-level rules in a `ValueHostRulesBase` subclass, and form-specific rules that adapt or extend those model rules. Any UI-only model extensions belong to the form layer, not the shared model. Data may be fictional and need not be persisted; make clear whether submission uses a real server or a local stand-in.

### Contextual documentation

The demo shell owns the responsive layout, documentation header and buttons, topic display, and info-icon navigation. Each demo supplies its own form, Jivs setup, documentation blocks, and presentation switch and its behavior. Keep the existing playground separate.

Keep the demo's form and documentation blocks in a separate HTML content file. The demo page loads that content into the shell before initializing Jivs and attaching shell behavior. Do not rely on scripts embedded in the loaded HTML executing automatically.

Each demo has its own small entry page with a shell placeholder. Shared shell code loads and arranges that demo's separate HTML content; the demo's TypeScript then initializes Jivs. This fits the existing multi-page site without a shared demo-selection router.

The content file has three recognizable sections: the demo form, its standard documentation buttons, and its documentation topic blocks. The shell places these in the form area and documentation panel. The shell does not depend on Jivs; the demo initializes the form after its content has loaded.

The documentation header uses side-by-side topic buttons, not a dropdown. The tradeshow demo's standard topics are Intro, Loading the page, ValueHostRules class implementation, HTML for attendee form, HTML for order form, and Submission code + ApiSubmitter class. The demo supplies these topics rather than requiring every demo to use this list.

The demo's HTML declares its standard topic buttons and their order. The shell places them in the documentation header and supplies their styling and navigation behavior; it also supplies the fixed selected-topic button.

An additional button identifies the content selected by an info icon. The selected icon changes color, matched by a background or other styling on that button. Each topic is a complete HTML block. One icon can select multiple reusable topics; in that case, show their blocks stacked together in the selected-topic view. Standard topics and the selected-topic view are alternatives, rather than all being visible at once.

Declare the connections between info icons and topics in the loaded HTML, not in TypeScript. For example, `<jivs-demo-hint topic="first-name required"></jivs-demo-hint>` names blocks identified by `data-demo-topic="first-name"` and `data-demo-topic="required"`. The hint uses Shadow DOM to render its fixed "i" button and accessible name; the shell displays the named blocks in order when it is selected.

Place info icons on approximately every field, on the tabs and submit buttons, and on other relevant features. Particularly interesting features, such as the tabs and credit-card-number validation, may have more visually prominent icons.

The documentation explains what happens and how to implement it. Each topic uses `h1` for its title, `h2` for subtopics, and subsequent heading levels for deeper sections. The shared shell supplies default topic typography and element styling across demos. At a minimum, field topics show the relevant builder lines and field-specific HTML with SimpleDom attributes. Omit shell-only `jivs-demo-hint` elements from displayed HTML examples. Use formatted TypeScript for code snippets, following the playground's Prism highlighting approach. Comments marked `/*** ... ***/` remain in TypeScript source but are omitted from the shell's displayed TypeScript examples; ordinary comments stay visible. Examples should show ideal, understandable application code; they do not have to reproduce demo-specific code generation. Where applicable, update presentation names in the documentation when the visitor switches inline and popup. Screen scraping is one possible way to obtain field HTML, not a settled implementation. A link to the complete source is optional.

On wider screens, the documentation section sits beside the demo with a draggable, keyboard-accessible divider to adjust their widths. On smaller screens, the form sits above the documentation and the horizontal divider adjusts the form's height; the form scrolls when constrained. In both layouts, documentation grows to at most the screen height and scrolls vertically when needed. Collapsing the panel and preserving its width and selected topic across tab changes remain ideas for later. How payment-dialog info icons expose documentation while the modal is open remains to be designed.

#### Shell contract and initialization

The following illustrates the content file's three sections and their connections. Attribute names are provisional:

```html
<section data-demo-form>
    <!-- The demo's form and presentation switch -->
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
3. The shell initially displays the Intro topic. The selected-topic button is visible only while an info icon's topics are shown.
4. The demo initializes Jivs and its own presentation switch after the content is available. The switch is responsible for updating the relevant documentation examples as well as the form.

Selecting a standard button shows its topic and hides the circular selected-topic button. Selecting an info icon updates the selected styling and shows its ordered topics stacked. Select the info icon again to return to those topics. Switching topics scrolls the documentation to the top without resetting the form.

Use actual buttons with accessible names and keyboard operation for documentation navigation. Info icons have descriptive names but are not in the tab order. Show a clear error if content cannot be loaded or the content's topic names or references are invalid; do not silently display an incomplete example. HTML examples in topics must be escaped so they display as code. Highlight TypeScript with Prism.

### Temporary shell test form

Before building the tradeshow form, use a temporary development fixture to exercise the shell; it is not another public demo. It has first-name and last-name fields using real Jivs required validation, plus its own inline/popup presentation switch. Each field's info icon selects a field-specific builder/HTML topic followed by a shared required-validation topic. Standard buttons show the form HTML, the complete rules class, and the submission code. Submission uses `ApiSubmitterBase` and a local mock API; there is no server or payment code.

Verify the fixture's initial Intro, standard buttons, each icon's ordered topics and matching selection styling, return through the info icon, unchanged form values during documentation navigation, inline/popup switching and its examples, and wide and narrow layouts. Also check that loading and invalid topic references report errors.

The shell and fixture are implemented. Start the package's Vite dev server and open `/dom/shell-fixture/`; the fixture is not a production build entry. Its presentation switch replaces and disposes the error presentations, then reinstalls the form using the existing manager so values and validation remain in place.

#### Submission demonstration revision

Replace the fixture's hard-coded `Test` rejection with a local mock API that creates a separate `ValueHostsManager` using the same `NameRules`, reads the submitted model, and runs validation. Jivs is a stand-in for the application's own server-side validation. Convert its results into an external response format, not a Jivs validation payload or `IssueFound`; the client's response converter maps the external errors back to Jivs. Also simulate an operational error in the response with no field name, shown in the Validation Summary. The mock makes no network request.

Use a split submit button: its main button always performs normal client and server validation. Its menu immediately executes either **Bypass client validation** or **Simulate server error**, then the main button remains normal Submit. Both alternatives bypass client submission validation even when field validation has already displayed an error; they do not suppress validation during editing.

For these demo-only alternatives, the actual submission code skips `tryResolveValidatedModel()` and prepares the request model separately. Normal submission continues to use the standard workflow. The Submission code topic shows a separate recommended application example, not the demo-only bypass, and explains that distinction. Explain the server stand-in and external error conversion in the inline documentation.

Verify normal invalid submission stops before the mock API, bypass sends invalid data and displays returned field errors, server-error mode displays a field-independent error even with invalid data, valid submissions succeed, and the menu returns to normal Submit. Check keyboard interaction, presentation switching, and retries. Revisit the existing stale server-error issue after this revision.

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
1. Review the demo shell and temporary fixture, and refine their general appearance.
2. Implement and register supporting data types, parsers, and formatters before implementing the registration form.
3. Use the implemented calculated-field and placeholder-adapter support for order displays; resolve order, discount, currency refresh, and payment-change behavior before implementing the order form.
4. Refine the submission lifecycle, contracts, server validation and response handling; decide whether the tradeshow demo needs Node.
5. Implement the agreed demo, contextual documentation, client-side behaviors, and submission lifecycle using shared models and rules.
6. Revisit deployment after the hosting question is resolved.
7. Consider React and Angular pages.
