# Error Message Tokens and HTML Encoding: Redesign

Status: design discussion captured from Peter's brain dump. Nothing here is implemented.

Revision note: the new resolver classes and `IJivsServices.tokenResolverService` are developed side-by-side with their existing counterparts. Fully test the new classes before migrating consumers incrementally. The HTML resolver remains in jivs-engine (no `jivs-html-tokens` package), and `MessagePart[]` is implemented in this effort. After migration, remove the old service property, registration, files and tests; no permanent compatibility shims or re-exports are needed.

## 1. Problem

`IssueFound.errorMessage` and `summaryMessage` are documented as "ready to display": localized, tokens resolved, and HTML-encoded (with optional `<span>` wrapping of tokens). That makes the data flow awkward:

1. HTML encoding is applied in several different places, and inconsistently (see section 3).
2. Token resolution mixes two jobs: localizing and formatting a value (good, keep) and presentation markup (`<span class="token ...">`, the source of most complexity).
3. One string must serve three consumers with different needs:
   - Field error display (jivs-dom FieldPresentation): needs HTML encoding.
   - Validation summary (jivs-dom FormPresentation): needs HTML encoding.
   - Logging: must not be HTML encoded.
4. Messages come from three sources: validators; client code calling `addExternalIssuesFound` (`determinedLocally = true`); and the server, which may or may not be running Jivs.
5. `addExternalIssuesFound(IssueFound[])` expects fully resolved, localized, encoded strings. `ExternalIssuesConverterBase` does some of this, but only for the converter entry path.

## 2. Decisions

These were settled in discussion.

| # | Decision |
|---|---|
| D1 | `IssueFound` messages hold **raw (unencoded)** text or parts. HTML encoding happens only when preparing HTML output. Logs use unencoded output. |
| D2 | jivs-dom passes a message to `ITokenResolverService.prepareForOutput()`, which returns the final, encoded string when the HTML resolver is selected. |
| D3 | `HtmlEncodedTokenResolverResolver` **lives in jivs-engine** and keeps the `<span class="token ...">` wrapping. Resolution is split into two phases (section 6): `resolveTokens` builds the message with no markup; `prepareForOutput` encodes and applies `finalizeReplacement` (spans). No separate package. |
| D4 | The **consumer** dictates presentation. Tokens are never localized by a server for a Jivs client. |
| D5 | Three new resolvers selected by `JivsEnvironment` / explicit assignment: `ServerToClientTokenResolverService` (echoes, tokens unresolved), the plain `TokenResolverService` (base), and `HtmlEncodedTokenResolverResolver` (section 4). `IJivsServices.tokenResolverService` and `messageTokenResolverService` coexist in separate service registrations while consumers migrate; remove the old property at final cleanup. There is **no `localize` option**: localization is governed by how `ErrorMessagesService` is set up (section 7). |
| D6 | For unswapped external issues, token resolution supports only `{Label}`, `{Value}` and `{DataType}`, sourced from the explicitly associated existing `IValidatorsValueHost`. Validator- and condition-specific tokens are unavailable without a swap. |
| D7 | Tokens that `TokenResolverService` cannot resolve stay as written and are logged, exactly as today. This includes condition tokens (`{Minimum}`, `{CompareTo}`) of a server-only validator. Documented limitation. No server-resolved value map, no deferred `{ token }` part. |
| D8 | `IssueFound.errorMessage` / `summaryMessage` become `string \| MessagePart[]`, **implemented now** (section 9). The plain resolver and HTML resolver share stage 2: they return parts when the message contains tokens, or a string when it does not. The server resolver echoes the template. |
| D9 | Build and fully test new classes side-by-side first; register both services independently and migrate consumers afterward, then remove the obsolete service property, registration, classes, interfaces and tests in the final cleanup. No permanent shims or re-exports. |
| D10 | For external issues added with `determinedLocally = false`, discard the incoming `summaryMessage` before validator swap or intake. Build the summary from the consumer's localization or validator configuration; if none is available, fall back to the consumer's resolved, unencoded error message. This also discards an explicitly supplied server summary. |

## 3. Current state: where encoding happens today

Inventory of every `encodeHtml` use (the function lives in `jivs-engine/src/Services/HtmlMessageTokenResolverService.ts`):

