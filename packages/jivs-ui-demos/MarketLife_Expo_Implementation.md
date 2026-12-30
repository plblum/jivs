# MarketingLife Expo Demo Implementation

## Implementation checklist

Work through these steps one at a time. Stop after completing one checked step and allow it to be reviewed before starting the next.
When asked to start a step, inspect its design and existing code first, and ask any necessary questions before making changes.

- [x] 1. Create the MarketingLife Expo entry page and content file, add the Expo entry to the Vite build, and verify that the Demo Shell loads the content and initializes it.
- [x] 2. Promote the shell fixture's split Submit control into reusable demo-shell support, keeping it independent of Jivs and application submission behavior.
- [x] 3. Configure the application-wide `JivsServices` instance and Expo data types before creating rules or managers. Register English, French, and Spanish culture identifiers and all required parsers, formatters, checks, and localized text.
- [x] 4. Add the official `ExpiryFormatter` to the examples package and the Expo-local expiry file, and verify it with the month/year parser.
- [x] 5. Implement the shared registration and order model rules, including registration fields, conditional rules, validation groups, discount and calculated ValueHosts, and shared business dependencies.
- [x] 6. Implement the form-specific `IAdaptModelRulesToForm` configuration, including labels, the UI-only discount-code field, value-host adaptations, and localized form labels.
- [x] 7. Implement and verify the Registration tab and its popup field presentations.
- [x] 8. Implement and verify country and US-state parsing, canonical native values, conditional state visibility and enabling, and field-specific code-explorer documentation.
- [x] 8a. Add and verify the Registration demo quick-fill select and its `ModelReader` code-explorer topic, without replacing existing Order or payment state.
- [x] 9. Implement and verify the Order tab, day selections, USD calculations, read-only displays, discount-code lookup, stale-response handling, and external issues.
- [x] 10. Implement the separate payment dialog, card rules and data types, demo quick-fill select, processing state, filtered processor summary, cancellation, retry, and approval cleanup.
- [x] 11. Connect approved payment to the parent order and verify the transaction ID and paid amount behavior.
- [x] 12. Implement the reusable split Submit control, normal Jivs submission workflow and lookup gates, demo-only bypass and server-error paths, and the local server stand-in.
- [x] 13. Define and verify the external submission request/response shape, field and form error conversion, confirmation, retry, and successful and failed response behavior.
- [x] 14. Add Expo-specific Demo Shell header text, the wordmark, and an accessible English/French/Spanish language selector.
- [x] 15. Apply remaining `labell10n` configuration and `SelfNamingLabelPresentation` to field labels, and `data-jivs-role="localize"` with `data-jivs-localizekey` to ordinary demo text.
  Application-owned dynamic text and accessible labels use the same message service and refresh when the culture changes.
- [ ] 16. Register all Expo text in `ErrorMessagesService` for `en-US`, `fr-US`, and `es-US`. Verify that both managers switch culture and call `ElementRegistry.cultureChanged()`.
  Tabs, section headings, the payment action, and static payment-dialog text have translations. Register the remaining form text and verify validation and external messages in each culture. The code explorer remains in English.
- [ ] 17. Implement fixed US USD formatting for static, calculated, and payment amounts without changing native numeric values or text cultures.
- [ ] 18. Populate contextual documentation topics and source examples with the working Expo form HTML and TypeScript. Verify field, rules, payment, submission, and culture examples remain aligned with the implementation.
- [ ] 19. Verify the complete Expo experience: normal and demo-only submission paths, both validation groups, popup and summary behavior, culture switching, payment, lookup, keyboard navigation, responsive layout, and stale-state cleanup.
- [ ] 20. Complete the Vite production build and deployment verification after the IIS destination, workflow trigger, and deployment secrets are confirmed.

Before step 20, revisit automated tests for the Expo demo, including submission.

## Table of Contents

1. Introduction and audience expectations
2. Demo overview
   - Scenario and visitor experience
   - Parts of the demo and how they fit together
   - Jivs features demonstrated
3. Demo files and Demo Shell integration
   - Entry page, content file, and initialization
   - Form, documentation buttons, and topic blocks
   - Source files used by the code explorer
4. Models, rules, and services
   - Shared registration and order model
   - Shared model rules and form-specific rules
   - Supporting data types, parsers, and formatters
   - Main and payment managers
5. Registration and order form
   - Layout, branding, and control panel
   - Registration and order tabs
   - Validation groups, tab navigation, and submission availability
   - Validation Summary and issue navigation
   - Popup field presentation
6. Registration
   - Attendee and company information
   - Required and conditional fields
   - Country and state parsing, formatting, and validation
7. Order
   - Event day selection and pricing
   - Discount code and asynchronous lookup
   - USD price formatting
   - Calculated totals and read-only displays
   - Payment status and changes to the payable amount
8. Payment dialog
   - Card-entry form and validation
   - Demo tools and simulated payment responses
   - Processing, errors, cancellation, and approval
   - Transaction ID and interaction with the order
9. Submission lifecycle
   - Pre-submit work and client validation
   - Server validation and request/response contract
   - Field errors, form-level errors, and confirmation
   - Payment's relationship to submission
10. Contextual documentation and code explorer
    - Standard topics and info-icon topics
    - Documentation for the payment dialog
    - Source presentation, comments, and code examples
    - Keeping examples aligned with the demo
11. Hosting and deployment
12. Open design decisions
13. Implementation phases and verification

## 1. Introduction and audience expectations

MarketingLife Expo is a fictional tradeshow registration and order demo. It gives developers a realistic form to interact with while exploring how Jivs is configured and used. This document describes the demo's design and implementation, including its integration with the existing Demo Shell.

The audience includes developers deciding whether Jivs is right for their applications and developers learning how to use it. The form should be compact and approachable, while demonstrating useful features in a believable workflow. Its data and payment are simulated; the demo should make that clear.

The Demo Shell's code explorer connects the interactive form to explanations and code examples. Those explanations should help visitors understand both what Jivs is doing and how they can implement it. The explorer can show HTML and TypeScript from the demo's own files, so source organization, naming, formatting, and comments matter to the learning experience as well as to maintenance.

## 2. Demo overview

The demo follows one attendee through registration, an order for a two-day event, simulated payment, and final submission. The visitor can try the form and explore its implementation alongside it. The sections below introduce the parts; their detailed designs follow.

### Scenario and visitor experience

The visitor enters attendee and company information on the Registration tab, then selects event days and can enter a discount code on the Order tab. Each day costs US$10; selecting both applies a 10% discount to the US$20 full price. A supported code adds a fixed US$5 discount. Prices and simulated payments are in USD.

The visitor opens a separate payment dialog to try a simulated transaction using fake card data. An approved payment returns a fake transaction ID to the order. The visitor can then submit the combined registration and order; confirmation follows successful submission.

The main form includes a shared Validation Summary and popup field errors. Info icons and topic buttons let the visitor explore the related documentation without leaving the demo.

### Parts of the demo and how they fit together

- **Entry page and demo content:** The entry page loads the demo's form and documentation content into the Demo Shell, then initializes the demo.
- **Registration and order form:** One form and one `ValueHostsManager` cover both tabs. Each tab has its own Validation Group; the form shares a Validation Summary and final Submit action.
- **Shared model and rules:** A UI-independent model and its rules describe the registration and order data. Form-specific rules adapt or extend them for the UI, while UI-only values remain outside the shared model.
- **Supporting data types and services:** Parsers, formatters, and validation support handle inputs such as country, state, email, and payment details. Demo services also support the discount lookup and submission.
- **Order calculations:** Day selections and discounts feed the calculated USD amounts and total. Calculated fields provide formatted, read-only displays.
- **Payment dialog:** A separate form and manager collect fake card details and invoke a simulated payment service. Only the resulting transaction ID is returned to the order; card details do not become part of the order model.
- **Submission workflow:** The main form performs client-side pre-submit work, submits to a clearly identified local server stand-in, and handles success or field- and form-level errors.
- **Contextual documentation:** Demo-supplied topics and examples appear in the Demo Shell's code explorer, connected to the form through topic buttons and info icons.

### Jivs features demonstrated

- SimpleDom form installation, editors, field presentations, and Validation Summary
- Shared model rules, form-specific rules, and Validation Groups
- Required and conditional validation, including enabling and disabling a field
- Data-type parsing, formatting, and validation
- Local discount-code validation, an asynchronous lookup, and externally reported issues
- Calculated ValueHosts and formatted, read-only calculated fields
- Multiple managers for related but separate forms
- The submission workflow and presentation of externally reported field and form errors

## 3. Demo files and Demo Shell integration

The Expo demo supplies its own page, content, and TypeScript. It uses the existing Demo Shell to arrange the form and code explorer; it does not need a separate demo-selection router or changes to make the shell depend on Jivs.

### Entry page, content file, and initialization

The demo has a small HTML entry page with a shell placeholder and a module script for the demo's TypeScript. Its form and documentation live in a separate HTML content file. The entry page must be included in the site's Vite production build, and the content file must be available to load in both development and the build.

Initialization follows this order:

