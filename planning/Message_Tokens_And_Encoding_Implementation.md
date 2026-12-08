# Message Tokens and Encoding: Implementation Tasks

Implement in the order below. The [design](./Message_Tokens_And_Encoding_Design.md) describes the workflows. Create the new resolver classes and service property side-by-side with the old ones; the user implements each class and the assistant writes its full tests before consumer migration begins. Paths below are relative to the repository root.

During migration, coordinate dependent producers and output consumers when their changes must land together: do not feed old HTML-encoded messages through the new HTML output encoder, or expose parts to consumers that still assume strings. TK06-TK13 describe individual changes, but may need to be completed together before the application compiles and runs correctly.

## TK01. Define the message types and resolver contract

Create `packages/jivs-engine/src/Interfaces/TokenResolverService.ts`, alongside the existing interface. Define these types without changing `IssueFound` yet:

```ts
/**
 * Literal message text or one formatted token replacement.
 * Both forms are unencoded; purpose is an internally supplied token class name.
 */
export type MessagePart = {
    /** Literal message text, without HTML encoding. */
    text?: string;
    /** Token value formatted for the active culture, without HTML encoding. */
    formatted?: string;
    /** Optional purpose used when presenting the token, such as "label". */
    purpose?: string;
};

/** Unencoded message, either as a string or as literal and token parts. */
export type MessageText = string | MessagePart[];
```

In the same file, define the new interface. Import the existing service, host and token-source interfaces:

```ts
/** Resolves message tokens and prepares the result for an output context. */
export interface ITokenResolverService extends IServiceWithAccessor {
    /**
     * Resolve and format tokens, retaining their boundaries as message parts.
     * A message without tokens is returned as a string.
     */
    resolveTokens(
        message: string,
        valueHost: IValidatorsValueHost,
        valueHostsManager: IValueHostsManager,
        ...hosts: IMessageTokenSource[]
    ): MessageText;

    /** Assemble a message for this resolver's output context. */
    prepareForOutput(message: MessageText): string;
}
```

Add `IJivsServices.tokenResolverService: ITokenResolverService` in `packages/jivs-engine/src/Interfaces/JivsServices.ts`, alongside `messageTokenResolverService`. Add a distinct `ServiceName` entry and a matching getter/setter in `packages/jivs-engine/src/Services/JivsServices.ts`, using the existing required-service pattern. Update any direct `IJivsServices` implementations or test support required by the new property. Keep the old interface, property, registration and consumers unchanged.

```ts
// In ServiceName; retain messageTokenResolver.
tokenResolver = 'TokenResolver',

// In JivsServices; retain messageTokenResolverService.
public get tokenResolverService(): ITokenResolverService {
    const service = this.getService<ITokenResolverService>(ServiceName.tokenResolver);
    if (!service)
        throw new CodingError('Must assign JivsServices.tokenResolverService.');
    return service;
}
public set tokenResolverService(service: ITokenResolverService) {
    this.setService(ServiceName.tokenResolver, service);
}
```

Using `setService` also assigns the resolver's services accessor. Keep the two registrations independent so setting or disposing one does not replace the other.

## TK02. Create and test the plain resolver

Create `packages/jivs-engine/src/Services/TokenResolverService.ts`, adapted from `MessageTokenResolverService`, implementing `ITokenResolverService`:

- Keep token matching, formatter keys, active-culture formatting, source precedence, and existing warning/error logging.
- Return the original string if there are no tokens. Otherwise return `MessagePart[]`, using `{ text }` for literal text and `{ formatted, purpose }` for resolved tokens. Leave unresolved tokens in `{ text }` parts and log them.
- `prepareForOutput` echoes a string or concatenates each part's `text` or `formatted` value without HTML. Distinguish an empty string from an absent property.
- Preserve repeated tokens and token order; do not encode or add markup during resolution.

For example, resolving `'{Label}: {Value} / {Value} / {Unknown}'` produces parts in source order:

```ts
[
    { formatted: 'Name', purpose: 'label' },
    { text: ': ' },
    { formatted: '<Ada>', purpose: 'value' },
    { text: ' / ' },
    { formatted: '<Ada>', purpose: 'value' },
    { text: ' / {Unknown}' }
]
// Plain prepareForOutput: 'Name: <Ada> / <Ada> / {Unknown}'
```