| # | Location | What it encodes | Plan |
|---|---|---|---|
| E1 | `HtmlMessageTokenResolverService.finalizeReplacement` (jivs-engine) | Each token replacement, then wraps in `<span>` | Move the behavior to `HtmlEncodedTokenResolverResolver`, during `prepareForOutput` instead of `resolveTokens` (section 6). |
| E2 | `ExternalIssuesConverterBase.cleanupIssueFound` (jivs-engine) | `errorMessage`/`summaryMessage` when `environment !== Server` (so `All` also encodes) | **Remove.** Encoding moves to output; move the `errorMessagesService` lookup to intake (section 7). |
| E3 | `AsyncValidator.resolveErrorMessage` (jivs-engine) | Handler message when `environment === DOM` (note: different test from E2) | **Remove.** Stays raw. |
| E4 | `ValueHostsManager.fromValidationPayload(payload, encode?)` (jivs-engine) | Optional caller-supplied encoder over each imported message | **Remove the `encode` parameter.** Documented in `docs/Learning_Jivs/Using_Jivs_for_Server_Side_Validation.md`. |
| E5 | `IssuesFoundFormatterServiceBase.buildErrorCodeAttribute` (jivs-dom, line 131) | `errorCode` inside an HTML attribute | **Keep.** Attribute encoding, unrelated to messages. |
| E6 | `IssuesFoundFormatterServiceBase.buildValueHostAttribute` (jivs-dom, line 170) | element identifier inside an attribute | **Keep.** |
| E7 | `AriaService` (jivs-dom, line 190) | element identifier inside a generated `id` | **Keep.** |
| E8 | `IconMessageFrame` (jivs-dom, line 149) | `imageSrc` inside an attribute | **Keep.** |
| E9 | `PresentationContentBase.resolveText` (jivs-dom, line 119) | `{Label}` substituted into localized presentation text | **Keep.** Header/footer and other presentation templates are authored HTML, not `IssueFound` messages; continue encoding the `{Label}` replacement. |

Other facts found during inspection:

- Places that put message strings into the DOM: `IssuesFoundFormatterServiceBase.buildIssueAsHtml` / `retrieveMessage` (verbatim), `ErrorIndicatorContentBase`, `MessageFrame`, `TemplatedMessageFrame`, and jivs-angular `workproduct.ts` (`renderer.setProperty(element, 'innerHTML', issueFound.errorMessage)`, comment says "already in HTML format"). All of these currently trust the string. Every one becomes an output boundary that must call `prepareForOutput` (or equivalent).
- `IssuesFoundFormatterService.buildAsText` uses `htmlToText()` on the prepared HTML returned by `retrieveMessage`; retain that plain-text path.
- `ExternalIssuesConverterBase` never resolves tokens. It only substitutes localized text from `errorMessagesService` when `errorCode` is known, and that substitution happens only on the converter path. Decision: **move that substitution into the intake step** (section 7) so every entry path behaves the same, and leave the converter with only `toIssuesFound`.
- `AsyncValidator.resolveErrorMessage` encodes the **template first**, then resolves tokens. Under D1 it stops encoding the template.
- `ValidatorBase.tryValidatorSwap` rebuilds a validator-owned issue and resolves its messages. `AsyncValidator.tryValidatorSwap` currently copies the external messages without localizing or resolving them; change it to follow the approach in `AsyncValidator.resolveErrorMessage` (W6).
- jivs-react has no `src` folder at present, so no React call sites were checked.
- `createJivsServices` in the demo (`packages/jivs-ui-demos/src/jivs-setup/create_JivsServices.ts` line 231, docs `Jivs_Presentation_Prerequisites.md` line 39) selects the Html resolver unless `environment === Server`.
- Existing tests: `packages/jivs-engine/tests/Services/HtmlMessageTokenResolverService.test.ts` covers `finalizeReplacement`.

## 4. The pipeline and the resolver implementations

Message text moves through three stages:

| Stage | Component | Runs | Result |
|---|---|---|---|
| 1. Localize | `ErrorMessagesService` (by `errorCode` and culture) | Always: validators, and external issues at intake (section 7) | A template string. The service is effectively a library, so every message for an error code is consistent. Templates may contain tokens. A server can register default messages regardless of culture.|
| 2. Resolve | `TokenResolverService.resolveTokens` | Validators, and external issues with an eligible associated ValueHost (section 7) | The plain and HTML resolvers return a `MessagePart[]` when the template contains tokens, or the unchanged string when it does not. Unresolved tokens remain literal text. The server resolver echoes the template without resolving tokens. |
| 3. Prepare | `TokenResolverService.prepareForOutput` | **Always, by the consumer or output boundary** | The final string. Assembles a `MessagePart[]`, or echoes a string; the HTML subclass also encodes its output. |

When jivs on server sends to client, it may have already localized but passing along the errorCode and retaining tokens, the client will follow its own version of these three steps.


| Name | Used by | `resolveTokens` (stage 2) | `prepareForOutput` (stage 3) |
|---|---|---|---|
| `ServerToClientTokenResolverService` (new, extends plain) | `JivsEnvironment.Server` (application setup) | **Echoes the message**. Tokens stay unresolved, so the client can resolve them with its own ValueHosts, formatters and culture | Inherits plain output preparation: echoes a string or assembles parts without HTML encoding, including for payloads and server logs. |
| `TokenResolverService` (new plain base) | Tests, non-HTML clients, and a server whose output is not a UI that wants tokens resolved (assigned explicitly) | Returns **`MessagePart[]`** when the message contains tokens, otherwise the original string | Assembles parts into a string, or echoes a string unchanged; no HTML encoding. |
| `HtmlEncodedTokenResolverResolver` (new, extends plain) | jivs-dom clients (not Server) | Inherits the plain resolver's stage 2; it returns parts when the message contains tokens, otherwise a string | Extends output preparation: encodes literal and token text, wrapping token parts in `<span class="token {purpose}">`; encodes a plain string as a whole. |

Application/demo `createJivsServices` selects `ServerToClientTokenResolverService` for `JivsEnvironment.Server` and `HtmlEncodedTokenResolverResolver` otherwise. After migration, `IssueFound` messages are `string | MessagePart[]` because the resolver's stage 2 output is stored there.

## 5. Named workflows

Each workflow shows where the message text is created, who resolves tokens, and where encoding happens.

### W1. ClientValidatorIssue
A validator on the client finds NoMatch.
1. `Validator.updateIssueFoundWhenNoMatch` prepares IssueFound.errorMessage/summaryMessage.
   - The validator selects each template using its configured message and localization key, falling back to `ErrorMessagesService` by error code and data type.
   - `TokenResolverService.resolveTokens` replaces tokens using `MessagePart[]` when tokens are present, with each resolved token as `{ formatted, purpose }`; no tokens returns the original string.
2. Output boundary calls `prepareForOutput` (W9).

### W2. ServerValidatorIssue (server Jivs validator, client consumes)
The server runs a validator that may not exist on the client.
1. `Validator.updateIssueFoundWhenNoMatch` prepares IssueFound.errorMessage/summaryMessage.
   - The validator selects each template as in W1, using the server's configuration and culture.
   - `ServerToClientTokenResolverService.resolveTokens` echoes the template, for example `"Here is the value you entered: {Value}"`.
2. Output boundary calls `prepareForOutput`.
   - `ValueHostsManager.toValidationPayload` serializes error messages, with their tokens intact. `valueHostName` and `errorCode` travel with the messages.
   - A server log shows the unresolved template without HTML encoding.
3. Client `fromValidationPayload` calls `addExternalIssuesFound` with `determinedLocally = false`. 
   - A matching client validator swaps in its own issue (W6).
   - Otherwise, client external-issue intake runs as in W4. A client library entry for the error code can replace the server template; without one, the server template remains.

### W3. ServerExternalIssue (no validator involved)
Server code, or a server-side adapter, creates an `IssueFound` without a matching server validator.
1. `ValueHostsManager.addExternalIssuesFound` starts with supplied IssueFound and prepares IssueFound.errorMessage/summaryMessage:
   - If the issue matches an existing validator, use its issue instead (W6).
   - Otherwise, `ErrorMessagesService` looks up templates by error code, retaining supplied messages when no entry is found.
   - `ServerToClientTokenResolverService.resolveTokens` echoes the template, for example `"Here is the value you entered: {Value}"`.