1. The demo TypeScript configures the application-wide Jivs services.
2. The demo calls `loadDemoShell()` with the placeholder and the content file URL. The shell arranges the content, checks topic references, attaches documentation navigation, and displays Intro.
3. After loading completes, the demo locates its elements, installs the form, and initializes its values and behaviors. This includes the connections to the payment dialog and submission workflow.

Scripts embedded in the loaded content cannot be relied on to execute. The entry module owns initialization and reports loading or setup failures visibly rather than leaving an incomplete demo on screen.

### Form, documentation buttons, and topic blocks

The content file supplies the three sections expected by the shell:

- `data-demo-form` contains the demo's form area, including its controls and info icons.
- `data-demo-buttons` contains the standard topic buttons in display order. Each button's `data-demo-show-topic` names one topic.
- `data-demo-topic-list` contains the documentation blocks, each identified by a unique `data-demo-topic`.

The standard topics are Intro, Loading the page, Model business rules, Attendee form, Order form, Payment form, Localization, and Submission. The Intro topic uses the name `intro`.

Info icons declare their topic connections in the HTML using `jivs-demo-hint`. An icon can name multiple topics, which the shell displays together in the specified order. In the stacked layout, selecting an icon scrolls to the topic heading, respecting reduced-motion preferences. Topic blocks can be reused by multiple icons or standard buttons. Payment-dialog documentation is available through the Credit card standard topic outside the modal.

Within a topic, use a `<button type="button" data-demo-topic-link="rules">` to navigate directly to another topic. The attribute names one `data-demo-topic`; the shell validates it when loading the content, shows the destination, and moves keyboard focus to its heading. If the destination has a standard topic button, that button becomes selected. A link to an info-only topic does not select an info icon.

Make the split Submit control from the shell fixture reusable by any demo, including Expo. The fixture currently owns its markup and behavior; promote the reusable control into shared demo support rather than tying it to the fixture's model or API. Each demo supplies its own submission behavior. Keep the shell independent of Jivs and application-specific submission code.

### Source files used by the code explorer

The demo supplies the explorer's explanations and examples. These may include HTML from the form and TypeScript from the demo's rules and submission files, as well as focused examples written for a topic. The method for obtaining field HTML is not yet settled; examples should be understandable application code and need not reproduce demo-only code generation.

Displayed HTML omits shell-only `jivs-demo-hint` elements and is shown as code, not rendered as markup. TypeScript examples use Prism highlighting. The shell omits comments marked `/*** ... ***/` from displayed TypeScript while retaining ordinary comments.

## 4. Models, rules, and services

The demo separates the data and rules that can be shared with server-side validation from the configuration needed to run the browser form. The payment dialog has its own model and manager. Field-by-field rules and builder syntax are covered in sections 6–8.

### Shared registration and order model

The main model represents one attendee's registration and order. Registration includes attendee and company information. The order represents the event-day selection, USD amounts, payment state, and transaction ID.

The registration form does not add a UI-only confirmation property. The business model includes the calculated USD amount, discount, and total due. The discount-code input is UI-only.

The payment model is separate and contains only card number, expiry, and security code. The amount is passed to the dialog for display and the simulated transaction, not added to that model. Card details never become part of the registration and order model.

The following are preliminary model snippets. The combined registration and order model stores amounts in USD. `discountFromCode` is the USD amount returned by the lookup; the code itself is not a model property.

```ts
interface RegistrationData {
    firstName?: string | null;
    lastName?: string | null;
    jobTitle?: string | null;
    homeCountry?: string | null;
    homeState?: string | null;
    companyName?: string | null;
    companyEmail?: string | null;
    businessType?: string | null;
    role?: string | null;
    day1: boolean;
    day2: boolean;
    discountFromCode?: number;
    paymentState?: 'pending' | 'approved' | 'denied';
    transactionId?: string | null;  // identity returned by payment service
    amount?: number; // all items sold without discount
    totalDue?: number;  // amount - discount
    paid?: number;
    discount?: number;
}

interface PaymentData {
    cardNumber?: string | null;
    expiry?: Date | null;
    securityCode?: string | null;
}
```

### Shared model rules and form-specific rules

Define the shared model rules in a `ValueHostRulesBase` subclass using the fluent builder. Registration requiredness, conditional job title and state requirements, email syntax, and country and state normalization belong to the shared rules and their data-type support. Server-side validation can use these rules without depending on the DOM.

A form-specific subclass adapts or extends the model rules for the browser form. It can supply labels, messages, and genuinely form-specific configuration without replacing the shared business rules. Keep UI-only ValueHosts, including the code-entry field, in the form layer and exclude them from model output.

The shared rules and their dependencies must also be available to the local server stand-in. If configuration is modified for an individual manager after `configure()`, disable caching for that configuration so the changes do not affect a cached configuration shared elsewhere.

The [RegistrationModelRules](./dom/marketinglife-expo/RegistrationModelRules.ts) class configures the shared fields, payment rules, and calculations. The form adaptation assigns the UI validation groups. The following preliminary sketch illustrates the overall structure; use the source for the complete implementation.

```ts
class RegistrationModelRules extends ValueHostRulesBase {
    constructor(services: IJivsServices) {
        super(services);
    }

    protected override configureRules(builder: IValueHostsManagerConfigBuilder): void {
        builder.field('FirstName', LookupKey.String, { propertyName: 'firstName' })
            .requireText();
        builder.field('LastName', LookupKey.String, { propertyName: 'lastName' })
            .requireText();
        builder.field('JobTitle', LookupKey.String, { propertyName: 'jobTitle' })
            .when(
                (when) => when.fieldValue('Role').equalTo('Senior management'),
                (then) => then.parentValue().requireText()
            );
        builder.field('HomeCountry', 'Country', { propertyName: 'homeCountry' })
            .requireText();
        builder.field('HomeState', 'USState', { propertyName: 'homeState' })
            .when(
                (when) => when.fieldValue('HomeCountry').equalTo('United States'),
                (then) => then.parentValue().requireText()
            );
        builder.field('CompanyName', LookupKey.String, { propertyName: 'companyName' })
            .requireText();
        builder.field('CompanyEmail', EmailAddressLookupKey, { propertyName: 'companyEmail' })
            .requireText();
        builder.field('BusinessType', LookupKey.String, { propertyName: 'businessType' })
            .requireText();
        builder.field('Role', LookupKey.String, { propertyName: 'role' })
            .requireText();

        builder.static('DayPrice', LookupKey.Currency, { initialValue: 10 });
        builder.static('TwoDayDiscountRate', LookupKey.Percentage, { initialValue: 0.10 });

        builder.field('Day1', LookupKey.Boolean, { propertyName: 'day1', initialValue: true })
            .any((children) => [
                children.fieldValue('Day1').equalTo(true),
                children.fieldValue('Day2').equalTo(true)
            ], 'Select at least one day.');
        builder.field('Day2', LookupKey.Boolean, { propertyName: 'day2', initialValue: true });
        builder.field('DiscountFromCode', LookupKey.Currency, { propertyName: 'discountFromCode', initialValue: 0 });
        builder.field('PaymentState', LookupKey.String, { propertyName: 'paymentState', initialValue: null })
            .requireText('Payment approval is required.', 'Payment approval is required.')
            .equalTo('approved', 'Payment approval is required.', 'Payment approval is required.');
        builder.field('TransactionId', LookupKey.String, { propertyName: 'transactionId' })
            .regExp(/^(?:[A-Z]{4}[a-z0-9]{10})?(?![\s\S])/, 'Invalid transaction ID.');
        builder.field('Paid', LookupKey.Currency, { propertyName: 'paid' });

        builder.calc({
            name: 'AmountCalc', dataType: LookupKey.Number, calcFn: calculateAmount,
            dependencyValueHostNames: ['Day1', 'Day2', 'DayPrice']
        });
        builder.field('Amount', LookupKey.Currency, {
            propertyName: 'amount', calculation: { sourceValueHostName: 'AmountCalc' }
        });
        builder.calc({
            name: 'DiscountCalc', dataType: LookupKey.Number, calcFn: calculateDiscount,
            dependencyValueHostNames: ['Day1', 'Day2', 'Amount', 'TwoDayDiscountRate', 'DiscountFromCode']
        });
        builder.field('Discount', LookupKey.Currency, {
            propertyName: 'discount', calculation: { sourceValueHostName: 'DiscountCalc' }
        });
        builder.calc({
            name: 'TotalDueCalc', dataType: LookupKey.Number, calcFn: calculateTotalDue,
            dependencyValueHostNames: ['Day1', 'Day2', 'Amount', 'Discount']
        });
        builder.field('TotalDue', LookupKey.Currency, {
            propertyName: 'totalDue',
            calculation: { sourceValueHostName: 'TotalDueCalc', textForUndefined: 'n/a' }
        });
    }
}
```

`calculateAmount` reads the two day selections and day price, returning zero when neither is selected. `calculateDiscount` returns zero when neither day is selected; otherwise it adds the 10% two-day reduction, when applicable, to the USD code discount. `calculateTotalDue` returns `undefined` if neither day is selected; otherwise it subtracts the combined discount from the full amount, with a minimum of zero. Each function reads its inputs through the manager. The planned payment rules require approval and check the format of a nonempty transaction ID, as described in sections 8 and 9.