The exact boundaries between adjacent literal parts need not match this example. Scan the original template rather than treating token-like text inside a formatted value as another template token.

After implementation, the assistant creates `packages/jivs-engine/tests/Services/TokenResolverService.test.ts` and fully tests this class, including the logging behavior. Follow `docs/assets/Testing_Approach.md`. Do not replace the old class or its tests yet.

## TK03. Create and test the HTML resolver

Create `packages/jivs-engine/src/Services/HtmlEncodedTokenResolverResolver.ts`, subclassing `TokenResolverService`. Inherit TK02's resolution. Implement HTML `prepareForOutput`: encode string messages and `{ text }` parts; encode `{ formatted, purpose }` token values and wrap them with the existing token/purpose span. Adapt `finalizeReplacement` to the part shape and distinguish empty values from absent properties.

Encode literal text and token values once. The internally supplied `purpose` remains a string; no additional validation or encoding is required.

```ts
// prepareForOutput([{ text: 'For <' }, { formatted: '<Ada>', purpose: 'value' }])
// 'For &lt;<span class="token value">&lt;Ada&gt;</span>'
```

For side-by-side testing, import the existing `encodeHtml` from the old file. TK14 relocates the utility and its remaining imports before final cleanup.

After implementation, the assistant creates `packages/jivs-engine/tests/Services/HtmlEncodedTokenResolverResolver.test.ts` and fully tests this class, following the testing guide. Keep the old class and tests for now.

## TK04. Create and test the server resolver

Create `packages/jivs-engine/src/Services/ServerToClientTokenResolverService.ts`. Its complete public declaration is:

```ts
/**
 * Preserves message templates for a downstream consumer to resolve.
 * Plain output preparation is inherited from TokenResolverService.
 */
export declare class ServerToClientTokenResolverService extends TokenResolverService {
    /** Return the template unchanged, without resolving or formatting tokens. */
    resolveTokens(
        message: string,
        valueHost: IValidatorsValueHost,
        valueHostsManager: IValueHostsManager,
        ...hosts: IMessageTokenSource[]
    ): MessageText;
}
```

The declaration shows the API; implement the class normally. After implementation, the assistant creates `packages/jivs-engine/tests/Services/ServerToClientTokenResolverService.test.ts` and fully tests this class, following the testing guide.

`resolveTokens` returns the input template unchanged without consulting token sources or formatters. Inherit the plain resolver's `prepareForOutput` for both strings and parts.

## TK05. Verify the side-by-side test gate

Before migrating consumers or changing `IssueFound`, validators, payloads or UI, run `npm run compile` at the repository root and all three new resolver test files. Verify their coverage, edge cases and logging assertions per the testing guide. Test that registering either service does not overwrite the other, and that the new getter reports a missing assignment explicitly. The old classes, old property and old tests remain in place. Fix failures before migration.

## TK06. Configure both services and migrate message types

- Configure `tokenResolverService` before migrated consumers use it; retain `messageTokenResolverService` configuration for remaining old consumers. Update `packages/jivs-engine/src/Support/createMinimalJivsServices.ts`, `createJivsServicesForTesting.ts`, `packages/jivs-engine/tests/TestSupport/mocks.ts`, `packages/jivs-examples/src/support.ts`, and `packages/jivs-configanalysis/examples/support.ts`. Use the new plain resolver in these plain-service setups.
- Update `starter_code/create_JivsServices.ts` and `packages/jivs-ui-demos/src/jivs-setup/create_JivsServices.ts`. The two properties use separate registrations and instances, not aliases or fallback forwarding:

  ```ts
  // Retain the existing messageTokenResolverService assignment during migration.
  services.tokenResolverService = environment === JivsEnvironment.Server
      ? new ServerToClientTokenResolverService()
      : new HtmlEncodedTokenResolverResolver();
  ```

- In `packages/jivs-engine/src/Interfaces/Validation.ts`, use `MessageText` for `IssueFound.errorMessage` and optional `summaryMessage`. Import the type from `Interfaces/TokenResolverService.ts`. Document stored messages as unencoded and without markup. Keep input template types and optional summaries:

  ```ts
  errorMessage: MessageText;
  summaryMessage?: MessageText;
  ```

## TK07. Adapt validators to structured messages

