# Workflows Vision

A working vision for Peter and the assistant, not formal documentation. Each section takes a developer through one workflow as end-user documentation would: what it is for, the major steps, how the code looks, and the function or class that wraps it. Names, signatures, and options are sketches to be corrected in discussion before they move into a formal design.

Sources: [Jivs-DOM_Implementation_Design.md](./Jivs-DOM_Implementation_Design.md), [Submission_planning.md](./Submission_planning.md), the [server-pages guide](../docs/Learning_Jivs/Server_Pages/Home.md), and the [starter helpers](../starter_code/jivs-DOM_helpers.ts).

## Conventions in this document

- **Page Initialization** is the Jivs workflow that creates and prepares a `ValueHostsManager` for a page, including both initial setup and restoration. It is not limited to a browser `load` event.
- **`PageInitializerBase`** is the abstract class that orchestrates this workflow. DOM and server-page variants specialize it.
- Sketches assume `import`s from the Jivs packages and an application bundle that exports the app's `services`, rules classes, collectors, and converters.
- `PersonFormRules`, `PersonSubmitter`, and similar names are application classes. All names and signatures in this vision are sketches; existing facilities are identified where relevant.
- Each workflow calls out its customization points. The examples should also make clear how an application can compose existing Jivs facilities directly instead of adopting the workflow helper.
- Keep operational and other non-validation failures as a black-box outcome. The application owns their details and presentation.
- Represent public outcome/status values with enums rather than string literals.

| # | Workflow | Main Jivs entry point |
| --- | --- | --- |
| W01 | Page Initialization: client-rendered page | `PageInitializerBase` base workflow and direct `FormInstaller` / Reader composition |
| W02 | Page Initialization: server-generated initial page | DOM-specific `PageInitializerBase` variation |
| W03 | Page Initialization: server-generated restored page | DOM-specific `PageInitializerBase` variation with captured state |
| W04 | Client API submission, Jivs server (A01) | `SubmitterBase` variation |
| W05 | Client API submission, non-Jivs server (A02) | `SubmitterBase` variation with external issue handling |
| W06 | Native form-post submission (A03) | jivs-dom native-post integration |
| W07 | Node.js server processing (V04, V05, R03) | Server-side workflow assistance (shape undecided) |
| W08 | Form reinitialization: client-rendered page | Direct `FormInstaller` / Reader or Writer composition; possible `DomChangedInitializerBase` |
| W09 | Server-generated restored page: Jivs server | Future restored-page variation using a Jivs Validation Payload |
| W10 | Client API submission: outer workflow | Proposed workflows around the application's API call |

Round Trip (a non-save server operation that regenerates the page) is W03 with no `serverIssues`; it does not need its own section. W08 covers Elements Changed: replacing part of the DOM while retaining the existing manager.

## Proposed object ownership

| Object / responsibility | Proposed package | Notes |
| --- | --- | --- |
| `PageInitializerBase` base class | jivs-engine | Abstract workflow object. Receives services, executes initialization, and returns a `ValueHostsManager`. It does not need an interface because it is not attached to another object. |
| `DomPageInitializerBase` subclass | jivs-dom | Extends the engine workflow with `FormInstaller`, element collection, and editor initialization. Server-page initialization is a variation of this workflow. |
| `DomChangedInitializerBase` | jivs-dom | Possible workflow object for reinstalling elements and initializing their values on an existing manager. Its API and concrete variants remain to be designed. |
| `ISubmitter` / `SubmitterBase` | jivs-engine | The manager owns the attached submitter through its `submitter` property. |
| API / native-post submission behavior | jivs-dom or application code | The manager-level submission contract is in the engine; HTTP and browser form-post integration may be supplied by jivs-dom. |
| Node.js server processing | Undecided | Keep separate from client DOM workflow and ensure non-Node.js servers remain supported through their own request/response code. |

`PageInitializerBase` receives configured services in its constructor and exposes abstract methods for creating rules and a submission object when configured. The base constructor does not take a generic initial-value source. A subclass that needs a source accepts it in its own constructor and determines which Reader to use. Whether Model creation belongs directly to `PageInitializerBase` or to a composed submitter remains to be resolved.

The application is responsible for handling errors thrown from within any PageInitializer and Submitter classes.

---

## W01 — Page Initialization: Client-rendered page

### Intro

The application builds its page on the client, or serves static HTML. Jivs connects the form's editors and presentation to a `ValueHostsManager` and loads initial values from a model, dictionary, form data, or the editors themselves.

The workflow vision is an abstract `PageInitializerBase` class in jivs-engine, responsible for steps through creating the manager. A jivs-dom subclass adds element collection, installation, and editor initialization. The ordinary client page is the baseline workflow; server-generated-page initialization specializes it. The base class has no need for the submitter-style interface/manager attachment pattern.

The intended application customization points are abstract methods, especially for creating the rules, Model when needed, and submission object when configured. Their ownership between page initialization and submission is not settled.

### Diagram

```mermaid
flowchart TD
    A["Application provides services"] --> B["PageInitializerBase creates rules and manager"]
    B --> C["DomPageInitializerBase installs jivs-dom"]
    C --> D["Load initial values"]
    D --> E["Preliminary validation<br/>Page ready for the user"]
```

### Mock code

Direct composition without a workflow class:

```ts
const services = createJivsServices('en-US');          // includes configureJivsDom()
const rules = new PersonFormRules(services);
const vhm = new ValueHostsManager(rules.configure());

FormInstaller.install(vhm, new SimpleDomElementCollector());

new ModelReader(vhm, getPerson()).read();              // or EditorReader, FormReader, DictionaryReader
```

When needed, set `builder.containerIdentifier` in the `PersonFormRules` subclass to select the form's container.

Workflow-class sketch:

```ts
class PersonPageInitializer extends DomPageInitializerBase
{
    constructor(jivsServices: IJivsServices, private readonly person: Person)
    {
        super(jivsServices);
    }
    protected createRules(): IValueHostRules
    {
        return new PersonFormRules(this.services);
    }

    protected createSubmission(): ISubmitter | null
    {
        return new PersonSubmitter();
    }

    protected override createReader(vhm: IValueHostsManager): IReader
    {
        return new ModelReader(vhm, this.person);
    }

    protected override createElementCollector(): IElementCollector
    {
        return new PersonFormCollector();   // example overrides SimpleDomElementCollector
    }
}

const jivsServices = createJivsServices('en-US', 'client'); // this should target a single global possibly during app startup if in a single page app. Its around for one purpose: creating ValueHostsManager. After that point, vhm.services is exposed

const personVhm = new PersonPageInitializer(jivsServices, getPerson()).execute();
```

The application keeps the returned manager in its own code under a name that identifies the form. If a page has separate forms, keep separate references, such as `personVhm` and `addressVhm`. Jivs does not provide a form-to-manager registry.

### Documentation

`PageInitializerBase` is an abstract workflow base class in jivs-engine. Its constructor receives the configured services, and its public `execute()` creates and returns a `ValueHostsManager`. Abstract methods supply the application rules and, when configured, a submission object; initialization attaches the latter through `vhm.submitter`. A subclass accepts any initial-value source it needs and determines the Reader; the base constructor does not require a source. The `createReader` signature shown above is a sketch. `DomPageInitializerBase` (a sketch for a jivs-dom subclass) adds `FormInstaller` and initial editor reading. The exact division of extension points remains to be designed.

`DomPageInitializerBase` uses the longer installation sequence: create and run a `FormInstaller`, then attach the dispatchers. These are separate overridable steps so a subclass can customize the installer or dispatcher attachment. Exact method signatures remain to be designed. The default sequence is equivalent to:

```ts
const installer = new FormInstaller(vhm, collector);
installer.install();
vhm.services.domServices.dispatchers.attach(vhm, true, false);
```

The existing direct DOM composition is:

`FormInstaller.install(valueHostsManager, collector, useTextValue?, useNativeValue?)` installs editors and presentations, then attaches the dispatchers. It returns nothing.