The country and state mappings and data-type checks, and the email data-type check, must be registered with the services used by these rules. The draft uses canonical country and role values in the conditional rules. Country and state checks are generated from their data types, so the builder does not need to repeat them.

The browser form starts from those rules and customizes them through `IAdaptModelRulesToForm`. The implemented [ExpoFormRules](./dom/marketinglife-expo/ExpoFormRules.ts) adds localized labels, the state enabler, and the UI-only code field. The abbreviated sketch below shows the adaptation; use the source for the complete configuration.

```ts
class ExpoFormRules extends RegistrationModelRules implements IAdaptModelRulesToForm {
    public adaptToForm(adapter: IFormConfigAdapter): void {
        adapter.modify('FirstName', { label: 'First name' });
        adapter.modify('LastName', { label: 'Last name' });
        adapter.modify('JobTitle', { label: 'Job title' });
        adapter.modify('HomeCountry', {
            label: 'Home country',
            parserLookupKey: 'Country',
            formatterLookupKey: LookupKey.String,
            reformatTextValue: true
        });
        const isUS: EqualToConditionConfig = {
            conditionType: ConditionType.EqualTo, valueHostName: 'HomeCountry', secondValue: 'United States'
        };
        const stateEnabler: AllMatchConditionConfig = {
            conditionType: ConditionType.All, conditionConfigs: [isUS],
            treatUndeterminedAs: ConditionEvaluateResult.NoMatch
        };
        adapter.modify('HomeState', {
            label: 'Home state',
            parserLookupKey: 'USState',
            formatterLookupKey: LookupKey.Uppercase,
            reformatTextValue: true
        })
            .whenToEnable((when) => when.conditionConfig(stateEnabler));
        adapter.modify('CompanyName', { label: 'Company name' });
        adapter.modify('CompanyEmail', { label: 'Company email' });
        adapter.modify('BusinessType', { label: 'Business type' });
        adapter.modify('Role', { label: 'Role' });
        // additional fields needed by the form
        adapter.field('DiscountCode', LookupKey.String, {
            label: 'Discount code', group: 'Payment',
            writerRule: { when: 'always', then: 'skip' }
        }).regExp(/^[A-Z0-9]{0,6}(?![\s\S])/, 'That is not a valid discount code.');
    }
}
```

The state enabler treats an undetermined comparison as no match, including when country input is empty or cannot be parsed. The form must also hide the state editor when the country is not the United States; the enabler controls the ValueHost, not the HTML visibility. Both day selections begin checked. The ValueHost with the day-selection validator belongs to the order group so it reports an error if neither is selected.

After local validation of a nonempty `DiscountCode`, a change handler calls a simulated asynchronous lookup. `EXPO5`, `LIFE5`, and `SHOW5` return `{ success: true, value: 5 }`; an unsupported code returns `{ success: false }` and is reported as an external issue against `DiscountCode`. The field's code-explorer topic shows the supported codes. The handler writes a successful result to `DiscountFromCode`, whose value-change notification triggers the dependent calculated fields.

For an unsupported code, use `addExternalIssueFound()` with the field name and `errorCode: ConditionType.RegExp`. Jivs swaps the issue into the matching validator's result, so the field and summary use the same message as a locally invalid code. The singular method avoids replacing unrelated external issues.

The handler must manage pending lookups, clear stale discount values and issues, and ignore superseded results. The fixed code discount does not need another lookup when the selected days change. Do not allow normal submission while the current lookup is unresolved or rejected; the demo-only options that bypass client validation are exempt. A later local validation can clear the swapped issue because the unsupported code may still match the regular expression. Retain the lookup outcome independently, but do not restore the issue.

### Supporting data types, parsers, and formatters

Create one application-wide `JivsServices` instance at startup and share it with every ValueHostsManager, including the payment dialog and the local server stand-in. Register all data-type support once, **before** creating rules and managers. The examples below use the existing `createJivsServices('en-US', ...)` setup, which already registers a trimming `CleanUpStringParser` for `LookupKey.String`, `StringFormatter`, `UppercaseStringFormatter`, and `CurrencyFormatter('USD')`. The demo uses local copies of the four supporting files from `jivs-examples`; maintain those copies independently.

Register the demo's user-facing cultures as `en-US`, `fr-US`, and `es-US`. These retain French or Spanish text localization while identifying the United States as the application region. Culture fallback should be `fr-US -> fr -> en` and `es-US -> es -> en`; do not use `es-MX` or another region because regional conventions can change the displayed USD format.

Currency and number formatting remain separate from text localization. The standard `CurrencyFormatter('USD')` asks `Intl.NumberFormat` to use the active culture, so `fr-US` does not automatically produce US number formatting. Expo registers a separate whole-dollar USD formatter that formats through `en-US`, even while labels, messages, and static text use `fr-US` or `es-US`. The currency fields select it with `formatterLookupKey`, leaving the standard Currency formatter available for other formats. Keep native numeric values unchanged; a different language must not alter the whole-dollar display's thousands or decimal separators.

The builder's `dataType` is normally the lookup key for both parsing and formatting. The DOM adapter sends editor text to `setTextValue()`; the FieldValueHost asks the parser service for that key. The explicit `parserLookupKey` settings in `ExpoFormRules` above show the connection, but are redundant here because they equal the fields' data types. The formatter can use a different key, as HomeState does. A parser registration does not automatically add a native-value validator.

For example, the adapter's work for the country field is equivalent to this; form code does not need to make this call itself:

```ts
const country = manager.getFieldValueHost('HomeCountry');
if (!country)
    throw new Error('HomeCountry is not configured.');
country.setTextValue('usa');
// country.getValue() is now 'United States'.
```

Other ordinary text fields use the registered trimming string parser and string formatter. The day checkboxes use Boolean values. Calculated prices use the Expo USD formatter rather than an editable text parser, with fixed US number and currency formatting.

#### Country and state

These are complete mappings for the agreed inputs. `StringMappingParser` trims surrounding whitespace by default and matches case-insensitively; one mapping parser per key handles both cleanup and canonicalization. Group each custom data type's registrations in its own function, following the pattern of `registerEmailAddress()`. An application setup function can call the individual functions.

```ts
const countryMapping: string[][] = [
    ['United States', 'US', 'USA', 'United States of America'],
    ['Canada', 'CA'],
    ['Mexico', 'MX'],
    ['United Kingdom', 'GB', 'UK', 'Great Britain']
];

const stateCodes = [
    'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA',
    'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
    'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ',
    'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
    'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY'
];

function canonicalPattern(values: string[]): RegExp {
    const escaped = values.map((value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return new RegExp(`^(?:${escaped.join('|')})?(?![\\s\\S])`);
}

function registerCountry(services: IJivsServices): void {
    services.lookupKeyFallbackService.register('Country', LookupKey.String);
    services.dataTypeParserService.register(new StringMappingParser('Country', {
        mapping: countryMapping,
        errorMessage: 'Enter a supported country.'
    }));
    const check: RegExpConditionConfig = {
        conditionType: ConditionType.RegExp,
        expression: canonicalPattern(countryMapping.map((group) => group[0])),
        supportsDuringEdit: false
    };
    services.dataTypeCheckExtensionService.registerDataType('Country', [check]);
    services.errorMessagesService.registerErrorMessage(
        ConditionType.RegExp, 'Country', { '*': 'Enter a supported country.' }
    );
}

function registerUSState(services: IJivsServices): void {
    services.lookupKeyFallbackService.register('USState', LookupKey.String);
    services.dataTypeParserService.register(new StringMappingParser('USState', {
        mapping: stateCodes.map((code) => [code]),
        errorMessage: 'Enter a valid US state code.'
    }));
    const check: RegExpConditionConfig = {
        conditionType: ConditionType.RegExp,
        expression: canonicalPattern(stateCodes),
        supportsDuringEdit: false
    };
    services.dataTypeCheckExtensionService.registerDataType('USState', [check]);
    services.errorMessagesService.registerErrorMessage(
        ConditionType.RegExp, 'USState', { '*': 'Enter a valid US state code.' }
    );
}

function registerExpoEmailAddress(services: IJivsServices): void {
    services.lookupKeyFallbackService.register(EmailAddressLookupKey, LookupKey.String);
    services.conditionFactory.register<EmailAddressConditionConfig>(
        EmailAddressConditionType, (config) => new EmailAddressCondition(config)
    );
    services.dataTypeCheckExtensionService.registerDataType(EmailAddressLookupKey, [
        { conditionType: EmailAddressConditionType }
    ]);
    services.errorMessagesService.registerErrorMessage(
        EmailAddressConditionType, EmailAddressLookupKey, { '*': 'Enter a valid email address.' }
    );
}
```

For example, `usa` becomes the native value `United States`, and `ca` becomes `CA`. Both editors use `reformatTextValue` to show the canonical value: the country editor uses `StringFormatter`, and the state editor uses `UppercaseStringFormatter`. The fallback keys also let model-loaded native values use the existing string formatter. Empty text remains empty for the required rules; unsupported nonempty text produces a parser issue. See [StringMappingParser](../jivs-examples/src/StringMappingParser.ts).