- In `packages/jivs-engine/src/Validation/Validator.ts`, update `updateIssueFoundWhenNoMatch` to call `tokenResolverService.resolveTokens` for the selected error template and any summary template; when no summary template exists, reuse the resolved error message.
- In `packages/jivs-engine/src/Validation/AsyncValidator.ts`, remove early HTML encoding and update `resolveErrorMessage` to return `MessageText`. Update `resolveValidationResult`, `createFailedToResolveResult`, and `updateIssueFoundWhenNoMatch` for that return type; do not resolve an already resolved array a second time.
- Adapt `AsyncValidator.tryValidatorSwap` to use the same localize-then-resolve approach, including summary localization and fallback. When a localized template exists, resolve that string; otherwise resolve an incoming string or preserve an incoming `MessagePart[]`. Use the resolved error message if no summary remains.
- Preserve async identity for alignment of processes **within the same environment**; do not use a server's identity to identify a client async process.

## TK08. Extract the ValueHost token source

Create `packages/jivs-engine/src/Validation/ValueHostMessageTokenSource.ts` by extracting the `{Label}`, `{Value}` and `{DataType}` portion of `ValidatorBase.getValuesForTokens` into a reusable source. A suitable complete public declaration is:

```ts
/** Supplies the three tokens available from an associated ValueHost. */
export declare class ValueHostMessageTokenSource implements IMessageTokenSource {
    /** Read the ValueHost label, value and data type label. */
    getValuesForTokens(
        valueHost: IValidatorsValueHost,
        valueHostResolver: IValueHostResolver
    ): TokenLabelAndValue[];
}
```

Move the three token definitions into this class, preserving their current order and purposes. For `{Value}`, retain the existing fallback to a field's text value **only when** `getValue()` returns `undefined`.

**Validator consumption:** In `packages/jivs-engine/src/Validation/ValidatorBase.ts`, delegate the common tokens to the new source, then append the condition's tokens as today:

```ts
public getValuesForTokens(
    valueHost: IValidatorsValueHost,
    valueHostResolver: IValueHostResolver
): TokenLabelAndValue[] {
    const tokens = new ValueHostMessageTokenSource()
        .getValuesForTokens(valueHost, valueHostResolver);
    const conditionSource = toIMessageTokenSource(this.condition);
    if (conditionSource)
        tokens.push(...conditionSource.getValuesForTokens(valueHost, valueHostResolver));
    return tokens;
}
```

Keep the validator itself as the source passed to the resolver in `Validator.updateIssueFoundWhenNoMatch` and the `AsyncValidator` resolution paths. This preserves validator/condition token behavior and the existing precedence of ValueHost tokens:

```ts
// In Validator.updateIssueFoundWhenNoMatch, after selecting the template:
issueFound.errorMessage = services.tokenResolverService.resolveTokens(
    errorMessage, this.valueHost, this.valueHostsManager, this);
```

Apply the same `this` source to the summary and applicable async resolution/swap paths; do not pass the new ValueHost source separately in addition to `this`, or the common tokens would be supplied twice.

**Unswapped external-issue consumption:** In `packages/jivs-engine/src/ValueHosts/ValidatableValueHostBase.ts`, TK10 adds intake after the validator-swap paths have fallen through. After localization, use the new source directly only for an associated existing `IValidatorsValueHost`:

```ts
const manager = this.valueHostsManager;
const valueHost = issueFound.valueHostName
    ? manager.getValidatorsValueHost(issueFound.valueHostName)
    : null;
if (valueHost) {
    const tokenSource = new ValueHostMessageTokenSource();
    if (typeof issueFound.errorMessage === 'string')
        issueFound.errorMessage = manager.services.tokenResolverService.resolveTokens(
            issueFound.errorMessage, valueHost, manager, tokenSource);
    if (typeof issueFound.summaryMessage === 'string')
        issueFound.summaryMessage = manager.services.tokenResolverService.resolveTokens(
            issueFound.summaryMessage, valueHost, manager, tokenSource);
}
```

This sketch covers token resolution only: TK09/TK10 handle summary removal, localization and fallback. Keep already resolved arrays; when no eligible host exists, skip token resolution. The built-in model host is not an `IValidatorsValueHost`. Do not add a validator or condition source to this unswapped path; other tokens remain literal and are logged by the resolver. A successful swap instead uses the validator path above; ensure async no-match intake runs once.

Create `packages/jivs-engine/tests/Validation/ValueHostMessageTokenSource.test.ts` for the new class.