2. Output boundary calls `prepareForOutput`.
   - `ValueHostsManager.toValidationPayload` serializes error messages, with their tokens intact. `valueHostName` and `errorCode` travel with the messages.
   - A server log shows the unresolved template without HTML encoding.
3. Client `fromValidationPayload` calls `addExternalIssuesFound` with `determinedLocally = false`. 
   - A matching client validator swaps in its own issue (W6).
   - Otherwise, client external-issue intake runs as in W4. A client library entry can replace the server template; without one, the server template remains.

### W4. ClientExternalIssue
Client code calls `vhm.addExternalIssuesFound(issues, determinedLocally)`: `true` for locally determined issues, `false` for server issues.
1. `ValueHostsManager.addExternalIssuesFound` starts with supplied IssueFound and prepares IssueFound.errorMessage/summaryMessage:
   - When `determinedLocally = false`, discard the incoming summary before attempting a swap or localization. When `true`, retain it.
   - If the issue matches an existing validator, use its issue instead (W6).
   - Otherwise, `ErrorMessagesService` looks up templates by error code and client culture. A known code can supply client-localized messages even without a client validator. If the code is missing or unknown, the supplied messages remain.
   - For an issue with no incoming summary, use the client-localized summary if available; otherwise fall back to the resolved, unencoded client error message.
   - When `valueHostName` explicitly identifies an existing `IValidatorsValueHost`, `TokenResolverService.resolveTokens` uses that ValueHost and client culture to resolve the supported tokens: `{Label}`, `{Value}` and `{DataType}`. It returns `MessagePart[]` when tokens are present, with each resolved token as `{ formatted, purpose }`; no tokens returns the original string.
   - An unswapped issue has no validator or condition token source, so other tokens, such as `{Minimum}` from a server-only validator, remain as written and are logged. If no eligible ValueHost was explicitly associated, token resolution is skipped; routing the issue to the model validators ValueHost does not create an association for token resolution.
2. Output boundary calls `prepareForOutput` (W9).

### W5A. ClientConverterExternalIssue
Client supplies `addExternalIssuesFound(externalErrors, converter, false)`.
1. `ValueHostsManager.addExternalIssuesFound` starts with supplied externalErrors and prepares IssueFound.errorMessage/summaryMessage:
   - `IExternalIssuesConverter` converts externalErrors to IssueFound objects. The converter maps the source data; `ExternalIssuesConverterBase` no longer localizes or encodes the resulting messages.
   - Discard the incoming summary under D10, then if the converted issue matches an existing validator, use its issue instead (W6).
   - `ErrorMessagesService` - resolves the template from errorCode and errorMessage/summaryMessage.
   - Eligible unswapped issues resolve the three ValueHost tokens as in W4; ineligible issues skip token resolution.
2. Output boundary calls `prepareForOutput` (W9).

### W5B. ServerConverterExternalIssue
Server supplies `addExternalIssuesFound(externalErrors, converter, true)`.
1. `ValueHostsManager.addExternalIssuesFound` starts with supplied externalErrors and prepares IssueFound.errorMessage/summaryMessage:
   - `IExternalIssuesConverter` converts externalErrors to IssueFound objects. The converter maps the source data; `ExternalIssuesConverterBase` no longer localizes or encodes the resulting messages.
   - If the converted issue matches an existing validator, use its issue instead (W6).
   - Otherwise, `ErrorMessagesService` looks up templates by error code, retaining supplied messages when no entry is found.
   - `ServerToClientTokenResolverService.resolveTokens` echoes the template, for example `"Here is the value you entered: {Value}"`.
2. Output boundary calls `prepareForOutput`.
   - `ValueHostsManager.toValidationPayload` serializes error messages, with their tokens intact. `valueHostName` and `errorCode` travel with the messages.
   - A server log shows the unresolved template without HTML encoding.
3. Client `fromValidationPayload` calls `addExternalIssuesFound` with `determinedLocally = false`. 
   - A matching client validator swaps in its own issue (W6).
   - Otherwise, client external-issue intake runs as in W4. A client library entry can replace the server template; without one, the server template remains.