The supported countries and state codes are business requirements, not only input-formatting rules. Each registration generates a data-type check for the canonical native values; no additional validator is needed in the builder. The checks allow empty values so the separate required rules govern when a value is needed. `supportsDuringEdit: false` avoids testing unparsed aliases such as `USA` against the canonical list while the visitor types.

The email registration uses the example's condition and automatic data-type check; the fallback selects the ordinary string parser and formatter. It registers those parts directly instead of calling `registerEmailAddress()`, whose specialized builder creators would be replaced by the credit-card helper's creators. The demo rules use the lookup key and automatic data-type check rather than either helper's custom fluent methods. If those methods are needed later, provide combined builder creators rather than replacing one with the other.

#### Payment entry

The dialog has its own manager, but uses the same application-wide services. Register its data types alongside the registration and order data types:

```ts
function registerExpoCreditCardNumber(services: IJivsServices): void {
    services.lookupKeyFallbackService.register(CreditCardLookupKey, LookupKey.String);
    services.conditionFactory.register<CreditCardNumberConditionConfig>(
        CreditCardNumberConditionType, (config) => new CreditCardNumberCondition(config)
    );
    services.dataTypeParserService.register(new CreditCardNumberParser(CreditCardLookupKey));
    services.dataTypeCheckExtensionService.registerDataType(CreditCardLookupKey, [
        { conditionType: CreditCardNumberConditionType }
    ]);
    services.errorMessagesService.registerErrorMessage(
        CreditCardNumberConditionType, CreditCardLookupKey,
        { '*': 'Enter a valid card number.' }
    );
}

function registerExpoExpiry(services: IJivsServices): void {
    services.dataTypeParserService.register(new ExpiryParser(
        ExpiryLookupKey, ['en-US'], { order: 'my', separator: '/' }
    ));
    services.dataTypeFormatterService.register(new ExpiryFormatter());
}

function registerAdditionalDataTypes(services: IJivsServices): void {
    registerCountry(services);
    registerUSState(services);
    registerExpoEmailAddress(services);
    registerExpoCreditCardNumber(services);
    registerExpoExpiry(services);
}
```

The credit-card registration uses the example's `CreditCardNumberParser` and Luhn condition without replacing the shared builder creators. The parser removes spaces and hyphens and reports other non-digits. Its string fallback supplies the formatter, not a second parser. Use a separate rule for the demo's 12–19 digit limit. The expiry parser returns a UTC `Date` on the first of the month; a separate rule must reject expired months. Security code uses the existing string parser and formatter plus a three- or four-digit validation rule.

The expiry example includes an `ExpiryFormatter` in [ExpiryDataType.ts](../jivs-examples/src/ExpiryDataType.ts), following the `DateTimeFormatterBase` and `Intl.DateTimeFormat` patterns in [DataTypeFormatters.ts](../jivs-engine/src/DataTypes/DataTypeFormatters.ts). Expo registers its local copy for `ExpiryLookupKey` alongside the month/year parser. It formats in UTC so a first-of-month native date does not display as the preceding month in another time zone. The quick-fill examples will supply native `Date` values, making this formatter necessary for display. The parser and formatter have been verified together for Expo's supported cultures, including empty and invalid values.

At application startup, configure the instance once and pass it to the rules used by each manager:

```ts
const services = createJivsServices('en-US', JivsEnvironment.DOM);
registerAdditionalDataTypes(services);
configureJivsDom(services);
```

The payment rules select the registrations and use a `CurrentMonth` StaticValueHost for the expiry comparison:

```ts
builder.field('CardNumber', CreditCardLookupKey, {
    propertyName: 'cardNumber'
}).requireText().stringLength(19, {
    minimum: 12,
    supportsDuringEdit: false,
    errorMessage: 'Enter 12 to 19 digits.'
});
builder.static('CurrentMonth', ExpiryLookupKey);
builder.field('Expiry', ExpiryLookupKey, { propertyName: 'expiry' })
    .notNull('Enter an expiry date.')
    .greaterThanOrEqual(valueHost('CurrentMonth'), 'The card has expired.');
builder.field('SecurityCode', LookupKey.String, { propertyName: 'securityCode' })
    .requireText().regExp(/^\d{3,4}$/, 'Enter 3 or 4 digits.');
```

The automatic credit-card data-type check supplies Luhn validation; it does not replace the required and length rules. The length rule uses `stringLength`, whose category does not suppress automatic data-type checks. A separate `regExp` condition defaults to the DataTypeCheck category and would suppress the automatically generated Luhn validator. `ExpiryConverter` supports the month/year comparison; the dialog refreshes `CurrentMonth` using UTC when opened, when loading an example, and before validation. See also [CreditCardNumberDataType](../jivs-examples/src/CreditCardNumberDataType.ts) and [EmailAddressDataType](../jivs-examples/src/EmailAddressDataType.ts).

#### Native values and the simulated server

The server stand-in receives a model rather than editor text. It uses the application-wide services with a separate manager, reads the model, and validates. Unlike the shell fixture, it does not create another services instance:

```ts
async function validateRegistration(model: RegistrationData, services: IJivsServices) {
    const manager = new ValueHostsManager(new RegistrationModelRules(services).configure());
    try {
        new ModelReader(manager, model).read();
        const result = await manager.validate();
        if (result.runOutcome !== ValidationRunOutcome.Completed)
            throw new Error('Simulated server validation did not complete.');
        return result; // Convert this to the demo's external response shape.
    }
    finally {
        manager.dispose();
    }
}
```

`ModelReader` sets native values, which are expected to already be the official values; it does not use the parsers to interpret user input again. The registered country and state checks enforce the allowed canonical string values regardless of how they enter a manager. Formatting does not replace those checks. The reader leaves a missing property unassigned, so a ValueHost's configured initial value remains in place. In the draft rules, that includes the two day selections initially set to `true`; do not mistake those UI defaults for submitted values. Request runtime-shape validation is separate, and the browser-based stand-in is not a security boundary.

For the calculated displays, the Expo USD formatter formats the currency fields with fixed US conventions; `TotalDue` uses localized `n/a` fallback text. Day checkboxes use Boolean values. No additional parser is needed for those read-only calculated displays.

### Main and payment managers

The main `ValueHostsManager` owns the registration and order ValueHosts and their two Validation Groups. 
- Contact
- Payment

Its form-specific configuration also supplies the code-entry field. Payment state connects the order to the payment dialog without creating separate managers for the two tabs.

The payment dialog uses a separate `ValueHostsManager` and form. It validates the card-entry model and handles results from the simulated payment service. It returns an approval result containing the transaction ID and amount to the main form. Cancellation returns no ID. The dialog clears its card-entry values on cancellation and clears its fields and validation state after approval before reuse.

All managers share the single configured services instance. DOM setup and form installation belong to the browser; shared model rules must not require them. The local stand-in shares the browser's services and DOM-oriented token resolver, so response conversion must account for that rather than pretending it runs with a separate server resolver. The request/response design for final submission remains open.

## 5. Registration and order form

The main form is one compact experience with two tabs, one `ValueHostsManager`, and one final Submit action. The payment dialog is a separate form and manager; it does not replace the main form's submission.

### Layout, branding, and control panel

Use the fictional MarketingLife Expo name and a playful, colorful wordmark. Make the simulated nature of payment clear. The Demo Shell supplies the surrounding form and code-explorer layout; the demo supplies the content inside the form area.

Place the wordmark and an accessible language selector in the page header. Position the selector at the top right, labeled `Language:`, with `EN`, `FR`, and `SP` buttons for English, French, and Spanish. Use `en-US`, `fr-US`, and `es-US` as the manager cultures. When the selection changes, assign the selected culture to both manager instances, then call each installed `ElementRegistry.cultureChanged()`. `SelfNamingLabelPresentation` refreshes labels configured with `labell10n`; `LocalizeTextPresentation` refreshes ordinary text configured with `data-jivs-localizekey`. The culture notification also revalidates the manager and rebuilds localized issues and summaries.

By design, switching culture revalidates existing fields and external validation issues follow Jivs's current culture behavior: validation issues are rebuilt or cleared as validation runs, while failure issues remain. This may reveal untouched required fields after a switch; that is accepted for the demo. Previously external validation issues may be cleared and are not restored by the culture switch.

All visitor-facing form text should have translations for `en-US`, `fr-US`, and `es-US`, using `ErrorMessagesService.register()` or `registerErrorMessage()` through its localization keys. Demo tools, including quick-fill controls, remain in English. The form model and dropdown native values remain canonical and do not change with culture. USD values remain USD and use US number formatting as described above.

Keep the demo's control panel compact. Visitors can enter their own values or use the demo-only quick-fill select described below. Keep the shared Validation Summary near the top of the form, followed by the tabs and their active content. Keep the final Submit action visible regardless of the active tab.

Use readable labels, semantic grouping, and responsive styling that works in the shell's adjustable form area. Associate labels, errors, and controls accessibly. Info icons connect the form's features to the shell's documentation, including the tabs, fields, and Submit action.