## TK09. Discard nonlocal incoming summaries before swaps

For `addExternalIssuesFound` / `addExternalIssueFound`, after converter mapping but before validator matching or intake:

- When `determinedLocally = false`, discard the incoming `summaryMessage`, even if explicitly supplied by a server.
- When `true`, retain it. Apply the rule to manager and direct ValueHost entry points, including async swap paths.
- Use the consumer's summary localization or validator configuration; if absent, fall back to its resolved, unencoded error message.

In `packages/jivs-engine/src/ValueHosts/ValidatorsValueHostBase.ts`, apply this inside the existing issue guard before attempting a swap; also apply it inside the base `ValidatableValueHostBase.addExternalIssueFound`'s guard for direct callers:

```ts
if (!determinedLocally)
    delete issueFound.summaryMessage;
```

In the derived method the parameter is named `error`. Both checks occur before intake localizes the summary; do not delete the newly localized summary afterward.

## TK10. Process unswapped external issues

1. At the start of `packages/jivs-engine/src/ValueHosts/ValidatableValueHostBase.ts`'s `addExternalIssueFound`, after TK09's summary handling, look up localized messages by error code, active culture and the ValueHost's data type. If a lookup has no result, retain the supplied message:

   ```ts
   if (issueFound.errorCode) {
       const culture = this.valueHostsManager.behaviors.activeCultureId!;
       const messages = this.valueHostsManager.services.errorMessagesService;
       const dataType = this.getDataType();
       issueFound.errorMessage = messages.getErrorMessage(culture, issueFound.errorCode, dataType)
           ?? issueFound.errorMessage;
       issueFound.summaryMessage = messages.getSummaryMessage(culture, issueFound.errorCode, dataType)
           ?? issueFound.summaryMessage;
   }
   ```

2. Resolve string messages with the eligible ValueHost source shown in TK08. Keep existing parts. After resolution, use the resolved error message when the summary is absent or empty:

   ```ts
   if (!issueFound.summaryMessage?.length)
       issueFound.summaryMessage = issueFound.errorMessage;
   ```

   Update `externalToInternalIssueFound` and other summary-fallback checks to handle both strings and arrays. Preserve existing behavior for empty strings and treat an empty parts array as empty.

3. In `packages/jivs-engine/src/Validation/ExternalIssuesConverterBase.ts`, remove localization and HTML encoding from `cleanupIssueFound`, then remove the now-empty method and its call. `convert` returns `toIssuesFound(...)`; common intake performs the processing. Update the converter's API comments.

## TK11. Update server payloads

- In `ValueHostsManager.toValidationPayload`, call `prepareForOutput` on each message in copies before serialization. Do not mutate stored issues; handle an empty issue collection.
- `ServerToClientTokenResolverService` leaves templates unencoded and tokens unresolved for the client.
- Remove the `encode` parameter from `fromValidationPayload`; keep its external-issue clearing and `doNotSave = false` behavior.
- Route imported issues through TK09/TK10 or a validator swap. Remove a server `asyncIdentity` from imported issues before attempting client alignment; keep same-environment async identity behavior unchanged.

For `toValidationPayload`, preserve the existing `null` payload when there are no issues:

```ts
const issues = this.getIssuesFound();
const resolver = this.services.tokenResolverService;
const payload = issues?.map(issue => ({
    ...issue,
    errorMessage: resolver.prepareForOutput(issue.errorMessage),
    summaryMessage: issue.summaryMessage === undefined
        ? undefined
        : resolver.prepareForOutput(issue.summaryMessage)
})) ?? null;
return JSON.stringify(payload);
```

Keep the existing optional external-issues processing before this block. In `fromValidationPayload`, remove the encoder block and clear `asyncIdentity` on each parsed issue before `addExternalIssuesFound(parsed, false)`, so a coincidentally matching server identity cannot select a client async process.

## TK12. Update DOM output

- In `IssuesFoundFormatterServiceBase.retrieveMessage`, select the raw error or summary message, then call the configured HTML resolver's `prepareForOutput`. Update callers to supply the services/manager if needed.
- `buildIssueAsHtml` inserts the prepared result without a second encoding pass. `IssuesFoundFormatterService.buildAsText` can continue to use `htmlToText` on the prepared HTML.
- Verify field displays, summaries and ARIA text; do not encode their already assembled HTML again.
- Keep attribute `encodeHtml` calls. Keep `PresentationContentBase.resolveText`'s existing `{Label}` encoding: its header/footer and other presentation templates are authored HTML, not `IssueFound` messages.