### W6. ValidatorSwap
A matching `errorCode` (or a same-environment `asyncIdentity`) lets `ValidatorsValueHostBase.addExternalIssueFound` replace the incoming issue with the validator's own `IssueFound`. A server's async identity does not identify a client async process.
1. `Validator.tryValidatorSwap` rebuilds the issue through `updateIssueFoundWhenNoMatch` (W1), using the client validator's configured template precedence and token sources. It does not necessarily use a client error-code library entry. Validator `doNotSave` semantics apply; an explicit external severity is preserved, and a Warning is non-blocking.
2. Change `AsyncValidator.tryValidatorSwap` to prepare the external messages using the approach in `resolveErrorMessage`: look up the message by error code and client culture, fall back to the supplied message, then resolve tokens using client data. Apply the corresponding summary-message lookup; when no summary remains after D10, fall back to the resolved, unencoded error message. Reuse or adapt the existing logic so normal async results and swaps follow the same approach, without encoding before output. If a supplied `MessagePart[]` is not replaced by localization, retain it as already resolved.
   - An async swap requires matching `handlerIdentity` and an existing issue with that identity on the ValueHost. Otherwise the issue falls through to external intake.

### W7. AsyncValidatorIssue
Handler returns raw `AsyncValidatorEvaluationResult.errorMessage` to the AsyncValidator.
1. `AsyncValidator.resolveErrorMessage` prepares IssueFound.errorMessage/summaryMessage.
   - `ErrorMessagesService` resolves the template from errorCode and errorMessage/summaryMessage.
   - `TokenResolverService.resolveTokens` replaces tokens using `MessagePart[]` when tokens are present, with each resolved token as `{ formatted, purpose }`; no tokens returns the original string.
2. Output boundary calls `prepareForOutput` (W9).

### W8. ServerPayloadRoundTrip
`toValidationPayload` calls `prepareForOutput` on each message and serializes the prepared issues without mutating the stored `IssueFound` messages. The payload carries the messages and issue metadata, including `valueHostName`, `errorCode` and `severity`. With the server resolver, templates stay unencoded and tokens remain unresolved. Async identity is only used to align async processes within the same environment, not between server and client.

`fromValidationPayload(payload)` clears prior external issues, restores the payload, forces `doNotSave = false`, and calls `addExternalIssuesFound` with `determinedLocally = false`. Incoming summaries are discarded under D10. It follows W6 for a matching validator or W4 for external intake. An issue without an explicit `valueHostName` is routed to the model validators ValueHost, but does not acquire a token source through that default. For an unmatched issue, `doNotSave = false` allows resubmission; a swap applies validator semantics instead. The `encode` parameter is removed (E4).

If the server explicitly uses the plain resolver instead, tokens may already be formatted in the server's culture. The payload contains the assembled string, so the client cannot reformat those resolved values, although client localization may replace the message.

### W9. UIOutput (field and summary)
1. FieldPresentation and FormPresentation obtain the message through `IssuesFoundFormatterServiceBase.retrieveMessage`.
2. `retrieveMessage` selects the raw message and passes it through `tokenResolverService.prepareForOutput`, which returns encoded text suitable for `innerHTML`.
3. Every `innerHTML` boundary for messages uses this path: formatter service, jivs-angular `workproduct.ts`, and any custom Presentation.

### W10. LoggingAndText
Server logging is an output boundary and calls the server resolver's `prepareForOutput`, which echoes unresolved templates without HTML encoding. jivs-dom does not log rendered issue messages. Its `buildAsText` continues to use `htmlToText` on the prepared HTML returned by `retrieveMessage`.


## 6. Splitting resolution: stage 2 and stage 3 (span wrapping moves to `HtmlEncodedTokenResolverResolver`)

Today `resolveTokens` formats each value and immediately calls `finalizeReplacement`, so encoding and spans are baked into the string. Split it:

**Stage 2: `resolveTokens(message, valueHost, valueHostsManager, ...sources)`** (data only)
- Same matching, formatting, culture and logging logic as today, in the base class.
- Instead of `revised.replace(token, finalized)`, the base collects the pieces: literal text between tokens becomes `{ text }`; each resolved token becomes `{ formatted, purpose }` (`purpose` from `TokenLabelAndValue`).
- Return the `MessagePart[]` when the message contains tokens, including when a token cannot be resolved; otherwise return the original string. The HTML subclass inherits this same behavior.
- Unresolved tokens stay inside `{ text }` parts and are logged (D7).
- No encoding, no markup. This is what `IssueFound` stores; plain output preparation assembles it for logs and other text consumers.