### Registration and order tabs

Show Registration first. It contains distinct attendee and company sections; the agreed fields and their rules are detailed in section 6. The Order tab contains the day selections, discount-code entry, calculated amounts, and payment action; section 7 covers those details.

Only the active tab's content is displayed, but both tabs remain part of the same form and manager. Switching tabs must preserve entered values, validation results, and payment state. Provide accessible tab names, selected state, and keyboard navigation. The separate payment dialog is described in section 8.

### Demo quick fill

Place an accessible, clearly labeled demo quick-fill select in the header below the language controls. It is a demo convenience, not part of the registration model or submission, and its text remains in English. Offer four named examples: two valid attendees (one US and one Canadian), an invalid email, and a senior manager missing a job title. The select returns to its prompt after a choice so the same example can be selected again. Visitors can still edit the populated fields.

The Registration quick fill uses `ModelReader` to load each example's native model values into the main manager. Its filter reads only Registration ValueHosts, preserving existing Order and payment values and the UI-only discount code and its lookup state. A `ModelWriter` could instead populate a model from the current manager before the example's registration properties are replaced, but it does not include the UI-only code. Keep country and state visibility and enabled behavior consistent with the resulting values.

By default, `ModelReader.read()` calls `valuesInitialized()`, which recalculates calculated fields and runs preliminary validation. Do not add a full validation merely to load an example: preliminary validation can show the invalid email but defers missing-required errors, such as the senior manager's job title, until ordinary validation. Native model values do not pass through the text parsers.

Verify all four examples, repeated selection, editing afterward, US and non-US state behavior, and preservation of Order, payment, and discount lookup state. A separate quick-fill select for the payment dialog is described in section 8.

### Validation groups, tab navigation, and submission availability

Assign the registration and order ValueHosts to the two groups named in section 4: `Contact` for Registration and `Payment` for Order. Leave `PaymentState` ungrouped so its approval rule participates in full submission validation but not Payment-group tab validation. Group membership belongs to the validatable ValueHosts; the manager's group filter selects which hosts participate in a validation call. Shared model rules remain independent of DOM installation.

When a visitor selects the other tab, validate the current tab's group and wait for the result. Switch only when that group can proceed; otherwise remain on the current tab and show its issues. This applies in either direction, including when returning from Order to Registration. A click on a Validation Summary issue is the exception described below.

The main Submit button stays visible and enabled, even when fields are invalid, payment is not approved, or the discount lookup is pending or rejected. Its demo-options menu remains available to exercise the alternative submission paths described in section 9. On normal Submit, run the combined pre-submit workflow and validate all groups before submission; report problems rather than relying on a disabled button.

Validation calls and state updates must not permit an unresolved lookup to pass, even if local validation clears an unsupported-code issue. Section 7 describes the discount lookup's issue and clearing lifecycle.

### Validation Summary and issue navigation

Use one shared, inline Validation Summary for the main form. It can show issues from either tab and form-level issues from submission.

Attach an `IssueClicked` listener to the summary presentation element. For an issue associated with a field, use the event's `elementIdentifier` to find the field and its tab, activate that tab, and focus the editor. This navigation bypasses the ordinary current-tab validation gate, so an issue on the other tab remains reachable. An issue without an associated field should remain readable in the summary without attempting field navigation.

Make actionable issues recognizable and accessible by keyboard as well as pointer. The stock formatter produces `span` or `li` elements, and the stock presentation listens for clicks; those elements are not keyboard-operable controls by default. Supply accessible interactive markup and activation behavior rather than relying on styling alone.

### Popup field presentation

Use `PopupErrorMessageDisplayPresentation` for field errors on both main-form tabs and in the payment dialog. Enable `popupOnHover` so hovering over the error indicator opens its popup. Retain the presentation's click and keyboard access. The shared Validation Summary remains inline.

Configure the registered Jivs DOM popup presentation and popup mechanism with that behavior. There is no field-presentation switch; code-explorer examples show the popup configuration used by the demo.

## 6. Registration

The Registration tab collects information for one attendee and their company. Country and state describe the attendee's residence for badge personalization, not the company's location. All registration fields use the main manager and its `Contact` validation group.

### Attendee and company information

Arrange the fields in two clearly labeled sections:

| Section | Field | Requirement |
| --- | --- | --- |
| Attendee | First name | Required |
| Attendee | Last name | Required |
| Attendee | Job title | Required for senior management; otherwise optional |
| Attendee | Home country | Required; text input |
| Attendee | Home state | Text input, shown and required only for a US home country |
| Company | Company name | Required |
| Company | Company email | Required; syntax check |
| Company | Business type | Required; dropdown |
| Company | Role | Required; dropdown |

Place home country after job title, followed by home state. Business type choices are `Retail sales`, `Wholesaler`, `Distributor`, and `Producer`. Role choices are `Senior management`, `Sales / business development`, `Marketing`, `Procurement / buying`, `Operations`, `Product / category management`, and `Other`. The stored value for senior management must match the value used by the conditional job-title rule.

Keep the controls and their labels easy to read in the shell's form area, with field-level info icons connecting to relevant rules and HTML in the code explorer.

### Required and conditional fields

The shared `RegistrationModelRules` in section 4 defines the required fields. Company email uses the registered email data type's syntax check; the demo does not verify that the address exists or belongs to the company.

The shared job-title rule requires text when `Role` is `Senior management`. Reevaluate it when the role changes so the requirement and any related issue reflect the current role. Job title remains available for other roles.

The shared home-state rule requires text when the canonical `HomeCountry` value is `United States`. The form-specific state enabler uses the same condition. The UI also hides the state row when the country is not the United States; disabling the ValueHost alone does not hide its HTML. When the country changes, keep the row's visibility and the ValueHost's enabled state in agreement, and update the required indicator and validation presentation accordingly.

Clear a previously entered state when the country changes away from the United States, so it is not submitted with a non-US country. Disabling the ValueHost alone does not clear its value. If the enabler has already disabled it, use the setter's `overrideDisabled` option when clearing; a normal setter does not change a disabled ValueHost. If the visitor returns to the United States, they enter the state again.

### Country and state parsing, formatting, and validation

Country is a text input using a case-insensitive mapping to canonical names:

| Canonical value | Accepted input |
| --- | --- |
| `United States` | `US`, `USA`, `United States`, `United States of America` |
| `Canada` | `CA`, `Canada` |
| `Mexico` | `MX`, `Mexico` |
| `United Kingdom` | `GB`, `UK`, `Great Britain`, `United Kingdom` |

Use the canonical value for the state condition, not the text as typed. Reformat the country editor to show that canonical value after parsing. An unsupported nonempty country produces a parser error; an empty country is handled by the required rule. The country does not affect price or currency.

For home state, accept only the two-letter codes for the 50 US states, case-insensitively. Normalize accepted codes to uppercase and enable `reformatTextValue` with an uppercase formatter so the editor displays the normalized value. An unsupported nonempty code produces a parser error; an empty state is handled by the conditional required rule.

Reuse `StringMappingParser` and the formatting support described in section 4. Its default trimming and mapping happen in one parser; two parsers registered for the same key do not automatically form a processing chain.

The registered data-type checks also enforce the country and state business requirements on native values. They are generated automatically; the builder need not repeat them.

Verify the required and conditional rules, role changes, supported aliases and casing, invalid country and state input, uppercase state display, and state visibility and enabled behavior when the country changes.

## 7. Order

The Order tab covers the event-day selections, optional discount code, calculated amounts, and simulated payment. Its validatable ValueHosts belong to the main manager's `Payment` validation group. The payment dialog has a separate manager and is covered in section 8.

### Event day selection and pricing

The order is for one attendee. Use one checkbox each for Day 1 and Day 2. Each day costs US$10; both start selected and at least one must remain selected. Promote the US$2 saving beside the day choices. The shared day-selection rule reports an issue when neither is selected. Day 1 owns the issue, displayed beside both checkboxes; each checkbox has an info icon for the shared day-selection topic.

Both fields use `LookupKey.Boolean` and an initial value of `true`. Each checkbox has `value="true"`: the checkbox text adapter reads that value when checked and an empty string when unchecked, which the Boolean parser converts to `true` and `false`.

Selecting both days applies a 10% discount to the full price. A supported discount code contributes a separate fixed US$5 discount. The combined discount and total due are calculated as follows:

| Selection | Supported code? | Full amount | Combined discount | Total due |
| --- | --- | ---: | ---: | ---: |
| Neither day | Either | US$0 | US$0 | n/a |
| One day | No | US$10 | US$0 | US$10 |
| One day | Yes | US$10 | US$5 | US$5 |
| Both days | No | US$20 | US$2 | US$18 |
| Both days | Yes | US$20 | US$7 | US$13 |

`DayPrice` and `TwoDayDiscountRate` are static ValueHosts holding the shared constants. Calculations read those hosts rather than embedding the constants. The model stores the full amount, combined discount, and total due in USD.

### Discount code and asynchronous lookup