For example, pass the manager already available to both `buildIssueAsHtml` and `buildAsText`:

```ts
protected retrieveMessage(
    manager: IValueHostsManager, issue: IssueFound, useSummaryMessage: boolean
): string {
    const message = useSummaryMessage && issue.summaryMessage?.length
        ? issue.summaryMessage
        : issue.errorMessage;
    return manager.services.tokenResolverService.prepareForOutput(message);
}
```

Update both callers and their tests, and replace the old comments claiming issue messages already contain HTML. The manager's service setup must select the HTML resolver for this output.

## TK13. Update other message consumers

- In `packages/jivs-angular/src/workproduct.ts`, update `addErrorMessageToElement` to prepare the issue message using the form's manager before setting `innerHTML`, and update the outdated HTML comments:

  ```ts
  const message = jivsForm.valueHostsManager.services.tokenResolverService
      .prepareForOutput(issueFound.errorMessage);
  renderer.setProperty(element, 'innerHTML', message);
  ```

- In `starter_code/jivs-DOM_helpers.ts`, pass the configured resolver or manager into the message HTML and text helpers. Prepare the selected message before adding it to HTML; for plain text, convert that prepared HTML with the existing `errorMessageToText`. Update helper call sites and retain attribute encoding (TK14).
- Audit `MessageText` reads, summary fallback, comparisons, snapshots and logs in engine and presentation code. Consumers must handle both shapes; output preparation must not alter stored messages.
- Server logs use the server resolver's plain output. jivs-dom does not log rendered issue messages, so it needs no separate plain-text logging API.

## TK14. Relocate `encodeHtml` and update its uses

The old HTML resolver and its test remain usable until TK17. Coordinate message-encoding removals with TK07, TK10, TK11 and TK12; this task inventories their before/after state as well as the imports that must move.

1. Copy the existing `encodeHtml` implementation unchanged from `packages/jivs-engine/src/Services/HtmlMessageTokenResolverService.ts` into `packages/jivs-engine/src/Utilities/Utilities.ts` and export it there. Keep the old implementation for the old resolver until TK17.

   In the new HTML resolver:

   ```ts
   // Before
   import { encodeHtml } from './HtmlMessageTokenResolverService';

   // After
   import { encodeHtml } from '../Utilities/Utilities';
   ```

2. Update the imports in these files. All use the same before/after import; retain the listed calls unchanged because they encode attributes or a value inserted into an authored HTML template, not issue messages:

   ```ts
   // Before
   import { encodeHtml } from '@plblum/jivs-engine/build/Services/HtmlMessageTokenResolverService';

   // After
   import { encodeHtml } from '@plblum/jivs-engine/build/Utilities/Utilities';
   ```

   - `packages/jivs-dom/src/Services/IssuesFoundFormatterServiceBase.ts`: keep both `encodeHtml(issue.errorCode)` and `encodeHtml(vh.getElementIdentifier())`.
   - `packages/jivs-dom/src/Aria/AriaService.ts`: keep `encodeHtml(ariaElementInfo.elementIdentifier)`.
   - `packages/jivs-dom/src/Presentations_common/IconMessageFrame.ts`: keep `encodeHtml(this.options.imageSrc)`.
   - `packages/jivs-dom/src/Presentations_common/PresentationContentBase.ts`: keep `encodeHtml(fieldValueHost.getLabel())`.
   - `starter_code/jivs-DOM_helpers.ts`: keep `encodeHtml(issue.errorCode)` for the `data-error-code` attribute; update the separate message output in TK13.

3. In `packages/jivs-engine/src/Validation/AsyncValidator.ts`, TK07 removes the early message encoding and its now-unused import. The output boundary encodes later (TK12):

   ```ts
   // Before
   if (this.services.settings.environment === JivsEnvironment.DOM)
       msg = encodeHtml(msg);
   msg = this.services.messageTokenResolverService.resolveTokens(
       msg, this.valueHost, this.valueHostsManager, this);

   // After
   return this.services.tokenResolverService.resolveTokens(
       msg, this.valueHost, this.valueHostsManager, this);
   ```

