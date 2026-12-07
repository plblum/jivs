# Message Tokens and Encoding: Implementation Tasks

Implement in the order below. The [design](./Message_Tokens_And_Encoding_Design.md) describes the workflows; this checklist also incorporates the subsequent review decisions where they differ from that document.

## TK01. Define the message types and resolver contract

In `jivs-engine/src/Interfaces/Validation.ts`, add these types and use `MessageText` for `IssueFound.errorMessage` and optional `summaryMessage`:

```ts
/**
 * Literal message text or one formatted token replacement.
 * Both forms are unencoded; purpose is an internally supplied token class name.
 */
export type MessagePart = string | {
    /** Token value formatted for the active culture, without HTML encoding. */
    formatted: string;
    /** Optional purpose used when presenting the token, such as "label". */
    purpose?: string;
};

/** Unencoded message, either as a string or as literal and token parts. */
export type MessageText = string | MessagePart[];
```

In `Interfaces/MessageTokenResolverService.ts`, update the existing interface:

```ts
export interface IMessageTokenResolverService extends IServiceWithAccessor {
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

Update the `IssueFound` and resolver documentation: stored messages have no HTML encoding or markup. Keep optional summaries and the existing input template types.

## TK02. Split plain token resolution and output

In `Services/MessageTokenResolverService.ts`:

- Keep token matching, formatter keys, active-culture formatting, source precedence, and existing warning/error logging.
- Return the original string if there are no tokens. Otherwise return `MessagePart[]`, including literal text and `{ formatted, purpose }` for resolved tokens. Leave unresolved tokens in literal text and log them.
- `prepareForOutput` echoes a string or concatenates array literals and formatted values without HTML.
- Preserve repeated tokens and token order; do not encode or add markup during resolution.

## TK03. Move HTML encoding to output

In `Services/HtmlMessageTokenResolverService.ts`, inherit TK02's resolution. Implement HTML `prepareForOutput`: encode string messages and literal parts; encode token values and wrap them with the existing token/purpose span. Keep `encodeHtml` and `finalizeReplacement`, adapted to the part shape.

Encode literal text and token values once. The internally supplied `purpose` remains a string; no additional validation or encoding is required.

## TK04. Add the server resolver and select it

Add `Services/ServerMessageTokenResolverService.ts`. Its complete public declaration is:

```ts
/**
 * Preserves message templates for a downstream consumer to resolve.
 * Plain output preparation is inherited from MessageTokenResolverService.
 */