`DiscountCode` is an optional form-only field. Its purpose includes demonstrating how the form adapter adds a field with its own validation without adding it to the shared model. It accepts up to six uppercase letters or digits and is excluded from model output. Once a nonempty value passes local field validation, a change handler calls a simulated asynchronous lookup. Show the supported codes `EXPO5`, `LIFE5`, and `SHOW5` in the field's code-explorer topic. Each yields a fixed US$5 discount.

The mock returns `{ success: true, value: 5 }` for a supported code and `{ success: false }` for an unsupported one. On success, write the returned amount to the model's `DiscountFromCode` field. For an unsupported code, report an external issue against `DiscountCode` using `addExternalIssueFound()` with `ConditionType.RegExp`, so the matching local validator supplies the same message for an unsupported code and a malformed one. This lookup is application behavior, not an async Jivs validator.

When the code is edited, immediately clear the previous discount by setting `DiscountFromCode` to `0` and disregard any earlier request's response. Detect text edits rather than waiting only for a parsed native-value change: Jivs does not parse intermediate `duringEdit` changes. Track the edited code's lookup status separately from the amount so normal submission cannot use an unvalidated code. After local validation, look up a nonempty valid code; an empty code needs no lookup. The fixed code discount does not depend on the selected days, so a day change does not require another lookup; the calculated totals still update. The mock does not simulate a separate service failure.

Do not allow normal submission while the current lookup is pending or rejected; the demo-only options that bypass client validation are exempt. Retain the lookup rejection until the code changes. A later local validation can clear the swapped unsupported-code issue even though the lookup rejected the code; do not restore the issue. Editing the code clears the rejection and starts the normal validation and lookup process. Keep the applied-discount status visible until the code is edited.

The shared model contains the discount amount, not the code. Consequently, the server cannot independently verify the code from that model; this is an accepted limitation of the demo.

### USD price formatting

Display prices and simulated payment amounts in USD, regardless of home country. The `LookupKey.Currency` fields use the registered USD formatter; the numeric calculations use `LookupKey.Number`. Clearly identify the payment as simulated.

### Calculated totals and read-only displays

Use the calculated `FieldValueHost` and `CalcValueHost` pairs in section 4:

1. `AmountCalc` derives the full amount from the selected days and `DayPrice`; `Amount` displays and writes the result.
2. `DiscountCalc` combines the two-day discount, when applicable, with `DiscountFromCode`; `Discount` displays and writes the result.
3. `TotalDueCalc` returns `undefined` when neither day is selected; otherwise it subtracts the combined discount from the amount, with a minimum of zero. `TotalDue` displays and writes the result.

Each calculation's dependency list must include every ValueHost it reads. Configure the calculated fields in dependency order, and ensure initialization publishes their values after the source values and displays are installed. Updating the ordinary `DiscountFromCode` field notifies the dependent calculations.

Use read-only formatted displays for the calculated fields. For `TotalDue`, use a placeholder `<span>` with the normal Jivs editor role and configure `calculation.textForUndefined` as `n/a`. The existing placeholder adapter displays that text without storing it as the value. When neither day is selected, Amount and Discount display US$0, the order remains invalid, and any valid discount code and its stored discount amount are retained for when a day is selected again. The agreed prices and discounts produce whole-dollar totals; a general-purpose rounding policy is outside this fixed-price scenario.

### Payment status and changes to the payable amount

The order's payment action opens the separate dialog with the current USD amount. If a transaction ID already exists, show an alert that the order has already been paid instead of opening the dialog. It cannot start a transaction when `TotalDue` is undefined. Approval closes the dialog and returns a fake transaction ID; the parent records approved payment and shows the ID. The main form's Submit remains separate and requires approved payment.

The model represents `pending`, `approved`, and `denied` payment states. In this demo, opening, processing, denial, and cancellation leave the parent payment fields unchanged; only approval updates them. On approval, set `paid` to the amount passed to the dialog for that transaction. A denial stays in the dialog; its status and transaction ID are not returned to the parent. Cancel returns no new transaction ID and clears the dialog's card-entry values.

After approval, disable the Day 1, Day 2, and discount-code editors, leaving their ValueHosts enabled for validation and model output. A discount lookup started before payment can still resolve afterward; this demo does not gate payment on the lookup. If the payable total changes later, `paid` remains the amount actually paid. Revising or invalidating that payment is outside this demo's scope.

Verify initial selections and totals, all pricing cases above, local and lookup errors, code changes and removal, stale responses, day changes during a lookup, USD formatting and read-only displays, and the connection between payment state and submission availability.

## 8. Payment dialog

The order's payment action opens a modal HTML `<dialog>` containing a separate form and `ValueHostsManager`. Place the dialog outside the main form so the two forms are not nested. Its purpose is to demonstrate a second manager and additional data types and validators through a simple simulated processor. The dialog receives the amount due for display and the simulated transaction; that amount is not part of its three-field card model. Make it clear that this is a simulation and that visitors should use only fake card data.

The payment transaction is separate from the main form's final submission. Card details stay in the dialog's model and must not be added to the registration and order model.

### Card-entry form and validation

The dialog collects card number, expiry, and security code. All three are needed for a payment attempt. Configure the dialog's own rules using the shared services; use popup field errors with hover enabled.

The form adds an Amount FieldValueHost to the card-model rules through a form-specific subclass. A placeholder editor displays the captured order total using the registered whole-dollar USD formatter; the writer excludes it from the card model. Pass the captured amount separately to the simulated API. The payment quick fill reads only the card fields and must not change the amount.

- **Card number:** Reuse `CreditCardNumberParser` to remove spaces and hyphens and reject other non-digits. Use `CreditCardNumberCondition` for the Luhn check and any configured card-type rules. Add a separate 12–19 digit rule for this demo; do not present it as a universal card-network rule.
- **Expiry:** Show one month-first input with a hint that accepts two- or four-digit years. Configure `ExpiryParser` with month-first order and `/`, accepting one- or two-digit months and surrounding whitespace. Two-digit years represent `20YY`; the native value is a UTC `Date` on the first of the month. Add a separate expiry rule that accepts the current month through its end and rejects earlier months.
- **Security code:** Require three or four digits.

Show local validation errors through the field presentations. The dialog-specific popup presentation appends its popups inside the modal so they appear above the dialog backdrop. A Validation Summary beside Cancel uses `NotificationMessageFrame` to show only "Please fix the errors" for field issues, while a separate summary below the buttons shows payment-processor issues. Register the dialog's presentations when application-wide services are created. Use a Submit button presentation to disable Submit when validation blocks saving; processor responses remain non-blocking so the visitor can retry. Associate labels and messages with their fields, and keep the modal usable with keyboard navigation.

### Demo tools and simulated payment responses

Place a separate demo quick-fill select along the bottom of the dialog. Offer four named examples: two locally valid fake cards, one accepted and one denied by the simulated processor, and two locally invalid examples demonstrating a Luhn violation and an expired card. Use `ModelReader` with native payment-model values, including a UTC `Date` for expiry. Its default preliminary validation applies here too. The fake card number determines approval or denial: `4000000000000002` is declined and other locally valid numbers are approved. Invalid examples fail local validation before reaching the processor. There is no separate response selector.

Explain the dialog's Jivs features and demo tools in the Payment form standard topic outside the modal.

### Processing, errors, cancellation, and approval

Submit uses the payment manager's Submission and Submitter to validate and prepare its card model. Only a locally valid attempt invokes a separate async simulated payment API with the validated model and the captured amount. Process its response through the submission before updating the order; finish each attempt to release the submission guard. Show a processing state during the three-second asynchronous delay, and disable both Submit and Cancel while the request is pending. Other dismissal paths, including Escape, must not bypass that pending restriction.

Show payment-processor errors in the dialog's filtered Validation Summary, not as client field-validation errors. Keep the dialog open after a decline so the visitor can correct the data, retry, or cancel. Clear the decline message as soon as any card field changes, including changes made by the quick-fill select; a retry can show a new response. Surface unexpected service failures and leave the dialog usable after processing ends.

The stock `ValidationSummaryPresentation` renders the issues it receives and does not provide an issue-type or error-code filter option. Use a dialog-specific presentation that filters for predictable processor error codes before rendering, without removing other issues from the manager. This customization is another Jivs feature to explain in the code explorer.

Cancel closes the dialog, returns no new transaction ID, and clears the card-entry values, validation state, and processor errors. Escape has the same behavior when the dialog is not processing. Approval returns the fake transaction ID and amount to the order, closes the dialog, and clears the dialog's fields, validation state, and processor errors. Each reopening starts with empty fields and no stale messages.

### Transaction ID and interaction with the order

Approval updates the parent order to `approved`, sets `paid` to the amount passed to the dialog, and returns a fake transaction ID for display. The fake processor generates `DEMO` followed by ten lowercase letters or digits. The final confirmation also shows the ID when present.

A denied transaction remains in the dialog; its status and ID are not returned to the parent. Opening, processing, denial, retries, and cancellation leave existing parent payment fields unchanged. The model includes `pending` and `denied` for realism, although the demo does not assign those states. The dialog and the main form each use a separate submission workflow.

