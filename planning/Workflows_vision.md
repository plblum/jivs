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
- `IssueFound.type` may be `Validation` or `Failure`; when omitted, it means `Validation`. Omit it for ordinary validation issues to keep payloads compact. Consumers must treat omitted `type` and explicit `Validation` identically, and can identify non-validation errors by checking for `Failure`.
- When a workflow or converter creates an `IssueFound` from a non-validation error, set `type` to `Failure`. Do not set it merely because an issue is external; `addExternalIssuesFound()` does not infer it.
- Represent public outcome/status values with enums rather than string literals.

| # | Workflow | Main Jivs entry point |
| --- | --- | --- |
| W01 | Page Initialization: client-rendered page | `PageInitializerBase` base workflow and direct `FormInstaller` / Reader composition |
| W02 | Page Initialization: server-generated initial page | DOM-specific `PageInitializerBase` variation |
| W03 | Page Initialization: server-generated restored page | DOM-specific `PageInitializerBase` variation with captured state |
| W04 | Client API submission, Jivs server (A01) | `SubmitterBase` variation |
| W05 | Client API submission, non-Jivs server (A02) | `SubmitterBase` variation with external issue handling |
| W06 | Native form-post submission (A03) | Submission preparation before an application-owned post |
| W07 | Node.js server processing (V04, V05, R03) | Server-side workflow assistance (shape undecided) |
| W08 | Form reinitialization: client-rendered page | Direct `FormInstaller` / Reader or Writer composition; possible `DomChangedInitializerBase` |
| W09 | Server-generated restored page: Jivs server | Future restored-page variation using a Jivs Validation Payload |
| W10 | Client API submission: outer workflow | Proposed workflows around the application's API call |
| W11 | General server processing | Application-owned validation, operation, and response |

Round Trip (a non-save server operation that regenerates the page) is W03 with no `serverIssues`; it does not need its own section. W08 covers Elements Changed: replacing part of the DOM while retaining the existing manager.

## Proposed object ownership

| Object / responsibility | Proposed package | Notes |
| --- | --- | --- |
| `PageInitializerBase` base class | jivs-builder likely | Abstract workflow object. Receives services, obtains ValueHost rules, executes initialization, and returns a `ValueHostsManager`. It does not need an interface because it is not attached to another object. |
| `DomPageInitializerBase` subclass | jivs-dom | Extends the builder workflow with `FormInstaller`, element collection, and editor initialization. Server-page initialization is a variation of this workflow; jivs-dom can depend on jivs-builder. |
| `DomChangedInitializerBase` | jivs-dom | Possible workflow object for reinstalling elements and initializing their values on an existing manager. Its API and concrete variants remain to be designed. |
| `ISubmitter` / `SubmitterBase` | jivs-engine | The manager owns the attached submitter. |
| API / native-post submission behavior | jivs-dom or application code | The manager-level submission contract is in the engine; HTTP and browser form-post integration may be supplied by jivs-dom. |
| Node.js server processing | Undecided | Keep separate from client DOM workflow and ensure non-Node.js servers remain supported through their own request/response code. |

`PageInitializerBase` receives configured services in its constructor and exposes abstract methods for creating rules and a submission object when configured. The base constructor does not take a generic initial-value source. A subclass that needs a source accepts it in its own constructor and determines which Reader to use. Whether Model creation belongs directly to `PageInitializerBase` or to a composed submitter remains to be resolved.

The application is responsible for handling errors thrown from within any PageInitializer and Submitter classes.

---

## W01 — Page Initialization: Client-rendered page

### Intro

The application builds its page on the client, or serves static HTML. Jivs connects the form's editors and presentation to a `ValueHostsManager` and loads initial values from a model, dictionary, form data, or the editors themselves.

The workflow vision is an abstract `PageInitializerBase` class, likely in jivs-builder, responsible for steps through creating the manager from ValueHost rules. A jivs-dom subclass adds element collection, installation, and editor initialization; jivs-dom can depend on jivs-builder. The ordinary client page is the baseline workflow; server-generated-page initialization specializes it. The base class has no need for the submitter-style interface/manager attachment pattern.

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

    protected createSubmitter(): ISubmitter | null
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
Jivs-dom will provide these `IJivsDomServices` extensions for finding a manager from a DOM element:
```ts
export interface IJivsDomServices {
    /** Associate a manager with its configured DOM container. */
    attachToContainer(valueHostsManager: IValueHostsManager): void;

    /** Find the nearest associated container, starting at the supplied element. */
    getValueHostsManager(element: Element): IValueHostsManager | undefined;
}
```

### Documentation

`PageInitializerBase` is an abstract workflow base class, likely in jivs-builder. Its constructor receives the configured services, and its public `execute()` creates and returns a `ValueHostsManager` using the application-supplied ValueHost rules. When configured, initialization attaches a shared Submitter through `vhm.setSubmitter()`. A subclass accepts any initial-value source it needs and determines the Reader; the base constructor does not require a source. The `createReader` signature shown above is a sketch. `DomPageInitializerBase` (a sketch for a jivs-dom subclass) adds `FormInstaller` and initial editor reading. The exact division of extension points remains to be designed.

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

If provided, `DomChangedInitializerBase` is independent of `DomPageInitializerBase`: it operates on an existing manager rather than creating one. The workflows can share installation logic.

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

In this sketch, `EditorReaderDomChangedInitializer` configures `EditorReader` with `onlyReplacedEditors`; the Reader completes value initialization. Its constructor and extension points are proposed. The independent `DomChangedInitializerBase` uses the supplied manager rather than creating another one or replacing its submitter.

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

The initializer creates the reserved `_jivsCapturedState` hidden input as an immediate child of the form when absent, or reuses the existing input, and initializes it to an empty value. When a native post needs captured state, the application prepares it immediately before posting; its exact integration remains for design.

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

    protected createSubmitter(): ISubmitter | null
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

The restored initializer is used whether or not the server reports issues. Its application subclass must implement the abstract `createExternalIssueConverter()` hook to provide an `IExternalIssuesConverter` for the server's error format; the initializer uses it when issues are supplied.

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

    protected createSubmitter(): ISubmitter | null
    {
        return new PersonSubmitter();
    }

    protected override createElementCollector(): IElementCollector
    {
        return new PersonFormCollector();   // example overrides SimpleDomElementCollector
    }
    protected createExternalIssueConverter(): IExternalIssuesConverter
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

When the server supplies issues, the initializer passes the serialized server errors and the application's converter to the `addExternalIssuesFound()` converter overload, with `determinedLocally: false`. When no issues are supplied, it does not apply server issues. The converter handles the server's error format and conversion failures throw.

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
| Server validation format | The subclass supplies an `IExternalIssuesConverter` for the server's error format. |
| Rules and collector | Same as W02; the returned page can use application-specific implementations. |
| Transport | Server safely serializes strings for the generated script; transport encoding is application-owned. |

---

## W09 — Server-generated restored page: Jivs server

A Node.js server using Jivs can generate a restored page with a Jivs Validation Payload as its server-issues string. A variation of `RestoredPageInitializerBase` would restore the page as in W03, but apply that payload using `fromValidationPayload()` instead of an external issue converter.