**Stage 3: `prepareForOutput(message: string | MessagePart[]): string`** (presentation)
- Called at each output boundary: `toValidationPayload` for transport (W8), jivs-dom for HTML (W9), and plain output preparation for logs and other text (W10).
- Base class: returns the string, or concatenates the `text` and `formatted` values of the parts. No encoding (non-HTML consumers). Distinguish empty strings from absent properties.
- `HtmlEncodedTokenResolverResolver`: encodes every `{ text }` part, and for each token part calls `finalizeReplacement(formatted, part)`, which encodes the value and wraps it in `<span class="token {purpose}">`. A plain string message is encoded as a whole.

Consequences:
- The `finalizeReplacement` behavior is implemented and tested in the new HTML class. Its input is now a part rather than a `TokenLabelAndValue`, so the signature changes to take the part's `purpose`.
- Move `encodeHtml` to `jivs-engine/src/Utilities/Utilities.ts` for the new resolver, attribute and presentation-template callers; update imports before removing the obsolete HTML resolver file.
- No new package, and no change to how the HTML resolver is installed (still chosen by environment).

## 7. Intake in `addExternalIssuesFound`

All entry paths follow the same rules: direct `IssueFound[]`, converter output, and `fromValidationPayload`. Unswapped issues are localized and undergo token resolution only when they have an eligible explicitly associated ValueHost.

**Incoming summaries.** After conversion, if any, but before attempting a validator swap or intake, discard the incoming `summaryMessage` when `determinedLocally = false`. Apply this rule to direct ValueHost entry points as well as manager entry points. It applies to all nonlocal issues, including those from non-Jivs servers, and intentionally discards even explicit incoming summaries. With `determinedLocally = true`, retain the supplied summary.

**Where it runs.** Not in `ValueHostsManager.addExternalIssuesFound` itself, because a validator swap (W6) happens later, inside `ValidatorsValueHostBase.addExternalIssueFound`, and the swapped issue is rebuilt by the validator and must not be processed twice. The step belongs at the point where the issue is known **not** to align to a validator: the fall-through `return super.addExternalIssueFound(...)` in `ValidatorsValueHostBase`, i.e. the start of `ValidatableValueHostBase.addExternalIssueFound`. That also covers callers who invoke `addExternalIssueFound` on a ValueHost directly. (`ValueHostsManager.addExternalIssuesFound` already routes each issue there.) Verify during implementation that the async no-match branch, which also calls `super.addExternalIssueFound` directly, gets the step exactly once.

For each such issue:
1. **Localize (stage 1, moved from the converter).** If `errorCode` is set, ask `errorMessagesService.getErrorMessage(activeCultureId, errorCode, dataType)` and `getSummaryMessage(...)`. A found value replaces the issue's message. Pass the ValueHost's data type when known (the converter passed `null`; `AsyncValidator` already passes `valueHost.getDataType()`).
2. **Resolve tokens (stage 2, when eligible).** Only invoke `resolveTokens` when the incoming issue explicitly names an existing `IValidatorsValueHost`. Extract the `{Label}`, `{Value}` and `{DataType}` portion of `ValidatorBase.getValuesForTokens` into a reusable source (working name `ValueHostMessageTokenSource`) used by both validators and external intake. For `errorMessage` and, if present, `summaryMessage`: a string goes through `resolveTokens`; a `MessagePart[]` is already resolved and is kept as is. The server resolver still echoes the message.
3. If the name is missing, not found, or does not identify an `IValidatorsValueHost`, skip token resolution. Preserve the existing logging for invalid names. Routing to the model validators ValueHost for display does not make an originally missing or invalid association eligible for token resolution.

If no summary was supplied or localized, use the resolved, unencoded error message as the summary fallback. In particular, D10 ensures this fallback happens after the consumer's error-message localization, rather than inheriting a server-generated fallback.

The shared ValueHost source supports only those three tokens. Other tokens come from validator or condition sources, neither of which is available to an unswapped external issue. Those tokens remain unchanged and are logged when resolution runs. A swapped issue instead follows the validator's token sources (W6).