The shared model rules check TransactionId against `/^(?:[A-Z]{4}[a-z0-9]{10})?(?![\s\S])/`: an empty string or four uppercase letters followed by ten lowercase letters or digits. A null or missing ID is also allowed. Replace the existing rules that couple the ID to PaymentState; payment approval is validated separately.

To let visitors try the server-only check, the Submit dropdown offers **Simulate payment server rejection (validation error)**. It changes the start of the Transaction ID in the request model from `DEMO` to `TEST`, which passes the shared format but fails the simulated payment service's check. The form's Transaction ID is not editable. Document the option in both the Transaction ID and Server validation topics.

Verify local validation and expiry boundaries, each simulated response, field-error and filtered-summary placement, pending controls and dismissal, retries, cancellation and approval cleanup, and the parent order's payment state. Also verify the generated ID format, empty IDs, the simulated payment-server rejection, and the distinct shared-format and server-only rejections. Ensure card details never enter the main model.

## 9. Submission lifecycle

The main form has one final Submit action for the combined registration and order. The demo should show the complete path from client-side preparation through server-side validation and response handling, not just stop at local validation. The separate payment transaction is a prerequisite, not this submission.

### Pre-submit work and client validation

Install a submitter on the main manager and use the Jivs submission workflow for each attempt:

1. Start a submission and check `canProceed`; an attempt can already be blocked if another submission is active.
2. Run `tryResolveValidatedModel()`. It validates the manager's ValueHosts, resolves a model, and runs any configured business-model validation. Use the default all-groups validation so both Registration and Order participate.
3. Validate `PaymentState` as part of the shared rules: it must be present and equal to `approved`. Leave its form ValueHost ungrouped so the rule does not block Payment-group tab navigation. Use an initial `null` value so the required validator can report a missing state on submission while preliminary validation suppresses its required error. Remove the duplicate payment check from the Submitter's business-model validation.
4. Check `canProceed` again. Only proceed with the resolved `submission.model` when preparation succeeded and the current discount lookup also permits submission.
5. Send that model to the local server stand-in, then pass the response to `applyResponse()`.
6. Show confirmation only when response processing leaves `canProceed` true. Pass unexpected request or response-processing errors to `applyError()`, and call `finish()` in a `finally` block for every attempt.

Use the reusable split Submit control from section 3. As in the fixture, its main button always performs the normal workflow. The dropdown immediately invokes **Bypass client validation**, then leaves the main button in normal mode. It bypasses client submission validation and the normal payment and lookup gates; it remains available while the discount lookup is pending or rejected and sends the current model to the stand-in even when unpaid or incomplete. The stand-in still applies its server-side rules, including payment approval. The option does not suppress validation during editing. Build the request model separately rather than calling `tryResolveValidatedModel()`, and use the submission guard and response handling.

Three further demo-only options follow the normal workflow, then alter only the request model; the form is unchanged:

- **Simulate payment server rejection (validation error)** changes the start of the Transaction ID from `DEMO` to `TEST`.
- **Simulate illegal input (HTTP 400)** sends a string in `discountFromCode`, which expects a number.
- **Simulate database error (HTTP 500)** replaces the company name with `BAD` so the mock save fails.

In the code explorer, show the recommended normal application workflow and explain the demo-only alternatives and simulated server.

`canProceed` controls progression of the submission attempt; it is distinct from the manager's validation state and `doNotSave`. The normal submission checks the current lookup state during business-model validation, after manager validation may have cleared an external lookup issue. The lookup is application-side async work, not a Jivs AsyncValidator.

`startSubmission()` guards against overlapping attempts. During `tryResolveValidatedModel()`, Jivs detects changes and retries stale preparation within its configured limit. Make processing and failure visible. Handling edits after the prepared model is sent is outside this demo's scope.

### Server validation and request/response contract

The submitted model contains the shared registration and order data, including the calculated USD amounts and payment information. The form-only discount-code input and payment-dialog card details are excluded. The code discount amount is included, but the code itself is not, so the server cannot independently verify the code.

The receiving side validates the model using the applicable shared business rules; client success is not a substitute for server validation. The local stand-in uses the application's shared services, including the country and state data-type checks. Its `ModelReader` runs `valuesInitialized()` by default, recalculating the amount, discount, and total due in the configured dependency order. Use the manager's recalculated values for validation; reading does not modify the original submitted model, which is what the mock save receives. The stand-in accepts `discountFromCode` without independently verifying the form-only code, an intentional demo limitation. No Jivs enhancement is needed for this recalculation.

After shared validation succeeds, perform a server-side business check by calling a simulated payment service for a nonempty transaction ID. The service accepts only `/^DEMO[a-z0-9]{10}(?![\s\S])/`; an empty ID skips the check. A format-valid ID with a different prefix demonstrates an issue that only the server reports. This service checks a fictional pattern, not an actual payment; a real service must verify the transaction itself.

On rejection, add a blocking external issue associated with `TransactionId`, do not call the mock save, and return the manager's current issues, including the new issue, rather than only the earlier validation snapshot. The client shows it in the shared Validation Summary; do not add a TransactionId field-error display. A service failure is an operational error, not a validation rejection. Do not treat an unsuccessful or obsolete validation run as permission to save.

Use a local server stand-in, clearly identified as a simulation rather than a network request or actual server-side security. The JSON request is the `RegistrationData` model, using property names such as `firstName`. A completed request returns HTTP 200 with either `{ success: true, recordId: string }` after the simulated save or `{ success: false, errors: ExpoServerError[] }` for validation issues. The record ID is simulated and is separate from the payment transaction ID. Each error has a nonempty `message` and may have a `code` and a `valueHostName`, both nonempty strings when present. `valueHostName` uses the Jivs name, such as `FirstName`, not the model property name; omit it for a form-level issue. Preserve matching client validator codes. A database failure returns HTTP 500 and illegal input (an issue of type `IllegalInput`) returns HTTP 400; in both cases the client shows its general failure message rather than the server's messages, and the demo's status line includes the code. For demonstration only, the server's message appears in a red box below it. A non-200 status, malformed response, unrecognized property, or unknown field name is an operational failure, not success. No persistence is required.

### Field errors, form-level errors, and confirmation

Use an `ApiSubmitterBase` subclass, or another submitter suited to the eventual response contract, to interpret the response. For an application-specific error format, convert returned errors into Jivs issues. Field-specific issues belong to their corresponding main-form fields and appear in their popup presentations when provided, as well as the shared Validation Summary; form-level issues appear in the summary. TransactionId has no field-error display.

Preserve the server's error codes where they correspond to client validators so Jivs can use the matching client validator's message and behavior. Treat operational failures and malformed or unrecognized responses as failures rather than success. Keep the form available for correction and retry.

After a successful response, show an inline simulated confirmation below the Submit control. It displays "Registration submitted", explains that the simulated registration and order were accepted, and shows the fake transaction ID when present. Confirmation must not appear for validation issues, operational failures, or an attempt that did not proceed. It is cleared at the start of the next attempt, and a successful submission leaves the form editable.

### Payment's relationship to submission

The payment dialog's separate manager handles card validation and the simulated payment service. An approved payment supplies the order's `approved` state and transaction ID; denied, pending, or absent payment does not satisfy the submission requirement. The ungrouped `PaymentState` approval validators do not participate in Payment-group tab validation, so unapproved payment alone does not prevent tab navigation. Full submission validates the state even when the optional transaction ID is empty. The final submission carries order payment information, never the card-entry data.

Opening, processing, denial, retries, and cancellation leave existing parent payment fields unchanged. Revising a prior payment after the order amount changes remains outside this demo's scope.

Verify that invalid client data and unresolved lookup or payment states block normal submission, both groups are validated, duplicate attempts do not produce duplicate requests, and the submitted model excludes UI-only and card fields. Exercise the demo-only alternatives, including during pending and rejected discount lookups, as well as successful responses, field errors, operational or malformed responses, retry, and confirmation. Showing or verifying a form-level error without a `valueHostName` is not required. Malformed responses have no demo path; cover them in the automated tests to be added before Step 20.

## 10. Contextual documentation and code explorer

The demo helps developers both evaluate Jivs and learn how to use it. Its explanations should connect what the visitor sees in the form to the Jivs configuration and application code that produce it. Keep topics focused and approachable, with enough context to explain why a feature is useful.

### Standard topics and info-icon topics

The demo supplies these standard topic buttons in the shell's documentation header:

| Button | Topic ID | Purpose |
| --- | --- | --- |
| Intro | `intro` | Introduce the scenario, simulated payment, and ways to explore the demo. |
| Loading the page | `loading` | Explain application-wide services, app-specific registration, and form initialization. |
| Model business rules | `rules` | Show the shared model rules and their form-specific adaptation. |
| Registration form | `registration-html` | Show the registration fields and their SimpleDom markup. |
| Order form | `order-html` | Show the day selection, discount, calculated displays, and payment action. |
| Payment form | `credit-card` | Explain the payment dialog's model, form-only amount, services, initialization, and transaction. |
| Localization | `localization` | Explain culture registration, localized text, language switching, and USD formatting. |
| Submission | `submission` | Explain preparation, request and response handling, and final confirmation. |