This workflow is identified for future design, not included in the current W03 implementation. Its relationship to W03's required converter hook remains to be designed. The existing direction for choosing the payload's HTML encoder is recorded in [Submission planning Q27](./Submission_planning.md#q27--jivs-payload-on-server-page-startup).

---

## Submission workflows intro

Jivs accompanies the application's submission process rather than owning its API call or success action. The application configures a shared Submitter on the manager and obtains a fresh `Submission` for each attempt. The `Submission` itself holds its own state and delegates workflow operations to the shared Submitter, which coordinates concurrency. There is no separate per-attempt record or Jivs-owned context wrapper; application context lives directly on `Submission.context`. W10 describes this client API pattern and the remaining response-contract and lifecycle questions.

The shared `ISubmitter` owns the workflow. Its attempt operations receive the `ISubmission` they operate on so they can update that attempt's state. `ISubmission` is the application's attempt-bound wrapper; its methods delegate to the attached Submitter and pass itself:

```ts
interface ISubmitter {
    startSubmission<TModel, TContext = unknown>(context?: TContext): ISubmission<TModel, TContext>;
    tryResolveValidatedModel<TModel>(submission: ISubmission<TModel>): Promise<void>;
    applyResponse<TModel>(submission: ISubmission<TModel>, response: unknown): void;
    applyError<TModel>(submission: ISubmission<TModel>, error: unknown): void;
    finish<TModel>(submission: ISubmission<TModel>): void;
}

interface ISubmission<TModel = unknown, TContext = unknown> {
    context: TContext | undefined;
    canProceed: boolean;
    error: Error | null;
    model: TModel;
    tryResolveValidatedModel(): Promise<void>; // delegates with this
    applyResponse(response: unknown): void;                      // delegates with this
    applyError(error: unknown): void;                            // delegates with this
    finish(): void;                                               // delegates with this
}
```

`Submission` implements `ISubmission`. The manager retains the shared Submitter non-publicly; applications use `setSubmitter()` to attach it and `startSubmission()` to obtain an `ISubmission`. The Submitter tracks the single guard-owning active `Submission` from creation until `finish()` releases its guard. An overlapping attempt is a distinct wrapper with `canProceed` already false; it does not become the active owner and receives no separate overlap property, synthetic error, or issue. `canProceed` is the attempt-level gate for continuing the application workflow; `ValueHostsManager.doNotSave` remains the separate validation-state flag.

### Broad steps of submission workflows
- **Prepare the client attempt:** Validate the whole manager, resolve the Model from its values, and optionally run business validation. Apply business errors through `addExternalIssuesFound()` with an `IExternalIssuesConverter`. Stop when the resulting validation state blocks saving; non-blocking warnings may continue.
- **Call the API:** The application sends the resolved Model using its own request and transport. The server independently validates it and performs its operation.
- **Handle the response:** The Submission delegates synchronous response checks using the application's contract and pre-parsed response data. Unacceptable HTTP statuses and identified failures block progression; a subclass chooses whether an identified failure should also be presented through `applyError()`. Extracted issues, including warnings, are applied and keep the user on the current page. The application owns the success action, other failure handling, and any additional diagnostic logging.
- **Finish the attempt:** Always call `finish()` in a `finally` block that begins immediately after `startSubmission()` and includes the initial `canProceed` check, preparation, and every early return. This applies to overlapping and preparation-blocked attempts too; only the guard-owning attempt releases the shared guard.

### SubmitterBase notes
- Before submission, the shared workflow checks for ValueHost changes during asynchronous work and restarts stale preparation a limited number of times.
- Business validation errors are likely not `IssueFound` objects. Their converter may differ from one used for validation errors returned by a non-Jivs server, because the two error formats can differ.

---

## W10 — Client API submission: outer workflow

### Intro
Jivs accompanies the application's existing submission process. It validates the manager, resolves a Model from its values, runs any configured business validation, and helps present validation-related results from the server. The resolved model is very important. Its the one to pass along to your API call, because it was validated. Do not submit another model.

The server independently validates the request.

The application owns the surrounding process: when and how to call its API, its response contract, success behavior, other failure handling, and any additional diagnostic logging. Jivs logs response-blocking decisions and operational errors through its logging service. The response-processing workflow uses application-supplied knowledge of the response format and handles its checks internally. The application supplies the Model resolved by Jivs to the API rather than independently assembling the submitted values.

The application configures one shared Submitter on the manager. For each attempt, `startSubmission()` returns a fresh `Submission` that holds the attempt's state and delegates its operations to that Submitter, passing itself as the attempt. The application uses the Submission, not the shared Submitter, around the API call.
```ts
class Submission<TModel, TContext> implements ISubmission<TModel, TContext>
{
    constructor(private readonly _submitter: ISubmitter)
    {
    }
    public get context(): TContext | undefined { /* attempt state */ }
    public set context(value: TContext | undefined) { /* attempt state */ }
    public get canProceed(): boolean { /* attempt state */ }
    public set canProceed(value: boolean) { /* attempt state */ }
    public get error(): Error | null { /* attempt state */ }
    public set error(value: Error | null) { /* attempt state */ }
    public get model(): TModel { /* attempt state */ } // available when preparation allows saving
    public set model(value: TModel) { /* attempt state */ }
    // plus methods of ISubmission
        // before API call
    public tryResolveValidatedModel(): Promise<void> { /* _submitter.tryResolveValidatedModel(this) */ }
        // after API call with its response
    public applyResponse(response: unknown): void { /* _submitter.applyResponse(this, response) */ }
        // in a catch block
    public applyError(error: unknown): void { /* _submitter.applyError(this, error) */ }
        // in a finally block
    public finish(): void { /* _submitter.finish(this) */ }
}
```

`Submission` implements `ISubmission` and is distinct from the shared `ISubmitter`: its methods delegate with the `Submission` itself identifying the attempt. Its Model, `canProceed` state, error, and optional context belong to that `Submission`, not a separate record or a shared mutable current-attempt slot. The Submitter tracks which `Submission` owns its guard. Its properties are writable so Submitter implementations can update attempt state. The Model getter is non-nullable and throws if no Model has been resolved. Call `tryResolveValidatedModel()` once per attempt; repeated calls are a programming error and are not guarded internally.

We provide base classes of `ISubmitter` that know how to implement specific workflows underneath. The user must have:
- subclassed a base Submitter class
- implemented abstract methods designed to ensure they supply their specific solutions, each often requiring another class to be created
- sometimes override methods
- plugged their Submitter into ValueHostsManager using `setSubmitter()`, typically through the protected `createSubmitter` method on `PageInitializerBase`.

> There really are a lot of possible steps to get this setup! The user is creating class after class and plugging in parts without necessarily a good knowledge of the shape of jivs objects. Our attempt to hand-hold them with abstract methods may help with the shape of those objects, but this is still real work.

### Diagram

```mermaid
flowchart TD
    A["Start submission"] --> B["Resolve validated model workflow"]
    B --> C{"Saving allowed?"}
    C -- No --> D["Return without calling the API"]
    C -- Yes --> E["Application calls its API"]
    E -- Response --> R["Jivs response workflow<br/>uses application response rules"]
    R -- Issues found --> F["Jivs applies issues;<br/>keeps attempt on current page"]
    R -- HTTP status rejected --> G["Block; log Info;<br/>no Jivs issue"]
    R -- Other response failure --> J["Block; subclass may call applyError"]
    R -- Success --> S["Application handles success"]
    E -- Request throws --> T["Application extracts any response;<br/>otherwise calls applyError"]
    T -- Response --> R
    T -- Operational error --> O["applyError reports configured issue"]
    G --> I["Finish the attempt"]
    J --> I
    O --> I
    F --> I
    S --> I
```

### Mock code

```ts
async function submitPerson(applicationContext?: unknown): Promise<void>
{
    const submission = vhm.startSubmission<Person>(applicationContext);
    try {
        if (!submission.canProceed)
            return;
        await submission.tryResolveValidatedModel();
        if (!submission.canProceed)
            return;
        try {
            const response = await APIcall(submission.model);
            submission.applyResponse(response);
            if (submission.canProceed)
            {
                // success!! take your success action
                return;
            }
            // canProceed = false means the response path must not run success behavior
        }
        catch (error) {
            submission.applyError(error);
        }
    }
    finally {
        submission.finish();
    }
}
```

The response workflow performs its checks using the application's response contract; those checks are not written into the outer workflow. `applyResponse()` is synchronous and expects response data to be ready for inspection. If an HTTP client throws an error carrying a response, the application extracts and prepares that response before passing it to `applyResponse()`. `applyError()` synchronously records operational errors and does not throw.

### Documentation

The outer workflow coordinates existing workflows rather than exposing every internal step:

1. **Before the API call:** `startSubmission(context?)` creates an attempt object. Its `tryResolveValidatedModel()` represents [R01 — Client Pre-Submission](./Submission_planning.md#r01--client-pre-submission). It validates the whole manager, prepares a Model when needed, and runs optional business validation. Optional per-attempt context is available as `submission.context` to Model resolution without being stored on the shared Submitter. It applies business issues and permits non-blocking warnings. It also checks for changed values during asynchronous work and retries stale preparation within the planned limit. A caught operational error takes precedence over staleness and stops retries.
2. **Application API call:** If `submission.canProceed` is false, the caller returns without invoking the API. Otherwise, the application sends the resolved Model in its own request without needing a non-throwing wrapper.
3. **After the API call:** `applyResponse()` is synchronous and uses the application's response contract before allowing success. An unacceptable HTTP-like status stops processing and logs an Info entry; it does not add a Jivs issue. `handleResponseFailure()` identifies other application-specific failures; the subclass may call `applyError()` when it wants Jivs to present the configured failure issue. `handleIssuesFound()` applies converted server issues and stops progression when issues are found, including warning issues that should remain visible on the current page. The application extracts a response from a thrown HTTP-client error, if applicable, and passes it to `applyResponse()`; other request errors go to `applyError()`. The application handles success.
4. **Cleanup:** `startSubmission()` creates the attempt and synchronously checks the shared guard. If no attempt is active, the Submitter records this `Submission` as guard owner before returning. If another attempt already owns the guard, the new `Submission` has `canProceed` set to false; it receives no overlap property, synthetic error, or issue, and cannot release the active attempt's guard. The caller checks `canProceed` before preparation and must put that check, preparation, and the subsequent operation inside a `try` whose `finally` calls `finish()`, including for blocked attempts. `finish()` releases the guard only when called for its owner. Call `tryResolveValidatedModel()` once per attempt; repeated calls are a programming error and are not guarded internally.

Handled preparation failures, including retry exhaustion, resolve with `canProceed` false and a user-facing failure issue. Jivs-owned submission catches expose an `Error` on the attempt. Manager validation retains responsibility for errors it handles. Response extraction is synchronous and may throw for an unrecognized response; callers must not run success behavior unless `canProceed` remains true.

The workflow keeps the application's API call visible and avoids requiring the caller to spell out Jivs validation and response-processing steps. Native form posts and server-side processing have different handoffs and will be considered in their own workflows.

### Customization points

| Point | How the application customizes it |
| --- | --- |
| Model and business validation | Supplies Model creation and any business checks; Jivs resolves the Model's values from the manager. |
| Request and response | Owns the API call and supplies the response-specific knowledge used by the response workflow. |
| Validation format | Supplies conversion for its server's errors or uses the Jivs Validation Payload path. |
| Success and failure | Owns success behavior, other failure handling, and additional diagnostic logging; Jivs can present a configured general failure message. |

### `tryResolveValidatedModel()` workflow

The workflow validates the manager, resolves a Model, and optionally runs business validation. The protected methods below show where an application supplies or replaces behavior; their names, signatures, and abstract-versus-overridable status remain for design.

```text
tryResolveValidatedModel():
    validate the manager
    if validation blocks saving: set canProceed = false and return
    model = resolveModel(submission)    // application context is submission.context
        default: createModel() and populate it with createModelWriter()
    errors = validateBusinessModel(model)    // optional
    if errors were returned:
        use addExternalIssuesFound with an IExternalIssuesConverter resolved using createBusinessIssueConverter()
    if the resulting validation state blocks saving: set canProceed = false and return
    store the resolved model on the submission
```

| Proposed protected method | Customization |
| --- | --- |
| `resolveModel()` | Replace the entire conversion from manager values to a Model. The default uses the following Model and Writer steps. |
| `createModel()` | Supply the destination Model; the planned default is a plain object. |
| `createModelWriter()` | Supply a custom Writer; the default uses `ModelWriter`. |
| `validateBusinessModel()` | Optionally perform application business validation on the resolved Model, asynchronously when needed. |
| `createBusinessIssueConverter()` | Supply an `IExternalIssuesConverter` for business-validation errors. A Jivs converter is planned for errors already shaped as `IssueFound[]`. |

The shared Submitter also owns the guard, whole-manager blocking checks, freshness checks, and retries described above; these are not application methods in this sketch. The attempt retains its guard until the caller invokes `finish()` in `finally`, whether preparation allows or blocks saving. Handled preparation failures and retry exhaustion block the attempt and produce a user-facing failure issue.

The optional context is supplied when `startSubmission()` creates the attempt and stored on `submission.context`. It is available to Model resolution and its default creation/Writer steps. The same context is available on retries; ValueHost change tracking does not detect changes inside it, so the application must supply stable context for the attempt. The application is also responsible for validating any additional data it adds to the Model.

### `applyResponse()` workflow

`ApiSubmitterBase.applyResponse()` is synchronous. The application owns the request and must pass response data that is already available for inspection; the method does not parse or consume a Fetch response body.

```text
applyResponse(response):
    if isHttpStatusError(response):
        canProceed = false
        log Info and return
    if handleResponseFailure(response):
        canProceed = false
        log Info and return
    if handleIssuesFound(response):
        canProceed = false
        log Info
```

| Current protected method | Behavior/customization |
| --- | --- |
| `tryGetHttpStatus()` | Recognizes an HTTP-like object structurally when it has numeric `status` and also has `statusText` and `url`. It does not depend on the global `Response` constructor. |
| `acceptedHttpStatusCodes()` | Returns `[200, 201, 422]` by default. Override to change the accepted status codes. Acceptance only allows later response handling; it does not mean the operation succeeded. |
| `httpResponseAccepted()` | Checks whether a status appears in `acceptedHttpStatusCodes()`. |
| `isHttpStatusError()` | Uses the status helpers above. An unacceptable status blocks processing and logs Info without adding an `IssueFound`. If the response is not recognized, the default throws and the subclass must override this method. |
| `handleResponseFailure()` | Abstract application-specific check for a non-validation failure. Returning true blocks progression. The subclass chooses whether to call `applyError()` to add the configured user-facing failure issue. |
| `extractIssuesFromResponse()` | Abstract synchronous extraction of `unknown[]`, or `null` when there are no issues. The application must prepare any response data before calling `applyResponse()`. |
| `createResponseIssuesConverter()` | Abstract converter provider; return `null` when extracted values are already `IssueFound[]`. |
| `handleIssuesFound()` | Applies every non-null array with `addExternalIssuesFound()`. An empty array also counts as found, and warning-only issues block `canProceed` so they remain visible on the current page. Override this method for a different response format or application policy. |

The order is intentional: rejected HTTP status is handled before application failure and validation hooks; a true result from `handleResponseFailure()` also stops before issue extraction. For response-bearing errors thrown by an HTTP client, the application extracts and prepares the response first, then calls `applyResponse()`. Other request errors use `applyError()`. The success action belongs to the application and runs only when `canProceed` remains true.

The base logs Info when status, failure, or extracted issues block progression. `applyError()` is a separate synchronous, non-throwing path that records and logs the operational error at Error level, then reports the configured failure issue; the application remains responsible for any additional diagnostics.

### `applyError()` workflow

`applyError()` is a local, synchronous, non-throwing handler for an operational error. It records the error on the attempt, blocks saving, and reports the configured failure issue. It does not inspect or extract a response.

```text
applyError(error):    // operates on this submission's state
    record error
    block this attempt
    report the configured failure issue
```

Some HTTP clients reject their request promise when the server returns a non-success status, even when that response contains validation errors. If the caught error carries a response, the application extracts and prepares its data, then calls `applyResponse()` so the response contract can be applied. Otherwise, the application calls `applyError(error)`. The caller's success action is never run from the error path. Jivs logs the operational error at Error level; the application remains responsible for any additional diagnostics.

---

## W04 — Client API submission, Jivs on Node.js server (A01)

### Intro

The application keeps its existing page and API submission process. Jivs validates and resolves the Model from the manager before the application sends it. The Node.js server independently validates the request. When its response contains a Jivs Validation Payload, the client restores the server's validation issues into the existing manager.

This is the Jivs-server variation of [W10](#w10--client-api-submission-outer-workflow). A `NodeJsApiSubmitterBase` specialization that replaces non-Jivs issue conversion with Jivs payload handling remains a proposal; it is not part of the current `ApiSubmitterBase`. The application owns the API call, response contract, success action, and any additional diagnostic logging; the submitter provides the Jivs-specific preparation and response workflows.

### Diagram

```mermaid
flowchart TD
    A["Resolve validated Model"] --> B{"Saving allowed?"}
    B -- No --> C["Stay on page"]
    B -- Yes --> D["Application calls its API"]
    D -- Response --> E["Apply response using application contract"]
    E -- HTTP status rejected --> G["Block; log Info;<br/>no Jivs issue"]
    E -- Other response failure --> J["Block; subclass may call applyError"]
    E -- Jivs payload found --> F["Apply Jivs issues;<br/>keep attempt on current page"]
    E -- Confirmed success --> H["Application handles success"]
    D -- Request throws --> T["Application extracts any response;<br/>otherwise calls applyError"]
    T -- Prepared response --> E
    T -- Other failure --> J
    F --> I
    G --> I
    J --> I
    H --> I
```

### Mock code

This sketch uses one application-defined contract: an HTTP 200 JSON response has an `outcome` of `success` or `validation-blocked`; the latter also contains the serialized payload in `validationPayload`. The application parses the body before calling the synchronous response handler and passes the body together with HTTP status metadata. The `NodeJsApiSubmitterBase` specialization shown here remains a proposal, not part of the current `ApiSubmitterBase`.

```ts
class PersonSubmitter extends NodeJsApiSubmitterBase<Person>
{
    protected createModel(): Person
    {
        return new Person();
    }

    protected extractValidationPayload(response: unknown): string | null
    {
        if (typeof response !== 'object' || response === null || !('body' in response))
            throw new Error('Unrecognized API response');
        const container = response.body;
        if (typeof container !== 'object' || container === null || !('outcome' in container))
            throw new Error('Unrecognized API response');

        if (container.outcome === 'validation-blocked' &&
            'validationPayload' in container && typeof container.validationPayload === 'string')
            return container.validationPayload;

        if (container.outcome === 'success' && !('validationPayload' in container))
            return null;

        throw new Error('Unrecognized API response');
    }
}

const personSubmitter = new PersonSubmitter();
personVhm.setSubmitter(personSubmitter);

async function savePerson(applicationContext?: unknown): Promise<void>
{
    const submission = personVhm.startSubmission<Person>(applicationContext);
    try {
        if (!submission.canProceed)
            return;
        await submission.tryResolveValidatedModel();
        if (!submission.canProceed)
            return;

        try {
            const fetchResponse = await fetch('/api/person', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(submission.model)
            });
            const body: unknown = await fetchResponse.json();
            submission.applyResponse({
                status: fetchResponse.status,
                statusText: fetchResponse.statusText,
                url: fetchResponse.url,
                body
            });
            if (submission.canProceed)
                showSaved(submission.model);
        }
        catch (error) {
            submission.applyError(error);
        }
    }
    finally {
        submission.finish();
    }
}
```

The Node.js payload specialization and its hook signatures are proposed, not existing APIs. The application parses the response body and supplies it to `applyResponse()` with the status metadata needed by the default status check. Extraction then checks the response envelope, including that a validation response has a string payload; malformed or unrecognized responses are not treated as success. The optional context is stored on the attempt as `submission.context` for Model resolution. The application connects `savePerson()` to its existing submission trigger.

### Documentation

The shared Submitter is attached to the manager through `setSubmitter()`. Each call to `startSubmission()` creates a new attempt object; its pre-submission workflow validates the whole manager, resolves the Model, and optionally runs business validation. The application sends that Model and passes the response back to the same attempt. W10 describes the guard, bounded freshness retries, failure reporting, and `finish()` cleanup.

The Jivs-server submitter's `handleIssuesFound()` calls the application's required `extractValidationPayload()` method. The method returns the payload string from wherever the response contract carries it, or JavaScript `null` when there is no payload. Jivs does not prescribe that location; it could be a JSON property or an encoded header. The submitter applies a returned string using `fromValidationPayload()` and chooses the optional encoder using the planned Jivs usage setting. The exact encoder-selection API remains to be designed.

In this example, the response contract supplies a payload only for a validation-blocked response. The Jivs-server handler can therefore treat a supplied payload as blocking, even if it contains no issues. Any extracted issues, including warning-only issues, keep `canProceed` false so they remain visible on the current page. No payload does not by itself mean success: the extraction method checks the response contract before returning `null`. JavaScript `null` for no payload is distinct from a payload string containing JSON `null`. Other unaccepted statuses are blocked and logged by the base without adding a Jivs issue.

`fromValidationPayload()` applies the Jivs payload directly; a non-Jivs server error converter is not used for this path. Its boolean result indicates whether state changed, not whether the API operation succeeded. Payload parsing and encoding failures must not silently become success. The planned payload changes preserve existing issues if preparation fails and use the Jivs usage setting to select HTML encoding where appropriate.

### Customization points

| Point | How the application customizes it |
| --- | --- |
| Model resolution | Supplies a Model and can customize the Writer or replace the resolution step; see W10. |
| Business validation | Optionally supplies asynchronous business checks and a converter for their errors. |
| Request | Owns the API call and sends the Model resolved by Jivs. |
| Response contract | Supplies response data already parsed for Jivs and the checks needed to reject failures and unexpected responses. The base accepts HTTP statuses 200, 201, and 422 by default. |
| Jivs payload | The proposed Jivs-server specialization implements `extractValidationPayload()` to return the payload string or `null`; it restores a supplied payload through `fromValidationPayload()`. Customize `handleIssuesFound()` if the response contract requires different blocking behavior. |
| Success and other failures | Owns the success action, application-specific failure handling, and diagnostic logging. |

---

## W05 — Client API submission, non-Jivs server (A02)

### Intro

This is the non-Jivs-server variation of [W10](#w10--client-api-submission-outer-workflow). `ApiSubmitterBase` extends `SubmitterBase`, providing shared API response and error handling and the non-Jivs converter path. The application owns the API call, response contract, success action, other failure handling, and any additional diagnostic logging. Jivs prepares the Model and applies server validation results to the existing manager.

Unlike W04, the server returns validation errors in its own format rather than a Jivs Validation Payload. The application supplies response extraction and an external issue converter so Jivs can present those errors, including in the Validation Summary.

### Diagram

```mermaid
flowchart TD
    A["Resolve validated Model"] --> B{"Saving allowed?"}
    B -- No --> C["Stay on page"]
    B -- Yes --> D["Application calls its API"]
    D -- Response --> E["Apply response using application contract"]
    E -- HTTP status rejected --> G["Block; log Info;<br/>no Jivs issue"]
    E -- Other response failure --> J["Block; subclass may call applyError"]
    E -- Server issues found --> F["Apply server issues;<br/>keep attempt on current page"]
    E -- Confirmed success --> H["Application handles success"]
    D -- Request throws --> T["Application extracts any response;<br/>otherwise calls applyError"]
    T -- Prepared response --> E
    T -- Other failure --> J
    F --> I
    G --> I
    J --> I
    H --> I
```

### Mock code

This sketch uses one application-defined contract: an HTTP 200 JSON response has an `outcome` of `success` or `validation-blocked`; the latter also contains an `errors` array in the server's own format. The application parses the body before calling the synchronous response handler and passes it with HTTP status metadata. The `ApiSubmitterBase` hooks shown are the current names; other APIs may use different response shapes or status codes.

```ts
class PersonSubmitter extends ApiSubmitterBase
{
    protected emptyModel(): Person
    {
        return new Person();
    }

    protected validateBusinessModelWorker(_submission: ISubmission, _model: object): Promise<unknown | null>
    {
        return Promise.resolve(null);
    }

    protected createBusinessIssueConverter(_submission: ISubmission): IExternalIssuesConverter | null
    {
        return null;
    }

    protected handleResponseFailure(submission: ISubmission, response: unknown): boolean
    {
        // This response contract has no separate operational-failure outcome.
        return false;
    }

    protected extractIssuesFromResponse(response: unknown): unknown[] | null
    {
        if (typeof response !== 'object' || response === null || !('body' in response))
            throw new Error('Unrecognized API response');
        const container = response.body;
        if (typeof container !== 'object' || container === null || !('outcome' in container))
            throw new Error('Unrecognized API response');

        if (container.outcome === 'validation-blocked' &&
            'errors' in container && Array.isArray(container.errors))
            return container.errors;

        if (container.outcome === 'success' && !('errors' in container))
            return null;

        throw new Error('Unrecognized API response');
    }

    protected createResponseIssuesConverter(): IExternalIssuesConverter
    {
        return new PersonServerIssueConverter();
    }
}

personVhm.setSubmitter(new PersonSubmitter());

async function savePerson(applicationContext?: unknown): Promise<void>
{
    const submission = personVhm.startSubmission<Person>(applicationContext);
    try {
        if (!submission.canProceed)
            return;
        await submission.tryResolveValidatedModel();
        if (!submission.canProceed)
            return;

        try {
            const fetchResponse = await fetch('/api/person', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(submission.model)
            });
            const body: unknown = await fetchResponse.json();
            submission.applyResponse({
                status: fetchResponse.status,
                statusText: fetchResponse.statusText,
                url: fetchResponse.url,
                body
            });
            if (submission.canProceed)
                showSaved(submission.model);
        }
        catch (error) {
            submission.applyError(error);
        }
    }
    finally {
        submission.finish();
    }
}
```
> Note how similar this is to W04! The workflow isn't different from the savePerson perspective.

`PersonServerIssueConverter` is an application-supplied converter for this server's error format. The application parses the response body and supplies it to `applyResponse()` with the status metadata; the extraction method checks the envelope and rejects malformed or unrecognized responses, and the converter checks and converts individual errors. The optional context is available through `submission.context` during Model resolution.

### Documentation

The non-Jivs-server submitter's `handleIssuesFound()` uses `extractIssuesFromResponse()` to obtain the server's errors, then obtains the application's converter through `createResponseIssuesConverter()`. It applies supplied errors through the `addExternalIssuesFound()` converter overload with `determinedLocally: false`. Unlike W04, this path does not use `fromValidationPayload()`.

In this example, only a validation-blocked response carries an errors array, so even an empty array identifies a blocked response. Any non-null array blocks `canProceed`, including warning-only issues, so they remain visible on the current page. Returning `null` for no errors does not by itself establish success: the extraction method checks this example's contract before returning it. Unaccepted HTTP statuses are blocked and logged by the base without adding a Jivs issue. Extraction or conversion failures must not fall through to success.

`ValueHostsManager.addExternalIssuesFound()` has overloads:

1. Accept an array of `IssueFound` objects, preserving the existing use case.
2. Accept serialized application errors, an array, or an object, plus a companion `externalIssueConverter: IExternalIssuesConverter`, which converts them to Jivs issues and applies the converter's message handling, including HTML encoding:

   ```ts
   addExternalIssuesFound(
       externalErrors: string | unknown[] | object,
       externalIssueConverter: IExternalIssuesConverter,
       determinedLocally: boolean,
       options?: ValidateOptions
   ): boolean;
   ```

This keeps conversion and the desired external-issue behavior close to Jivs, while allowing different converters for server errors, client business errors, and special cases. The converter contract described in [Submission_planning.md](./Submission_planning.md) accepts serialized or decoded error data and returns `IssueFound[]`; when it creates an `IssueFound` from a non-validation error, it sets `type` to `Failure`. Input messages are plain text; the converter handles encoding for client HTML presentation, while server-side output remains plain text. The overload's boolean result indicates whether validation state changed, not whether submission succeeded.

### Customization points

| Point | How the application customizes it |
| --- | --- |
| Model resolution | Supplies a Model and can customize the Writer or replace the resolution step; see W10. |
| Business validation | Optionally supplies business checks and a converter, which may differ from the server-error converter. |
| Request | Owns the API call and sends the Model resolved by Jivs. |
| Response contract | Supplies response data already parsed for Jivs and checks appropriate to the API, including rejection of unexpected responses. |
| Server errors | Implements `extractIssuesFromResponse()` and `createResponseIssuesConverter()` for the server's error format. Customize `handleIssuesFound()` if the contract requires different blocking behavior. |
| Issue presentation | Converter handles message mapping/localization and HTML encoding. |
| Success and other failures | Owns the success action, application-specific failure handling, and diagnostic logging. |

---

## W06 — Native form-post submission (A03)

### Intro

Jivs accompanies the application's native HTTP form post. It validates the manager and optionally runs business validation; the application initiates the post when `submission.canProceed` is true. The browser sends the form controls, not the Model Jivs may prepare for business validation.

The Submitter does not process a server response or decide how a returned page is initialized. Server-side handling and page restoration are separate workflows.

### Diagram

```mermaid
flowchart TD
    A["Application starts a Submission"] --> B["Validate manager and optional business checks"]
    B --> C{"Saving allowed?"}
    C -- No --> D["Return without posting"]
    C -- Yes --> E["Application prepares and initiates the native post"]
    E --> F["Finish attempt"]
```

### Mock code

```html
<form id="personForm" method="post" novalidate>
    <!-- editors -->
    <button type="button" id="savePerson">Save</button>
</form>
```

```ts
// personVhm, form, saveButton, and reportPostFailure are supplied by the application.
personVhm.setSubmitter(new PersonNativeSubmitter());

async function postPerson(applicationContext?: unknown): Promise<void>
{
    const submission = personVhm.startSubmission<Person>(applicationContext);
    try {
        if (!submission.canProceed)
            return;
        await submission.tryResolveValidatedModel();
        if (!submission.canProceed)
            return;

        // If this server-page workflow needs captured state, prepare its form field here.
        form.requestSubmit();
    }
    finally {
        submission.finish();
    }
}

saveButton.addEventListener('click', () => {
    void postPerson().catch(reportPostFailure);
});
```

### Documentation

`PersonNativeSubmitter` represents an application-configured Submitter for pre-post validation; its class hierarchy and configuration remain to be designed. The shared Submitter validates the whole manager and can optionally run business validation. No Model is needed when business validation is absent. If business validation uses a Model, the application ensures it agrees with the controls the browser will post. The optional context supplies application data needed during Model resolution when a Model is used; how the preparation method expresses an attempt that needs no Model remains for design.

The application owns the trigger and native post. The example uses a `type="button"` click handler so that click does not also perform an uncontrolled default submit. Other submission paths, including Enter and other submit controls, must also be managed by the application if they are to receive this validation. `requestSubmit()` fires a submit event that other listeners may cancel; it does not report the server response. If the post needs a submit button's name or overrides, the application must supply the appropriate submitter. The application must ensure editor changes reach Jivs before preparation and avoid additional asynchronous work between preparation and initiating the post.

When the server-page workflow needs captured state, the application includes the latest manager state in the `_jivsCapturedState` field before posting; the exact integration with preparation remains for design. This handoff is not a responsibility of page restoration or server-response processing within the Submitter.

As in W10, the application calls `finish()` in a `finally` block covering the overlap check, preparation, and post initiation. A blocked or overlapping attempt also reaches `finish()`; only the guard-owning attempt releases the shared guard. This cannot prevent another post while navigation is pending; preventing duplicate server operations remains the server's responsibility. The application handles post-initiation errors.

### Customization points

| Point | How the application customizes it |
| --- | --- |
| Client business checks | Supplies a Model and async validation hook only if needed; may pass per-attempt context. |
| External business errors | Chooses an `IExternalIssuesConverter`. |
| Captured-state transport | Prepares the reserved field before posting when the server-page workflow needs it. |
| Submission triggering | Owns the form submission triggers and initiates the native post when saving is allowed. |

### End-to-end workflow

This diagram shows the broader server-page round trip when server validation blocks the save. The Submitter's responsibility ends at client preparation; the application owns the post, and the server owns the returned page and its restoration setup.

```mermaid
flowchart TD
    A["Application starts a Submission"] --> B["Jivs validates on the client"]
    B --> C{"Saving allowed?"}
    C -- No --> D["Stay on page<br/>Show client validation issues"]
    C -- Yes --> E["Application prepares captured state<br/>and posts the form"]
    E --> F["Server independently validates the request"]
    F --> G{"Server validation"}
    G -- Blocked --> H["Server returns the same page<br/>after injecting RestoredPageInitializerBase"]
    H --> I["Returned page runs RestoredPageInitializerBase"]
    I --> J["Restore manager and display server issues"]
    G -- Allowed --> K["Server performs operation<br/>and chooses its response"]
```

---

## W11 — General server processing

### Intro

Every server independently validates a submission, regardless of what the client validated. The application owns the request, validation system, business operation, and response. This workflow applies to API requests and native form posts, whether or not the server uses Jivs.

For a server that does not use Jivs, the application builds or adapts these steps using its own framework and validation tools. A client using Jivs can still present the server's validation errors through the converter path in W05 or restored-page workflow in W03.

### Diagram

```mermaid
flowchart TD
    A["Receive request"] --> B["Decode and prepare submitted values"]
    B --> C["Independently validate model property values"]
    C --> D{"Saving allowed?"}
    D -- No --> V["Prepare validation response"]
    D -- Yes --> E["Run application business checks if needed"]
    E --> F{"Saving allowed?"}
    F -- No --> V
    F -- Yes --> G["Application performs operation"]
    G --> H{"Operation outcome"}
    H -- Success --> S["Application prepares success response"]
    H -- Blocking validation issues --> V
    H -- Other failure --> X["Application handles operational failure"]
    B -- Failure --> X
    C -- Failure --> X
    E -- Failure --> X
```

### Mock code

```text
on request:
    prepare submitted values
    validate values independently
    if validation blocks saving: return the application's validation response
    run application business checks
    if business checks block saving: return the application's validation response
    perform the application's operation
    if the operation found blocking validation issues: return the application's validation response
    return the application's success response

operational failures follow the application's error handling
```

### Documentation

The server's own rules and services are authoritative; client validation is not a security or integrity boundary. Business checks and the operation may discover validation issues after value validation. Non-blocking warnings need not prevent the operation; how they are communicated is part of the application contract.

For an API, the application returns success, validation, or operational-failure information in its own response format. For a server-generated page, it decides what page and setup to return. When restoring a page, captured state is transported unchanged and is not a substitute for validating the submitted values. Server-specific transport and safe serialization remain application responsibilities.

### Customization points

| Point | How the application customizes it |
| --- | --- |
| Request and values | Decodes the request and prepares values using its own framework and data model. |
| Validation | Supplies independent server value validation and business checks. |
| Operation | Performs the application operation and identifies any validation issues it discovers. |
| Response | Chooses the API contract or generated page, including issue and captured-state transport. |
| Operational failures | Handles and logs failures according to application policy. |

---

## W07 — Node.js server processing

### Intro

This is the Node.js/Jivs variation of W11. Jivs helps prepare and validate request values and serialize validation issues. The application retains its request handler, business checks, operation, response, and operational-failure handling.

The intended Node.js companion workflow will assist with the Jivs portions; its public API and extension points remain to be designed. The direct-API example below shows the intended boundaries without assuming that API.

The server creates its own manager for the request and validates independently. Shared Model rules can be used on both client and server, with form-specific rules added on the client.

Jivs supplies NodeJsServerSubmissionBase, which wraps up the workflow and includes extension points like which Reader moves the data from the request into ValueHostsManager. It really is similar to SubmitterBase, with the tryResolveValidatedModel. It remains up to the developer to shape their response, so that it can reflect the validation payload for any issues found on the server side.

### Diagram

```mermaid
flowchart TD
    A["Application receives request"] --> B["ValueHostsManager assigned request values"]
    B --> C["ValueHostsManager.validate()"]
    C --> D{"Saving allowed?"}
    D -- No --> X["Jivs prepares validation payload"]
    D -- Yes --> E["Application business validation"]
    E --> F{"Saving allowed?"}
    F -- No --> X
    F -- Yes --> G["Application performs operation"]
    G --> H{"Operation outcome"}
    H -- Success --> I["Application prepares success response"]
    H -- Blocking validation issues --> X
    H -- Other failure --> J["Application handles operational failure"]
    X --> K["Application prepares validation response"]
```

### Mock code

This API example uses the response contract illustrated in W04: HTTP 200 with an `outcome`, and a Jivs Validation Payload in `validationPayload` for a validation-blocked response. Its business-result types and response contract are application-specific.

```ts
app.post('/api/person', async (req, res, next) => {
    try {
        const person = resolveRequestModel(req); // user function to take req.body -> model instance
        const rules = new PersonModelRules(serverJivsServices);
        const vhm = new ValueHostsManager(rules.configure());
        new ModelReader(vhm, person).read();

        const validationState = await vhm.validate();
        if (validationState.doNotSave)
        {
            return res.status(200).json({
                outcome: 'validation-blocked',
                validationPayload: vhm.toValidationPayload(null)
            });     
        }

        let issues: IssueFound[] | null = null;
// not sure we need to recreate person. Its only getting validated. ValueHostsManager is not the SSOT for the model in this case
//        const person = new Person();
//        new ModelWriter(vhm, person).write();
        const businessResult = await checkPerson(person);
        if (businessResult.issues === null)
        {
            const saveResult = await savePerson(person);
            if (saveResult.issues !== null)
            {
                issues = [];
                issues.push(...toIssuesFound(saveResult.issues));
            }
        }
        else
        {
            issues = [];
            issues.push(...toIssuesFound(businessResult.issues));
        }
        

        if (issues === null)
            return res.status(200).json({ outcome: 'success' });

        return res.status(200).json({
            outcome: 'validation-blocked',
            validationPayload: vhm.toValidationPayload(issues)
        });        
    }
    catch (error) {
        next(error); // application's operational-failure handling
    }
});
```

`checkPerson()`, `savePerson()`, `toIssuesFound()`, the response format, and the framework's error handler are application code. This simple example treats any returned business or save issues as blocking; it does not demonstrate non-blocking warnings. `serverJivsServices` must be configured for server usage.

### Proposed Node.js companion

The proposed public interface exposes the operations the application needs around its own server operation:

```ts
interface INodeJsServerSubmission<TModel>
{
    readonly model: TModel;
    readonly doNotSave: boolean;
    tryResolveValidatedModel(): Promise<void>;
    addOperationIssues(errors: string | unknown[] | object): void;
    toValidationPayload(): string;
    dispose(): void;
}
```

Calling `dispose()` is optional; it releases the submission's manager and its resources when the application is finished with them. It must not be called before operation issues have been applied and any needed payload has been created. Automatic cleanup and its timing, repeated disposal, and behavior of operations after disposal remain for design; the sketch does not assume garbage collection promptly releases active resources.

The following sketch shows how a proposed `NodeJsServerSubmissionBase` implementing this interface could replace the Jivs preparation and issue-conversion steps above. The interface, class, hooks, and public method signatures are design proposals, not existing APIs.

```ts
class PersonServerSubmission extends NodeJsServerSubmissionBase<Person>
{
    constructor(jivsServices: IJivsServices, model: Person)
    {
        super(jivsServices, model);
    }

    protected createRules(): PersonModelRules
    {
        return new PersonModelRules(this.services);
    }

    protected createReader(vhm: IValueHostsManager): IReader
    {
        return new ModelReader(vhm, this.model);
    }

    protected async validateBusinessModel(): Promise<PersonBusinessError[] | null>
    {
        return (await checkPerson(this.model)).issues;
    }

    protected createBusinessIssueConverter(): IExternalIssuesConverter
    {
        return new PersonBusinessIssueConverter();
    }

    protected createOperationIssueConverter(): IExternalIssuesConverter
    {
        return new PersonSaveIssueConverter();
    }
}

app.post('/api/person', async (req, res, next) => {
    try {
        const person = resolveRequestModel(req); // if req cannot be used, application should handle usually with an HTTP Status of BadFormat or similar.
        const submission = new PersonServerSubmission(serverJivsServices, person);  // assume serverJivsServices is a global or created nearby with createJivsServices('en-US', 'server')
        await submission.tryResolveValidatedModel();

        if (!submission.doNotSave) {
            const saveResult = await savePerson(submission.model);  // expected to handle thrown errors that get reported as Issues
            if (saveResult.issues !== null)
                submission.addOperationIssues(saveResult.issues);
        }

        if (submission.doNotSave) {
            return res.status(200).json({
                outcome: 'validation-blocked',
                validationPayload: submission.toValidationPayload()
            });
        }

        return res.status(200).json({ outcome: 'success' });
    }
    catch (error) {
        next(error); // application's operational-failure handling
    }
});
```

In this proposal, `tryResolveValidatedModel()` creates and populates the request's manager, validates it, and applies any business issues using the business converter. `addOperationIssues()` converts the operation's returned errors with the separate operation converter and adds them to the same request-scoped issue collection. The converter sets `IssueFound.type` to `Failure` for non-validation errors, not merely because an issue came from the operation. `toValidationPayload()` packages Jivs issues and the final converted application-issue list for the application to place in its response. This preserves earlier business issues, including non-blocking warnings, without requiring an additive manager API. These public methods are part of the desired direction; their exact signatures remain to be designed.

**Create a new server Submission instance for each request; do not share or reuse it between requests.** Its Model, manager, validation, and issues are request-specific. Even on a single Node.js thread, requests can overlap while asynchronous validation or application work is in progress.

When extension points need request-specific application data, pass it to the subclass constructor and store it on that instance, as this example does with `person`. The client stores per-attempt context on `Submission.context`; the request-scoped server instance stores its own context on itself. Neither workflow passes context through `tryResolveValidatedModel()`. Do not store request-specific data on shared services.

The application remains responsible for ensuring the submitted Model and its business rules are appropriate for the operation. For form-text input, request decoding and conversion into a Model happen before constructing the submission. If they fail, the application handles the malformed request, generally with an HTTP BadFormat or similar response. Unexpected failures within the Jivs server submission follow the application's error handling.

The server's issue handling should honor non-blocking warnings, including when operation issues are added after business issues. This example's success response does not return warnings; the application must choose a response contract that carries them if it wants the client to see them. Expected, communicable save issues are returned by `savePerson()`; unexpected failures follow the application's error handler.

### Documentation

The first example uses existing Jivs manager, Reader, validation, and payload APIs directly. `ModelReader` reads decoded native values. The application may use other value-preparation and Model-construction approaches.

`toValidationPayload()` returns an opaque string combining the manager's validation issues with supplied application `IssueFound` objects. Business and operation errors can be converted at the application boundary without making business logic depend on Jivs. The application chooses where to put the payload; Jivs does not prescribe a response envelope or HTTP status.

For a server-generated page, the application handles the form post and response itself. When restoration is needed, it returns the submitted captured state unchanged and supplies the returned page's setup and server issues, with safe serialization. W03 describes restoring external server issues; W09 identifies the future Jivs-payload restoration variation.

The proposed Node.js companion's API and relationship to the client Submitter are open. It must not require the application to place its operation or response construction inside a Jivs callback.

### Customization points

| Point | How the application customizes it |
| --- | --- |
| Request data | Supplies decoded API data or posted form values through the appropriate Reader. |
| Request context | Passes request-specific data to the subclass constructor and stores it on the per-request instance for its extension points. |
| Rules and services | Configures server-use services and independently validates with appropriate Model rules. |
| Model | Supplies the request Model to the submission constructor; the Reader and business checks use that Model. |
| Business validation | Supplies optional business checks and a converter for their errors. |
| Operation issues | Owns the operation and supplies a separate converter for its returned validation issues. |
| Response | Chooses where the opaque payload goes in an API response or how page restoration data is transported. |
| Non-validation failures | Application framework/policy handles them; this workflow does not prescribe presentation. |

---

## Decisions recorded

### Q06 — External issue conversion at the manager boundary

**Peter's decision:** Overload `ValueHostsManager.addExternalIssuesFound()`. One overload accepts `IssueFound[]`; another accepts serialized application errors, an array, or an object, and a companion `externalIssueConverter: IExternalIssuesConverter`. This puts Jivs-defined conversion and behaviors close to Jivs while allowing distinct converters for server errors, client business errors, and special cases. Both overloads are implemented.

### Q13 — Initial-value source and Reader

**Peter's direction:** For now, keep a generic source parameter out of the base initializer constructor. A subclass that needs a source can accept it in its own constructor; the subclass determines which Reader to use. Configured services still come through the base constructor, while abstract methods supply rules and a submitter when configured.

## Initializer input follow-up

### Q07 — Supplying per-page inputs to the initialization class

The page-initialization base class takes configured services in its constructor and exposes `execute()`. Q13 establishes that subclasses accept any initial-value source they need and determine the Reader; the base has no generic source parameter for now. T06 places captured state and server issues in the restored-page constructor. How should any other per-page inputs be supplied? The class should avoid callback functions nested in options, and the server-page specialization needs to add `capturedState` while reusing the base manager-construction method.


---
## Design directions from Peter's brainstorming

These are carried into the sketches as working directions. Items called out as considerations still need discussion.

- Use an abstract page-initialization base class with configured services in its constructor and an `execute()` method that returns the manager. Use abstract methods for rules and submission-object creation. A subclass accepts any initial-value source it needs and determines the Reader; the base constructor has no generic source parameter for now. Prefer abstract customization methods over callback functions nested in options objects.
- Wrap `new ValueHostsManager(config)` in an overridable method that accepts the complete manager configuration. A server-page specialization can add `capturedState` without duplicating manager construction. `DomPageInitializerBase` separately exposes overridable installation and dispatcher-attachment steps.
- Treat client-only startup as the baseline workflow; server-generated-page startup specializes it. The rules-based `PageInitializerBase` will likely live in jivs-builder, with DOM installation and editor initialization in jivs-dom. The latter can depend on jivs-builder.
- Put `ISubmitter` / `SubmitterBase` in jivs-engine because the manager owns the attached submitter. Keep page initialization as a standalone workflow class, not an interface-attached object. API/native-post and server-page integrations may specialize it in jivs-dom.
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

**Resolved:** A DOM-container-to-manager lookup is planned in jivs-dom; see [Submission planning](./Submission_planning.md#dom-container-to-manager-lookup).

### T05 — Initial server-page initializer (W02)

**Proposed:** `ServerPageInitializerBase` creates the registry during installation, obtains the container through manager configuration, and defaults to `ServerPageValuesReader`.

**Resolved:** W02 uses `ServerPageValuesReader` by default and shows manager creation before container resolution and installation. The existing Reader supports initial pages without captured state as well as restored pages; W02 requires configured services but no editor-value source or container element in the constructor.

### T06 — Restored-page subclass and naming (W03)

**Proposed:** A restored-page initializer specializes `ServerPageInitializerBase` and receives captured state and server issues from the generated page.

**Resolved:** Use `RestoredPageInitializerBase` and `PersonRestoredPageInitializer`. The restored-page base extends `ServerPageInitializerBase` and receives configured services, the captured-state string, and server issues. An empty captured-state string throws rather than selecting initial load; initial pages use W02's server-page initializer. A non-empty state that cannot be restored also throws.

### T07 — Hidden fields and server handoff (W02, W03, W06)

**Proposed:** Remove `_jivsServerIssues` if the server passes issues through the generated script. Create `_jivsCapturedState` initially empty as an immediate form child, then populate it just before a native post.

**Resolved:** `ServerPageInitializerBase` expects a native HTTP form: use the resolved container if it is a form, otherwise use its closest form ancestor, and throw if none exists. It creates `_jivsCapturedState` as an immediate form child when absent or reuses the existing input, initializing it empty. When captured state is needed, the latest state is supplied before posting. The server returns that state unchanged to the restored initializer, whose inherited setup prepares an empty input for the next post. Server issues are supplied to the restored initializer rather than a `_jivsServerIssues` hidden input. Per-page strings must be safely serialized for their delivery to client code. W06 now places initiation of the post with the application; the exact captured-state preparation integration remains for design.

### T08 — Restored server issues and converters (W03)

**Proposed:** A restored-page initializer supplies an external issue converter for non-Jivs server errors.

**Resolved:** W03 restores a server-generated page, not an API response. Its application subclass must provide an `IExternalIssuesConverter` for server issues, even though a particular restored page may have no issues. When supplied, the serialized issues are passed to the `addExternalIssuesFound()` overload with the converter and `determinedLocally: false`. Q06's converter overload accepts serialized strings, arrays, and objects. W09 identifies a future restored-page variation for a Node.js server using Jivs.

### T09 — Restored behaviors and culture (W03)

**Proposed:** Behaviors round-trip inside captured state, rather than being supplied separately; an active-culture override may be an optional constructor input.

**Resolved:** Behaviors, including active culture, round-trip in captured state through the planned extension; the standard initializer has no separate behaviors or culture-override parameter. The captured culture is established before reading editors. Older states without it use the rules culture, then the culture-service default. Applications with unusual requirements may customize initialization.

### T10 — Submission workflow hierarchy (submission intro, W04–W07)

**Proposed:** Share pre-submission work in `SubmitterBase`, extend it for result handling and API submission, specialize native form posts separately, and consider a Node.js submitter based on result handling.

**Updated direction:** W10 uses a shared Submitter and a fresh Submission for each client attempt; the application owns the API call. `ApiSubmitterBase` extends `SubmitterBase`; a `NodeJsApiSubmitterBase` specialization for Jivs payload handling remains a proposal (Q86). W06 accompanies an application-owned native post, and W07 proposes a request-scoped server companion. Other hierarchy details and package ownership remain for design; attempt delegation is described in W10. The earlier starter-helper hierarchy is not the current plan.

### T11 — API request and result orchestration (W04–W05)

**Proposed:** The application hook performs the API call and returns a response; the workflow handles the response through companion methods rather than putting the entire workflow in `submitModel()`.

**Updated direction:** W04 and W05 use the W10 companion workflow. The application calls its API and handles success; the Submission prepares the validated Model and synchronously processes already-available response data using application-supplied response rules. If a thrown HTTP-client error carries a response, the application extracts and prepares its data before passing it to `applyResponse()`; other operational errors go to the local `applyError()` handler. The starter helper is prior art, not the required orchestration or response contract.

### T12 — External business and server errors (submission intro, W04–W07)

**Proposed:** Business-validation errors and server errors can have different shapes and therefore need separate converters.

**Updated direction:** W10 and W05 show separate business and server-error converters, while W07 also distinguishes business and operation-error converters. The manager overload and locality decisions are recorded in [Submission planning](./Submission_planning.md#shared-conversion-of-external-validation-errors). Business-validation warnings may remain non-blocking; response issues intentionally block the client attempt while they are shown. The server companion must preserve earlier business issues when adding operation issues.

### T13 — Freshness, concurrency, and outcomes (submission intro, W04–W06)

**Proposed:** Compare ValueHost change counters across asynchronous pre-submission work and retry a limited number of times.

**Updated direction:** W10 validates the whole manager, retries stale preparation within a limit, and holds one shared guard through an allowed attempt. An overlapping attempt starts with `canProceed` false; there is no separate overlap property, synthetic error, or issue. Call preparation once per attempt; repeated calls are a programming error and are not guarded internally. A caught operational error takes precedence over stale-input retries. Handled preparation failures and retry exhaustion resolve with `canProceed` false and a user-facing failure issue, as decided in [Submission planning Q68](./Submission_planning.md#q68--client-preparation-failures-and-retry-exhaustion). Changes after the API request is sent do not cause the request to be retried.

### T14 — Non-validation failure handling (submission intro, W04–W07)

**Proposed:** Request exceptions, HTTP failures, and server-side failures may be logged and may produce a user-facing Jivs issue; application-specific handling remains important.

**Updated direction:** W10 processes returned responses synchronously using application-supplied rules and data that is ready to inspect. The application extracts and prepares a response from a thrown HTTP-client error, if applicable, before passing it to `applyResponse()`; `applyError()` is a synchronous, non-throwing local handler for operational errors. An unacceptable HTTP status blocks and logs Info without adding an issue. For other response failures, the subclass decides whether to call `applyError()` to present the configured issue; the base logs Info when the handler reports failure or extracted issues. `applyError()` also logs the operational error at Error level; the application owns any additional diagnostics. Handled pre-submission failures also produce a failure issue without rejecting, per [Submission planning Q68–Q69](./Submission_planning.md#q68--client-preparation-failures-and-retry-exhaustion); technical errors caught by Jivs submission functions are exposed on the attempt.

### T15 — Native form submission (W06)

**Proposed:** An HTTP form submitter shares pre-submission steps but hands off to the browser; it does not process the returned page as an API response.

**Updated direction:** W06 accompanies the application's native post rather than owning event binding or initiating the post. It retains the one-attempt guard through the application's `requestSubmit()` call and does not require a Model when business validation is absent. Captured-state preparation when needed remains for design; restoration is separate.

### T16 — Node.js server workflow (W07)

**Proposed:** A server-side workflow validates independently, runs optional business validation and the save operation, then prepares a response; `NodeJsSubmitterBase` is a possible specialization.

**Updated direction:** W07 shows direct Jivs APIs and a proposed request-scoped Node.js companion for an API. The application owns request decoding, the operation, and response construction. Its relationship to the client Submitter and the companion's remaining API details are open. Node.js native form-post support and the Jivs-payload restored-page variation are deferred; form data sent to an API is a documentation concern, not a separate workflow.