A server whose output is not a UI can assign the plain `TokenResolverService` explicitly if it wants tokens resolved. A per-call option could be reconsidered later if a real need appears.

## 8. Expected code changes

### jivs-engine
- Create `Interfaces/TokenResolverService.ts` for `ITokenResolverService` and structured message types. After the new classes have full tests, use those types for `IssueFound.errorMessage` / `summaryMessage` and document their raw, unencoded form.
- Create `Services/TokenResolverService.ts`: implement the two phases (section 6), based on the existing plain resolver.
- Create `Services/HtmlEncodedTokenResolverResolver.ts`: extend the new plain resolver and implement HTML `prepareForOutput`.
- Create `Services/ServerToClientTokenResolverService.ts`: extend the new plain resolver and echo the message.
- Add `IJivsServices.tokenResolverService`, its `JivsServices` getter/setter and a distinct `ServiceName` entry alongside the existing property and registration. Update setup and test support to configure both while both have consumers. Application/demo setup selects the new server or HTML implementation according to environment.
- After testing the new classes, migrate consumers incrementally. Coordinate producers and output consumers where message shapes or encoding must change together: an old HTML-encoded message must not be encoded again by the new HTML output path.
- Code touching message strings must handle the union: `ValidatableValueHostBase` (lines 683-685, where `summaryMessage.length` decides the fallback), `ModelValidatorsValueHost` (line 63), `ValidatorsValueHostBase`, `createIssueFound`, `Validator.updateIssueFoundWhenNoMatch`, `AsyncValidator` (`resolveErrorMessage`, `updateIssueFoundWhenNoMatch`, `tryValidatorSwap`), `Submission`/`SubmitterBase` where messages are logged or compared.
- `Validation/ExternalIssuesConverterBase.ts`: delete the encoding block (E2) **and the `errorMessagesService` substitution**, plus the `JivsEnvironment` import. `cleanupIssueFound` is then empty and goes away; `convert` just returns `toIssuesFound`. Update its doc comments, which mention encoding and message mapping.
- `ValueHosts/ValidatableValueHostBase.ts` (`addExternalIssueFound`): add the intake step (section 7). Update the doc comments of `addExternalIssueFound` / `addExternalIssuesFound` here, in `Interfaces/ValidatableValueHostBase.ts`, `Interfaces/ValueHostsManager.ts`, and `ValueHostsManager.ts`.
- `ValueHosts/ValidatorsValueHostBase.ts` and direct external-issue entry points: enforce D10 before a validator swap or intake, including converter and payload paths.
- `Validation/AsyncValidator.ts`: delete the encoding block (E3). Update `resolveErrorMessage` docs and adapt its localization-then-resolution approach for `tryValidatorSwap`, including the summary message (W6).
- `Validation/ValueHostsManager.ts`: have `toValidationPayload` prepare both messages for output on copies before serializing; do not mutate stored issues. Remove the `encode` parameter of `fromValidationPayload` and its doc (E4). The built-in model host is not an `IValidatorsValueHost`, so it is ineligible for token resolution. (Intake is not added here; see section 7.)
- `Interfaces/ValueHostsManager.ts` (line 328 docs): update.
- `Validation/ValidatorBase.ts`: extract the `{Label}`/`{Value}`/`{DataType}` source.
- Review `JivsEnvironment` docs (`Interfaces/JivsServices.ts` line 281-286), which mention HTML encoding.
- `Support/createMinimalJivsServices.ts`, `createJivsServicesForTesting.ts`: select the new plain resolver.

### jivs-dom
- `Services/IssuesFoundFormatterServiceBase.ts`: `retrieveMessage` selects the message and calls HTML `prepareForOutput`. `buildAsText` continues using `htmlToText` on the prepared HTML. Update the doc that says "verbatim, including any HTML tags".
- `Services/IssuesFoundFormatterService.ts` (line 52 comment): update.
- Confirm `ErrorIndicatorContentBase`, `MessageFrame`, `TemplatedMessageFrame` do not receive issue messages unencoded.
- E5 to E8: no change (attribute encoding).
- `Presentations_common/PresentationContentBase.ts`: keep E9's direct `{Label}` encoding and authored HTML templates (Q5).

