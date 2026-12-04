# Client-Side Submission Workflow

## Purpose and status

This document records the initial understanding of the client-side submission workflow, based on the existing [submission guide](../docs/Learning_Jivs/Submitting_the_Client_Form.md) and [starter helper classes](../starter_code/jivs-DOM_helpers.ts).

The goal is to describe the purpose of each action and its stop conditions clearly enough to compare a future implementation against the intended workflow. This is an initial planning document, not a coding guide; the questions at the end record both decisions and items still open for Peter's review.

## Developer's decision to use this
Existing apps already have submission workflows. Jivs should accompany those workflows rather than take ownership of them: prepare and validate the Model from the `ValueHostsManager`, and help present validation-related server results and general failure messages.

The application owns the API call, response contract, success action, other failure handling, and diagnostic logging. The Jivs response workflow performs its checks using application-supplied response knowledge; the outer workflow does not need to spell out those checks. Developer documentation should show how Jivs fits into the existing process without requiring the application to move its API and success logic into a Jivs workflow class. See [W10 in Workflows Vision](./Workflows_vision.md#w10--client-api-submission-outer-workflow).

The application configures one shared Submitter with `ValueHostsManager.setSubmitter()`. The manager retains it non-publicly. Each `startSubmission(context?)` produces an `ISubmission` wrapper holding one attempt's state, including its optional public `context` property. Its operations delegate to the shared Submitter, passing that `ISubmission` so the Submitter can run the workflow and update the correct attempt. The shared Submitter tracks the guard-owning active submission from creation through `finish()`. Every returned attempt must be finished in a `finally` block that includes the initial `doNotSave` check, preparation, and all early returns; `finish()` releases the guard only when called for its owner. Application submission code uses the `ISubmission` rather than calling the Submitter directly. `tryResolveValidatedModel()` reads per-attempt application data from `submission.context`.

## Lifecycle and Jivs assistance

The submission workflow is part of a larger form lifecycle. The developer's documentation should show where Jivs-provided code fits into that lifecycle, including the surrounding application work. Planning must distinguish existing facilities from assistance we might build; neither the candidate helpers nor their packages or APIs are decided.

The lifecycle has six parts:

1. **Prepare the form.** Create the client `ValueHostsManager` and initialize it with the form's initial data.
2. **Handle user interactions.** Keep the manager and the visible form synchronized as the user edits.
3. **Start client submission.** Validate and prepare data before handing it to the server.
4. **Process the request on the server.** Prepare and independently validate the request, run business checks, and perform the operation when permitted.
5. **Prepare the server-to-client handoff.** Communicate the outcome, especially validation issues. Consider operational failures separately and how they may be presented through Jivs.
6. **Follow the result on the client.** The existing page handles an API result, or a returned page loads and executes its setup to restore state and present issues.

For server-generated pages, the server supplies the initial HTML and the application delivers client setup code. A new page initializes from its editors; a page returned after server validation failure restores the submitted captured state, connects the UI, reconciles the regenerated editors, and applies the server issues. Unchanged editor values retain their restored state; server-changed values are read and reset for preliminary validation. Setup code can be bundled, included in a script file, or injected; it need not be generated anew on each request. See the [server-pages guide](../docs/Learning_Jivs/Server_Pages/Home.md) for the Page Load and Page Save workflows; its Page Save description needs updating to reflect this reconciliation decision.

The Learning Jivs documentation has not yet been updated to reflect jivs-dom. It is expected to adopt jivs-dom approaches, with generic approaches moved to API documentation where appropriate. Use the existing server-pages guides for their lifecycle distinctions, but evaluate startup assistance against the actual jivs-dom facilities rather than assuming the guides' generic setup is the intended final API.

### Three first-class approaches

All three approaches need an end-to-end view across these six parts, while sharing focused workflows where appropriate:

- **A01 — Client API with Jivs on a Node.js server.** The existing page handles the response, including a Jivs Validation Payload.
- **A02 — Client API with a non-Jivs server.** The existing page handles the response and converts the server's validation errors for Jivs.
- **A03 — Server-generated page submission.** The client posts the form; on validation failure the server returns HTML and client setup for a replacement page. The current scope covers client preparation for native posts and restoration from a non-Jivs server. Node.js native form-post support and Jivs-payload restoration are deferred.

A01 and A02 expand the existing V01 client API variation; V04 describes Node.js API processing when applicable. A03 covers V02 and its V03 continuation. V05 describes form-data variations, but its Node.js native form-post branch is deferred. Request format, server technology, validation system, and page lifecycle remain independent choices.

### Assistance at each lifecycle stage

| Stage | Existing Jivs facilities and prior art | Candidate assistance to evaluate | Application-owned work |
| --- | --- | --- | --- |
| Form preparation | Manager configuration and initialization; DOM presentation facilities; editor reconciliation in the [starter helpers](../starter_code/jivs-DOM_helpers.ts). | Shared setup or restoration assistance where existing facilities leave a gap. | Rules, initial data, page markup, and delivery of client setup. |
| User interactions | ValueHost and DOM integration facilities; starter editor-event helpers and SimpleDom presentation. | Reuse existing integration; identify any submission-specific gaps. | Application-specific editors, interaction, and presentation choices. |
| Client submission | Async manager validation, `ModelWriter`, and the starter API submission classes. | Reusable pre-submission validation and Model resolution for API calls; native form-post integration remains to be revisited (Q36). | Business rules, submission triggering, request construction, and communication. API submission does not require an HTML form (Q01). |
| Server processing | Jivs validation and payload APIs are available on Node.js; the [server-side guidance](../docs/Learning_Jivs/Understanding_Server_Side_Validation.md) also covers non-Jivs servers. | Node.js helpers for request preparation, validation, and response preparation. | Server framework, authoritative validation where not supplied by Jivs, business rules, and the operation. Non-Node.js servers do not use a Node.js package. |
| Server-to-client handoff | Jivs validation payload and captured-state APIs; the server-pages guide describes transporting state and issues. | Assistance with payloads and transport conventions for API responses or returned pages. | Response contract, server-generated HTML and transport encoding, and operational-failure policy. |
| Client follows result | `fromValidationPayload()`, external-issue APIs, and captured-state restoration; starter API result handlers. | Examine the response using application-supplied rules, apply validation records or a general failure issue, and assist with returned-page restoration. | Response-specific knowledge, converters for other systems, setup delivery, success behavior, failure handling, and diagnostic logging. |

These are responsibilities to investigate, not a decision to replace an application's page generation or to require a helper. Existing starter code is prior art, not necessarily a shipped package API. The server-pages guide remains the source for Round Trip and Elements Changed workflows unless submission planning identifies a shared need.

### Diagram conventions

The primary path runs top-to-bottom. Departures from a focused path branch toward named endpoints; another diagram may continue from that endpoint. Mermaid chooses the final layout, so exact connector placement is not guaranteed. A numbers identify end-to-end approaches, V numbers identify variations, R numbers identify reusable workflows, and endpoint names describe handoffs or outcomes rather than new implementation APIs. The diagrams are planning aids: their branches do not settle the open design questions.

### End-to-end approach diagrams

Each overview includes initial setup and interaction, server processing, and the client handoff. The main success path is vertical; validation failures are shown through the point where the client can present them. Other failures leave through a consolidated endpoint. The existing facilities and candidate assistance identified above are shown at their place in the workflow; application actions remain application-owned.

#### A01 — Client API with Jivs on a Node.js server

```mermaid
flowchart TD
    START["Start: Prepare form"]
    SETUP["App configures form and initial data<br/>Existing Jivs: create client manager and connect UI"]
    EDIT["User edits; UI and manager stay synchronized"]
    PRE["Candidate: R01 client pre-submission"]
    READY["Ready to submit?"]
    SEND["App sends API request"]
    SERVER["Node.js server: candidate R03 orchestration<br/>Existing Jivs: validate; app checks and operates when permitted"]
    OUTCOME["Server outcome"]
    SUCCESS_RESPONSE["App prepares success response"]
    CLIENT_SUCCESS["Response workflow applies app rules<br/>App handles success"]
    DONE["End: Submission Succeeded"]
    PAYLOAD["Existing Jivs: prepare validation payload<br/>App returns validation response"]
    APPLY["Response workflow identifies validation payload<br/>Jivs restores it"]
    CORRECT["End: Server Validation Blocked; User Can Correct"]

    START --> SETUP --> EDIT --> PRE --> READY
    READY -- Yes --> SEND --> SERVER --> OUTCOME
    OUTCOME -- Success --> SUCCESS_RESPONSE --> CLIENT_SUCCESS --> DONE
    READY -- No --> BLOCKED["Exit: Client Submission Stopped"]
    OUTCOME -- Validation blocked --> PAYLOAD --> APPLY --> CORRECT
    SEND -- Request throws --> ERROR["Application extracts any response;<br/>otherwise calls applyError"]
    ERROR -- Validation response --> APPLY
    ERROR -- Other failure --> REPORT_FAILURE["Jivs applies general failure issue"]
    OUTCOME -- Operational failure --> REPORT_FAILURE
    REPORT_FAILURE --> FAILURE["Exit: Operational Failure"]

    classDef exit fill:#f3f3f3,stroke:#999,color:#333
    class BLOCKED,PAYLOAD,APPLY,CORRECT,FAILURE exit
```

Server validation is independent of client validation. Jivs server validation issues can be returned as a payload; business issues can be included using the server's Jivs payload facilities. The response workflow uses the application's contract. When an HTTP client throws an error carrying a response, the application extracts it and passes it through the same response rules; exact handling of ambiguous responses remains for design (T04).

#### A02 — Client API with a non-Jivs server

```mermaid
flowchart TD
    START["Start: Prepare form"]
    SETUP["App configures form and initial data<br/>Existing Jivs: create client manager and connect UI"]
    EDIT["User edits; UI and manager stay synchronized"]
    PRE["Candidate: R01 client pre-submission"]
    READY["Ready to submit?"]
    SEND["App sends API request"]
    SERVER["Non-Jivs server prepares and validates data<br/>App runs business checks and operation"]
    OUTCOME["Server outcome"]
    SUCCESS_RESPONSE["App prepares success response"]
    CLIENT_SUCCESS["Response workflow applies app rules<br/>App handles success"]
    DONE["End: Submission Succeeded"]
    ERRORS["App returns server validation errors"]
    CONVERT["Response workflow identifies validation errors<br/>using app rules and converter"]
    APPLY["Jivs converts and adds external issues"]
    CORRECT["End: Server Validation Blocked; User Can Correct"]

    START --> SETUP --> EDIT --> PRE --> READY
    READY -- Yes --> SEND --> SERVER --> OUTCOME
    OUTCOME -- Success --> SUCCESS_RESPONSE --> CLIENT_SUCCESS --> DONE
    READY -- No --> BLOCKED["Exit: Client Submission Stopped"]
    OUTCOME -- Validation blocked --> ERRORS --> CONVERT --> APPLY --> CORRECT
    SEND -- Request throws --> ERROR["Application extracts any response;<br/>otherwise calls applyError"]
    ERROR -- Validation response --> CONVERT
    ERROR -- Other failure --> REPORT_FAILURE["Jivs applies general failure issue"]
    OUTCOME -- Operational failure --> REPORT_FAILURE
    REPORT_FAILURE --> FAILURE["Exit: Operational Failure"]

    classDef exit fill:#f3f3f3,stroke:#999,color:#333
    class BLOCKED,ERRORS,CONVERT,APPLY,CORRECT,FAILURE exit
```

The server controls its validation and response format. The application supplies response-specific knowledge and a converter; the Jivs response workflow identifies the records and orchestrates conversion and import.

#### A03 — Server-generated page submission

This is one overall lifecycle, including V02 and the V03 validation-failure continuation. The server and client portions of page preparation are distinct; the focused V03 diagram expands the returned-page setup.

```mermaid
flowchart TD
    START["Start: Prepare server-generated form"]
    HTML["App server generates initial HTML<br/>and supplies client setup"]
    SETUP["Existing Jivs and starter reconciliation:<br/>create manager and initialize from editors"]
    EDIT["User edits; UI and manager stay synchronized"]
    PRE["Candidate: R01 client pre-submission"]
    READY["Ready to submit?"]
    CAPTURE["Existing Jivs: capture state<br/>App puts state into form"]
    POST["App posts form"]
    SERVER["Server prepares and validates posted data<br/>and performs operation when permitted"]
    OUTCOME["Server outcome"]
    SUCCESS["App supplies success response"]
    DONE["End: Server Save Succeeded"]
    PAGE["App generates replacement HTML with captured state,<br/>server issues, and client restoration setup"]
    LOAD["Replacement page loads and runs client setup"]
    RESTORE["Candidate restoration assistance<br/>Existing Jivs: restore manager from captured state"]
    ATTACH["App attaches editor and presentation handlers"]
    RECONCILE["Existing Jivs: reconcile server-rendered editors"]
    APPLY["Candidate: apply server issues<br/>using the application's converter"]
    CORRECT["End: Returned Page Ready for Correction"]

    START --> HTML --> SETUP --> EDIT --> PRE --> READY
    READY -- Yes --> CAPTURE --> POST --> SERVER --> OUTCOME
    OUTCOME -- Success --> SUCCESS --> DONE
    READY -- No --> BLOCKED["Exit: Client Submission Stopped"]
    OUTCOME -- Validation blocked --> PAGE --> LOAD --> RESTORE --> ATTACH --> RECONCILE --> APPLY --> CORRECT
    POST -- Request failure --> FAILURE["Exit: Operational Failure"]
    OUTCOME -- Operational failure --> FAILURE

    classDef exit fill:#f3f3f3,stroke:#999,color:#333
    class BLOCKED,PAGE,LOAD,RESTORE,ATTACH,RECONCILE,APPLY,CORRECT,FAILURE exit
```

The request's form data is used for server validation and the operation; captured Jivs state is returned unchanged for client restoration. Jivs-payload restoration and non-Jivs error conversion remain distinct. Success and operational failure responses follow the application contract, not necessarily V03. Transport encoding and presentation safety remain open (T05).

## Workflow overview

For the current companion direction, Jivs validates and resolves the API Model from the manager and applies validation-related server results or a general failure issue. The application owns the API call, response contract, success action, and diagnostic logging; the Jivs response workflow performs its checks using application-supplied knowledge. Each fresh Submission holds its own attempt state and delegates to the shared Submitter. `startSubmission()` synchronously checks and acquires the guard before returning an allowed attempt, then the Submitter retains it across asynchronous preparation and the attempt's application call until `finish()`. The caller must put the overlap check, preparation, and application operation inside a `try` whose `finally` calls `finish()`; blocked and overlapping attempts also reach that `finally`, while only the guard-owning attempt releases the shared guard. See [W10](./Workflows_vision.md#w10--client-api-submission-outer-workflow).

The following sequence describes the **earlier starter helper's** API-oriented path, not the current companion API. Its hooks and application-owned call remain useful prior art; its full orchestration and success handling are not prescribed for the new direction.

1. **Start submission.** The application invokes the submission operation. The starter helper does not attach a DOM submit event; some surrounding application code must call it. The planned jivs-dom native-post binding can provide event wiring separately (Q36).

    The earlier plan proposed an asynchronous `submit()` that encapsulates the workflow and rejects for unexpected failures or exhausted retries (Q51, Q54, Q55). Under the current companion direction, handled preparation failures and retry exhaustion resolve with a blocked `Submission` and a user-facing issue (Q68). It still calls and awaits manager validation without a separate check for already-running validation (Q18).
2. **Validate the form with Jivs.** Call `ValueHostsManager.validate()` to validate the current form state and update validation presentation through the manager's callbacks. If `ValidationState.doNotSave` is true, stop without building or sending a model.

    By design, the client-side validate() call will cause the UI to refresh all validation state changed elements, whether field or form. That is handled by jivs-dom intercepting the `ValueHostsManager.onValidationState` and `onValueHostValidationState` callbacks.
3. **Build the model.** Create a model and use `ModelWriter` to copy configured FieldValueHost values into it. Field configuration determines the Model property mapping.

    The planned workflow does not require a Model for every submission. A native post skips Model creation when client business validation is not configured; an API request can create one when needed (Q32).
4. **Run optional client business validation.** Check the completed Model for issues not covered by Jivs field validation. The starter helper adds any returned issues to the manager as locally determined issues and stops, even for warnings.

    The planned workflow converts application errors through `IExternalIssuesConverter` (Q11), adds the resulting issues to the manager, and continues when the whole manager's `doNotSave` is false, including when there are non-blocking warnings (Q10 and Q62).

    The Model supports separation of business logic from Jivs and simplifies testing without a `ValueHostsManager`. Application-specific logic may still access the manager where needed.
5. **Send the model.** Delegate serialization and communication to the application's `saveModel()` implementation.

    This is the point where server-page submission breaks from the API workflow. The form is posted and a returned page runs client setup supplied by the application, which may be bundled, included in a script file, or embedded.
6. **Handle request and HTTP failures.** If `saveModel()` throws, call the application's connection-failure handler and stop. If it returns a response that the HTTP-failure handler classifies as an operational failure, handle it, log it, and stop. These failures are distinct from validation errors and may not be added to the validation manager. However, the Validation Summary widget may be an ideal landing place for notifying the user. Thus expect calls to `ValueHostsManager.addExternalIssueFound()` to place them there. In this case, we may have localizable replacement messages defined for the IssueFound while the actual error is just logged.
7. **Handle server validation.** If the response contains validation issues, put them into the client's Jivs state and stop:
   - With a Jivs server, restore the returned validation payload through through `ValueHostsManager.fromValidationPayload()`
   - With another validation system, convert its errors to `IssueFound` objects and add them as externally determined issues through `ValueHostsManager.addExternalIssuesFound()`
8. **Complete successfully.** If neither failure handler stops the flow, invoke the application's success behavior. The starter helper uses the Model returned by the server when present; otherwise, it uses the submitted Model.

## Submission workflow variations

These named variations identify the different client and server lifecycles:

1. **V01 — Client-managed page calling an API.** The existing page sends a request and handles the response. The server may use Jivs or another validation system.
2. **V02 — Client posting a form and receiving a server-generated page.** The current page validates and posts; a replacement page may restore the submitted state and server issues.
3. **V03 — Server-generated page containing restoration setup.** The server prepares a returned page and its client restores state and applies server issues. This is a continuation of V02, not a separate request lifecycle.
4. **V04 — Node.js server handling an API request.** The server prepares and validates the data, performs the operation, and prepares an API response.
5. **V05 — Node.js server handling form data.** Form data can be sent to an API or by a native form post. The API case follows V04 and needs documentation; Node.js native form-post support, including a replacement page with a Jivs payload, is deferred.

Request encoding (JSON or form data), client page lifecycle (existing or replaced), server validation system (Jivs or another), and response format are separate choices. A form-data request handled by the existing page belongs to V01; it does not inherently imply a page reload or a particular server technology.

### V01 — Client-managed page calling an API

#### Starter-helper overview

This diagram describes the starter helper, not the separate server-page lifecycle or the proposed changes discussed below.

```mermaid
flowchart TD
    START["Application invokes submit()"]
    VALIDATE["Validate ValueHostsManager<br/>and update validation presentation"]
    BLOCKED{"ValidationState.doNotSave?"}
    BUILD["Create Model and copy values<br/>with ModelWriter"]
    BUSINESS["Run optional Model/business validation"]
    BUSINESS_ISSUES{"Issues found?"}
    ADD_LOCAL["Add locally determined issues<br/>to ValueHostsManager"]
    SEND["Send Model with saveModel()"]
    THROWN{"Did saveModel() throw?"}
    CONNECTION["Handle connection/request failure"]
    HTTP["Classify returned HTTP/server failure"]
    HTTP_FAILED{"Operational failure?"}
    HTTP_HANDLER["Handle HTTP/server failure"]
    SERVER["Check for server validation issues"]
    SERVER_ISSUES{"Validation issues found?"}
    JIVS["Restore Jivs validation payload"]
    OTHER["Convert server errors to IssueFound<br/>and add to ValueHostsManager"]
    SUCCESS["Run success behavior<br/>with returned Model or submitted Model"]
    STOP["Stop this submission attempt"]

    START --> VALIDATE --> BLOCKED
    BLOCKED -- Yes --> STOP
    BLOCKED -- No --> BUILD --> BUSINESS --> BUSINESS_ISSUES
    BUSINESS_ISSUES -- Yes --> ADD_LOCAL --> STOP
    BUSINESS_ISSUES -- No --> SEND --> THROWN
    THROWN -- Yes --> CONNECTION --> STOP
    THROWN -- No --> HTTP --> HTTP_FAILED
    HTTP_FAILED -- Yes --> HTTP_HANDLER --> STOP
    HTTP_FAILED -- No --> SERVER --> SERVER_ISSUES
    SERVER_ISSUES -- Jivs payload --> JIVS --> STOP
    SERVER_ISSUES -- Other validation errors --> OTHER --> STOP
    SERVER_ISSUES -- None --> SUCCESS
```

#### Client API submission: happy path

This focused path consolidates all unsuccessful request outcomes into one departure. [R01](#r01--client-pre-submission) and [R02](#r02--api-submission-result-handling) expand the client steps. The application owns the API request, response contract, and success action; the response workflow applies the application's rules. Preparation does not imply that a Model is required for every workflow.

```mermaid
flowchart TD
    START["Start: Client API Submission"]
    VALIDATE["Run Jivs validation"]
    JIVS_OK["Saving allowed?"]
    PREPARE["Prepare submission data"]
    BUSINESS["Run configured business validation"]
    BUSINESS_OK["Saving allowed?"]
    SEND["Send API request"]
    SERVER["Server validates request and<br/>performs operation when permitted"]
    RESPONSE_OK["Submission succeeded?"]
    SUCCESS["Run success behavior"]
    DONE["End: Submission Succeeded"]

    START --> VALIDATE --> JIVS_OK
    JIVS_OK -- Yes --> PREPARE --> BUSINESS --> BUSINESS_OK
    BUSINESS_OK -- Yes --> SEND --> SERVER --> RESPONSE_OK
    RESPONSE_OK -- Yes --> SUCCESS --> DONE
    JIVS_OK -- No --> JIVS_EXIT["Exit: Client Validation Blocked"]
    BUSINESS_OK -- No --> BUSINESS_EXIT["Exit: Business Validation Blocked"]
    SEND -- Request failure --> FAILURE_EXIT
    RESPONSE_OK -- No --> FAILURE_EXIT["Exit: Submission Failure"]

    classDef exit fill:#f3f3f3,stroke:#999,color:#333
    class JIVS_EXIT,BUSINESS_EXIT,FAILURE_EXIT exit
```

### V02 — Client posting a form and receiving a server-generated page

The current page runs [R01](#r01--client-pre-submission), and the application prepares captured state and posts the form when saving is allowed. The server determines the outcome. A validation-blocked response leads to V03; the existing page does not process that response as an API result. The application owns the post trigger; optional DOM integration remains for design (Q36).

```mermaid
flowchart TD
    START["Start: Client Page Submission"]
    PRE["R01: Client Pre-Submission"]
    READY["Ready to submit?"]
    CAPTURE["Put captured Jivs state into the form"]
    POST["Post form to server"]
    SERVER["Server processes the post"]
    OUTCOME["Server outcome"]
    SUCCESS["End: Server Save Succeeded"]

    START --> PRE --> READY
    READY -- Yes --> CAPTURE --> POST --> SERVER --> OUTCOME
    OUTCOME -- Success --> SUCCESS
    READY -- No --> BLOCKED["Exit: Client Submission Stopped"]
    OUTCOME -- Validation blocked --> RESTORE["Exit: V03 Page Restoration"]
    OUTCOME -- Operational failure --> FAILURE["Exit: Server Operational Failure"]

    classDef exit fill:#f3f3f3,stroke:#999,color:#333
    class BLOCKED,RESTORE,FAILURE exit
```

**W06 design follow-up:**

- Choose how an attempt prepares for a native post without creating a Model when business validation is absent (Q32 and Q61).
- Specify how the latest captured state reaches the reserved hidden field before the application posts, including which component prepares it.
- Provide guidance for gating all intended form submission paths, not just a single Save button, without bypassing validation.
- Extend the W06 end-to-end diagram to include validation issues discovered during the server's operation, in addition to those found by its earlier validation.

### V03 — Server-generated page containing restoration setup

For a validation-blocked save, the server returns the submitted captured state unchanged, the server issues, and the setup for restoring them. The new page restores the manager, connects presentation, reconciles the regenerated editors, and applies the issues. This continuation also applies to non-Node.js servers; the [server-pages guide](../docs/Learning_Jivs/Server_Pages/Server_pages_workflow_page_save.md) needs updating to reflect the reconciliation decision.

```mermaid
flowchart TD
    START["Start: Server Validation Blocked"]
    PAGE["Generate page with restoration setup,<br/>captured state, and server issues"]
    LOAD["Load replacement page"]
    RESTORE["Create manager from captured state"]
    ATTACH["Attach editor and presentation handlers"]
    RECONCILE["Reconcile server-rendered editors"]
    APPLY["Apply server validation issues"]
    DONE["End: Returned Page Ready for Correction"]

    START --> PAGE --> LOAD --> RESTORE --> ATTACH --> RECONCILE --> APPLY --> DONE
```

Transport encoding and safe presentation of the issues remain open (T05 and Q04).

### V04 — Node.js server handling an API request

```mermaid
flowchart TD
    START["Start: API Request Received"]
    PREPARE["Prepare API request values"]
    PROCESS["R03: Node.js Server Processing"]
    RESPONSE["Prepare API response for the outcome"]
    DONE["End: API Response Returned"]

    START --> PREPARE --> PROCESS --> RESPONSE --> DONE
```

The API response contract determines how success, validation issues, and operational failures are represented.

### V05 — Node.js server handling posted form data

This diagram distinguishes possible lifecycles, not a commitment to implement both. A form-data API request follows the API workflow; document its application-owned request preparation. Node.js native form posts and Jivs-payload restoration on a returned page are deferred.

```mermaid
flowchart TD
    START["Start: Form Data Received"]
    PREPARE["Prepare posted form values"]
    PROCESS["R03: Node.js Server Processing"]
    FORMAT["Response contract"]
    API["End: API Response Returned"]
    PAGE["Exit: Server-Generated Page"]

    START --> PREPARE --> PROCESS --> FORMAT
    FORMAT -- Existing page handles response --> API
    FORMAT -- Replacement page --> PAGE

    classDef exit fill:#f3f3f3,stroke:#999,color:#333
    class PAGE exit
```

The deferred replacement-page branch would continue with V03 when it restores state. A form-data API response belongs to the existing-page lifecycle in V01.

## Reusable workflows

### R01 — Client Pre-Submission

This workflow covers the client steps before handing off submission, including paths that stop the attempt. V01 and V02 reuse its validation concepts; the native-post integration remains to be revisited. For the client API workflow, a fresh Submission delegates preparation to the shared Submitter, which validates and checks the entire manager, not a validation group (Q62). By default it resolves the Model from the manager using `ModelWriter`, though Model resolution can be replaced. `startSubmission(context?)` stores per-attempt application data on `submission.context` for Model resolution and its default creation/Writer steps; the application must keep that context stable across retries because ValueHost change tracking does not detect changes inside it. The application sends the resolved Model. Business validation is optional and its hook is to be async (Q02).

```mermaid
flowchart TD
    START["Start: Client Pre-Submission"]
    VALIDATE["Await ValueHostsManager validation"]
    JIVS_OK["Saving allowed?"]
    PREPARE["Prepare data for configured checks"]
    BUSINESS["Run configured business validation"]
    CONVERT["Convert business errors to Jivs issues"]
    RECORD["Provide any business issues to Jivs"]
    BUSINESS_OK["Saving allowed?"]
    READY["End: Ready to Submit"]

    START --> VALIDATE --> JIVS_OK
    JIVS_OK -- Yes --> PREPARE --> BUSINESS --> CONVERT --> RECORD --> BUSINESS_OK
    BUSINESS_OK -- Yes --> READY
    JIVS_OK -- No --> JIVS_EXIT["Exit: Client Validation Blocked"]
    BUSINESS_OK -- No --> BUSINESS_EXIT["Exit: Business Validation Blocked"]
    PREPARE -- Preparation failure --> FAILURE["Exit: Pre-Submission Failure"]
    BUSINESS -- Business check failure --> FAILURE
    CONVERT -- Conversion failure --> FAILURE

    classDef exit fill:#f3f3f3,stroke:#999,color:#333
    class JIVS_EXIT,BUSINESS_EXIT,FAILURE exit
```

Jivs validation waits for participating host completions. A failed or obsolete manager call currently returns a blocking state; Q15 plans to distinguish these outcomes. Submission calls and awaits manager `validate()` without a separate pre-check for already-running validation (Q18). The business-validation hook returns application errors; orchestration uses `IExternalIssuesConverter` to convert them (Q11). Business issues are added to Jivs, and submission continues when the resulting validation state permits saving, including when it contains non-blocking warnings (Q10). The starter helper currently stops for any returned issue. The planned workflow retries stale pre-submission work (Q13 and Q14). Handled preparation failures and retry exhaustion resolve with a blocked `Submission` and a user-facing issue (Q68).

### R02 — API Submission Result Handling

This workflow covers Jivs assistance after an API submission on the existing page. The application passes returned responses to `applyResponse()` and operational errors to the synchronous `applyError()`, then calls `finish()`. The application supplies its response contract and owns success and other failure behavior. The Jivs response workflow uses that contract to identify validation records or another failure. A non-success HTTP status can carry validation records; when the HTTP client throws an error carrying a response, the application extracts that response and passes it to `applyResponse()`. `applyError()` does not extract or process responses and must not throw.

```mermaid
flowchart TD
    START["Start: API Submission Result"]
    CLASSIFY["Response workflow applies<br/>application-supplied rules"]
    OUTCOME["Outcome"]
    SUCCESS["Run success behavior"]
    DONE["End: Submission Succeeded"]
    VALIDATION["Jivs applies identified server validation issues"]
    VALIDATION_EXIT["End: Server Validation Blocked"]
    OPERATIONAL["Jivs adds one general failure issue"]
    OPERATIONAL_EXIT["End: Submission Failed"]

    START --> CLASSIFY --> OUTCOME
    OUTCOME -- Success --> SUCCESS --> DONE
    OUTCOME -- Server validation --> VALIDATION --> VALIDATION_EXIT
    OUTCOME -- Request or operational failure --> OPERATIONAL --> OPERATIONAL_EXIT
    OUTCOME -- Unexpected or ambiguous --> OPERATIONAL

    classDef exit fill:#f3f3f3,stroke:#999,color:#333
    class VALIDATION,VALIDATION_EXIT,OPERATIONAL,OPERATIONAL_EXIT exit
```

Jivs server payloads are restored through `fromValidationPayload()`; errors from another validation system are converted and added as externally determined issues. For another failure, Jivs adds one issue using the message configured in global settings and records an Info entry that reporting occurred. Jivs does not log the technical details; the application owns diagnostic logging. Encoding directions are recorded in Q04, Q24, and Q66; remaining usage-setting details are in Q25. Success is determined using the application's response contract, not simply by the absence of Jivs issues.

### R03 — Node.js Server Processing

This candidate reusable workflow supports V04 and a form-data API request after request-specific preparation. The V05 native form-post branch is deferred. It does not prescribe a server package or replace independent server validation. The operation itself may also discover validation issues or fail operationally.

W07 sketches a Node.js server companion created separately for each request. It receives the request Model in its constructor; request-specific application data can likewise be stored on that instance for its extension points. Unlike the shared client Submitter, it does not need per-attempt `Submission.context`; request context belongs on the request-scoped instance. Do not share or reuse a server Submission between requests, including on a single Node.js thread where asynchronous operations can overlap.

The desired companion includes `addOperationIssues()` for errors returned by the application's operation and `toValidationPayload()` for preparing the Jivs payload. The request-scoped companion gathers the converted business and operation `IssueFound` objects into one final list and supplies that list when creating the payload. This preserves earlier business issues, including non-blocking warnings; the manager's replacement behavior for successive `addExternalIssuesFound()` calls is not a concern, and no additive manager API is needed for this workflow. The application owns the operation and response.

For form-text requests, the application prepares a Model before constructing the Submission. Request decoding or Model-conversion failures are application-owned malformed-request failures, generally handled with an HTTP BadFormat or similar response; they are outside the Jivs server companion. Unexpected failures within server submission preparation propagate to the application's error handling. The proposed `INodeJsServerSubmission.dispose()` releases its internal manager when the application chooses to call it; document the lifecycle. Repeated disposal and behavior after disposal remain for implementation to settle.

```mermaid
flowchart TD
    START["Start: Prepared Server Values"]
    VALIDATE["Run server validation"]
    VALID["Saving allowed?"]
    PREPARE["Prepare business data or Model as needed"]
    BUSINESS["Run configured business validation"]
    BUSINESS_OK["Saving allowed?"]
    OPERATION["Perform operation"]
    RESULT["Operation outcome"]
    SUCCESS["End: Server Operation Succeeded"]

    START --> VALIDATE --> VALID
    VALID -- Yes --> PREPARE --> BUSINESS --> BUSINESS_OK
    BUSINESS_OK -- Yes --> OPERATION --> RESULT
    RESULT -- Success --> SUCCESS
    VALID -- No --> ISSUES["Exit: Server Validation Issues"]
    BUSINESS_OK -- No --> ISSUES
    RESULT -- Validation issues --> ISSUES
    RESULT -- Operational failure --> FAILURE["Exit: Server Operational Failure"]
    VALIDATE -- Operational failure --> FAILURE
    PREPARE -- Operational failure --> FAILURE
    BUSINESS -- Operational failure --> FAILURE

    classDef exit fill:#f3f3f3,stroke:#999,color:#333
    class ISSUES,FAILURE exit
```

The application prepares the API response appropriate to each outcome. The existing [server-side guidance](../docs/Learning_Jivs/Understanding_Server_Side_Validation.md) should remain useful for applications that cannot use a Node.js server package and should be reviewed where the design exposes flaws.

## Relationship to the current guide and helper

The sequence in the [submission guide](../docs/Learning_Jivs/Submitting_the_Client_Form.md) is reflected in the [starter helper](../starter_code/jivs-DOM_helpers.ts): validate, build the Model, optionally run business validation, send, handle failures and server validation, then succeed. The helper makes application-specific actions overrideable and supplies separate server-validation subclasses for Jivs payloads and other error formats.

The helper also distinguishes locally determined client issues from externally determined server issues:

- Business-validation issues are passed to `addExternalIssuesFound()` as locally determined. The manager's validation callbacks can then update the existing client validation presentation.
- Errors imported from another validation system are passed as externally determined. As described in the guide, these can be cleared by a later client-side validation attempt.
- A Jivs validation payload is restored through the manager, which likewise updates the validation state and presentation.

The client uses Jivs validation as its gate before submission, but it does not replace authoritative server-side validation.

## Further planning notes

- **Async operations.** The business-validation hook is to be async (Q02), so submission must await it before sending. `saveModel()` already returns a promise in the starter helper. `ValueHostsManager.validate()` awaits participating validation work; submission calls it without a separate pre-check for already-running validation (Q18). Q15 plans to distinguish obsolete runs from unexpected failures.
- **Submission outcomes.** `doNotSave` is the public stop signal for blocked and already-running attempts; there is no separate overlap property (Q94). Handled unexpected preparation failures and retry exhaustion resolve with a failure issue rather than rejecting (Q68); Jivs-owned catches expose an `Error` on the attempt (Q69 and Q75). `applyError()` is synchronous and non-throwing (Q96).
- **Server pages.** Separate classes are likely to be needed for the client post and client refresh sides. The post path may not need a Model and sends captured Jivs state with the form. A returned page creates and restores its own manager before applying server issues; see [Server Pages Workflow: Page Save](../docs/Learning_Jivs/Server_Pages/Server_pages_workflow_page_save.md).
- **Business-validation warnings.** Warnings are intended to be non-blocking, consistent with the `doNotSave` check after Jivs validation. The starter helper instead stops whenever business validation returns any issues, so that behavior needs revision. For external issues, Jivs defaults warning `doNotSave` to false but honors an explicitly assigned value. Warnings are best associated with field-level issues where possible: a warning discovered during submission may be lost to the user if the process continues successfully, unless another blocking issue keeps the user on the form.
- **Response handling.** The response workflow applies application-supplied rules and Jivs presents validation records or a general failure issue; the application handles success. Handling empty or ambiguous responses, including a Jivs validation payload containing an empty issue list, remains application-contract-specific.

## Topics still to decide

Use T numbers for discussion topics and Q numbers for individual questions.
Existing questions Q01-Q66 retain their numbers; the next new question is Q67.

- **T01 — Model requirement and workflow boundaries.** Design the Model factory and writer extension points; preserve the decisions to skip an unnecessary native-post Model and leave reconciliation with posted controls to the application (Q32–Q35).
- **T02 — Business validation and warnings.** Plan the async business-validation hook (Q02), conversion of application errors to Jivs issues, and how non-blocking warnings affect submission.
- **T03 — Submission lifecycle and concurrency.** Design the remaining result, error, and retry details around the decisions on overlapping attempts, pre-submission changes, and in-flight requests (Q12–Q19 and Q51–Q55).
- **T04 — Response handling and success criteria.** Consider validation returned with a non-success HTTP status (Q03) and how to reject unexpected or ambiguous responses rather than treating them as success (Q05).
- **T05 — Payloads and presentation.** Determine safe handling of messages displayed as HTML (Q04), including the encoding of Jivs payloads and transport in server-generated pages. Consider empty or ambiguous validation payloads.
- **T06 — Server-page and server workflows.** Define the boundaries between an existing client page calling an API, a native form post that replaces the page, the returned page's restoration process, and server-side validation and response preparation. Include guidance for non-Node.js servers.

### Review findings to discuss

These are issues or gaps identified in the planning review; resolutions are recorded with their topics. API response handling follows the newer W10 direction; its exact APIs remain for design.

- **T07 — Grouped submission and model-level issues (resolved for the Jivs submitter).** Q21 treats an ungrouped ValueHost as matching any requested group when clearing external issues, but the current grouped `doNotSave` calculation uses `groupCheck()`, which does not match an ungrouped ValueHost to a named group. 

**SOLVED**: Q62 resolves this for the Jivs submitter by requiring whole-manager validation and save checks, rather than group-scoped submission. This does not change grouped validation or the clearing decisions for other uses. See [`calculateDoNotSave()`](../packages/jivs-engine/src/Validation/ValueHostsManager.ts) and [`groupCheck()`](../packages/jivs-engine/src/ValueHosts/ValidatableValueHostBase.ts).

- **T08 — External-issue clearing during restoration (resolved).** Q20's proposed default clearing could remove restored external issues during startup: `ServerPageValuesReader.read()` calls `valuesInitialized()`, which starts preliminary manager validation. See [`ServerPageValuesReader`](../packages/jivs-dom/src/Editors/ServerPageValuesReader.ts) and [`valuesInitialized()`](../packages/jivs-engine/src/Validation/ValueHostsManager.ts).

**SOLVED**: `ValueHostsManager.validate()` must not automatically clear external issues when `ValidateOptions.preliminary` is `true`. Non-preliminary validation clears them by default, with the Q20 retain option still available. Add a round-trip test covering a restored external issue on an unchanged field, and tests for preliminary and non-preliminary clearing behavior.

- **T09 — Native submit-event interaction (skipped for now).** The Q36 binding prevents the original submit event and later calls `requestSubmit()`, which dispatches another submit event. Other listeners can run twice, and Jivs's own `preventDefault()` makes cancellation of the original event by another listener difficult to distinguish. Define the integration contract for other listeners and cancellation without assuming the illustration is a final implementation.
- **T10 — Freshness tracking and Jivs-created ValueHosts (resolved).** Q13 proposes tracking ValueHost identities and checking freshness around business validation and handoff. Adding a model-level business issue can itself create a `ModelValidatorsValueHost`; detecting all additions could mistake that creation for a user edit and retry unnecessarily. See [`addExternalIssueFound()`](../packages/jivs-engine/src/Validation/ValueHostsManager.ts).

**SOLVED**: Compare only the hosts captured at the start; newly added hosts do not trigger a retry (Q63). Applications are not intended to add ValueHosts after initialization, with the exception of `ModelValidatorsValueHost`. This host holds issues rather than a value; although it inherits `changeCounter`, its counter is fixed. Keeping its counter when the host already exists at snapshot time is harmless. Test that its later creation does not trigger a retry.

- **T11 — Classifying non-validation errors (under discussion).** Submission failures may need to remain distinguishable from ordinary validation-condition issues to support different handling and presentation. A Validation Summary is one possible consumer, not the definition of the classification.

**Current proposal:** Add optional `IssueFound.type` with `Validation` and `Failure` values. When `type` is omitted, it means `Validation`; Jivs-created validation issues omit it to keep payloads compact. An explicit `Validation` value is equivalent to omission.

- When a workflow or converter creates an `IssueFound` from a non-validation error, set `type` to `Failure`. This includes workflow-generated general failure issues.
- The `IssueFound` creator classifies the error. Do not set `type` to `Failure` just because an issue is external; `addExternalIssuesFound()` does not infer it.
- Consumers must treat omitted `type` and `Validation` identically. A Validation Summary can identify non-validation errors by checking for `Failure`; other consumers may use the classification too.

The behavior when an externally supplied issue aligns with a local validator remains open. Q64's decision not to copy the external-origin marker may not directly apply, because `type` describes validation-versus-failure meaning rather than source.

- **T12 — Message format for the `IssueFound[]` converter (resolved).** Q60 proposes a converter for existing `IssueFound` objects, while Q04 notes that Jivs-generated messages may already contain prepared HTML.

**SOLVED**: Document that messages supplied to an external issue converter, including an `IssueFound[]` from business validation, are plain text and not already HTML-encoded. Converters encode messages for client HTML presentation; browser helpers must not encode them again (Q66). Server-side conversion leaves messages as plain text. This contract also applies to custom `IExternalIssuesConverter` implementations. The Jivs Validation Payload path remains separate.

- **T13 — Stale overview and planning notes (resolved).** The overview and planning notes now reflect the planned asynchronous outcomes, the Q18 no-pre-check decision, and the warning behavior, while identifying descriptions of the existing starter helper.

**T07 decision:** The Jivs submitter validates the whole manager and checks the whole manager after business validation; it does not support group-scoped submission. Recommend separate `ValueHostsManager` instances for independently saved models. This supersedes Q38's earlier decision to use a native submit button's group. Group validation remains available for other application workflows; applications remain free to build their own submission workflows. Separate managers add setup and require applications to handle any shared data or cross-section rules. Native posts still send browser form controls rather than a Model, and the application remains responsible for their relationship to the manager (Q33).

When modeling native-post wiring, consider how a grouped submit-button presentation's enabled state relates to whole-manager submission; do not assume they already use the same scope. Test that a Jivs submission cannot bypass blocking issues in another group or at model level.

**Documentation follow-through:** Update user-facing validation-group guidance when this work is implemented, and carry this requirement into subsequent design and implementation documents. Explain that the Jivs submitter validates the entire manager, recommend separate managers for independently saved models, and retain guidance on groups for other validation and presentation uses. Existing guidance explicitly describes groups for separate submit commands, including [Configuring ValueHosts](../docs/API/ValueHosts/Configuring_ValueHosts.md), [Invoking Validation](../docs/API/Validators/Invoking_Validation.md), and [Jivs API](../docs/Jivs_API.md); review the related [validation options API comments](../packages/jivs-engine/src/Interfaces/Validation.ts) as well.

## Discussion: T06 server-page startup

The shared page-startup assistance needs to cover both initial page load and a page returned after server validation fails. Initial load reads editor values. A validation return restores submitted state and reconciles the regenerated editors: unchanged values retain their restored state, while server-changed values are read and reset for preliminary validation. Server issues are applied after reconciliation.

For the newer page-initializer direction, including separate overridable DOM installation and dispatcher-attachment steps, see [Workflows Vision](./Workflows_vision.md#w01--page-initialization-client-rendered-page). The `startServerPage()` sketches below are earlier planning and still need reconciliation with that vision.

The newer [restored-page direction](./Workflows_vision.md#w03--page-initialization-server-generated-restored-page) uses a separate `RestoredPageInitializerBase` and throws on an empty captured-state string. Initial pages use `ServerPageInitializerBase`; this supersedes the earlier single-startup proposal below that treated empty state as initial load.

`ServerPageInitializerBase`, including its restored-page subclass, expects an HTML form for native HTTP posting. Resolve the manager's configured container using jivs-dom; if it is a form, use it, otherwise use `closest('form')` on the container. Throw if no form is found. The original container remains the root for element collection. This supersedes the earlier requirement below that the container itself must be a form.

For transport, `ServerPageInitializerBase` prepares an empty `_jivsCapturedState` hidden input in that form, and native-post submission fills it with the latest state immediately before posting. The server returns the posted state unchanged and supplies it to `RestoredPageInitializerBase`, along with any server issues. Server issues do not use a `_jivsServerIssues` hidden input. See the [server-page workflow vision](./Workflows_vision.md#w02--page-initialization-server-generated-initial-page).

The current [restored-page workflow](./Workflows_vision.md#w03--page-initialization-server-generated-restored-page) applies serialized server issues through the `addExternalIssuesFound()` converter overload. The application subclass must implement `createExternalIssueConverter()` for its server's error format, even when a particular returned page has no issues. If issues are supplied, they are externally determined; if not, there is nothing to apply. Conversion failures throw, and empty issues alone do not indicate save success.

A separate [future variation](./Workflows_vision.md#w09--server-generated-restored-page-jivs-server) covers a Node.js server using Jivs that returns a Jivs Validation Payload in a server-generated page. It would use `fromValidationPayload()` instead of an external issue converter. Its initializer design, including its relationship to the current converter hook, is deferred; the Jivs API-response workflow is separate.

Still to discuss:

- What shared startup assistance Jivs supplies.
- What server-side integration Jivs offers for Node.js and other server technologies.
- How application-specific rules and the element collector are supplied to startup code (Q06).

The application generally supplies its own `ValueHostRulesBase` subclass. Startup must be able to construct or otherwise obtain the configured rules. It also needs an element collector: `SimpleDomElementCollector` is a common provided implementation, while an application may supply its own. The user-defined rules and any custom collector must be available to the client-side startup code; generating generic boilerplate alone does not identify or import them.
Expecting the ValueHostsManager to include its behaviors property into instanceState. They should be preserved in the round trip. Currently, behaviors is not retained in instanceState. The idea is that behaviors holds changable settings of ValueHostsManager, and a round trip should retain them.

### Proposed `startServerPage()` responsibilities

The server-generated page calls Jivs-supplied client startup code for both initial load and a returned page. The application supplies its rules and any custom collector. The current restored-page subclass also supplies its server-error converter. The function, its parameter names, and the converter API below are earlier planning illustrations, not implemented APIs.

The proposed `startServerPage()` is a convenience wrapper around a worker class. Applications needing customization could instantiate their own worker instead of using the wrapper. The worker's relationship to submission orchestration and its extension points remain to be designed.

| Parameter | Intended role |
| --- | --- |
| `containerIdentifier` | Earlier illustrative startup parameter; the newer initializer uses the manager's configured container. The resolved container must be a form or have a form ancestor for the native post. |
| `services` | Required application-supplied Jivs services instance, already configured for jivs-dom (Q56). |
| `createRules` | Required application-supplied factory that receives configured Jivs services and creates the form's rules. It makes the application's rules class and any dependencies available to client startup. |
| `collector` | Illustrative optional application-selected `IElementCollector`. `SimpleDomElementCollector` is a possible default; custom collectors remain supported. The parameter's exact form is open. |
| `capturedState` | Optional opaque string supplied by the page: empty or omitted for initial load; non-empty to restore a returned page. It is not a request to parse or modify the opaque state in application code. |
| `serverIssues` | Optional serialized server issues supplied by the page. The current restored initializer passes this string to its application-supplied converter (Q07). A future Jivs-payload variation is separate. |
| `issueConverter` | Earlier illustrative converter parameter. The current restored initializer requires its application subclass to provide the converter through `createExternalIssueConverter()`; a Jivs-supplied converter base class and interface are planned (Q07). |

The application supplies the services instance already configured for jivs-dom before the rules, manager, and installer use it (Q56). `startServerPage()` returns the resulting manager for use throughout the form's lifecycle (Q59). The native-post binding API and the exact way to select the server-issue handler also remain design work. The native-post wiring direction is described in Q36; API submission does not require an HTML form (Q01).

The newer initializer sequence is:

1. Use application-supplied Jivs services to create the rules, configuration, and `ValueHostsManager`. For a restored page, restore captured state and behaviors when available and establish the effective culture before reading editors (Q09 and Q57). Empty or malformed captured state must be reported.
2. Resolve the manager's configured container and its form, then install jivs-dom with the selected collector.
3. Initialize editor values with `ServerPageValuesReader`. For a restored page it reconciles server-rendered changes while preserving unchanged values and their validation state.
4. Create `_jivsCapturedState` as an immediate child of the form when absent, or reuse the existing input; initialize it empty for the next post. After the manager and presentation are ready, the restored initializer passes any serialized server issues and its converter to the manager overload as externally determined.

The existing [Page Save guide](../docs/Learning_Jivs/Server_Pages/Server_pages_workflow_page_save.md) describes server-rendered hidden inputs. The direction above instead has the initializer prepare the captured-state input and the server supply returned values to the restored initializer. The guide will need to be updated once the design is settled.

### Server-page transport inputs

- `_jivsCapturedState` is a named hidden input inside the form. Page initialization creates it as an immediate form child when absent or reuses the existing input, and initializes it empty. Immediately before a native post, submission code assigns `vhm.captureState()`. The server returns that exact opaque string to the restored initializer when restoration is needed.
- Server issues are supplied to the restored initializer, not stored in a `_jivsServerIssues` hidden input. The current workflow passes serialized errors through the application-specific converter. A future Jivs-server variation would instead accept a Jivs Validation Payload.

The server must independently validate the posted form data; captured state is for client restoration, not a substitute for server validation. Creating the input alone does not populate captured state at post time. The native-post submission workflow does that immediately before posting; its planned jivs-dom event binding is described in Q36.

Initial pages use `ServerPageInitializerBase`; restored pages use `RestoredPageInitializerBase` with a non-empty captured-state string. Empty or malformed captured state throws instead of silently selecting initial setup.

When the server determines there are no validation errors, it chooses the resulting page and whether it is an initial or restored page. Empty server issues do not by themselves imply save success.

The `_jivsCapturedState` input name belongs to this workflow. Do not add defensive duplicate-name or input-type checks; the application is responsible for using the reserved name appropriately.

### Server-generated startup examples

These are earlier illustrative calls to `startServerPage()`, not existing exports or the newer separate initializer API. The application bundle at `/scripts/person-form.js` must export `startServerPage`, its configured `personServices`, `PersonFormRules`, and `PersonServerIssueConverter`; module and bundle configuration is application-owned. These examples use a non-Jivs server, so the converter represents application-specific error handling (Q07).

On initial load the server supplies empty strings. After validation failure it supplies the posted captured-state string unchanged and its server issues as a **serialized string**. The server must encode each complete string as a JavaScript literal safe inside an HTML `<script>` element. Do not insert raw values, use HTML attribute encoding as JavaScript escaping, or apply HTML escaping to the resulting JavaScript literal.

#### ASP.NET MVC / Razor

```cshtml
@using System.Text.Json

<form id="personForm" method="post">
    <!-- Application editors and presentation elements -->
</form>

<script type="module">
    import { startServerPage, personServices, PersonFormRules, PersonServerIssueConverter }
        from "/scripts/person-form.js";

    startServerPage({
        containerIdentifier: "#personForm",
        services: personServices,
        createRules: services => new PersonFormRules(services),
        issueConverter: new PersonServerIssueConverter(),
        capturedState: @Html.Raw(JsonSerializer.Serialize(Model.CapturedState ?? "")),
        serverIssues: @Html.Raw(JsonSerializer.Serialize(Model.ServerIssues ?? ""))
    });
</script>
```

`Model.CapturedState` and `Model.ServerIssues` are server-side strings; the application supplies empty strings for initial load. `JsonSerializer.Serialize` produces the complete quoted JavaScript literal. This example relies on its default encoder, which escapes HTML-sensitive characters; do not use relaxed escaping or apply `Html.Raw` to an unserialized value.

#### PHP

```php
<form id="personForm" method="post">
    <!-- Application editors and presentation elements -->
</form>

<script type="module">
    import { startServerPage, personServices, PersonFormRules, PersonServerIssueConverter }
        from "/scripts/person-form.js";

    startServerPage({
        containerIdentifier: "#personForm",
        services: personServices,
        createRules: services => new PersonFormRules(services),
        issueConverter: new PersonServerIssueConverter(),
        capturedState: <?= json_encode($capturedState ?? '',
            JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_THROW_ON_ERROR) ?>,
        serverIssues: <?= json_encode($serverIssues ?? '',
            JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_THROW_ON_ERROR) ?>
    });
</script>
```

`$capturedState` and `$serverIssues` are strings supplied by the application; they are empty on initial load. The `JSON_HEX_*` flags protect HTML-sensitive characters in the inline script, and encoding errors throw rather than generating a success-shaped value. If server errors originate as an object, the application first serializes them into the error-format string; encoding that string for the JavaScript literal is a separate step.

A server may also deliver a shared client script by another mechanism, but it must safely supply the per-response values. Non-Node.js servers do not require a Jivs server package. The future Jivs-server page variation is separate from these examples. Security and message presentation remain part of T05.

### Shared conversion of external validation errors

For a non-Jivs API server and the current restored-page workflow, A02 and A03 both need to convert application-specific server errors to `IssueFound[]`. A02 may receive already-decoded errors in an API response; A03 supplies serialized errors to the restored initializer. Application business validation can also produce errors requiring conversion. The application's error format determines how decoding and mapping work.

The `IExternalIssuesConverter` interface exposes one operation, `convert`, which accepts a string, array, or object along with an `IValueHostsManager` and returns `IssueFound[]`. The manager supplies the active culture and Jivs services. A02 and business validation can pass decoded data; the restored-page initializer supplies the serialized string. Input messages must be plain text, not already HTML-encoded. Converters, including custom implementations, are responsible for encoding output messages for client HTML presentation and leaving them plain text for server use (Q66). The application-specific converter can be tested independently of the DOM, using a manager.

The `ValueHostsManager.addExternalIssuesFound()` converter overload accepts serialized errors, an array, or an object together with an `IExternalIssuesConverter` and the locality and options arguments, alongside the `IssueFound[]` overload. The manager invokes the converter before applying the resulting issues; see [Q06 in Workflows Vision](./Workflows_vision.md#q06--external-issue-conversion-at-the-manager-boundary).

Provide a Jivs-supplied converter for arrays that already contain `IssueFound` objects, so business validation can use the same conversion contract without requiring an application-written converter (Q60). Exact handling of existing issue properties remains for design.

A Jivs-supplied generic base class orchestrates conversion and lets the application subclass it for its error format:

1. If the input is a string, deserialize it. The default uses JSON and can be overridden. Prepare the decoded or directly supplied input as an array of the original errors. `TError` represents those errors; an application can use a union, `object`, or `any` for heterogeneous data.
2. Invoke an abstract application method for each original error to produce an `IssueFound`.
3. Post-process each issue with mapping, localization, and appropriate message encoding, retaining access to its original error for overridable resolution methods. Resolve the Jivs error code first, so message and severity resolution can use it. Encode both message fields for client HTML presentation after resolving their plain-text content; do not encode for server use (Q66).

The planned mappings and resolution behavior are:

- **Error code:** A default mapping converts a source code to a Jivs code. An overridable resolver can instead consider other source details, such as a message or the containing object.
- **Error message:** Support regular-expression-to-result mapping, with an overridable resolver receiving the resolved Jivs code and original error. Localize the resolved message using `ErrorMessagesService` and the manager's active culture; the mapped message is the fallback when no localized message is found.
- **Summary message:** Do not provide a separate mapping. Post-processing assigns the resolved error message as the summary message.
- **Severity:** Map the resolved Jivs code to Severe or Warning as desired. Leave severity undefined when there is no mapping; an ordinary external issue then defaults to Error. An explicit mapping may lower severity, including to Warning.
- **ValueHost name:** Match source names case-insensitively and map them to the exact destination names.

The exact mapping APIs, missing-mapping behavior, data-type lookup, and message-token processing remain for detailed design. An error code is not necessarily a registered condition type, so looking up or constructing a condition to infer severity is not assumed.

Conversion is all-or-nothing: a valid empty collection returns `[]`; malformed input, an unrecognized structure, or failed conversion throws rather than returning an empty or partial result. The converter overload completes conversion before changing existing issues, so a conversion failure does not itself trigger their replacement. This is separate from the planned clearing at the start of non-preliminary manager validation (Q20). Document application-owned handling of startup conversion errors (Q07); unexpected pre-submission failures use the shared Jivs failure issue (Q53).

Server issues use `determinedLocally: false`; client business issues use `determinedLocally: true`. An explicit `doNotSave` and validator alignment can affect the resulting behavior. Existing validator alignment is approved: when an issue aligns with a validator, validator handling may replace its messages and use its severity unless the issue explicitly supplies one. A Jivs Validation Payload instead follows the existing `fromValidationPayload()` path and does not require the external converter; its restored-page variation is deferred. Message encoding is addressed in Q04 and Q24.

## Discussion: requiring a Model

Peter's direction is for the submission orchestration to provide a Model to business validation, using `ModelWriter` to populate it after Jivs validation. A Model encourages separation between application business logic and Jivs and can make it possible to share that business logic between the client and a Node.js server. The orchestration needs a way for the application to create the initial Model container and may also need to allow a custom writer.

The strongest case is Model-based business validation: the same application validation function can operate on a Model without requiring a `ValueHostsManager`. Sharing still depends on compatible Model types, rules, dependencies, and runtime behavior; constructing a Model alone does not guarantee that the same code can run in both environments.

For a native form post, the browser sends form controls rather than the Model created by `ModelWriter`. Without a configured client business-validation hook, skip Model creation (Q32). When business validation checks a Model, the application is responsible for ensuring that any differences between that Model and the posted controls are acceptable; Jivs does not reconcile them (Q33). The server independently validates the received data.

`ModelWriter` can populate a plain object or a mutable class instance. It iterates FieldValueHosts, not Model properties; additional Model properties without corresponding FieldValueHosts are not examined. A FieldValueHost's `propertyName` supports nested paths, but their parent objects and array elements must already exist. For a FieldValueHost being written, a missing destination property on a class instance is logged as an error; a missing parent is logged as a warning. The current `write()` returns no result, so orchestration cannot directly identify these unsuccessful writes.

The missing-destination cases logged by `setValueIntoExternalData()` indicate bugs that developers should fix before production. Submission will rely on existing logging and continue if such a case occurs at runtime (Q29). Other writer behaviors, including intentional skips and unregistered adapter rules, remain for design.

When a Model is needed, orchestration supports an application-supplied factory and defaults to a new plain object (Q34). It also supports a custom writer and defaults to `ModelWriter` (Q35). The extension point's exact API and the relationship to the server-page worker remain for design.

## Discussion: changes during pre-submission

The proposed direction for Q13 is to repeat pre-submission validation when relevant values change while it is running, rather than continue with an obsolete Model or business-validation result:

1. At the start of an attempt, capture the identities and `changeCounter` values of the existing ValueHosts. Compare those captured hosts on later checks; changes, removals, or replacements of captured hosts need detection, but newly added hosts do not trigger a retry (Q63).
2. Await `ValueHostsManager.validate()`, then check the snapshot before using the result or creating the Model. The manager already protects its own validation run against relevant changes.
3. If the inputs are current and Jivs permits saving, prepare the Model and run async business validation. Recheck after Model preparation and after the business check, before converting or applying its results.
4. If inputs changed, discard the stale result and repeat from Jivs validation. If inputs remain current, handle any blocking issues or continue toward submission. Recheck as needed before the handoff, including when application callbacks can change values.

The snapshot is temporary submission bookkeeping, not captured instance state. Keeping it local to the submission worker is a suggestion; whether the manager should offer shared tracking assistance remains a design question.

Automatic retry can run business validation more than once. Limit retries using a globally configurable setting with a default of five retries after the initial attempt; when the limit is reached, stop and notify the user (Q14). The settings API and notification details remain for design. `validate()` currently returns a blocking state for both obsolete runs and unexpected failures. Extend its result to report those outcomes distinctly, including when both occur, so submission does not retry an unexpected failure as if it were only stale work (Q15).

Rather than introduce a special message for retry exhaustion, use a shared, configurable failure error code and fallback message for failures outside validation evaluation. Follow the existing `asyncValidation.failedToResolveErrorCode` and `failedToResolveErrorMessage` pattern: applications can override the fallback and localize through `ErrorMessagesService`. Keep technical failure details available for diagnostics rather than presenting them to the user. The settings location, the scope of failures sharing the message, and the mechanism for reporting the outcome remain for design. This does not change the decision that startup conversion errors throw and applications can catch them.

Tracking ValueHosts only detects changes that reach Jivs. A native form post sends the actual controls, which may contain edits not yet reflected in `setTextValue()`. The application is responsible for ensuring editor changes reach Jivs before submission, including shortcut or programmatic submission and uncommitted edits made during async validation (Q19). For a client API request already sent, the user may continue editing; those edits belong to the next edit-and-submit cycle and must not be overwritten by the orchestration (Q16). Do not add special handling for potentially stale server issues after such edits (Q17). Native form-post handoff has different page-lifecycle considerations.

## Design questions

### Q01 — Form submission trigger

Should the client abstraction only expose the submission operation, as the starter helper does, or should it also provide DOM submit-event wiring?

**Peter's original decision:** Event-handler wiring is outside the submission abstraction. If provided, it comes through other code.

**Refinement:** For the native form-post workflow, jivs-dom can supply DOM event wiring through a `submit` role FormPresentation and a shared form binding (Q36). This does not require an HTML form for API submissions, and does not mandate that applications use Jivs event wiring for their own workflows.

### Q02 — Asynchronous business validation

The documented and starter-helper business-validation hooks are synchronous. Should the design support business checks that need to await other application services?

Peter's decision: make `validateModelBeforeSave()` async. `saveModel()` is already asynchronous.

### Q03 — Validation returned with a non-success HTTP status

The helper checks HTTP failure before checking server validation. For an existing API that uses a non-success status for validation, its HTTP-failure handler must recognize that case and allow the server-validation step to run, or the planned order must change. Which behavior should the design establish?

When looking at the code in Jivs-dom_helpers.ts, it offers three interceptors that take the response and return true if they handle it. handleHttpFailure() should be able to address how the user wants to proceed. However, if you see a flaw, let me know.

Review: `handleHttpFailure()` can let a validation response continue to `handleServerIssues()`. If the HTTP library throws for a non-success status, however, `saveModel()` must distinguish and return the validation response; otherwise the helper sends the exception to `handleConnectionFailure()`.

**Updated direction:** The response workflow checks returned responses using application-supplied knowledge, then applies validation records or a general failure issue. If an HTTP client throws an error carrying a response, the application extracts the response and passes it to `applyResponse()`. `applyError()` synchronously records operational errors and applies local failure handling; it does not extract or process responses and must not throw.

### Q04 — Jivs payload encoding

The helper restores a Jivs payload without an encoder, while the server-side guide describes passing an encoder when validation messages will be displayed as HTML. How should the client submission API make that option available?

I am unclear on where and what encoding is happening on the server's payload. Also not sure if you are talking about jivs own payload or errors in the API's own shape.

Review: This question concerns the Jivs Validation Payload. The server's `toValidationPayload()` serializes issues as JSON. The optional encoder on the client's `fromValidationPayload()` applies to each imported `errorMessage`, not to the whole payload or to `summaryMessage`. This is separate from encoding the payload for transport, such as embedding it in an HTML attribute. A non-Jivs API's errors instead pass through the application's conversion path. The design still needs to establish safe handling for all messages displayed as HTML.

Decision: External issue messages are plain text; the existing documentation does not explicitly promise HTML support for messages supplied by external sources. Both `errorMessage` and `summaryMessage` need safe handling when displayed in HTML. Existing Jivs-generated messages are different: they may already contain Jivs-prepared HTML around tokens, so their handling must not assume every message in a Jivs payload is plain text. Validator alignment may replace an external message with a locally generated validator message.

Agreed engine fix: when an encoder is supplied to `fromValidationPayload()`, apply it to both `errorMessage` and any supplied `summaryMessage`. Preserve the existing optional-encoder behavior and the summary's fallback to `errorMessage` when absent. Add focused tests and update the API comments and server-side guidance.

Decision: When the new submission wrapper calls `fromValidationPayload()`, it uses the `JivsGlobalSettings` usage setting to decide whether to supply the built-in HTML encoder (Q27). This does not change the existing method's optional encoder for other callers.

The current HTML formatter preserves either message verbatim. Handling external errors passed through the separate converter is addressed in Q24; server-side message formatting is addressed in Q25. Safe serialization into server-generated JavaScript remains a separate transport concern.

### Q05 — Success criteria

The base helper proceeds to success if neither failure hook stops processing and no server validation is found. The response contract or subclass behavior therefore needs to define how unexpected or ambiguous responses are rejected. Where should that responsibility live?

**Updated direction:** The response workflow uses the application's contract to distinguish success from unexpected or ambiguous responses; the application owns the success action. The absence of Jivs validation issues does not by itself establish success.

### Q06 — Supplying application-specific startup dependencies

How will generated or shared startup code obtain the application's rules and element collector, while keeping the developer's required setup approachable for both Node.js and non-Node.js servers?

The earlier direction had the server-generated page call `startServerPage()` directly, using an application bundle that makes the rules and any custom collector available. The newer initializer direction takes configured services and obtains rules and any custom collector through subclass methods; `SimpleDomElementCollector` is a possible default. The precise module and collector contracts remain open.

### Q07 — Shared server-error conversion

What responsibilities and extension points should the shared converter base class provide for application-specific server errors, including the boundary between decoding and conversion?

**Peter's decision:** Use the single-operation `IExternalIssuesConverter` interface and a testable, user-subclassed generic base class, reusable for server and client business errors. It accepts a string, array, or object and the manager; deserializes strings with overridable JSON-default behavior; converts prepared source errors; and post-processes them with mapping and localization. Conversion failures throw, with application-owned error presentation documented. The mapping, localization, and alignment direction is described in **Shared conversion of external validation errors**; API details remain for formal design.

**Updated integration:** The current restored-page subclass must provide its converter, whether or not a particular response contains issues. When present, serialized server issues go to the manager converter overload as externally determined. A separate future Jivs-server page variation would use `fromValidationPayload()` instead.

### Q08 — Selecting server-page startup mode

The earlier direction used empty `capturedState` for initial load and non-empty `capturedState` for restoration. How should startup handle missing, inconsistent, or invalid inputs, including existing hidden inputs and a return where the server accidentally omitted both values?

**Earlier decision:** Use captured state to select the mode and trust the server contract; document that an accidental omission of both returned values cannot be detected. Reuse existing hidden inputs and overwrite their values from startup parameters, or create them when absent. Do not add defensive duplicate-name or input-type checks. When there are no server validation errors, the server chooses the resulting page and may provide captured state for restoration or omit it for initial setup.

**Updated direction:** Initial and restored pages use separate initializer classes; the restored initializer throws on empty or malformed captured state. The initializer prepares an empty `_jivsCapturedState` input for the next post, reusing it when present; server issues are passed to the restored initializer instead of a hidden input. The application remains responsible for correct use of the reserved input name.

### Q09 — Retaining active culture

How should a server-generated page retain or establish the appropriate `behaviors.activeCultureId` across a post and returned-page restoration? Consider the current captured-state limitation and precedence if the application supplies a different culture.

**Peter's decision, updated:** Moving ValueHostsManager.behaviors into instance state to ensure it is retained in the round trip. That includes all properties of behaviors.

### Q10 — Business warnings during submission

Should the presence of a business-validation warning stop submission?

**Peter's decision:** Add business issues to Jivs and continue when the resulting validation state's `doNotSave` is false, even when it contains warnings.

### Q11 — Converting business-validation errors

Should the business-validation hook return `IssueFound[]` and invoke `IExternalIssuesConverter` itself when needed, or should it return application errors for orchestration to convert? The converter can be reused for both business and server errors; its name is not limited to server use.

**Peter's decision:** The business-validation hook returns application errors, and orchestration invokes `IExternalIssuesConverter` to convert them. Applications can use different converter instances for business and server error formats. Provide a converter for arrays already containing `IssueFound` objects (Q60).

### Q12 — Overlapping submission attempts

Should a second submit start another workflow while the first is still running?

**Peter's decision:** Allow only one submission workflow at a time. This covers the full operation, not just `ValueHostsManager.validate()`: the manager already handles concurrency for its own validation runs, but business validation and server communication also need protection from overlapping attempts. The caller releases the guard with `finish()` in a `finally` block that covers preparation and the rest of the attempt, including early exits, so a later attempt can proceed. A Submitter instance can be retained for the form's lifecycle to manage multiple attempts; for a native post, `finish()` runs after `requestSubmit()` returns or throws (Q41). A second caller receives an explicit already-in-progress indication on its `Submission` (Q51). The jivs-dom native-post wiring direction is described in Q36.

### Q13 — Edits during pre-submission

How should submission handle changes after validation begins but before the Model and business-validation results are used?

**Direction for design:** Track ValueHost identities and value change counters, discard obsolete results, and retry pre-submission with current values. See **Discussion: changes during pre-submission** for checkpoints. Q15 addresses distinguishing obsolete validation from unexpected failures; Q19 addresses editor values not yet reflected in Jivs.

### Q14 — Repeated changes during validation

How should automatic retries behave if values keep changing during pre-submission?

**Peter's decision:** Limit retries and notify the user when the limit is reached. Provide a global setting with a default of five retries after the initial attempt; the application can choose a different limit. Use a shared configurable and localizable failure message rather than a message specific to retry exhaustion.

### Q15 — Identifying validation run outcomes

How can submission distinguish an obsolete manager validation run from an unexpected failure when both currently return a blocking `ValidationState`?

**Peter's decision:** Extend the `validate()` result to report whether the run became obsolete and whether it failed, including when both occurred. Submission can then retry stale work without treating an unexpected failure as an ordinary retry. The result shape, compatibility, and handling details remain for design; ordinary validation issues remain distinct from an unexpected run failure.

### Q16 — Edits while an API request is in flight

Should editing be prevented after an API request has been sent?

**Peter's decision:** Allow editing. The request belongs to the submitted Model; subsequent edits are part of the next edit-and-submit cycle. The orchestration must not overwrite those newer edits.

### Q17 — Server issues after newer edits

Should the workflow specially handle server validation issues returned after the user edits the form?

**Peter's decision:** Do nothing special for this case. Do not add response-staleness tracking or suppression; use normal response handling.

### Q18 — Validation already in progress

Should submission check for an already-running async validator before calling `ValueHostsManager.validate()`?

**Peter's decision:** No separate pre-check. Call and await `validate()` and rely on the engine's existing rules for reusing, restarting, or skipping participating async validation.

### Q19 — Editor values not yet reflected in Jivs

Should submission synchronize editors whose current values have not yet reached their ValueHosts?

**Peter's decision:** The application is responsible for ensuring editor changes reach Jivs. This includes shortcuts or programmatic submission that do not trigger the usual change event, and uncommitted edits made while async validation runs. Do not add automatic editor synchronization to submission for this case; document the responsibility.

### Q20 — External issues at the validation boundary

How should a new manager validation run handle external issues left from an earlier attempt, including business issues that could otherwise block a new business check?

**Peter's updated direction:** Make `ValueHostsManager.validate()` clear external issues by default, except when the existing `ValidateOptions.preliminary` is `true`. Do not add a separate retain option; this updates the earlier Q20 direction. Cover preliminary retention, non-preliminary clearing, and a restored external issue on an unchanged field in tests. Group scope is addressed in Q21; manager validation itself does not run application business rules.

### Q21 — Grouped validation and external issues

When manager validation targets a group, should it clear external issues outside that group?

**Peter's decision:** Update `ValueHostsManager.clearExternalIssuesFound(options)` to honor `options.group` and clear only external issues on matching ValueHosts. An unspecified, empty, or `'*'` group matches all groups, including an ungrouped ValueHost matching a named requested group. Thus ungrouped model-level issues also match any group; when manager validation clears issues for all groups, it clears external issues across all hosts. Preliminary validation does not automatically clear them (Q20).

This clearing rule differs from the current `ValueHost.groupCheck()`, which substitutes `'.'` for an unspecified host group and therefore does not match a named group. `IssueFound` currently has no group property; the clearing decision uses the ValueHost's group. How to implement the match and whether any other group behavior should change remain for design.

### Q22 — Group-aware replacement of external issues

Should `ValueHostsManager.addExternalIssuesFound()` clear issues outside `options.group` before adding the new issues?

**Peter's decision:** Use the same group-aware clearing rule as Q21 when replacing external issues, including the match-all rule for ungrouped ValueHosts. The current implementation clears external issues across all hosts regardless of `options.group`. Group affects clearing only, not the addition of supplied issues (Q23).

### Q23 — Adding issues outside the requested group

Should `addExternalIssuesFound()` filter supplied issues based on `options.group`?

**Peter's decision:** No. Group is used only for clearing previous external issues; adding supplied issues is unrelated to that group.

### Q24 — Encoding converted external messages

Where should HTML encoding of converted external messages occur for browser submission and server-page startup?

**Peter's decision, refined by Q66:** Converters HTML-encode both `errorMessage` and any supplied `summaryMessage` for client HTML presentation. Browser helpers do not encode the converted output again. Server-side conversion leaves the messages as plain text. This is separate from the Jivs Validation Payload path in Q04.

### Q25 — Server-side message formatting

How should a Jivs server avoid producing HTML-encoded messages that browser-side processing will encode again?

**Peter's direction:** Add a usage setting to `JivsGlobalSettings`, corresponding to the `usage` parameter of the starter `createJivsServices()` function, and assign it there. Make `AsyncValidator` respect that setting: server use should not HTML-encode its message before the payload is transferred. Retain appropriate HTML safety for client use. The setting's precise API, defaults, and `'all'` behavior remain for design; coordinate them with the message-token resolver configuration.

Server-side setup must use the server configuration so synchronous validators also use the plain-text token resolver. The current server-side guide calls `createJivsServices('en-US')`, which defaults to client usage, and needs to be updated. Cover server and client async message handling and payload round trips in tests, including messages containing HTML-sensitive characters.

### Q26 — Failure while restoring a Jivs payload

Should `fromValidationPayload()` clear existing external issues before parsing and preparing the incoming payload?

**Current design scope:** This behavior is not included. The only planned change to `fromValidationPayload()` is Q04's optional encoding of both message fields.

### Q27 — Jivs payload on server-page startup

Should server-page startup supply an HTML encoder when restoring a Jivs payload?

**Peter's decision:** Yes. The future Jivs-payload server-page variation and the API submission wrapper use the `JivsGlobalSettings` usage setting (Q25) to decide whether to supply the built-in HTML encoder to `fromValidationPayload()`. The exact setting API and behavior for each usage remain for design.

### Q28 — Restoring a payload with no issues

How should `fromValidationPayload()` handle a valid empty issue set?

**Current design scope:** No change to empty-payload handling is included. The only planned change to `fromValidationPayload()` is Q04's optional encoding of both message fields.

### Q29 — Detecting failed Model writes

Should submission detect failed writes and stop before business validation or sending, or rely on existing logging for these development-time bugs? See **Discussion: requiring a Model**. Extra Model properties without FieldValueHosts are not examined and are not failed writes.

**Peter's decision:** For the missing-destination cases logged by `setValueIntoExternalData()`, retain the existing logging and continue submission. These are bugs developers should fix before production, not validation issues for the end user.

### Q30 — Misleading writer success log

Should the writer log a successful assignment after `setValueIntoExternalData()` could not find the destination?

**Peter's decision:** Fix the misleading log: report assignment success only when the assignment happened. Add focused tests for failed destination lookup and successful assignment. This does not change Q29's decision to continue submission.

### Q31 — Writer result after a failed assignment

Should `setValueWithRule()` and `writeField()` return false when a destination assignment fails?

**Peter's decision:** Yes. A failed destination assignment currently results in true despite the documented meaning of a successful write. Correct the result and test it along with Q30. Bulk `write()` does not use this result, so submission continues as decided in Q29.

### Q32 — Model for a native form post

Should a native form post create a Model when client-side business validation is not configured?

**Peter's decision:** No. Skip Model creation in that case; native form submission sends the form controls. A Model is still prepared when needed for client business validation. API submission can create a Model when its request needs one.

### Q33 — Model versus posted controls

When client business validation uses a Model, who handles differences between that Model and the controls sent by a native form post?

**Peter's decision:** The application is responsible for ensuring those differences are acceptable. Jivs does not attempt to reconcile the Model and posted data; the server independently validates what it receives.

### Q34 — Creating the Model

How should submission create a Model for `ModelWriter`?

**Peter's decision:** Allow the application to supply a Model factory; when none is supplied, create a plain object. Create a fresh Model for each pre-submission attempt. `ModelWriter` can add missing properties to a plain object, but does not create missing nested parent objects or array elements; applications needing those structures can supply an initialized Model through the factory. The exact factory API remains for design.

### Q35 — Customizing the Model writer

Should submission allow the application to customize the writer that populates the Model?

**Peter's decision:** Yes. Support supplying or creating a custom writer, with `ModelWriter` as the default. The precise extension API remains for formal design.

### Q36 — Native form-post handoff

How can jivs-dom connect a native form submission to the submission workflow and initiate the post after pre-submission succeeds?

**Newer direction:** W06 focuses on preparing and validating a Submission before the application initiates its own native form post when `doNotSave` is false. The Submitter does not own the post, server response, or returned-page restoration. The event-binding and automatic-resumption sketches below are earlier exploration, not the current W06 contract. Captured-state preparation when needed and any optional DOM integration remain for design; the application owns its post trigger.

**Peter's direction:** Scope this DOM integration to jivs-dom. Use a FormPresentation on the `submit` role as the likely integration point, so Jivs can set up the submission wiring and resume the native post. This refines Q01 for the native form-post workflow. API calls do not require an HTML form; an API request using form data is not necessarily a native form post.

The following examples illustrate the direction, not implemented exports or final API names. The application marks the submit control and starts the server-page workflow:

```html
<form id="person-form" method="post" novalidate>
    <!-- editors -->
    <button type="submit" data-jivs-role="submit">Save</button>
</form>
```

```ts
const vhm = startServerPage({
    containerIdentifier: '#person-form',
    services: personServices,
    createRules: services => new PersonFormRules(services),
    // Native-post submission configuration
});
vhm.setSubmitter(new PersonSubmitter());
```

Jivs-dom could register a native-submit presentation with the existing form-presentation factory. How it is configured or selected for this workflow remains for design:

```ts
factory.register('NativeSubmit', element =>
    new NativeSubmitPresentation(element, options));

factory.setDefaultPresentationName(ElementRole.submit, 'NativeSubmit');
```

The presentation can retain the existing submit-button state behavior and obtain a shared binding for its form. `getFormForSubmitElement` and `nativePostBindings` below represent proposed facilities:

```ts
class NativeSubmitPresentation extends SubmitButtonPresentation {
    override init(vhm: IValueHostsManager): void {
        super.init(vhm);

        const form = getFormForSubmitElement(this.element);
        const binding = nativePostBindings.getOrCreate(form, vhm);
        binding.registerSubmitElement(this.element);
    }
}
```

The binding installs one submit-event listener per form. After validation and captured-state preparation, it resumes the native post without starting the submission workflow again:

```ts
// Inside the shared native-post binding
private onSubmit(event: SubmitEvent): void {
    if (this.resumingNativePost)
        return;

    if (event.submitter && !this.isRegisteredSubmitter(event.submitter))
        return;

    event.preventDefault();

    void this.submission.submit({
        submitter: event.submitter,
        onReady: () => {
            this.resumingNativePost = true;
            try {
                this.form.requestSubmit(event.submitter ?? undefined);
            }
            finally {
                this.resumingNativePost = false;
            }
        }
    }).catch(error => this.reportFailure(error));
}
```

The workflow must perform the agreed freshness checks and capture state before the handoff; avoid introducing an asynchronous gap between the final check and initiating the post. `requestSubmit()` fires another submit event and preserves the submitter when supplied; other listeners can still cancel that event. The Jivs submitter validates the entire manager whether or not a recognized submit button initiated the post (Q62). A submitter not registered with Jivs is application-managed (Q40). Call `finish()` from a `finally` block after `requestSubmit()` returns or throws (Q41); that `finally` must also cover the overlap check and preparation. Binding cleanup remains for design. Direct `form.submit()` bypasses submit events, so the binding cannot intercept it.

### Q37 — Model writer destination extension points

How can a `ModelWriter` subclass customize destination handling for class-based Models without replacing the global `objectFinderService` or the whole write operation?

**Peter's direction:** Extract destination lookup into an overridable protected method whose default uses `objectFinderService.find()`. A subclass can call the default lookup, prepare a known missing parent if appropriate, and retry. Also provide an overridable decision for whether a missing property may be created on the resolved object, preserving the existing default behavior. Exact names and signatures remain for design.

The finder does not distinguish an invalid path from a missing parent, so custom recovery should be limited to paths the application recognizes. Preserve failure logging and the Q30/Q31 success-log and return-value corrections. Consider compatibility with existing subclasses when changing the return contract of `setValueIntoExternalData()`.

### Q38 — Validation group for the native submitter

When a recognized submit button initiates a native post, should its validation group be used for manager validation?

**Superseded decision:** The earlier direction was to pass the submit button's group to `ValueHostsManager.validate()`. Q62 replaces it: the Jivs submitter validates the entire manager regardless of the button's group.

### Q39 — Native submission without a submitter

Which validation group should the native-post binding use when a form submit event has no submitter?

**Peter's decision:** Validate all groups. Q62 extends whole-manager validation to recognized submit buttons as well. This does not decide the behavior when a submitter exists but is not managed by Jivs.

### Q40 — Submitter not managed by Jivs

What happens when a form submit event has a submitter that is not registered with jivs-dom as a `submit` role?

**Peter's decision:** A participating button can be registered as a `submit` role; the application may need to make its `ElementCollector` aware of unusual cases. Otherwise, the submitter workflow is application-managed, and the application can call the submitter object itself. Do not automatically treat an unregistered submitter as a Jivs-managed submit button. This is separate from the no-submitter case (Q39).

### Q41 — Submitter instance and native-post guard

How should a submitter instance manage attempts across the form lifecycle, especially after handing a native post to the browser?

**Newer direction:** The shared Submitter coordinates per-attempt Submission objects. For a native post, the caller retains its attempt's guard through its own `requestSubmit()` call and calls `finish()` in a `finally` block that also covers overlap and preparation early exits; see W06. The earlier reference to a native-post binding does not prescribe automatic posting.

**Peter's direction:** Recommend retaining a submitter instance for the lifecycle of the form, so it can manage multiple attempts rather than creating a new instance for each one. The native-post binding and participating submit controls should use that shared instance.

**Peter's decision:** Hold the guard through the native `requestSubmit()` call, then call `finish()` from the attempt's `finally` block, including when the page remains open because the submitter workflow was cancelled or preparation stopped early. The browser does not return the server response to the Submitter object, so Jivs cannot reliably keep the guard until native-post completion. Another post can begin while navigation is pending; preventing duplicate server operations remains the server's responsibility. API submissions are different: the Submitter object can await the request outcome.

### Q42 — Accessing the manager and shared submitter instance

How should application and jivs-dom code discover and share the submitter instance?

**Current decision (Q85):** Configure the shared Submitter with `vhm.setSubmitter(submitter)` and use `vhm.startSubmission()` for a fresh `ISubmission`. The manager stores the Submitter non-publicly; applications do not retrieve or call it directly. The single-Submitter attachment and ownership safeguards in Q43–Q44 remain applicable.

**Peter's direction:** The `ValueHostsManager` must be exposed throughout the form's lifecycle. Do not assume that `startServerPage()` owns or returns the submitter object: it is specific to server-generated pages, whereas API submissions do not have an equivalent startup function.

**Peter's decision, updated by Q85:** `SubmitterBase` does not receive the `ValueHostsManager` in its constructor. The application constructs its subclass, then attaches it to the manager:

```ts
const submitter = new PersonSubmitter();
vhm.setSubmitter(submitter);
```

This replaces the earlier constructor-attachment and public-property proposals. `setSubmitter()` is the attachment API; callers use `startSubmission()` rather than retrieving the Submitter. Exact initialization and how this fits server-page startup remain for design. The approach must also work for API submission without requiring a form.

A broader form-lifecycle orchestration object remains exploratory, not a decision to merge submission with startup or introduce a common startup API.

#### DOM container-to-manager lookup

Application code working with an element may need to find its form's `ValueHostsManager` without retaining a separate reference. Add these planned methods to `IJivsDomServices` (Q91):

```ts
attachToContainer(valueHostsManager: IValueHostsManager): void;
getValueHostsManager(element: Element): IValueHostsManager | undefined;
```

`attachToContainer()` would associate the manager with its configured DOM container, using `resolveContainerElement()` to locate it. The container need not be a `<form>`. `getValueHostsManager()` would look for the nearest associated container, starting with the supplied element and walking its ancestors; it would return `undefined` if none is found. The storage mechanism is an implementation detail of jivs-dom, not an application-owned element property or a global registry of open managers.

The association provides a way to discover the manager from the DOM; callers can obtain an attempt through `vhm.startSubmission()`. The shared Submitter is not publicly retrieved. Existing application-owned manager references and direct composition remain valid; API submission does not require an HTML form.

The following details remain for design:

- When attachment occurs, including whether page initialization or `FormInstaller` performs it and how direct composition opts in.
- How to handle competing managers attached to the same container and repeated attachment of the same manager.
- How the association is removed or updated on manager disposal, container replacement, or reinitialization, so lookup does not return a stale manager.
- Whether nearest-ancestor lookup is appropriate for nested containers and any supported DOM boundaries.

### Q43 — Preventing competing submitter instances

Should an application be able to call `submit()` on an instance other than the one attached to its `ValueHostsManager`?

**Peter's decision:** No. Before starting a workflow, the Submitter must verify that it is the instance attached to its manager. An unattached or different instance reports a configuration error instead of running. This prevents a second instance from bypassing the shared workflow guard. Attachment occurs through `vhm.setSubmitter(submitter)` (Q85); error-reporting details remain for design.

### Q44 — Attaching a second instance

Should a new submitter instance replace a different instance already attached to the manager?

**Peter's decision:** No. Reject the new instance rather than replacing the attached one. Any explicit replacement or reconfiguration API remains for later design.

### Q45 — Submission lookup timing

When should the native-post binding obtain the submitter instance attached to the manager, particularly if startup installs presentations before exposing the manager?

**Peter's direction:** This detail is not worth deciding separately. The binding can obtain or defer lookup of the attached submitter instance as needed, provided startup can establish or expose the manager and submitter before native submission is attempted.

**Updated by Q85:** Callers obtain an attempt from the manager instead of retrieving the shared Submitter. Do not require presentation initialization to construct or attach it.

### Q46 — Submission retrieval API

How should application code and jivs-dom retrieve the submitter instance attached to a `ValueHostsManager`?

**Peter's direction:** If `SubmitterBase` is a first-class member of jivs-engine, consider adding a typed retrieval function on `IValueHostsManager` or another manager-owned API. The function must support the attachment and second-instance rules in Q42-Q44 without introducing a separate registration operation.

**Superseded by Q85:** The earlier decision used a public getter/setter property. The manager now exposes `setSubmitter()` and `startSubmission()`, retaining the shared Submitter non-publicly.

### Q47 — Submission property interface and visibility

What should the public submission property on `IValueHostsManager` expose, and what interface should represent it?

**Updated by Q85:** There is no public Submitter property. `setSubmitter()` accepts the nongeneric `ISubmitter`; it may only attach a valid submitter and throws after one is already attached. Application operations go through `ISubmission`.

### Q48 — Submission terminology

Should the first-class abstraction and manager property continue to use “Submission” terminology, or move to “Submitter” terminology?

**Peter's direction:** Consider aligning the public names with `submitter` and a possible `ISubmitter` / `SubmitterBase` pair.

**Peter's decision, updated by Q85:** Name the shared abstraction `SubmitterBase` and `ISubmitter`; the manager attaches it through `setSubmitter()`. General workflow and native-post concepts remain described as “submission.”

### Q49 — Failed submitter subclass construction

How should the manager clean up or avoid attachment if construction of a derived `SubmitterBase` subclass fails before it is passed to `vhm.setSubmitter()`?

**Peter's direction:** Treat this as an application construction/setup failure rather than a specialized submission-lifecycle state. Consumption happens only after construction is complete.

**Peter's decision:** Defer automatic rollback and detach infrastructure. A subclass constructor that throws is a developer/setup error, and no attachment occurs. Attachment is not a runtime submission workflow to recover from. Normal startup constructs a valid submitter before passing it to the manager.

### Q50 — Attaching the manager to a submitter

How can `SubmitterBase` access its `ValueHostsManager` after the application calls `vhm.setSubmitter(submitter)`?

**Peter's decision, updated by Q85:** The manager's `setSubmitter()` method establishes the bidirectional link. `ISubmitter` includes an attachment method for this operation, while `SubmitterBase` stores the manager privately and exposes it through a protected getter for subclasses. This sketch illustrates attachment; see Q67 for the decided attempt-delegation direction:

```ts
export interface ISubmitter {
    attachValueHostsManager(manager: IValueHostsManager): void;
    startSubmission<TModel>(): ISubmission<TModel>;
}

export abstract class SubmitterBase implements ISubmitter {
    private _valueHostsManager: IValueHostsManager | null = null;

    protected get valueHostsManager(): IValueHostsManager {
        if (!this._valueHostsManager)
            throw new Error('Submitter is not attached to a ValueHostsManager.');
        return this._valueHostsManager;
    }

    public attachValueHostsManager(manager: IValueHostsManager): void {
        assertNotNull(manager, 'manager');

        if (this._valueHostsManager &&
            this._valueHostsManager !== manager)
            throw new Error('Submitter is already attached to another ValueHostsManager.');

        this._valueHostsManager = manager;
    }

    public abstract startSubmission<TModel>(): ISubmission<TModel>;
}

export class ValueHostsManager
    implements IValueHostsManager {

    private _submitter: ISubmitter | null = null;

    public setSubmitter(submitter: ISubmitter): void {
        if (this._submitter)
            throw new Error('This ValueHostsManager already has a submitter.');

        submitter.attachValueHostsManager(this);
        this._submitter = submitter;
    }
}
```

This does not require `SubmitterBase` to receive `IValueHostsManager` in its constructor. Subclasses can access the attached manager through the protected getter. Application submission code uses `ISubmission`; it does not retrieve the shared Submitter. The attachment method is public on `ISubmitter` for the manager to call; exact naming remains for design. The sketch does not yet implement the ownership and concurrency checks required by Q12 and Q43.

### Q51 — Notification of overlapping attempts

How should a second caller be notified when it attempts submission while the shared submitter is already running a workflow (Q12)?

**Peter's decision:** `startSubmission()` synchronously checks whether an attempt is already active. Report an overlap on the newly created `ISubmission.alreadyInProgress: boolean` alongside `doNotSave`; do not interrupt the first attempt. The property is false when no attempt overlaps, including for attempts blocked for other reasons. An overlapping attempt is returned with `alreadyInProgress` and `doNotSave` true, and does not acquire or release the active attempt's guard. Its caller still calls `finish()` in `finally` to dispose that attempt; this must not release the active owner's guard. This does not automatically show a message to the user or add a Jivs issue. The caller, including a native-post binding, can decide how to respond. A separate `SubmissionPreparationOutcome` enum is unnecessary: `doNotSave` signals whether to stop, and `error` exposes errors caught by Jivs submission code. An absent `error` does not prove that no failure occurred, because manager-handled validation failures need not provide one.

**Superseded by Q94:** Remove `alreadyInProgress` from the public API. An overlapping attempt starts with `doNotSave` true only; it receives no synthetic error or issue, and callers use the same `doNotSave` check for any blocked attempt.

### Q52 — Notifying the user when retries are exhausted

How should submission notify the user when repeated edits exhaust the pre-submission retry limit (Q14), using the shared configurable and localizable failure message?

**Peter's decision:** Add a Jivs issue for display in the Validation Summary. The issue is not associated with a particular field; the manager's existing external-issue routing can direct it to the model-level ValueHost. Exact issue construction and reporting details remain for design.

### Q53 — Unexpected pre-submission failures

Should unexpected failures during pre-submission also stop the attempt and use the shared failure message and Validation Summary notification (Q14 and Q52)?

**Peter's decision:** Yes. Stop the attempt and add the shared Jivs failure issue for the Validation Summary. Log technical details rather than showing them to the user. This does not change Q29: the writer's logged missing-destination failures continue without stopping submission.

**Logging scope to reconcile:** The newer Info-only logging direction applies when Jivs reports application-identified API failures; the application owns those technical diagnostics. Whether it also changes this earlier pre-submission failure decision remains open.

### Q54 — Reporting a validation-blocked attempt to the caller

When client or business validation blocks submission, should `submit()` return an explicit blocked outcome to its caller, in addition to presenting the validation issues through Jivs?

**Peter's decision:** `submit()` will be asynchronous. Resolve with an explicit blocked outcome for ordinary validation errors; reject for unexpected failures, using an `Error` or another object containing details. Unexpected failures are logged and their user-oriented message delivered to the UI before rejection (Q53). Retry exhaustion also rejects (Q55); the already-in-progress outcome is addressed separately in Q51. Exact result and error shapes remain for design.

**Superseded by Q51, Q68, and Q94:** The `Submission` uses `doNotSave` as its sole public stop signal; there is no overlap-specific property. Handled unexpected preparation failures resolve with a user-facing failure issue instead of rejecting.

### Q55 — Reporting exhausted retries to the caller

Should exhaustion of the pre-submission retry limit resolve with a distinct outcome or reject the `submit()` promise?

**Peter's decision:** Reject with details about retry exhaustion. The shared Jivs failure issue is shown in the Validation Summary as decided in Q52.

**Superseded by Q68:** Retry exhaustion resolves with `doNotSave` and the shared user-facing failure issue rather than rejecting.

### Q56 — Services for server-page startup

How should `startServerPage()` obtain the configured Jivs services needed by the rules, manager, and jivs-dom installer?

**Peter's decision:** Require the application to provide an already-configured services instance, including jivs-dom configuration. Startup uses that instance rather than creating default services.

### Q57 — Retaining manager behaviors

How should manager behaviors be retained across a server-page round trip, and what should startup allow the application to override?

**Peter's decision, updated:** `ValueHostsManager` retains all its behavior properties in instance state, including in captured state for restoration. 

The current manager constructor fills some behavior defaults, so restoration must distinguish captured values from defaults and preserve compatibility with older states without behaviors. The exact state shape and merge implementation remain for design.

### Q58 — Malformed captured state at startup

How should `startServerPage()` report a non-empty captured-state value that it cannot restore?

**Peter's decision:** Throw an error for the application to handle. Do not silently treat malformed captured state as an initial page. Document application-owned error handling.

### Q59 — Exposing the manager after server-page startup

How should `startServerPage()` expose the manager so application code can use it and assign its submitter?

**Peter's decision:** Return the manager directly.

### Q60 — Business validation that produces Jivs issues

Should applications whose business validation already returns `IssueFound[]` be able to supply those issues directly, without an external-issue converter?

**Peter's decision:** Keep the converter-based contract. Provide a Jivs converter for arrays of `IssueFound` objects so applications with that format do not need to write their own.

### Q61 — Enabling optional business validation

How should a submitter know whether the application has configured business validation, so a native post can skip Model creation when it is not needed (Q32)?

**Peter's direction:** Defer this until the submitter class and its usage are modeled. Preserve Q32's requirement to skip Model creation for a native post when client business validation is not configured.

### Q62 — Scope of a Jivs submission

Should the Jivs submitter always validate and save the entire `ValueHostsManager`, leaving independently saved models to separate managers rather than supporting group-scoped submission?

**Peter's decision:** Yes. The Jivs submitter validates the entire manager and checks the whole manager's validation state after business validation; it does not offer group-scoped submission. Recommend separate managers for independently saved models. This supersedes Q38, but leaves group validation available for other application workflows and does not prevent applications from implementing their own submission workflows. Update validation-group user documentation and retain that requirement in later design and implementation documents (T07). The application remains responsible for what an API request or native form post sends (Q33).

### Q63 — Model-level issue host in freshness tracking

Should pre-submission input-freshness tracking treat a `ModelValidatorsValueHost` created after the snapshot as a change requiring a retry?

**Peter's decision:** No. Compare only the ValueHosts captured at the start; newly added hosts do not trigger a retry. If `ModelValidatorsValueHost` already exists, retaining its fixed counter in the snapshot is harmless.

### Q64 — External issue origin after validator alignment

Should an externally supplied issue retain an external-origin marker if it aligns with a local validator and is converted into that validator's issue shape?

**Peter's decision:** No. An external issue whose error code matches a validator activates that validator rather than representing a one-off external error. Do not copy the external marker into the validator's `IssueFound`; preserve the existing validator-owned lifecycle.

### Q65 — External-only Validation Summary

Should jivs-dom provide an external-only Validation Summary, or should applications use the external marker to build their own presentation?

**Peter's decision:** Leave the external-only presentation to applications. Document the marker and recommend that applications keep an appropriate presentation available, including the possibility of a popup.

### Q66 — Encoding converted external messages once

Should converter post-processing or the browser helpers be responsible for HTML-encoding converted external messages?

**Peter's decision:** The converter owns HTML encoding; browser helpers do not encode its output again. The converter base class performs it during post-processing for client HTML presentation, while server-side output remains plain text. The built-in `IssueFound[]` converter and custom `IExternalIssuesConverter` implementations must follow the same contract. Document that input messages are plain text and test HTML-sensitive characters in both message fields, including that output is encoded only once.

### Q67 — Per-attempt state and delegation

How should a fresh client `Submission` delegate to the shared Submitter without relying on shared mutable “current attempt” state?

**Peter's clarified direction:** The `ValueHostsManager` retains the shared `ISubmitter` non-publicly. Each public-facing `Submission` is the attempt wrapper: it holds its own state, including Model, `doNotSave`, and error, and delegates workflow operations to the shared Submitter, passing itself as the attempt. The Submitter's workflow methods receive that `ISubmission` so they can update its state. There is no separate per-attempt record or `SubmissionAttemptContext` object.

The Submitter tracks the one active, guard-owning `Submission` from creation through `finish()`. A new attempt created while another is active is marked `alreadyInProgress` and `doNotSave`; it does not become the owner or release the active attempt's guard. The exact non-public mechanism for updating attempt state and handling repeated or out-of-order operations remains for design.

**Superseded by Q94:** Do not expose a separate overlap marker or assign an error to an overlapping attempt. `doNotSave` alone blocks it.

### Q68 — Client preparation failures and retry exhaustion

Should failures during `tryResolveValidatedModel()` reject its promise, or be represented through the attempt's Jivs state?

**Peter's decision:** Problems handled within `tryResolveValidatedModel()` become a boilerplate `IssueFound`, set `doNotSave` to `true`, and are returned as a resolved attempt. This includes unexpected preparation problems and retry exhaustion; they do not reject the promise.

### Q69 — Error information and Jivs logging

How should a technical error be made available when Jivs turns a problem into a submission issue?

**Peter's direction:** Logging is scoped to Jivs's own needs, including its existing Debug, Info, and Warn uses. For a real error, the submission interface should expose an `Error` for the caller to interpret; Jivs uses it to identify why it produced the associated `IssueFound`.

### Q70 — Node.js server submission disposal

Who controls cleanup of the request-scoped server submission and its manager?

**Peter's decision:** `INodeJsServerSubmission.dispose()` is called at the application's discretion and disposes its internal `ValueHostsManager`. Document when the application should call it; do not make cleanup automatic.

### Q71 — Unexpected Node.js preparation failures

Should unexpected server-side preparation failures be turned into validation issues or left to application middleware?

**Peter's decision:** They propagate to the application's error handling. They are distinct from validation and business issues that the server submission places in a validation payload.

### Q72 — R03 issue aggregation

Does server operation-issue handling require an additive manager API to preserve earlier business issues?

**Clarification:** No. R03 gathers business and operation `IssueFound` objects into one final list and passes that list to `toValidationPayload()`. The manager's behavior when `addExternalIssuesFound()` is called repeatedly is not a concern for this workflow; no engine change is required for aggregation.

### Q73 — Request-to-Model conversion failures

Should Jivs handle failures that occur while decoding a request into the server Model?

**Peter's decision:** No. Request decoding and Model-conversion failures belong to the application, generally as malformed-request responses such as HTTP BadFormat. They occur before the Jivs server submission is created.

### Q74 — Disposal behavior after `dispose()`

Should repeated disposal and submission-method calls after disposal have specified behavior?

**Peter's direction:** TBD during implementation. Do not prescribe idempotence or post-disposal behavior in the design.

### Q75 — Scope of the submission error member

Which submission-function errors should be recorded for the caller?

**Peter's decision:** Catches in Jivs-owned submission functions set the submission's `Error` member. It is not limited to preparation errors.

### Q76 — API success fallthrough

Does response processing need an additional success predicate?

**Withdrawn:** W10 already states that after the application-contract response handlers do not block, the response contract establishes success. No additional predicate is introduced by this discussion.

### Q77 — Accepted HTTP statuses

What HTTP statuses should the API response workflow accept before application response handlers run?

**Open:** W10 proposes configurable accepted statuses and notes that validation statuses such as 422 may need to reach the response handlers, but the default set and configuration remain to be designed.

### Q78 — Submission handling of validation errors

Should the submission workflow change `ValueHostsManager.validate()` so it can expose internally caught errors to the Submission?

**Peter's decision:** No. `validate()` remains unchanged and owns its existing handling of internally caught validation errors, including Jivs issue presentation, logging, and notification. The submission workflow consumes the validation state and issues without adding a competing failure path. The Submission's `Error` member is for errors caught by Jivs-owned submission functions, not those already handled inside `validate()`.

### Q79 — Preserving the Model type on an attempt

Should the shared `ISubmitter` be generic so that `startSubmission()` can return an attempt with a statically typed Model?

**Peter's direction:** Keep `ISubmitter` nongeneric. The concrete Submitter implementation may be generic, and `vhm.startSubmission<TModel>()` supplies the Model type for the returned `ISubmission<TModel>`.

### Q80 — Model availability after blocked preparation

Should a blocked attempt expose a nullable Model, or should the Submission's Model member be a non-nullable getter?

**Peter's decision:** Use a non-nullable `model: TModel` getter that throws if preparation has not resolved a Model. The caller checks `doNotSave` before accessing it. After successful preparation, the Model remains available even if response handling later sets `doNotSave`.

```ts
async function submitPerson(): Promise<void>
{
    const submission = vhm.startSubmission<Person>();
    try {
        if (submission.doNotSave)
            return;
        await submission.tryResolveValidatedModel();
        if (submission.doNotSave)
            return;

        await savePerson(submission.model);
    }
    finally {
        submission.finish();
    }
}
```

### Q81 — Manager disposal in the interface

Should `dispose()` be added to `IValueHostsManager` so the Node.js server submission can release its internal manager?

**Peter's decision:** No. Keep `dispose()` on the concrete `ValueHostsManager`. The Node.js server submission owns the concrete manager it creates and calls its disposal through `INodeJsServerSubmission.dispose()`.

### Q82 — Validation run outcomes versus internally handled errors

Do Q15's validation run outcome fields conflict with Q78's decision not to change `validate()` to expose its internally handled errors to Submission?

**Peter's clarification:** These are different types of communication. Q15 adds status information to distinguish how the `validate()` call returned an error: obsolete, failed, or both. Q78 does not add a second error-reporting path for errors already handled inside `validate()`.

### Q83 — Validation run outcome representation

Should T02 represent the validation run outcome with an enum or separate flags?

**Peter's decision:** Use an enum. `Completed` means the manager run completed normally, regardless of ordinary validation issues. The enum must also distinguish `Failed`, `Obsolete`, and `FailedAndObsolete`.

### Q85 — Submitter attachment and visibility

**Peter's decision:** Replace the public Submitter property with `setSubmitter(submitter)`. The manager stores the attached Submitter non-publicly. Applications use `startSubmission()` and the resulting `ISubmission` for submission operations instead of calling the Submitter directly. This supersedes the property-specific decisions in Q42 and Q45–Q50; the existing attachment and ownership safeguards remain.

### Q86 — API Submitter hierarchy

**Peter's decision:** `ApiSubmitterBase` extends `SubmitterBase` to provide shared API response and error handling, including the non-Jivs converter path. `NodeJsApiSubmitterBase` extends `ApiSubmitterBase` and replaces that path with Jivs Validation Payload handling. It does not require a non-Jivs converter. Do not add a separate `ClientApiSubmitterBase`.

### Q87 — Response issue result

**Peter's decision:** `handleIssuesFound()` applies any server issues and returns a boolean: `true` when the response blocks saving and `false` for no issues or non-blocking issues. A blocking response can have an empty issue collection. An unrecognized response must be reported as a failure rather than treated as `false`; no separate `ResponseIssueDisposition` enum is needed.

### Q88 — DOM reinitialization inheritance

**Peter's decision:** If `DomChangedInitializerBase` is provided, keep it independent of `DomPageInitializerBase`. Reinitialization receives an existing manager and must not create another or replace its Submitter. The workflows can share installation logic; providing the reinitialization class remains optional.

### Q89 — Initializer rules and package placement

**Peter's direction:** The workflows are built around ValueHost rules and jivs-builder. Keep the vision's `createRules(): IValueHostRules` hook; the initializer calls `configure()` to obtain the manager configuration. `PageInitializerBase` will likely live in jivs-builder and the DOM initializers in jivs-dom. Jivs-dom can depend on jivs-builder; the package placement is a likely direction rather than a final commitment.

### Q90 — Page initializer Submitter hook

**Peter's decision:** The page initializer declares `createSubmitter(): ISubmitter | null` as an abstract method. Each application subclass must explicitly decide whether to provide the shared Submitter or return `null`; there is no default implementation. The initializer attaches a supplied Submitter to the manager.

### Q91 — DOM-to-manager lookup

**Peter's decision:** The DOM-container-to-manager lookup on `IJivsDomServices` is a planned jivs-dom feature, not an optional consideration. Attachment, replacement, cleanup, and nested-container behavior remain for design; this does not introduce a global manager registry.

### Q92 — Server submission rules

**Peter's decision:** `NodeJsServerSubmissionBase` uses `createRules()` to obtain ValueHost rules for its request-scoped manager, rather than requiring subclasses to provide a manager configuration directly. Its package placement remains open.

### Q93 — Submitter workflow operations and attempt wrapper

**Peter's direction:** The shared `ISubmitter` owns the submission workflow. Its workflow methods receive the `ISubmission` they operate on so they can update that attempt's state. `ISubmission` is the public per-attempt wrapper; its methods delegate to the shared Submitter with itself as the attempt. The Submitter tracks the single active guard-owning `ISubmission` from creation through `finish()`. Overlapping attempts are returned marked `alreadyInProgress` and `doNotSave` without replacing or releasing the active attempt's guard. Do not introduce a separate attempt-state record.

**Superseded by Q94:** Remove the public overlap marker; an overlapping attempt has `doNotSave` set only.

---
Note that I think jivs-dom_helpers.ts is a great starting point for coding. I could just move it right now into jivs-dom. Yet this work is looking for flaws, variations, and other use cases to ensure we have it correct.

### Q79 — Preserving the Model type on an attempt

**Peter's direction:** Keep `ISubmitter` nongeneric. The concrete Submitter implementation may be generic, and `vhm.startSubmission<TModel>()` supplies the Model type for the returned `ISubmission<TModel>`.

### Q80 — Model availability after blocked preparation

**Peter's decision:** Use a non-nullable `model: TModel` getter that throws if preparation has not resolved a Model. The caller checks `doNotSave` before accessing it. After successful preparation, the Model remains available even if response handling later sets `doNotSave`.

```ts
async function savePersonAttempt(): Promise<void>
{
    const submission = vhm.startSubmission<Person>();
    try {
        if (submission.doNotSave)
            return;
        await submission.tryResolveValidatedModel();
        if (submission.doNotSave)
            return;

        await persistPerson(submission.model);
    }
    finally {
        submission.finish();
    }
}
```

### Q81 — Manager disposal in the interface

`dispose()` remains on the concrete `ValueHostsManager`. Do not add it to `IValueHostsManager`; the Node.js server submission owns the concrete manager it creates and disposes it through `INodeJsServerSubmission.dispose()`.

### Q94 — Blocking overlapping attempts

Should callers receive a separate public property identifying that another submission already owns the guard?

**Peter's decision:** No. Remove `alreadyInProgress`; `doNotSave` is the sole public stop signal. `startSubmission()` returns an overlapping attempt with `doNotSave` already true, without assigning a synthetic `Error` or adding an issue. Callers use the same `doNotSave` check for any blocked attempt. The blocked attempt does not acquire or release the active attempt's guard, and its caller still calls `finish()` in `finally`.

### Q95 — Repeated preparation calls

Should Jivs prevent repeated or concurrent calls to `tryResolveValidatedModel()` on one `ISubmission`?

**Peter's decision:** No. Calling preparation more than once for the same attempt is a programming error; do not add internal state or code to guard it. Document the one-call contract.

### Q96 — Synchronous error recording

Should `applyError()` be an asynchronous response-processing hook or a local error recorder?

**Peter's decision:** `applyError(error)` is synchronous, returns `void`, and must not throw. It records a caught operational error and applies the configured failure handling locally; it does not extract or process a response. If an HTTP-client error carries a response, the application extracts it and calls `applyResponse()` with that response.

### Q97 — Operational errors and stale-input retries

How should a caught operational error interact with a stale-input retry after business validation?

**Peter's decision:** A caught operational error takes precedence over an input-change result and ends preparation without another retry. A blocking validation result alone does not suppress a stale-input retry, because it may reflect the now-outdated input.

### Q98 — Submitter ownership checks

Should `startSubmission()` enforce that the Submitter is the one installed on its attached manager?

**Peter's decision:** No. Correct installation through `ValueHostsManager.setSubmitter()` is the caller's responsibility. Do not enforce the ownership check; `startSubmission()` still requires an attached manager.