| Parameter | Description |
| --- | --- |
| `valueHostsManager` | Required. The manager created from the rules. |
| `collector` | Required. The `IElementCollector` that finds the page's elements, such as `SimpleDomElementCollector`. |
| `useTextValue` | Optional, default `true`. Attaches the dispatcher that sends Text Values from the manager into the editors. |
| `useNativeValue` | Optional, default `false`. Attaches the dispatcher that sends native values from the manager into the editors. |

A Reader loads the initial values and runs preliminary validation when it finishes.

| Reader parameter | Description |
| --- | --- |
| `valueHostsManager` | Required. |
| source | Required for `ModelReader` (the model), `DictionaryReader` (the dictionary), and `FormReader` (the form data). `EditorReader` has no source. |
| `options.disableFormatter`, `options.skipValueChangedCallback` | Optional, default `false`. Stop the Reader from also updating the editors. |

### Customization points

| Point | How the application customizes it |
| --- | --- |
| Jivs services | Supplies already-configured services, including jivs-dom configuration. |
| ValueHost rules | Implements the rules creation step. |
| Container selection | Sets `builder.containerIdentifier` in the rules subclass when a specific container is needed. |
| Model / initial values | A subclass accepts any required source in its own constructor and determines the Reader. |
| DOM discovery | Supplies an `IElementCollector`; `SimpleDomElementCollector` is the common default. |
| DOM installation | Overrides the initializer's installer or dispatcher-attachment steps when customization is needed; direct composition can use the static convenience method. |
| Model and submission | Overrides the corresponding abstract steps when the workflow needs a Model or submitter. |
| Manager reference | Retains the returned manager in application-owned code under a form-specific name, distinct from references for other forms. |

---

## W08 — Form reinitialization: Client-rendered page

### Intro

The application replaces part of an existing page -- DOM tree changes especially editors, while keeping the same `ValueHostsManager`. It may replace 1 for 1, remove some, and add some, with the only requirement that ValueHostsManager has ValueHosts for all possible editors.
Jivs-dom aligns those editors with jivs-dom structures and values within the manager. The application chooses whether the new editors, the manager, or another data source holds the values to use.

This workflow can use existing Jivs facilities directly. A workflow class is also under consideration to package the common steps and configure a Reader or Writer for the chosen value source.

A key goal is to avoid unnecessarily reinstalling or reinitializing untouched editors:
- `EditorInstaller` skips an editor when its `IJivsElement.jivsEditorAdapterDefinition` is already assigned.
- `EditorReader` with the `onlyReplacedEditors` filter skips fields whose text-value adapter elements were not reinstalled.

This is not a guarantee that untouched HTML never changes. Installation can reapply dynamic ARIA, and `valuesInitialized()` recalculates calculated fields and can republish their values to untouched editors. The filter operates on fields, not individual editors: when a field has multiple editors, a replaced editor can cause the field to pass the filter, while `EditorReader` reads its first editor.

The user determines the source of values to initialize in the editors and ValueHosts. A proposed `DomChangedInitializerBase` would coordinate reinstallation and expose a customization point for the Reader or Writer. For example, an editor-reading variant could configure `EditorReader` with `options.filter = onlyReplacedEditors`. The workflow must ensure `valuesInitialized()` runs once, accounting for whether the chosen Reader calls it.

Concrete variants such as `EditorReaderDomChangedInitializer`, and similar variants for other Readers or Writers, may be useful when they simplify common cases. Their number, signatures, and extension points remain to be designed.

`DomChangedInitializerBase` inherits from `DomPageInitializerBase`.

### Diagram

```mermaid
flowchart TD
    A["Application replaces part of the DOM"] --> B["Install jivs-dom structures where there are new elements"]
    B --> C["Read or write values for the replacement"]
    C --> D["Finish value initialization<br/>Preliminary validation"]
    D --> E["Page ready for the user"]
```

### Mock code

Direct composition without a workflow class:

When the new editors contain the values to use:

```ts
// The application has replaced part of the form; personVhm is the existing manager.
FormInstaller.install(personVhm, new SimpleDomElementCollector());
new EditorReader(personVhm, { filter: onlyReplacedEditors }).read();
```

When the manager already contains the values that the new editors should display:

```ts
FormInstaller.install(personVhm, new SimpleDomElementCollector());
new EditorWriter(personVhm, { filter: onlyReplacedEditors }).write();
personVhm.valuesInitialized();
```

Workflow-class sketch, when the new editors contain the values to use:

```ts
class PersonDomChangedInitializer extends EditorReaderDomChangedInitializer
{
    constructor(valueHostsManager: IValueHostsManager)
    {
        super(valueHostsManager);
    }

    protected override createElementCollector(): IElementCollector
    {
        return new PersonFormCollector();
    }
}

// The application has replaced part of the form; reuse its existing manager.
new PersonDomChangedInitializer(personVhm).execute();
```

In this sketch, `EditorReaderDomChangedInitializer` configures `EditorReader` with `onlyReplacedEditors`; the Reader completes value initialization. Its constructor and extension points are proposed. Although `DomChangedInitializerBase` extends `DomPageInitializerBase`, reinitialization must use the supplied manager rather than create another one or replace its submitter. How the inherited initialization steps support that remains to be designed.

### Documentation

`FormInstaller.install(valueHostsManager, collector, useTextValue?, useNativeValue?)` recollects the container's elements and installs the replacements; it reuses already-installed elements. The parameters are described in W01.

`EditorReader(valueHostsManager, options?)` reads editor values into the manager. `EditorWriter(valueHostsManager, options?)` writes manager values into editors. A `ModelReader`, `DictionaryReader`, or `FormReader` can instead initialize values from its corresponding source.

The proposed `DomChangedInitializerBase` would receive the existing manager and coordinate these same steps. How callers provide the collector and choose a Reader or Writer remains open.

| Parameter / option | Description |
| --- | --- |
| `valueHostsManager` | Required. The existing manager, retained across the DOM change. |
| Reader source | Required for `ModelReader`, `DictionaryReader`, and `FormReader`; not needed for `EditorReader` or `EditorWriter`. |
| `options.filter` | Optional. Supply `onlyReplacedEditors` to select fields whose editors were installed in the latest `FormInstaller` run. Fields without text-value adapter elements also pass the filter so Readers that align enabled state can process them. |
| `options.initializingValues` | Reader option, default `true`. Calls `valuesInitialized()` after reading. Set it to `false` when the application will finish initialization separately. |

With the default Reader option, do not call `valuesInitialized()` again. After using an `EditorWriter`, or after setting field values directly with `{ reset: true }`, call it explicitly once initialization is complete. It recalculates calculated fields and runs preliminary validation.

### Customization points

| Point | How the application customizes it |
| --- | --- |
| Replacement | Chooses and updates the DOM fragment before reinstalling Jivs. |
| Collector | Supplies the collector appropriate for the container, such as `SimpleDomElementCollector`. |
| Value source | Uses editors, retained manager values, a Model, dictionary, form data, or explicit field assignments. This drives the Reader or Writer choice. |
| Fields to initialize | Supplies `onlyReplacedEditors` or another filter when only selected fields should be read or written. |
| Workflow assistance | Can compose the existing facilities directly; a customizable `DomChangedInitializerBase` and convenience variants are under consideration. |