export declare class ServerMessageTokenResolverService extends MessageTokenResolverService {
    /** Return the template unchanged, without resolving or formatting tokens. */
    resolveTokens(
        message: string,
        valueHost: IValidatorsValueHost,
        valueHostsManager: IValueHostsManager,
        ...hosts: IMessageTokenSource[]
    ): MessageText;
}
```

The declaration shows the API; implement the class normally. Update the demo/application service setup to select this resolver for `JivsEnvironment.Server` and the HTML resolver for DOM. Keep the plain resolver available for non-HTML consumers and explicitly configured server-only use.

## TK05. Adapt validators to structured messages

- Update `Validator.updateIssueFoundWhenNoMatch` and dependent `IssueFound` consumers for `MessageText`, preserving current template selection and summary fallback.
- In `AsyncValidator`, remove early HTML encoding and update `resolveErrorMessage` to return `MessageText`.
- Adapt `AsyncValidator.tryValidatorSwap` to use the same localize-then-resolve approach, including summary localization and fallback. Preserve already resolved parts unless localization replaces them.
- Preserve async identity for alignment of processes **within the same environment**; do not use a server's identity to identify a client async process.

## TK06. Extract the ValueHost token source

Extract the `{Label}`, `{Value}` and `{DataType}` portion of `ValidatorBase.getValuesForTokens` into a reusable source. A suitable complete public declaration is:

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

Implement normally, preserving the existing text-value fallback. Reuse it in validators and external intake; validators still append their condition's token source. Do not expose validator/condition-only tokens to unswapped external issues.

## TK07. Discard nonlocal incoming summaries before swaps

For `addExternalIssuesFound` / `addExternalIssueFound`, after converter mapping but before validator matching or intake:

- When `determinedLocally = false`, discard the incoming `summaryMessage`, even if explicitly supplied by a server.
- When `true`, retain it. Apply the rule to manager and direct ValueHost entry points, including async swap paths.
- Use the consumer's summary localization or validator configuration; if absent, fall back to its resolved, unencoded error message.

## TK08. Process unswapped external issues

At the no-swap path in `ValidatableValueHostBase.addExternalIssueFound`, localize both messages by error code and active culture, using the ValueHost's data type when available. Resolve string messages using TK06 only when the associated existing host is an `IValidatorsValueHost`; retain already resolved parts. A missing, invalid or non-validator host is not a token source; the built-in model host is not an `IValidatorsValueHost`.

Only `{Label}`, `{Value}` and `{DataType}` are available to unswapped external issues. Other tokens remain literal and are logged when resolution runs. Handle the async no-match path once, not twice.

Remove localization and HTML encoding from `ExternalIssuesConverterBase`; converters map external data to issues, then the common path performs intake.

## TK09. Update server payloads

- In `ValueHostsManager.toValidationPayload`, call `prepareForOutput` on each message in copies before serialization. Do not mutate stored issues; handle an empty issue collection.
- `ServerMessageTokenResolverService` leaves templates unencoded and tokens unresolved for the client.
- Remove the `encode` parameter from `fromValidationPayload`; keep its external-issue clearing and `doNotSave = false` behavior.
- Route imported issues through TK07/TK08 or a validator swap. Do not use a server `asyncIdentity` to align a client async process.

## TK10. Update DOM output

- In `IssuesFoundFormatterServiceBase.retrieveMessage`, select the raw error or summary message, then call the configured HTML resolver's `prepareForOutput`. Update callers to supply the services/manager if needed.
- `buildIssueAsHtml` inserts the prepared result without a second encoding pass. `IssuesFoundFormatterService.buildAsText` can continue to use `htmlToText` on the prepared HTML.
- Verify field displays, summaries and ARIA text; do not encode their already assembled HTML again.
- Keep attribute `encodeHtml` calls. Keep `PresentationContentBase.resolveText`'s existing `{Label}` encoding: its header/footer and other presentation templates are authored HTML, not `IssueFound` messages.

## TK11. Update other message consumers

- Update jivs-angular's direct `IssueFound.errorMessage` HTML output to use `prepareForOutput`.
- Audit `MessageText` reads, summary fallback, comparisons, snapshots and logs in engine and presentation code. Consumers must handle both shapes; output preparation must not alter stored messages.
- Server logs use the server resolver's plain output. jivs-dom does not log rendered issue messages, so it needs no separate plain-text logging API.

## TK12. Update documentation and examples

- Explain the three resolver choices, service installation, message parts, output boundaries and server/client localization.
- Document external-issue token limits and TK07's nonlocal summary rule, including the loss of explicit server summaries.
- Update server payload examples to remove the `fromValidationPayload` encoder argument.
- Update affected API comments and mark superseded message-encoding statements in older design documents. Do not change the header/footer HTML contract.
- `ValueHostBase.getLabel` / `getDataTypeLabel` active-culture fixes and their focused tests have already been made; retain them.

## TK13. Revise and run tests

Follow `docs/assets/Testing_Approach.md`, including logging assertions. Revise existing tests and add focused cases for:

- Plain, HTML and server resolver outputs; multiple/repeated/unresolved tokens, formatter keys, literal and token encoding, and string versus parts.
- Validator and async paths, including same-environment async swaps and summary fallback.
- Direct, converter and payload external-issue paths; known/unknown codes, eligible/ineligible hosts, supported and unavailable tokens, both `determinedLocally` values, and discarded server summaries.
- Server-to-client localization, payload copies and stored-message immutability; HTML issue output and plain text via `htmlToText`.

Run `npm run compile` at the repository root, then the affected Jest suites and coverage. Run jivs-dom tests from `packages/jivs-dom` as described in the testing guide.