### jivs-angular
- `src/workproduct.ts` (lines 587, 741): stop assuming `errorMessage` is HTML. Use `prepareForOutput`.

### Demos, docs, tests
- `jivs-ui-demos/src/jivs-setup/create_JivsServices.ts` and `docs/Learning_Jivs/Presentation/Jivs_Presentation_Prerequisites.md`: install the new HTML resolver for DOM and the new server resolver for server-to-client use. Update the explanation, since encoding occurs at output time.
- `docs/Learning_Jivs/Using_Jivs_for_Server_Side_Validation.md` (line 455): remove the `encodeHtml` argument example.
- `docs/Learning_Jivs/Presentation/From_Jivs_Validation_State_to_Client_Presentation.md` (line 226): still valid for attributes.
- `planning/AsyncValidator_design.md`, `planning/Revise BusinessLogicErrors Planning.md`, `planning/How_Presentations_Are_Designed.md`, `planning/Jivs-DOM_Implementation_Design.md`: mark superseded statements.
- Before applying the new classes around the codebase, write full new test files for all three classes, including logging assertions, per `docs/assets/Testing_Approach.md`. Keep the old tests during this phase.
- After integration, revise converter, AsyncValidator, payload, formatter, service-setup and other affected tests.
- As the final step, remove the old service property and registration, obsolete resolver class/interface files and their old test files after migrating all imports, including the `encodeHtml` importers.

## 9. Structured message: `MessagePart[]`

```ts
type MessagePart = { text?: string; formatted?: string; purpose?: string };
type MessageText = string | MessagePart[];
// [{ text: 'This is the ' }, { formatted: 'Name', purpose: 'label' }, { text: '.' }]
```

- Each part is an object: literal text uses `text`; a token part uses the formatted text produced by `TokenResolverService` (value found via the ValueHost and `dataTypeFormatterService`, in the client's culture), plus `purpose` from `TokenLabelAndValue`.
- The earlier idea of `{ value, lookupKey, type }` for values outside Jivs is dropped for lack of expected demand.
- The validation payload carries prepared message strings, not parts; `toValidationPayload` leaves the stored parts unchanged.
- A plain string is still valid anywhere `MessageText` is accepted. Server echo, hand-written external issues and templates without tokens use it.
- Consumers: `prepareForOutput` for transport and UI; `buildAsText` strips the resulting HTML; plain resolver output for server logs; and `ValidatableValueHostBase` fallback logic (an empty array or empty string means "no summary").

## 10. Security note

Moving encoding to the output side makes jivs-dom the single guard against XSS from echoed user input (for example `{Value}`). The invariant to protect: **no message from `IssueFound` reaches `innerHTML` without passing through `prepareForOutput`**. Tests should include a message containing `<script>` in both a literal part and a `{Value}` token.

Behavior changes to call out in release notes:
- Developer-authored templates containing `&`, `<`, `>` or quotes are now encoded on output (previously the template text was trusted).
- Raw HTML in custom messages no longer renders.

## 11. Open questions

- Q1. (Resolved: `ServerToClientTokenResolverService` echoes; application setup selects it for `JivsEnvironment.Server`.)
- Q2. (Resolved: `prepareForOutput` lives on the resolver service.)
- Q3. (Resolved: external issues call `resolveTokens` only when `IssueFound.valueHostName` explicitly identifies an existing `IValidatorsValueHost`; see section 7.)
- Q4. (Resolved: the plain and HTML resolvers share stage 2, returning `MessagePart[]` when tokens are present or a string when there are none. See section 4.)
- Q5. (Resolved: `PresentationContentBase.resolveText` handles authored HTML rather than issue messages, so keep its direct `{Label}` encoding.)
- Q6. (Resolved: no `localize` option. See section 7.)
- Q7. (Resolved: the server resolver echoes, so tokens are resolved only on the client.)
- Q8. Server validators still localize through the server's `ErrorMessagesService` at `updateIssueFoundWhenNoMatch`. Confirm the server's `ErrorMessagesService` setup guidance (default messages for all cultures) is documented in `docs/Learning_Jivs/Using_Jivs_for_Server_Side_Validation.md`, and that a client re-lookup by `errorCode` at intake is what lets the client win.