Use the content-file structure in section 3: buttons name topics with `data-demo-show-topic`, topic blocks have unique `data-demo-topic` names, and the Intro topic is named `intro`. The shell displays Intro initially and checks that references are valid.

Place info icons on approximately every field, the tabs, Submit, and other features worth exploring. Each `jivs-demo-hint` names one or more topics in its `topic` attribute. Reuse shared topic blocks for concepts such as required validation or calculated fields, and combine them with field-specific topics when useful. The shell displays a selected icon's topics in the declared order. The selected-topic button returns to those topics and scrolls the icon into view; if the icon is hidden, it reports that without changing the form.

The current shell deliberately excludes hint buttons from the tab order. Standard topic buttons are keyboard accessible, but field-specific topics available only through hints are not reachable through normal keyboard navigation. Account for that limitation when organizing the topics; do not imply that the existing hint control already provides keyboard access.

Field topics show the relevant builder lines and field-specific HTML with SimpleDom attributes. When a field has both model-builder rules and form-adapter changes, show both so the complete configuration is visible; explain form-only fields where no model-builder rule exists. Explain the behavior and how the developer implements it. In particular, distinguish the asynchronous discount lookup from an async validator, the two managers from the two main-form validation groups, and the payment transaction from final submission.

Use **Model rules**, **Adapting the model rules for the form**, and **SimpleDom HTML** for those sections in individual field topics, where applicable. Introduce the HTML with a short explanation of the roles used by that field. Show form-adapter configuration as literal objects rather than hiding their properties in a helper.

Topics should offer a **Jivs features** section near the introduction: a concise list of the Jivs features the example demonstrates and why they matter. Link each item to relevant subsections so readers can explore the implementation. The Payment and Order form topics demonstrate this approach; revisit the remaining topics in a later documentation pass.

Where a topic showcases an interaction, add a **Try this** section with short steps and the expected result. Keep the steps aligned with the features currently available in the demo.

Include a focused quick-fill topic showing the example model and `ModelReader` usage, with `ModelWriter` if used to preserve existing model values. Explain that quick fill is demo-only, that readers use native values, and that the default preliminary validation defers required-field errors. Keep the example aligned with the working implementation.

When a field needs custom data-type support, its info-icon topics also show the relevant data and service registration, not just the builder and HTML. For Home state, include the complete `stateCodes` list, the pattern helper, and the dedicated `registerUSState()` function, including its automatically generated data-type check. Connect that setup to the field's parser and formatter configuration. Apply the same focused presentation to other fields that need it.

### Documentation for the payment dialog

Explain the card-number parser and validation, expiry handling, simulated responses, filtered Validation Summary, and the dialog's separate manager. Identify fake card values and simulated transactions clearly; never imply that the demo accepts real payment information.

The dialog is modal while the shell's code explorer is outside it. The Payment form standard topic is available outside the dialog; the explorer does not need to be accessible while the dialog is open.

### Source presentation, comments, and code examples

The code explorer can show HTML and TypeScript from the demo's own files. Organize those files for readers as well as maintainers: use meaningful names, readable formatting, and comments that explain Jivs concepts or non-obvious decisions. Ordinary source comments remain visible in displayed TypeScript.

Code shown in a topic must teach the reader what each meaningful section does and why it is there, rather than expecting the reader to interpret an uncommented implementation. Introduce registrations individually, explaining the behavior each one enables and how it relates to the form. Explain important Jivs workflow steps and application-specific decisions in the displayed code, while avoiding comments that merely repeat an obvious statement.

Keep demo examples focused on Jivs and the intended workflow, not defensive programming. Avoid redundant checks for invariants already established by the demo and use the known contract of its simulated services. Retain the error handling needed to report failures explicitly and avoid presenting an invalid response as success.

Revisit every existing standard and info-icon topic to check that its source examples provide this guidance, not just the Payment form topic. Keep comments and surrounding explanations aligned with the actual behavior as the demo evolves.

Format builder and form-adapter configuration objects in the source with one property per line, including nested objects. Keep builder examples concise in width so they are readable in the code explorer without unnecessary horizontal scrolling. Preserve this format as the demo grows.

Every Expo source file starts with guidance for demo users: its purpose, the Jivs-specific features it contains (or that it contains none), and a short summary of its key features. Use useful comments aimed at maintainers for demo internals and at demo users for code shown in the explorer.

The explorer teaches Jivs application development, not Demo Shell internals. Show application-facing code and explanations, or clearly marked stubs for content still to come. Update the topics in `data-demo-topic-list` as the corresponding implementation is completed, rather than waiting until the final documentation step.

Use the Expo-local `createJivsServices` configuration so other demos can choose their own registrations. The Expo exports one application-wide `jivsServices` instance for its managers and simulated server.

Mark TypeScript source excerpts with `//CAPTURE:topic-id` and `//ENDCAPTURE`; multiple topic IDs can be separated by `|`. Topic IDs correspond to the documentation buttons. The shell's capture extractor assembles the marked source for display without the markers.

The shell's TypeScript highlighting omits comments marked `/*** ... ***/`. Reserve that form for source comments intended for maintainers rather than the displayed example; do not hide information a reader needs to understand the code. Display HTML as code and omit shell-only `jivs-demo-hint` elements from the examples.

The demo supplies example content; the shell does not automatically extract source files or field markup. The fixture demonstrates importing TypeScript as raw text and preparing a cleaned HTML example, but the Expo demo's method for obtaining field HTML remains open. Focused examples may show ideal application code rather than demo-only generation machinery. Clearly identify the local server stand-in as simulated.

### Keeping examples aligned with the demo

The demo uses one popup field-error presentation, not a presentation switch. Show the popup configuration actually used, including hover behavior, and keep explanations and snippets consistent with the final form, rules, and submission flow. Update examples when their source or configuration changes.

When examples are populated after shell loading, insert source as text and apply the appropriate highlighting. Verify that displayed HTML is not executed, TypeScript filtering removes only the intended comments, and the examples remain readable and match the working demo. Also verify standard and info-icon navigation, including reusable multi-topic selections.

## 11. Hosting and deployment

The demo is part of the existing multi-page Vite site. A GitHub Actions workflow will build and deploy the web app to a folder on the IIS server. Final submission uses a clearly identified local server stand-in.

### Site build

Add the Expo entry page to the Vite production build without removing the existing site and playground entries. Ensure the separate demo content file, JavaScript, styles, and code-explorer assets are available from the deployed site as well as during development. The shell fetches the content file, so verify its URL and asset paths under the actual deployment base path.

The `jivs-ui-demos` package's build script runs `vite build`. The existing development server proxies `/api` to a possible local Node server; that proxy is development configuration, not a production API or a decision to use Node.

### GitHub Actions deployment

Create a workflow to install dependencies, compile the workspace packages needed by the site, build the Vite app, and sync its production output to the designated IIS folder. The existing [TypeDoc deployment workflow](../../.github/workflows/github-action-typedoc.yml) is a reference for checking out the repository, setting up Node, and transferring files with `FTP-Deploy-Action`.

Use appropriately scoped GitHub secrets for deployment credentials and the destination. The web app needs its own confirmed target folder; do not assume the TypeDoc destination is appropriate. Review the sync action's deletion behavior so deployment cannot remove unrelated server files. The trigger, exact secret configuration, and target path remain to be settled.

IIS site or application configuration may need to be handled separately from the deployment workflow. Confirm the hosting path and any required IIS setup before deploying; the workflow is responsible for delivering the built files, not assuming it can configure IIS.

### Server and hosting

The current hosting is shared IIS. The local stand-in allows the site to remain static; describe its simulated server validation accurately. The discount lookup and payment service are also simulations.

### Deployment verification

Build and serve the production output, then verify the Expo entry, content loading, form installation, code-explorer examples, popup assets, and navigation alongside the existing pages. Verify the workflow targets only the intended server folder, and check direct page access and asset loading at the intended hosting path.

Exercise the submission stand-in in the deployed environment, including success and error responses, and verify the site makes its simulated behavior clear. No data persistence is required.

## 12. Open design decisions

The principal remaining choices are:

- **Source presentation:** Choose how field HTML is supplied to the explorer.
- **Deployment:** Confirm the IIS destination, workflow trigger, and secrets when deployment work begins.

The planned ungrouped PaymentState approval rule keeps an unpaid Order from blocking tab navigation solely because payment has not been approved.


## 13. Implementation phases and verification

Proceed task by task, with the supporting data types in place before the forms that use them:

1. Complete the data-type support, including the official expiry formatter, and configure the shared services.
2. Implement the shared model rules and the Registration and Order form, including calculations, validation groups, lookup behavior, and popup presentations.
3. Implement the separate payment dialog and its simulated processor, then connect approved payment to the main form.
4. Make the split Submit control reusable and complete the submission workflow, local stand-in, and response handling.
5. Add and verify the contextual documentation and code-explorer examples alongside the working demo.
6. Build and verify the production site, then address deployment after its destination and trigger are confirmed.

Each section above identifies its own verification scenarios. Include keyboard navigation, the normal and demo-only submission paths, cleanup and retry, and consistency between the displayed examples and the running code.