See [Replacing Part of the DOM](./Jivs-DOM_Implementation_Design.md#replacing-part-of-the-dom) for the installation and filtering details.

---

## W02 — Page Initialization: Server-generated initial page

### Intro

The server generates the page's HTML, including the form and its editors. HTML form controls are expected to have their values already seeded. The application delivers client setup code that connects Jivs to that form. On the first load the editors are the source of the values, and no state or issues have been returned from the server.

This is the DOM-specific Page Initialization workflow with no captured state. It extends the same `PageInitializerBase` class shape as W01 rather than introducing a separate startup function.

The base class for these pages will be `ServerPageInitializerBase`. It obtains the `IElementRegistry` during form installation. The container is resolved using `ValueHostsManagerConfig.containerIdentifier` or the default single form. It uses `ServerPageValuesReader` by default; on an initial page without captured state, the Reader loads the editor values and broadcasts the resulting preliminary validation state.

`ServerPageInitializerBase` expects an HTML form for native HTTP posting. If the resolved container is a form, use it; otherwise use the container's `closest('form')`. Throw if no form is found. The resolved container remains the root for element collection, even when the form is an ancestor.

The initializer creates the reserved `_jivsCapturedState` hidden input as an immediate child of the form when absent, or reuses the existing input, and initializes it to an empty value. Native-post submission fills it with the current captured state immediately before posting.

### Diagram

```mermaid
flowchart TD
    A["Server renders form HTML<br/>and includes client setup"] --> B["Page executes ServerPageInitializerBase"]
    B --> C["Create rules and manager"]
    C --> D["Resolve container and form<br/>Install jivs-dom"]
    D --> E["ServerPageValuesReader reads editors<br/>Preliminary validation and state broadcast"]
    E --> F["Page ready for the user"]
```

### Mock code

Workflow-class sketch:

```ts
class PersonServerPageInitializer extends ServerPageInitializerBase
{
    constructor(jivsServices: IJivsServices)
    {
        super(jivsServices);
    }
    protected createRules(): IValueHostRules
    {
        return new PersonFormRules(this.services);
    }

    protected createSubmission(): ISubmitter | null
    {
        return new PersonSubmitter();
    }

    protected override createElementCollector(): IElementCollector
    {
        return new PersonFormCollector();   // example overrides SimpleDomElementCollector
    }
}

const jivsServices = createJivsServices('en-US', 'client'); // this should target a single global possibly during app startup if in a single page app. Its around for one purpose: creating ValueHostsManager. After that point, vhm.services is exposed

const personVhm = new PersonServerPageInitializer(jivsServices).execute();
```

Server-rendered page, here Razor:

```cshtml
<form id="personForm" method="post">
    <!-- editors and presentation elements -->
    <button type="submit" data-jivs-role="submit">Save</button>
</form>

<script type="module">
    import { PersonServerPageInitializer, jivsServices }
        from "/scripts/person-form.js";

    const personVhm = new PersonServerPageInitializer(jivsServices).execute();
</script>
```

### Documentation

`PersonServerPageInitializer` represents an application subclass of the proposed jivs-dom `ServerPageInitializerBase`. Its constructor receives configured Jivs services; it does not need an editor-value source or a container element. Form installation resolves the container using the manager's configuration and obtains the element registry. `execute()` returns the initialized `ValueHostsManager`; a separate startup function is not assumed.

| Customization point | Description |
| --- | --- |
| Services | Required application-supplied Jivs services, already configured for jivs-dom; startup does not create defaults. |
| Rules | Application implementation creates the form's rules using the configured services. |
| Container and form | Sets `builder.containerIdentifier` in the rules subclass when a specific container is needed. The resolved container must be a form or have a form ancestor. |
| Collector | Application may provide an `IElementCollector`; `SimpleDomElementCollector` is the common default. |
| Initial values | Uses `ServerPageValuesReader` to read editor values, run preliminary validation, and broadcast validation state. Applications can override the initialization step. |

The sequence is: build rules and the manager; resolve the container and its form; install jivs-dom within the container; read the editors with `ServerPageValuesReader`; prepare the empty captured-state input. Other manager behaviors are not separate startup parameters.

---

## W03 — Page Initialization: Server-generated restored page

### Intro

The user submitted the form, or the server regenerated the page for another reason. The returned page contains new editors, and the application needs the previous Jivs state restored. When the server also has validation issues, they are shown. `RestoredPageInitializerBase` specializes the W02 `ServerPageInitializerBase`, adding the captured state and optional server issues needed for restoration.

The server returns the captured state unchanged and supplies it, along with any server issues, to the `RestoredPageInitializerBase` constructor. The inherited initializer prepares an empty `_jivsCapturedState` input for the next post; it does not use that input to receive the state being restored. Server issues are passed to the constructor, not placed in a `_jivsServerIssues` hidden input.

The restored initializer is used whether or not the server reports issues. Its application subclass must implement the abstract `createExternalIssueConverter()` hook to provide an `IExternalIssueConverter` for the server's error format; the initializer uses it when issues are supplied.

For a future Node.js server using Jivs, see the [W09 variation](#w09--server-generated-restored-page-jivs-server).

### Diagram

```mermaid
flowchart TD
    A["Server regenerates HTML<br/>with captured state and server issues"] --> B["Page executes restored-page initializer"]
    B --> C["Restore manager from captured state<br/>Establish culture"]
    C --> D["Install jivs-dom"]
    D --> E["Reconcile regenerated editors<br/>Unchanged values keep their state"]
    E --> F{"Server issues supplied?"}
    F -- Yes --> H["Convert and apply external issues"]
    F -- None --> I["Page ready"]
    H --> I
```
Workflow-class sketch:

```ts
class PersonRestoredPageInitializer extends RestoredPageInitializerBase
{
    constructor(jivsServices: IJivsServices, capturedState: string, serverIssues: string | null)
    {
        super(jivsServices, capturedState, serverIssues);
    }

    protected createRules(): IValueHostRules
    {
        return new PersonFormRules(this.services);
    }

    protected createSubmission(): ISubmitter | null
    {
        return new PersonSubmitter();
    }

    protected override createElementCollector(): IElementCollector
    {
        return new PersonFormCollector();   // example overrides SimpleDomElementCollector
    }
    protected createExternalIssueConverter(): IExternalIssueConverter
    {
        return new MyBusinessApiIssuesConverter();  // often one for an API
    }
}
```
While most of the time, we make objects specific to Person, in the case of error handling, the syntax is probably uniform amongst all models. Thus this example provides a Converter reflecting a common syntax.

### Mock code

ASP.NET server-generated page:

```cshtml
<script type="module">
    import { jivsServices } from '/scripts/my_jivs_globals.js';
    import { PersonRestoredPageInitializer }
        from "/scripts/person-form.js";

    const capturedState = @Html.Raw(JsonSerializer.Serialize(Model.CapturedState ?? ""));
    const serverIssues = @Html.Raw(JsonSerializer.Serialize(Model.ServerIssues ?? ""));
    const personVhm = new PersonRestoredPageInitializer(
        jivsServices,
        capturedState,
        serverIssues
    ).execute();
</script>
```

PHP server-generated page:

```php
<script type="module">
    import { jivsServices } from '/scripts/my_jivs_globals.js';    
    import { PersonRestoredPageInitializer }
        from "/scripts/person-form.js";

    const capturedState = <?= json_encode($capturedState ?? '', JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_THROW_ON_ERROR) ?>;
    const serverIssues = <?= json_encode($serverIssues ?? '', JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_THROW_ON_ERROR) ?>;
    const personVhm = new PersonRestoredPageInitializer(
        jivsServices,
        capturedState,
        serverIssues
    ).execute();
</script>
```

When the server supplies issues, the initializer passes the serialized server errors and the application's converter to the proposed `addExternalIssuesFound()` overload, with `determinedLocally: false`. When no issues are supplied, it does not apply server issues. The converter handles the server's error format and conversion failures throw.

The server encodes each complete string as a JavaScript literal that is safe in an inline `<script>`. Do not insert raw values or use HTML-attribute encoding.

### Documentation

`RestoredPageInitializerBase` extends W02's `ServerPageInitializerBase` and uses the same `execute()` workflow, adding restoration of the captured state and application of any server issues. Its constructor receives the configured services, a captured-state string, and server issues.

| Customization point | Description |
| --- | --- |
| Captured state | Required opaque string from `_jivsCapturedState`, returned unchanged. An empty string or a non-empty value that cannot be restored throws; it does not select initial load. Use W02 for an initial page. |
| Server issues | The serialized validation result for the page. When supplied, it is converted using the application's external issue converter and added as externally determined. Empty issues do not by themselves mean the save succeeded. |

Restoring the state gives each field its previous value, text, and validation state without firing callbacks. `FormInstaller` draws that state into the DOM. `ServerPageValuesReader` then reads every editor: a field whose text and enabled state are unchanged keeps its captured state, a changed field is reset and validated preliminarily, and the application's validation callbacks are notified. Captured behaviors, including the culture, are intended to come back from captured state; this requires the planned captured-state extension.

### Customization points

| Point | How the application customizes it |
| --- | --- |
| Captured state | Server returns the exact opaque state posted in `_jivsCapturedState`. |
| Server validation format | The subclass supplies an `IExternalIssueConverter` for the server's error format. |
| Rules and collector | Same as W02; the returned page can use application-specific implementations. |
| Transport | Server safely serializes strings for the generated script; transport encoding is application-owned. |

---

## W09 — Server-generated restored page: Jivs server

A Node.js server using Jivs can generate a restored page with a Jivs Validation Payload as its server-issues string. A variation of `RestoredPageInitializerBase` would restore the page as in W03, but apply that payload using `fromValidationPayload()` instead of an external issue converter.

This workflow is identified for future design, not included in the current W03 implementation. Its relationship to W03's required converter hook remains to be designed. The existing direction for choosing the payload's HTML encoder is recorded in [Submission planning Q27](./Submission_planning.md#q27--jivs-payload-on-server-page-startup).

---

## Submission workflows intro

The hierarchy and broad steps in this introductory sketch predate the companion direction in W10. W04–W07 and their relationships to these proposed classes will be revisited separately.

All submission workflows implement ISubmitter and most are implemented off of SubmitterBase, which has all of the workflow steps to implement Client API submission. When adapted to submitting to the server generated page, its steps up to the http post are close to the same as with Client API submission, but nothing to follow because the server pages injects the RestoredPageInitializerBase subclass to handle that.

As a result, there may be the following:
- ISubmitter - expresses the workflow simply as an execute() or submit() function. 
- SubmitterBase - implements the generic workflow up to the http post.
- ResultHandlingSubmitterBase - extends SubmitterBase to extend the workflow with steps that take the API result (we need a better name)
- ApiSubmitterBase - extends ResultHandlingSubmitterBase to be shaped for a model that uses an API call. Its likely very similar to ResultHandlingSubmitterBase, but ensures that ResultHandlingSubmitterBase is more generalized of a workflow.
- HttpFormSubmitterBase - extends SubmitterBase to work with an http post with form data where the server generates a fresh page
- NodeJsSubmitterBase - extends ResultHandlingSubmitterBase to support a node.js server side workflow

### Broad steps of submission workflows
- ValueHostsManager.validate() - Stop here if doNotSave, knowing it already updated the UI with validation state changes
- Business validation - Optional. Include validation beyond ValueHostsManager. Stop here if doNotSave. Errors found are passed to addExternalValueHosts with IExternalIssuesConverter. Jivs workflows involves a model created from ValueHostsManager using ModelWriter. 
- Submit/Save - Submit represents a client-side implementation. Save is the server side implementation.
- Evaluate the result of submit/save
    - Client API response
        - Exception caught - logs and may inject a boilerplate error message into ValueHostsManager. Expects the existing page to be retained
        - Http error code - logs and may inject a boilerplate error message into ValueHostsManager. Expects the existing page to be retained
        - Validation errors reported - injects those messages into ValueHostsManager. Expects the existing page to be retained
        - Success - entirely driven by the application's needs. Often it changes the routed page or refreshes the form with a fresh model.
    - Server side resolution
        - Exception caught or other services error captured - logs and may inject a boilerplate error message into list to return to client
        - Validation errors reported - injects those messages into list to return to client
        - Success - return success to the client, with no error messages supplied

### SubmitterBase notes
- Before submit, acts defensively in case values within ValueHostsManager change during an async operation. It compares ValueHost.changeCounter values before and after. Restarts the process a limited number of times.
- Business validation errors are likely not IssueFound objects. It needs an IExternalIssuesConverter on this step, and its likely different from any written to process the external issues returned by the server, because the shape of errors locally vs API often differs. Thus, we must expect two separate ExternalIssuesConverters, for this and Client API Response: Validation errors reported.

---

## W10 — Client API submission: outer workflow

### Intro
Jivs accompanies the application's existing submission process. It validates the manager, resolves a Model from its values, runs any configured business validation, and helps present validation-related results from the server. The resolved model is very important. Its the one to pass along to your API call, because it was validated. Do not submit another model.

The server independently validates the request.

The application owns the surrounding process: when and how to call its API, its response contract, success behavior, other failure handling, and diagnostic logging. The response-processing workflow uses application-supplied knowledge of the response format and handles its checks internally. The application supplies the Model resolved by Jivs to the API rather than independently assembling the submitted values.

The sketch uses an `ISubmitter` implementation to insert Jivs processing around the API call. Its members and their exact types remain to be designed.
```ts
interface ISubmitter
{
    // before API call
    tryResolveValidatedModel(): Promise<SubmissionState>;
    // after API call with its response
    applyResponse(submissionState: SubmissionState, response: unknown): Promise<void>;
    // in a catch block
    applyError(submissionState: SubmissionState, error: unknown): Promise<void>;
    // in a finally block
    finish(submissionState: SubmissionState): void;
}
```

We provide base classes of `ISubmitter` that know how to implement specific workflows underneath. The user must have:
- subclassed a base Submitter class
- implemented abstract methods designed to ensure they supply their specific solutions, each often requiring another class to be created
- sometimes override methods
- plugged their Submitter into ValueHostsManager, typically through the protected `createSubmitter` method on `PageInitializerBase`.

> There really are a lot of possible steps to get this setup! The user is creating class after class and plugging in parts without necessarily a good knowledge of the shape of jivs objects. Our attempt to hand-hold them with abstract methods may help with the shape of those objects, but this is still real work.

### Diagram

```mermaid
flowchart TD
    A["Start submission"] --> B["Resolve validated model workflow"]
    B --> C{"Saving allowed?"}
    C -- No --> D["Return without calling the API"]
    C -- Yes --> E["Application calls its API"]
    E -- Response --> R["Jivs response workflow<br/>uses application response rules"]
    R -- Validation records --> F["Jivs applies validation issues"]
    R -- Other failure --> G["Jivs applies a general failure issue"]
    R -- Success --> S["Application handles success"]
    E -- Request throws --> G
    G --> I["Finish the attempt"]
    F --> H["Finish the attempt"]
    S --> H
```

### Mock code

```ts
const submitter = vhm.submitter;
const submissionState = await submitter.tryResolveValidatedModel();  // will never throw
if (submissionState.doNotSave) // is true when inProgress is true
    return;
try {
    const response = await APIcall(submissionState.model);
    await submitter.applyResponse(submissionState, response);    // will never throw
    if (!submissionState.doNotSave)
    {
        // success!! take your success action
        return;
    }
    // doNotSave = true has already updated the UI with new validation state
}
catch (error) {
    await submitter.applyError(submissionState, error);
}
finally {
    submitter.finish(submissionState);
}
```

The response workflow performs its checks using the application's response contract; those checks are not written into the outer workflow. A non-success status may contain validation issue records. How an HTTP client that throws such a response fits this workflow remains to be designed.

### Documentation

The outer workflow coordinates existing workflows rather than exposing every internal step:

1. **Before the API call:** `tryResolveValidatedModel()` represents [R01 — Client Pre-Submission](./Submission_planning.md#r01--client-pre-submission). It validates the whole manager, prepares a Model when needed, and runs optional business validation. It applies business issues and permits non-blocking warnings. It also checks for changed values during asynchronous work and retries stale preparation within the planned limit.
2. **Application API call:** If `submissionState.doNotSave` is true, the caller returns without invoking the API. Otherwise, the application sends the resolved Model in its own request without needing a non-throwing wrapper.
3. **After the API call:** `applyResponse()` represents the Jivs-facing part of [R02 — API Submission Result Handling](./Submission_planning.md#r02--api-submission-result-handling). It uses the application's response contract to identify validation records or another failure. A Jivs Validation Payload and another server's errors follow their respective payload and converter paths. For a general failure, Jivs adds one issue using the message configured in global settings. `applyError()` handles a thrown API error. Jivs logs an Info entry that reporting occurred, not the technical details; diagnostic logging belongs to the application. The application handles success.
4. **Cleanup:** `finish()` releases the guard for the attempt identified by `submissionState`, including when the API call throws. A concurrent caller receives a state with `doNotSave` true and cannot release the active attempt's guard. If preparation returns `doNotSave` after acquiring the guard, it releases that guard before returning; the caller does not invoke `finish()` on that path.

The sketch proposes that `tryResolveValidatedModel()` and `applyResponse()` do not throw. Unexpected failures still need explicit reporting; their outcomes and the mechanism for reporting them remain to be designed. This differs from the earlier planning direction that unexpected pre-submission failures reject and must be reconciled before formal design.

The workflow keeps the application's API call visible and avoids requiring the caller to spell out Jivs validation and response-processing steps. Native form posts and server-side processing have different handoffs and will be considered in their own workflows.

### Customization points

| Point | How the application customizes it |
| --- | --- |
| Model and business validation | Supplies Model creation and any business checks; Jivs resolves the Model's values from the manager. |
| Request and response | Owns the API call and supplies the response-specific knowledge used by the response workflow. |
| Validation format | Supplies conversion for its server's errors or uses the Jivs Validation Payload path. |
| Success and failure | Owns success behavior, other failure handling, and diagnostic logging; Jivs can present a configured general failure message. |

### `tryResolveValidatedModel()` workflow

The workflow validates the manager, resolves a Model, and optionally runs business validation. The proposed protected methods below show where an application supplies or replaces behavior; their names, signatures, and abstract-versus-overridable status remain for design.

```text
tryResolveValidatedModel(optional application context):
    validate the manager
    if validation blocks saving: return a blocking state
    model = resolveModel(application context)
        default: createModel() and populate it with createModelWriter()
    errors = validateBusinessModel(model)    // optional
    if errors were returned:
        use addExternaIssuesFound with an IExternalIssuesConverter resolved using createBusinessIssueConverter()
    if the resulting validation state blocks saving: return a blocking state
    return the submission state and, when allowed, the resolved model
```

| Proposed protected method | Customization |
| --- | --- |
| `resolveModel()` | Replace the entire conversion from manager values to a Model. The default uses the following Model and Writer steps. |
| `createModel()` | Supply the destination Model; the planned default is a plain object. |
| `createModelWriter()` | Supply a custom Writer; the default uses `ModelWriter`. |
| `validateBusinessModel()` | Optionally perform application business validation on the resolved Model, asynchronously when needed. |
| `createBusinessIssueConverter()` | Supply an `IExternalIssueConverter` for business-validation errors. A Jivs converter is planned for errors already shaped as `IssueFound[]`. |

The workflow also owns the guard, whole-manager blocking checks, freshness checks, and retries described above; these are not application methods in this sketch. An attempt that acquired the guard releases it before returning a blocking state; a successful state retains it until `finish()`. Unexpected failures and retry exhaustion must be reported explicitly; their exact result details remain open.

The optional context is per call, rather than a mutable property shared by consumers of the submitter. It is available to Model resolution and its default creation/Writer steps; its parameter and typing remain for design. The same context is available on retries; ValueHost change tracking does not detect changes inside it, so the application must supply stable context for the attempt. The application is also responsible for validating any additional data it adds to the Model.

### `applyResponse()` workflow

This workflow covers a returned response. The application still performs its API call and success action in the outer workflow. The proposed method names and signatures remain for design.

```text
applyResponse(submission state, response):
    if response is a Fetch Response and
       isHttpStatusError(response.status, accepted status codes):
        return
    if handleResponseFailure(submission state, response) handled the response:
        return
    extractIssuesFound(submission state, response)
    update the submission state using the application's response contract
```

| Proposed protected method | Customization |
| --- | --- |
| `handleResponseFailure()` | Identify a non-validation failure using the application's response contract, such as an HTTP status that represents an operational failure. If found, call the supporting `reportSubmissionFailure()` method and return a handled result so `applyResponse()` stops immediately. |
| `isHttpStatusError()` | Check a supplied status code against accepted status codes. For an unaccepted code, use `reportSubmissionFailure()` and return true so processing stops; otherwise return false. Applications can use this helper for other response formats. |
| `reportSubmissionFailure()` | Add one Jivs issue using the global settings message, mark the attempt as blocked, and log an Info entry that reporting occurred. Return a handled result to the caller. This supporting method can also be used by `applyError()`. |
| `extractIssuesFound()` | Identify and apply server validation results using the application's response format. A Jivs-server subclass uses `fromValidationPayload()`; a non-Jivs-server subclass uses `addExternalIssuesFound()` with the server issue converter. |
| `createServerIssueConverter()` | Supply an `IExternalIssueConverter` for non-Jivs server errors. A Jivs Validation Payload uses `fromValidationPayload()` instead. |

For a Fetch `Response`, the workflow automatically checks `response.status` against configurable **accepted status codes**, without consuming the response body. This list can include a validation status such as 422: acceptance lets the response reach `extractIssuesFound()`; it does not mean submission succeeded. The configuration API, defaults, and detection details remain for design.

`handleResponseFailure()` must likewise allow validation responses to reach `extractIssuesFound()`, even when they use a non-success HTTP status. The response workflow sets the submission state using the application's response contract, not merely whether issues were added; an empty issue list does not by itself establish success. When issue extraction reads a successful Fetch response, it must preserve any body the application's success action still needs, for example by reading a clone. Exact method result shapes remain open.

Jivs does not log technical failure details; the application owns diagnostic logging. A thrown API call follows `applyError()` in the outer workflow; handling an HTTP client that throws a validation response remains open.

---

## W04 — Client API submission, Jivs server (A01)

### Intro

The page stays loaded. When the user saves, Jivs validates the form, optionally runs business validation on a Model, sends the data to an API, and shows the result. The server uses Jivs, so validation problems arrive as a Jivs Validation Payload that the client restores into the manager.

It implements the ApiSubmitterBase class.

### Diagram

```mermaid
flowchart TD
    A["submit()"] --> B["Validate the manager<br/>Retry if values changed"]
    B --> C{"Saving allowed?"}
    C -- No --> X1["SubmissionStatus.Blocked"]
    C -- Yes --> D["Write Model<br/>Optional business validation"]
    D --> E{"Saving allowed?"}
    E -- No --> X1
    E -- Yes --> F["Send API request"]
    F --> G{"Response"}
    G -- Success --> H["onSucceeded()<br/>SubmissionStatus.Succeeded"]
    G -- Validation payload --> I["Restore payload<br/>SubmissionStatus.ServerBlocked"]
    G -- Other failure --> J["Application-owned failure handling"]
```

### Mock code

```ts
class PersonSubmitter extends ApiSubmitterBase<Person>
{

    protected async submitModel(model: Person): Promise<void>
    {
        const response = await fetch('/api/person', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(model)
        });
        if (isJivsValidationResponse(response))
            this.valueHostsManager.fromValidationPayload(await response.text());
        else if (isSuccessfulResponse(response))
            this.onSucceeded(await getReturnedPerson(response, model));
        else
            handleApplicationFailure(response);
    }

    protected onSucceeded(model: Person): void { showSaved(model); }

    protected validateModel(model: Person): Promise<PersonServerError[]>
    {
        return checkPerson(model);    // optional; may be asynchronous
    }
}

// personVhm is the manager retained by the Person form's PageInitializer.
personVhm.submitter = new PersonSubmitter();
saveButton.addEventListener('click', () => void personVhm.submitter!.submit());
```

> PETER'S NOTES: submitModel isn't correct. There is a workflow with it only handling the API call itself, returning an http response. The result is handled by the caller, passing it along to companion methods for injecting errors, detecting http error codes, and catching errors thrown by the operation.
See JivsClientSubmitBase in jivs-DOM_Helpers.ts.

Public outcomes are enum members, not strings:

```ts
enum SubmissionStatus
{
    Succeeded,
    Blocked,
    ServerBlocked,
    InProgress
}
```

### Documentation

`SubmitterBase<TModel>` is the proposed engine base type, attached through the manager's public `submitter` property. A jivs-dom API specialization may supply reusable request orchestration. The application subclasses the appropriate base to provide the Model, request, response handling, and success behavior. `submit()` verifies it is the manager's own instance and runs one attempt at a time.

| Customization point | Description |
| --- | --- |
| `createModel()` | Creates the Model that `ModelWriter` fills when the workflow needs one. |
| `validateModel(model)` | Optional business validation; may be asynchronous and returns application errors. |
| External issue handling | Supplies the policy for converting / presenting business or server issues through the external-issues path. |
| `submitModel(model)` | Sends the request and delegates response handling. |
| `onSucceeded(model)` | Application success behavior. |
| Writer creation | Overrides a writer-creation/configuration step when a custom writer is required; otherwise uses `ModelWriter`. |
| Retry limit | Uses the agreed configuration mechanism for the retry limit; default is five retries after the initial attempt. |
| Non-validation failures | Application-owned handling; the submitter workflow shows a black-box failure boundary. |

`submit()` returns `Promise<SubmitResult>`, whose `status` is a `SubmissionStatus` enum member. It resolves with ordinary validation blocks or an in-progress status; unexpected failures and retry exhaustion reject as planned. Exact result and error types remain open.

### Customization points

| Point | How the application customizes it |
| --- | --- |
| Model creation and writing | Overrides `createModel()` and, if needed, supplies a custom writer. |
| Business validation | Overrides an optional asynchronous validation hook; no Model is required if the hook is absent and the request does not need one. |
| Request and response | Implements request serialization, transport, response classification, and server contract. |
| Server validation format | Restores a Jivs Validation Payload or supplies the application's external-issue policy. |
| Success | Implements the success action. |
| Non-validation failures | Handles them according to application policy. |
| Retry and concurrency | Selects supported settings; the submitter owns its shared attempt guard. |

---

## W05 — Client API submission, non-Jivs server (A02)

### Intro

The same client flow as W04, but the server uses another validation system and returns errors in its own format. The Jivs external issue converter turns them into Jivs issues so the existing validation presentation, including the Validation Summary, displays them.

### Diagram

```mermaid
flowchart TD
    A["submit()<br/>Validate, Model, optional business validation"] --> B["Send API request"]
    B --> C{"Response"}
    C -- Success --> D["onSucceeded()"]
    C -- Server errors --> E["Provide external issues to Jivs"]
    E --> F["SubmissionStatus.ServerBlocked"]
    C -- Other failure --> G["Application-owned failure handling"]
```

### Mock code

```ts
class PersonSubmitter extends ApiSubmitterBase<Person>
{
    protected createModel(): Person
    {
        return {};
    }

    protected async submitModel(model: Person): Promise<void>
    {
        const response = await sendPersonRequest(model);
        if (isServerValidation(response))
            this.valueHostsManager.addExternalIssuesFound(
                response.errors,
                personServerIssueConverter,
                false
            );
        else
            await this.handleOtherResponse(response);
    }

    protected onSucceeded(model: Person): void { showSaved(model); }
}

const personServerIssueConverter = new PersonServerIssueConverter();
// personVhm is the manager retained by the Person form's PageInitializer.
personVhm.submitter = new PersonSubmitter();
```

### Documentation

`ValueHostsManager.addExternalIssuesFound()` is proposed to have overloads:

1. Accept an array of `IssueFound` objects, preserving the existing use case.
2. Accept serialized application errors, an array, or an object, plus a companion `externalIssueConverter: IExternalIssueConverter`, which converts them to Jivs issues and applies the converter's message handling, including HTML encoding. Conceptually:

   ```ts
   addExternalIssuesFound(
       externalErrors: string | unknown[] | object,
       externalIssueConverter: IExternalIssueConverter,
       determinedLocally: boolean,
       options?: ValidateOptions
   ): boolean;
   ```

This keeps conversion and the desired external-issue behavior close to Jivs, while allowing different converters for server errors, client business errors, and special cases. The converter contract already described in [Submission_planning.md](./Submission_planning.md) accepts serialized or decoded error data and returns `IssueFound[]`. The exact overload parameter order and how locality/options fit alongside the converter remain to be designed. The manager currently accepts `IssueFound[]` only; the overload is a proposal, not current API.

### Customization points

| Point | How the application customizes it |
| --- | --- |
| Server contract | Implements response handling for its server's status codes and error shape. |
| External errors | Supplies the appropriate `IExternalIssueConverter` for this source. |
| Business errors | May use a different converter from the server-error converter. |
| Issue presentation | Converter handles message mapping/localization and HTML encoding. |
| Success and other failures | Application-owned success and non-validation failure behavior. |

---

## W06 — Native form-post submission (A03)

### Intro

The browser posts the form natively and receives a server-generated page. Jivs validates before the post, writes the captured state into the form, and then lets the browser continue. If the server rejects the data, the returned page runs W03. This is the submission companion to W02 and W03.

### Diagram

```mermaid
flowchart TD
    A["User clicks submit"] --> B["jivs-dom intercepts the submit event"]
    B --> C["submit(): validate, optional business validation"]
    C --> D{"Saving allowed?"}
    D -- No --> X["Stay on page<br/>Issues are shown"]
    D -- Yes --> E["Capture state into the form"]
    E --> F["Resume the native post<br/>requestSubmit()"]
    F --> G{"Server outcome"}
    G -- Success --> H["Server-chosen page"]
    G -- Validation blocked --> I["Returned page runs W03"]
```

### Mock code

```html
<form id="personForm" method="post" novalidate>
    <!-- editors -->
    <button type="submit" data-jivs-role="submit">Save</button>
</form>
```

```ts
class PersonPostPageInitializer extends PersonRestoredPageInitializer
{
    protected createSubmission(): ISubmitter
    {
        return new PersonNativeSubmitter();
    }
}

const personVhm = new PersonPostPageInitializer(
    jivsServices,
    capturedState,
    serverIssues
).execute();
```

This example initializes a restored page. An initial page uses a `ServerPageInitializerBase` subclass instead.

With business validation:

```ts
class PersonNativeSubmitter extends NativeFormSubmitter<Person>
{
    protected createModel(): Person { return {}; }
    protected async validateModel(model: Person): Promise<PersonError[]>
    {
        return checkPerson(model);
    }
}

```

### Documentation

`NativeFormSubmitter` is a jivs-dom `SubmitterBase` specialization that does not send a request. When the application assigns it to `vhm.submitter`, a form presentation registered for the `submit` role (the `NativeSubmit` presentation) binds one submit listener to the form. A button not registered as a `submit` role is application-managed: the listener ignores it.

| Customization point | Description |
| --- | --- |
| Model and business validation | The application overrides the Model and validation steps only when it configures client business validation. Otherwise no Model is created; the browser posts its controls. The application ensures any checked Model agrees with the posted controls. |
| Editor submission | jivs-dom owns the form binding and resumes the browser post after pre-submission succeeds. |
| Submit control | Registers participating controls with the `submit` role; unregistered submitters remain application-managed. |
| Issue handling | Supplies a suitable `IExternalIssueConverter` for business errors. |
| Manager lookup | Uses the same manager-owned `submitter` property as API submission. |
| Non-validation failures | Application-owned; details remain outside this workflow sketch. |

The workflow validates the whole manager whichever button, or no button, started the post. It captures state into the `_jivsCapturedState` input prepared by page initialization immediately before resuming the post, holds the one-attempt guard through `requestSubmit()`, and then releases it, because the browser does not report the server response. The application must make sure editor changes reach Jivs before submission. Calling `form.submit()` directly bypasses the binding.

### Customization points

| Point | How the application customizes it |
| --- | --- |
| Native submit binding | Selects/registers the jivs-dom submit presentation and participating controls. |
| Client business checks | Supplies a Model and async validation hook only if needed. |
| External business errors | Chooses an `IExternalIssueConverter`. |
| Captured-state transport | Uses the reserved hidden field and server-specific page generation. |
| Submission triggering | Uses managed form submit controls or keeps unusual triggers application-managed. |

---

## W07 — Node.js server processing

### Intro

The server receives an API request (W04) or a posted form (W06), independently validates it with Jivs, optionally runs business validation, performs the operation when permitted, and prepares the response. It does not trust the client's validation. Non-Node.js servers are not covered by a Jivs package; they follow the server-side guidance and send errors in their own format (W05).

### Diagram

```mermaid
flowchart TD
    A["Request received"] --> B["Prepare values<br/>(JSON or posted form)"]
    B --> C["Server validation with Jivs"]
    C --> D{"Saving allowed?"}
    D -- No --> X["Validation result"]
    D -- Yes --> E["Optional business validation"]
    E --> F{"Saving allowed?"}
    F -- No --> X
    F -- Yes --> G["Perform operation"]
    G --> H{"Operation outcome"}
    H -- Success --> I["Success response"]
    H -- Validation issues --> X
    H -- Other failure --> J["Application-owned failure handling"]
    X --> K["Response: Jivs payload<br/>or page with captured state"]
```

### Mock code

API request:

```ts
app.post('/api/person', async (req, res) => {
    const result = await processSubmission(
        jivsServices,
        services => new PersonFormRules(services),
        { dictionary: req.body },
        {
            modelFactory: () => ({} as Person),
            businessValidator: async model => await checkPerson(model),
            operation: async model => { await savePerson(model); }
        });

    switch (result.status) {
        case ServerSubmissionStatus.Succeeded:
            res.status(200).json({});
            break;
        case ServerSubmissionStatus.ValidationBlocked:
            res.status(422).send(result.validationPayload);
            break;
        case ServerSubmissionStatus.OtherFailure:
            handleApplicationFailure(result);
            break;
    }
});
```

Posted form:

```ts
app.post('/person', async (req, res) => {
    const result = await processSubmission(
        jivsServices,
        services => new PersonFormRules(services),
        { formData: req.body },
        { capturedState: req.body._jivsCapturedState, operation: savePerson });

    if (result.status === ServerSubmissionStatus.ValidationBlocked)
        return res.render('person', {
            capturedState: result.capturedState,
            serverIssues: result.validationPayload
        });
    res.redirect('/person/saved');
});
```

### Documentation

`processSubmission(services, createRules, source, options?)` is one possible server-side wrapper, not yet a decided API. It returns `Promise<ServerSubmissionResult>`. Failure details remain application-owned and are not expanded here.

| Parameter | Description |
| --- | --- |
| `services` | Required. Jivs services configured for server use. |
| `createRules` | Required. Factory for the same rules the client uses. |
| `source` | Required. The request data: `{ dictionary }` for JSON, or `{ formData }` for a posted form. A matching Reader loads it. |
| `options.capturedState` | Optional. The client's captured state, returned unchanged in the result for a page response. It is not a substitute for server validation. |
| `options.modelFactory` | Optional. Creates the Model for business validation or the operation. |
| `options.businessValidator` | Optional. Same contract as the client's; errors are converted with `options.businessIssueConverter`. |
| `options.operation` | Optional. Performs the work once validation permits it. A thrown error is an operational failure; the function can also return issues. |

| Result property | Description |
| --- | --- |
| `status` | A `ServerSubmissionStatus` enum member such as `Succeeded` or `ValidationBlocked`. |
| `validationPayload` | A string from `toValidationPayload()`, present when validation is blocked. |
| `capturedState` | The submitted captured state, returned unchanged when supplied. |

The response contract, including status codes and the safe encoding of values placed in a generated page, is the application's.

```ts
enum ServerSubmissionStatus
{
    Succeeded,
    ValidationBlocked,
    OtherFailure
}
```

### Customization points

| Point | How the application customizes it |
| --- | --- |
| Request data | Supplies decoded API data or posted form values through the appropriate Reader. |
| Rules | Uses server-appropriate rules/services and independently validates the request. |
| Business validation and operation | Keeps application business checks and the actual operation application-owned. |
| Response | Chooses API payload or generated-page response and its transport encoding. |
| Non-validation failures | Application framework/policy handles them; this workflow does not prescribe presentation. |

---

## Decisions recorded

### Q06 — External issue conversion at the manager boundary

**Peter's decision:** Overload `ValueHostsManager.addExternalIssuesFound()`. One overload accepts `IssueFound[]`; another accepts serialized application errors, an array, or an object, and a companion `externalIssueConverter: IExternalIssueConverter`. This puts Jivs-defined conversion and behaviors close to Jivs while allowing distinct converters for server errors, client business errors, and special cases. The exact overload signature and how the converter composes with existing locality/options parameters remain open.

### Q13 — Initial-value source and Reader

**Peter's direction:** For now, keep a generic source parameter out of the base initializer constructor. A subclass that needs a source can accept it in its own constructor; the subclass determines which Reader to use. Configured services still come through the base constructor, while abstract methods supply rules and a submitter when configured.

## Current question

### Q07 — Supplying per-page inputs to the initialization class

The page-initialization base class takes configured services in its constructor and exposes `execute()`. Q13 establishes that subclasses accept any initial-value source they need and determine the Reader; the base has no generic source parameter for now. T06 places captured state and server issues in the restored-page constructor. How should any other per-page inputs be supplied? The class should avoid callback functions nested in options, and the server-page specialization needs to add `capturedState` while reusing the base manager-construction method.


---
## Design directions from Peter's brainstorming

These are carried into the sketches as working directions. Items called out as considerations still need discussion.

- Use an abstract page-initialization base class with configured services in its constructor and an `execute()` method that returns the manager. Use abstract methods for rules and submission-object creation. A subclass accepts any initial-value source it needs and determines the Reader; the base constructor has no generic source parameter for now. Prefer abstract customization methods over callback functions nested in options objects.
- Wrap `new ValueHostsManager(config)` in an overridable method that accepts the complete manager configuration. A server-page specialization can add `capturedState` without duplicating manager construction. `DomPageInitializerBase` separately exposes overridable installation and dispatcher-attachment steps.
- Treat client-only startup as the baseline workflow; server-generated-page startup specializes it. Place engine-level initialization through manager creation in jivs-engine, then extend it with DOM installation and editor initialization in jivs-dom.
- Put `ISubmitter` / `SubmitterBase` in jivs-engine because the manager owns the attached submitter property. Keep page initialization as a standalone workflow class, not an interface-attached object. API/native-post and server-page integrations may specialize it in jivs-dom.
- Show direct Jivs composition as well as workflow-assisted code so developers understand both how to achieve the goal and what the helper contributes. Include a customization-points table for every workflow.
- Treat operational and other non-validation failures as application-owned black boxes in workflow diagrams.
- Show the application retaining each `ValueHostsManager` under its own form-specific reference; Jivs does not provide a form-to-manager registry.
- Use enum members for public status and outcome values rather than strings.
- Consider whether public function names should use a `jivs` / `jivs.` prefix.

---

## Review: proposed changes and actions

These are review items, not changes to the workflows or settled answers. Record resolved decisions in the relevant workflow or planning text so they survive removal of this review section. The T numbers below are local to this review; similarly numbered items in other planning documents are separate.

### T01 — Initializer inputs and ownership (W01–W03)

**Proposed:** Initializers receive configured services and obtain rules and a submitter through customization steps. W01 also needs an initial-value source; W02 obtains its element registry during installation rather than receiving it as source data.

**Resolved:** Configured services go through the base constructor; abstract methods supply rules and a submitter when configured. For now, the base has no generic source parameter: a subclass accepts a source in its own constructor only when it needs one and determines the Reader (Q13). W01 shows a Model source; W02 obtains its element registry during installation and takes no source argument. Q07 remains open for other per-page inputs.

### T02 — Initializer installation flexibility (W01)

**Proposed:** The workflow class may use the longer `FormInstaller` sequence for flexibility, while direct composition retains `FormInstaller.install()`.

**Resolved:** `DomPageInitializerBase` uses separate overridable steps for creating and running the installer and for attaching dispatchers. Direct composition retains the static `FormInstaller.install()` convenience method. Exact extension-point signatures remain to be designed.

### T03 — Reinitializing replaced DOM (W01)

**Proposed:** Add a client-rendered form-reinitialization workflow for replacing editors while retaining the existing manager, likely without a wrapper class.

**Resolved:** W08 covers form reinitialization through direct `FormInstaller` and Reader or Writer composition. It documents value-source choices, the replacement filter, and when to call `valuesInitialized()`; W01 no longer presents the filter as initial-page guidance. A `DomChangedInitializerBase` and concrete convenience variants are now under consideration; their API remains open.

### T04 — Retaining a manager on the form (W01)

**Proposed:** An application could associate the manager with its form so descendants can find it.

**Resolved:** See [Submission_Planning](./Submission_planning.md#proposed-dom-container-to-manager-lookup)

### T05 — Initial server-page initializer (W02)

**Proposed:** `ServerPageInitializerBase` creates the registry during installation, obtains the container through manager configuration, and defaults to `ServerPageValuesReader`.

**Resolved:** W02 uses `ServerPageValuesReader` by default and shows manager creation before container resolution and installation. The existing Reader supports initial pages without captured state as well as restored pages; W02 requires configured services but no editor-value source or container element in the constructor.

### T06 — Restored-page subclass and naming (W03)

**Proposed:** A restored-page initializer specializes `ServerPageInitializerBase` and receives captured state and server issues from the generated page.

**Resolved:** Use `RestoredPageInitializerBase` and `PersonRestoredPageInitializer`. The restored-page base extends `ServerPageInitializerBase` and receives configured services, the captured-state string, and server issues. An empty captured-state string throws rather than selecting initial load; initial pages use W02's server-page initializer. A non-empty state that cannot be restored also throws.

### T07 — Hidden fields and server handoff (W02, W03, W06)

**Proposed:** Remove `_jivsServerIssues` if the server passes issues through the generated script. Create `_jivsCapturedState` initially empty as an immediate form child, then populate it just before a native post.

**Resolved:** `ServerPageInitializerBase` expects a native HTTP form: use the resolved container if it is a form, otherwise use its closest form ancestor, and throw if none exists. It creates `_jivsCapturedState` as an immediate form child when absent or reuses the existing input, initializing it empty. Native submission fills it with the latest state before posting. The server returns that state unchanged to the restored initializer, whose inherited setup prepares an empty input for the next post. Server issues are supplied to the restored initializer rather than a `_jivsServerIssues` hidden input. Per-page strings must be safely serialized for their delivery to client code.

### T08 — Restored server issues and converters (W03)

**Proposed:** A restored-page initializer supplies an external issue converter for non-Jivs server errors.

**Resolved:** W03 restores a server-generated page, not an API response. Its application subclass must provide an `IExternalIssueConverter` for server issues, even though a particular restored page may have no issues. When supplied, the serialized issues are passed to the proposed `addExternalIssuesFound()` overload with the converter and `determinedLocally: false`. Q06's converter overload accepts serialized strings, arrays, and objects. W09 identifies a future restored-page variation for a Node.js server using Jivs.

### T09 — Restored behaviors and culture (W03)

**Proposed:** Behaviors round-trip inside captured state, rather than being supplied separately; an active-culture override may be an optional constructor input.

**Resolved:** Behaviors, including active culture, round-trip in captured state through the planned extension; the standard initializer has no separate behaviors or culture-override parameter. The captured culture is established before reading editors. Older states without it use the rules culture, then the culture-service default. Applications with unusual requirements may customize initialization.

### T10 — Submission workflow hierarchy (submission intro, W04–W07)

**Proposed:** Share pre-submission work in `SubmitterBase`, extend it for result handling and API submission, specialize native form posts separately, and consider a Node.js submitter based on result handling.

**Action:** (OBSOLETE) Start with the concrete responsibilities and extension points of `JivsClientSubmitBase`, then map them onto the proposed hierarchy and package ownership. Discuss whether separate result-handling and API bases earn their extra layer, and whether server-side result handling really shares enough with client HTTP responses to inherit it. Align the overview, names, diagrams, and examples only after those boundaries are clear.

The [W10 direction](#w10--client-api-submission-outer-workflow) supersedes this action plan.

### T11 — API request and result orchestration (W04–W05)

**Proposed:** The application hook performs the API call and returns a response; the workflow handles the response through companion methods rather than putting the entire workflow in `submitModel()`.

**Action:** Rebuild W04 and W05 from the starter helper's sequence: validate, create/write the Model, run business validation, call `saveModel`, handle a thrown request failure, classify HTTP failure, handle server issues, and invoke success using the returned Model or submitted Model. Show the starter's `SaveModelResponse` as prior art, not a mandatory raw HTTP response or final contract. Preserve planned async validation, outcomes, and retries rather than copying the helper unchanged.

### T12 — External business and server errors (submission intro, W04–W07)

**Proposed:** Business-validation errors and server errors can have different shapes and therefore need separate converters.

**Action:** Show where each converter is supplied and when its issues are locally or externally determined, including the native-post and server-side paths where applicable. Keep Q06's two manager overloads distinct, use the same converter naming throughout, and preserve the decision that non-blocking warnings do not automatically stop submission.

### T13 — Freshness, concurrency, and outcomes (submission intro, W04–W06)

**Proposed:** Compare ValueHost change counters across asynchronous pre-submission work and retry a limited number of times.

**Action:** Reconcile the sketches with the planning decisions: whole-manager validation, bounded retries before handoff, one active attempt, explicit blocked/in-progress outcomes, and rejection plus notification for exhausted retries or unexpected pre-submission failures. Show where checks occur and avoid implying an in-flight request can be undone or retried merely because values subsequently change.

### T14 — Non-validation failure handling (submission intro, W04–W07)

**Proposed:** Request exceptions, HTTP failures, and server-side failures may be logged and may produce a user-facing Jivs issue; application-specific handling remains important.

**Action:** Discuss the boundary between reusable failure hooks, optional boilerplate messages, and application policy. Keep diagrams' non-validation outcomes concise, but distinguish request failures from HTTP and validation responses in the API workflow. Reconcile this with the existing planning decisions that require logging and a user-facing issue for unexpected pre-submission failures and retry exhaustion.

### T15 — Native form submission (W06)

**Proposed:** An HTTP form submitter shares pre-submission steps but hands off to the browser; it does not process the returned page as an API response.

**Action:** Adapt W06 to the agreed hierarchy and names. Keep the existing event-binding and `requestSubmit()` behavior, including the one-attempt guard and submitter control, and show that a Model is unnecessary when business validation is absent. Align captured-state field creation and population with T07 and the restored initializer with T06.

### T16 — Node.js server workflow (W07)

**Proposed:** A server-side workflow validates independently, runs optional business validation and the save operation, then prepares a response; `NodeJsSubmitterBase` is a possible specialization.

**Action:** Revisit the current `processSubmission()` examples alongside the proposed class, rather than assuming either is final. Discuss which responsibilities can be shared with client submission and which are server-specific, including request decoding, independent validation, payload creation, returning captured state unchanged for a page response, and framework-owned response generation. Cover both API and form-post examples.