4. In `packages/jivs-engine/src/Validation/ExternalIssuesConverterBase.ts`, TK10 removes message encoding, its import, and the converter's localization/cleanup; localization moves to common intake:

   ```ts
   // Before: convert calls cleanupIssueFound for each converted issue.
   if (issue.errorMessage)
       issue.errorMessage = encodeHtml(issue.errorMessage);
   if (issue.summaryMessage)
       issue.summaryMessage = encodeHtml(issue.summaryMessage);

   // After: convert returns the result of toIssuesFound; intake processes it.
   return this.toIssuesFound(externalErrors, valueHostsManager);
   ```

5. In `packages/jivs-engine/src/Validation/ValueHostsManager.ts` and `packages/jivs-engine/src/Interfaces/ValueHostsManager.ts`, TK11 removes the optional encoder parameter and its documentation. Update the payload example in `docs/Learning_Jivs/Using_Jivs_for_Server_Side_Validation.md`:

   ```ts
   // Before
   vhm.fromValidationPayload(response.validationPayload, encodeHtml);

   // After
   vhm.fromValidationPayload(response.validationPayload);
   ```

   The configured HTML resolver prepares messages at the output boundary; do not encode them at payload intake.

6. Search for remaining imports from the old HTML resolver: migrate utility imports, but retain the old resolver's class references and tests until their respective migration or TK17. Update the server-side guide and the attribute example in `docs/Learning_Jivs/Presentation/From_Jivs_Validation_State_to_Client_Presentation.md` as needed to match.

## TK15. Update documentation and examples

- Explain the three resolver choices, service installation, message parts, output boundaries and server/client localization.
- Document external-issue token limits and TK09's nonlocal summary rule, including the loss of explicit server summaries.
- Update server payload examples to remove the `fromValidationPayload` encoder argument.
- Update affected API comments and mark superseded message-encoding statements in older design documents. Do not change the header/footer HTML contract.
- `ValueHostBase.getLabel` / `getDataTypeLabel` active-culture fixes and their focused tests have already been made; retain them.

Start with `docs/Learning_Jivs/Presentation/Jivs_Presentation_Prerequisites.md`, `docs/Learning_Jivs/Using_Jivs_for_Server_Side_Validation.md`, and the presentation examples in `docs/Learning_Jivs/Presentation/From_Jivs_Validation_State_to_Client_Presentation.md`. Update the superseded statements in `planning/AsyncValidator_design.md`, `planning/Revise BusinessLogicErrors Planning.md`, `planning/How_Presentations_Are_Designed.md`, and `planning/Jivs-DOM_Implementation_Design.md`.

## TK16. Revise and run integration tests

Follow `docs/assets/Testing_Approach.md`, including logging assertions. Revise existing tests and add focused cases for:

- Validator and async paths, including same-environment async swaps and summary fallback.
- Direct, converter and payload external-issue paths; known/unknown codes, eligible/ineligible hosts, supported and unavailable tokens, both `determinedLocally` values, and discarded server summaries.
- Server-to-client localization, payload copies and stored-message immutability, including an empty payload and an incoming async identity that matches a client validator.
- HTML issue output and plain text via `htmlToText`, with unsafe characters in literals and token values, empty summaries and empty parts arrays.

Run `npm run compile` at the repository root, then the new and migrated Jest suites and coverage. Run jivs-dom tests from `packages/jivs-dom` as described in the testing guide; obsolete resolver tests are removed in TK17.

## TK17. Remove obsolete files and verify

- Once no consumers use it, remove `IJivsServices.messageTokenResolverService`, its `JivsServices` getter/setter, the old `ServiceName` entry and the old service configuration in factories, mocks and examples. Keep `tokenResolverService` and its registration.
- After all consumers and imports have migrated, delete `packages/jivs-engine/src/Interfaces/MessageTokenResolverService.ts`, `packages/jivs-engine/src/Services/MessageTokenResolverService.ts` and `packages/jivs-engine/src/Services/HtmlMessageTokenResolverService.ts`.
- Delete the obsolete `packages/jivs-engine/tests/Services/MessageTokenResolverService.test.ts` and `packages/jivs-engine/tests/Services/HtmlMessageTokenResolverService.test.ts`; retain the new tests.
- Confirm no imports refer to removed files, especially `encodeHtml` imports. Recompile at the repository root and rerun affected tests after cleanup.
