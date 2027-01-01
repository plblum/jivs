# Jivs-DOM Implementation Design

## Purpose and Scope

This document is the implementation blueprint for adding DOM support to the Jivs repository. It defines the architecture, public API, concrete types, and package responsibilities needed to implement:

* `@plblum/jivs-dom`
* optional `@plblum/jivs-dom-tippy`
* a demonstration website that exercises and explains the DOM package

`jivs-dom` provides reusable integration between Jivs and browser DOM elements. It supplies editor adapters, installation services, dispatchers, validation presentations, accessibility support, error-message formatting, and related CSS. It also includes SimpleDom, Jivs's standard attribute-based markup convention and ready-to-use DOM installation, alongside the lower-level APIs for applications using different markup.

`jivs-dom-tippy` is an optional integration package that implements `IPopupMechanism` with Tippy.js. Keeping it separate prevents an optional third-party popup dependency and its configuration from becoming a dependency of the core DOM package.

The document also identifies changes required in `jivs-engine` to support these packages.

This is a coding blueprint rather than a history of the design process or an end-user learning guide. It uses exact API names and signatures where decisions have been completed. Any remaining conceptual APIs are identified as unresolved and must be finalized before their implementation sections are considered complete.

Repository placement, demonstration website organization, and testing responsibilities are included where they affect the implementation design. Detailed development commands, migration sequencing, publishing procedures, and end-user documentation remain outside its scope.

## Architectural Overview

### Relationship with jivs-engine

```mermaid
flowchart TB
    subgraph DOM["jivs-dom"]
        direction TB

        DISPATCHERS["DOM dispatchers"]
        EDITORS["Editor adapter definitions"]
        PRESENTATIONS["Field and form presentations"]
        ARIA["ARIA service and element updaters"]

        DISPATCHERS ~~~ EDITORS
        PRESENTATIONS ~~~ ARIA
    end

    subgraph ENGINE["jivs-engine"]
        direction TB

        CONFIG["ValueHostsManager"]
        FIELD["IFieldValueHost"]
        TYPES["Validation and error types"]

        CONFIG ~~~ FIELD ~~~ TYPES
    end

    DISPATCHERS <-->|"attach and receive callbacks"| CONFIG
    EDITORS -->|"setTextValue, setValue, setValues"| FIELD

    TYPES -.->|"ValidationState and ValueHostValidationState"| DISPATCHERS
    TYPES -.->|"IssueFound"| PRESENTATIONS
    TYPES -.->|"ValueHostValidationState"| ARIA
    FIELD -.->|"required and identifiers"| ARIA
    EDITORS -.->|"InjectedError"| TYPES
```

The principal `jivs-engine` integration points are:

| Jivs API                                                    | Use within `jivs-dom`                                                                                                                                                               |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ValueHostsManager.onTextValueChanged`                | Notifies a Text Value dispatcher. The dispatcher obtains the current Text Value from the supplied `IFieldValueHost` and writes it through installed `ITextValueAdapter` objects. |
| `ValueHostsManager.onValueChanged`                    | Notifies a Native Value dispatcher. The dispatcher obtains the current Native Value from the supplied `IValueHost` and writes it through installed `IValueAdapter` objects.      |
| `ValueHostsManager.onValueHostValidationStateChanged` | Supplies the `ValueHostValidationState` used by installed field presentations and field-level ARIA behavior.                                                                        |
| `ValueHostsManager.onValidationStateChanged`          | Supplies the `ValidationState` used by installed form presentations.                                                                                                                |
| `IFieldValueHost.setTextValue()`                            | Accepts textual editor input and lets Jivs perform its configured parsing and validation.                                                                                           |
| `IFieldValueHost.setValue()`                                | Accepts a Native Value from an editor that exposes non-textual or structured data.                                                                                                  |
| `IFieldValueHost.setValues()`                               | Accepts related Text and Native Values when parsing is performed outside Jivs. It can also receive an `InjectedError` when that parsing fails.                                      |
| `IFieldValueHost.getElementIdentifier()`                    | Supplies the application-defined identifier used by a DOM convention to associate the field with its elements.                                                                      |
| `ValidationState`                                           | Describes validation across the `ValueHostsManager` and drives form presentation.                                                                                                   |
| `ValueHostValidationState`                                  | Describes validation for one ValueHost and drives field presentation.                                                                                                               |
| `IssueFound`                                                | Supplies the validation messages and metadata consumed by error displays, summaries, and DOM-oriented message formatting.                                                           |
| `InjectedError`                                             | Allows an editor adapter definition that performs external parsing to report a parsing failure through Jivs validation.                                                             |
| `ValueHostsManager.broadcastState()`                        | Republishes current Text Values, field validation state, and form validation state when initialization did not produce the usual change callbacks.                                  |

### Editor Element Installation

```mermaid
flowchart TB
    INSTALLER["IEditorInstaller"]
    DEFINITION["Selected IEditorAdapterDefinition"]
    PRESENTATION_INSTALLER["IFieldPresentationInstaller"]

    subgraph FACTORY["IEditorAdapterDefinitionFactory"]
        direction LR

        REGISTERED["Registered definitions: InputAdapterDefinition, CheckboxAdapterDefinition, RadioGroupAdapterDefinition, RadioButtonAdapterDefinition, TextAreaAdapterDefinition, SelectAdapterDefinition, FileInputAdapterDefinition"]
        FACTORY_API["Definition registry and selection"]

        REGISTERED -->|"used by"| FACTORY_API
    end

    ELEMENT["IJivsElement"]
    TEXT_ADAPTER["ITextValueAdapter"]
    VALUE_ADAPTER["IValueAdapter"]
    PRESENTATION["IFieldPresentation"]

    INSTALLER -->|"uses"| FACTORY
    FACTORY -->|"returns"| DEFINITION

    DEFINITION -->|"creates"| TEXT_ADAPTER
    DEFINITION -->|"creates"| VALUE_ADAPTER
    DEFINITION -->|"attachToSendValues()"| ELEMENT
    DEFINITION -->|"returns specialized ARIA updaters"| INSTALLER

    DEFINITION -->|"jivsEditorAdapterDefinition"| ELEMENT
    TEXT_ADAPTER -->|"jivsTextValueAdapter"| ELEMENT
    VALUE_ADAPTER -->|"jivsValueAdapter"| ELEMENT

    INSTALLER -->|"passes presentation and ARIA options"| PRESENTATION_INSTALLER
    PRESENTATION_INSTALLER -->|"creates when selected"| PRESENTATION
    PRESENTATION -->|"jivsFieldPresentation"| ELEMENT
    PRESENTATION_INSTALLER -->|"applies static ARIA and stores validation updater"| ELEMENT
```

### Editor Callback Flows

```mermaid
flowchart LR
    subgraph TEXT["Text Value callback"]
        direction TB

        TEXT_CALLBACK["onTextValueChanged"]
        TEXT_DISPATCHER["TextValueDispatcher"]
        TEXT_ELEMENT["IJivsElement"]
        TEXT_ADAPTER["ITextValueAdapter"]
        TEXT_EDITOR["Editor Text Value"]

        TEXT_CALLBACK -->|"supplies ValueHost"| TEXT_DISPATCHER
        TEXT_DISPATCHER -->|"getTextValue(); findElements()"| TEXT_ELEMENT
        TEXT_ELEMENT -->|"resolve jivsTextValueAdapter"| TEXT_ADAPTER
        TEXT_ADAPTER -->|"writeTextValue()"| TEXT_EDITOR
    end

    subgraph VALUE["Native Value callback"]
        direction TB

        VALUE_CALLBACK["onValueChanged"]
        VALUE_DISPATCHER["ValueDispatcher"]
        VALUE_ELEMENT["IJivsElement"]
        VALUE_ADAPTER["IValueAdapter"]
        VALUE_EDITOR["Editor Native Value"]

        VALUE_CALLBACK -->|"supplies ValueHost"| VALUE_DISPATCHER
        VALUE_DISPATCHER -->|"getValue(); findElements()"| VALUE_ELEMENT
        VALUE_ELEMENT -->|"resolve jivsValueAdapter"| VALUE_ADAPTER
        VALUE_ADAPTER -->|"writeValue()"| VALUE_EDITOR
    end
```

### Presentation Installation

```mermaid
flowchart LR
    subgraph FIELD["Field presentation installation"]
        direction TB

        FIELD_INSTALLER["IFieldPresentationInstaller"]
        FIELD_PRESENTATION["Selected IFieldPresentation"]
        FIELD_PRESENTATION_STATE["IJivsElement.jivsFieldPresentation"]
        FIELD_ARIA_STATE["IJivsElement.jivsAriaValidationStateUpdater"]

        FIELD_INSTALLER -->|"selects and creates when requested"| FIELD_PRESENTATION
        FIELD_PRESENTATION -->|"assigned to"| FIELD_PRESENTATION_STATE
        FIELD_INSTALLER -->|"applies static ARIA; assigns updater or null"| FIELD_ARIA_STATE
    end

    subgraph FORM["Form presentation installation"]
        direction TB

        FORM_INSTALLER["IFormPresentationInstaller"]
        FORM_PRESENTATION["Selected IFormPresentation"]
        FORM_PRESENTATION_STATE["IJivsElement.jivsFormPresentation"]
        FORM_ARIA_STATE["IJivsElement.jivsAriaValidationStateUpdater"]

        FORM_INSTALLER -->|"selects and creates when requested"| FORM_PRESENTATION
        FORM_PRESENTATION -->|"assigned to"| FORM_PRESENTATION_STATE
        FORM_INSTALLER -->|"applies static ARIA; assigns null"| FORM_ARIA_STATE
    end
```

### Field Presentation Flow

```mermaid
flowchart TB
    CALLBACK["onValueHostValidationStateChanged"]

    subgraph DISPATCHER["FieldValidationDispatcher"]
        direction TB

        FIND["Query ElementRegistry"]
        APPLY["Apply installed field presentations"]
        ARIA["IAriaService.applyValidationState"]
        FIELD_UI["Updated field UI"]

        FIND -->|"process every element"| APPLY
        APPLY -->|"after all presentations"| ARIA
        ARIA --> FIELD_UI
    end


    CALLBACK -->|"supplies ValueHost and ValueHostValidationState"| DISPATCHER

```

### Form Presentation Flow

```mermaid
flowchart TB
    CALLBACK["onValidationStateChanged"]

    subgraph DISPATCHER["FormValidationDispatcher"]
        direction TB

        FIND["Query ElementRegistry"]
        APPLY["IJivsElement.jivsFormPresentation.apply"]
        FORM_UI["Updated form UI"]

        FIND -->|"for each element"| APPLY
        APPLY --> FORM_UI
    end

    CALLBACK -->|"supplies ValueHostsManager and ValidationState"| DISPATCHER
```
## Core Design Principles

* DOM elements own element-specific installation state. Installed adapter definitions, adapters, and presentations are exposed through the `IJivsElement` contract.

* Registered adapter definitions are shared and immutable. They do not retain element-specific, ValueHost-specific, or installation-specific state.

* Adapters and presentations are created for individual elements. Presentations retain their `ValueHostsManager`, and field presentations also retain their `IFieldValueHost`.

* Shared services do not retain forms, elements, element collections, or DOM subtrees. Form-specific element references belong to the `ElementRegistry` stored in `ValueHostsManager` metadata.

* Dispatchers are created for a specific callback attachment. They retain their DOM services but obtain elements through purpose-specific `ElementRegistry` queries during every dispatch.

* The four callback capabilities remain independent: Text Value changes, Native Value changes, field validation changes, and form validation changes can be attached and replaced separately.

* Editor installation is idempotent after successful completion. Later calls that resolve to the same installation jivsElement do not modify the jivsElement or attach additional event handlers.

* Public behavior is replaceable through interfaces, service properties, factories, and registration methods. Applications can supply custom widgets, presentations, dispatchers, discovery conventions, accessibility behavior, and message formatting without changing `jivs-dom` internals.

* Where reusable behavior requires markup-specific element discovery, `jivs-dom` exposes extension points for a DOM convention to implement. The same package supplies SimpleDom as Jivs's standard convention; applications with different markup can implement their own discovery without making the reusable contracts depend on SimpleDom selectors.

## Required Jivs Engine Support
### Manager Metadata

`IValueHostsManager` and `ValueHostsManager` provide a string-keyed metadata dictionary:

```ts
getMetadata(key: string): unknown;

setMetadata(key: string, value: unknown): void;
```

DOM services use metadata for the manager's `ElementRegistry`, the standard dispatcher-attachment flag, and the `installCounter` number (see [Replacing Part of the DOM](#replacing-part-of-the-dom)). A missing key returns `undefined`.

During `ValueHostsManager.dispose()`, each metadata value that exposes a `dispose()` method is disposed. Other metadata values require no disposal behavior.

### Element Identifier Matching

`ValueHostsManager.getFieldByElementIdentifier()` compares Element Identifiers case-insensitively. This applies whether the identifier was configured explicitly, assigned later, or falls back to the field name.

Fields whose Element Identifiers differ only by casing are not supported as distinct fields.

### Container Identifier

A page may contain more than one `ValueHostsManager`, each responsible for a different form or region of the DOM. Field identifiers, presentation roles, and other selector characteristics may be repeated between those regions.

A manager's Element Collector begins with its containing DOM region. Without that boundary, a screen-scraping Collector could register elements belonging to another `ValueHostsManager`.

The manager therefore needs an optional identifier for its containing DOM region. `FormInstaller` resolves that container before invoking the Collector.

`ValueHostsManagerConfig` adds:

```ts
interface ValueHostsManagerConfig {
    containerIdentifier?: string | null;
}
```

`IValueHostsManager` and `ValueHostsManager` expose that identifier through:

```ts
getContainerIdentifier(
    template?: string
): string | null;
```

When `containerIdentifier` contains a nonempty string, `getContainerIdentifier()` returns it. When a template is supplied, the method replaces `{0}` with the configured identifier.

When the configuration value is absent, `null`, or empty, the method returns `null`. Unlike `IFieldValueHost.getElementIdentifier()`, it does not fall back to a ValueHost name.

`FormInstaller` uses the result to determine the Collector root:

* When the result is `null`, collection begins at `document.body`.
* When an identifier is returned, DOM services resolve the corresponding container element.
* When a configured identifier does not resolve to an `HTMLElement`, container resolution logs a warning and falls back to `document.body`.

The engine stores the identifier but does not interpret it. A concrete DOM convention decides whether it represents selector syntax or another lookup mechanism.

### Current Validation State

Form presentation installation requires access to the manager’s current validation state without running validation or invoking validation callbacks. Validation groups make this state group-specific.

#### Validation-State Group

`ValidationState` gains an optional `group` property:

```ts
interface ValidationState {
    group?: string;
    isValid: boolean;
    doNotSave: boolean;
    issuesFound: IssueFound[] | null;
    asyncProcessing: boolean;
}
```

The property identifies the validation group used to construct the state. When no group was supplied, it remains `undefined`.

`ValueHostValidationState` continues to extend `ValidationState`. It therefore also includes `group`:

```ts
interface ValueHostValidationState
    extends ValidationState {

    status: ValidationStatus;

    // Existing field-specific members.
}
```

A `ValueHostValidationState` retains the group supplied through `ValidateOptions.group` when its field was validated.

The standard explicit wildcard group is `"*"`. Omitting the group remains valid and produces `undefined`. Group comparison uses the existing `groupsMatch()` behavior, under which `null`, `undefined`, `""`, and `"*"` all mean that group matching is unrestricted.

#### Manager Current-State Method

`IValueHostsManager` exposes the current manager state as a method because the requested group affects the result:

```ts
interface IValueHostsManager {
    currentValidationState(
        options?: ValidateOptions | null
    ): ValidationState;
}
```

`currentValidationState({ group })` returns a snapshot for the requested group:

* `isValid`, `doNotSave`, `issuesFound`, and `asyncProcessing` are calculated for the requested group, subject to the known engine filtering limitations noted in the group-routing section;
* the returned state carries the requested group in `state.group`;
* passing `{ group: '*' }` requests the unrestricted manager state;
* calling the method does not run validation;
* calling the method does not invoke validation callbacks.

This allows a newly installed Validation Summary or submit-control presentation to receive the existing state for its group:

```ts
presentation.apply(
    valueHostsManager.currentValidationState({ group: options.group })
);
```

#### Group-Specific Caching

Constructing a manager `ValidationState` requires calculating several aggregate values and collecting issues. The manager caches one current snapshot. With options supplied, it reuses that snapshot when the stored group and `duringEdit` values match; otherwise it calculates and caches a new one. The cache comparison uses the supplied group value, not normalized group-matching semantics.

Currently, omitting options or passing `null` reuses any cached snapshot, even if it is group-specific. Do not rely on `currentValidationState()` to request All after a group-specific snapshot; explicitly request `{ group: '*' }`. Whether an omitted argument should instead always mean All is a separate engine design question.

#### State Construction

The existing protected state-construction behavior remains the source of the calculated values:

```ts
private buildValidationState(options?: ValidateOptions): ValidationState {
    return {
        group: options?.group,
        isValid:
            this.calculateIsValid(options),
        doNotSave:
            this.calculateDoNotSave(options),
        issuesFound:
            this.getIssuesFound(options?.group),
        asyncProcessing:
            this.calculateAsyncProcessing(options)
    };
}
```

The manager sends the resulting `ValidationState` to its validation-state callback, and the DOM dispatcher forwards it to the form presentations.

This support allows `jivs-dom` to initialize and update grouped form presentations without rerunning validation and without independently reconstructing manager validation state.

## The Installed DOM Element

`IJivsElement` is the stateful installation surface shared by installers, dispatchers, and the ARIA service. It augments an ordinary `HTMLElement` with the Jivs behavior installed for that element.

It is a TypeScript contract, not a new runtime element class:

```ts
interface IJivsElement extends HTMLElement {
    jivsEditorAdapterDefinition?:
        IEditorAdapterDefinition;

    jivsTextValueAdapter?:
        ITextValueAdapter | null;

    jivsValueAdapter?:
        IValueAdapter | null;

    jivsFieldPresentation?:
        IFieldPresentation | null;

    jivsAriaValidationStateUpdater?:
        IAriaValidationStateUpdater | null;

    jivsFormPresentation?:
        IFormPresentation | null;

    jivsFormPresentationGroup?: string;

    jivsElementRole?: ElementRole | string;

    jivsErrorMessageId?: string;

    jivsInstallCounter?: number;
}
```

`jivsInstallCounter` records which `FormInstaller` run last installed the element. See [Replacing Part of the DOM](#replacing-part-of-the-dom).

### Adapter Definition State

`jivsEditorAdapterDefinition` has two states:

| Value                         | Meaning                                                                                                   |
| ----------------------------- | --------------------------------------------------------------------------------------------------------- |
| `undefined`                   | Editor installation has not completed on this element.                                                    |
| `IEditorAdapterDefinition` | Editor installation completed on this element using this definition. Later installation calls are no-ops. |

`IEditorInstaller` assigns the definition only after installing the anchor’s adapter capabilities, DOM-to-Jivs event handling, field presentation, and ARIA behavior. The property therefore identifies both the installed definition and successful completion of editor installation.

The installed definition is shared and immutable. It describes the widget behavior but does not contain state belonging to this element.

### Adapter State

`jivsTextValueAdapter` and `jivsValueAdapter` each have three states:

| Value            | Meaning                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------- |
| `undefined`      | The capability has not been examined. An installer may attempt to create it.                                  |
| Adapter instance | The capability is installed and available to its dispatcher.                                                  |
| `null`           | The capability was examined but is unavailable for this widget. Installation does not retry it automatically. |

Text Value and Native Value capabilities are independent. An element may provide either adapter, both adapters, or neither adapter.

### Presentation State

`jivsFieldPresentation` and `jivsFormPresentation` also have three states:

| Value                 | Meaning                                                                                               |
| --------------------- | ----------------------------------------------------------------------------------------------------- |
| `undefined`           | Presentation installation has not been attempted.                                                     |
| Presentation instance | The presentation is installed and available to its dispatcher.                                        |
| `null`                | The element has no presentation because it was disabled or no form-role default was configured.       |

A no-op presentation is still a presentation instance. `null` specifically records the decision that the element has no presentation.

For a field presentation, `null` results from explicit disabling. For a form presentation, it can also result when neither an explicit presentation name nor a role default is available.

`jivsFormPresentationGroup` stores the routing group bound to an installed form presentation. It remains `undefined` when form presentation installation has not completed or resolves to `null`.

The presentation installer methods return nullable results consistent with these states:

```ts
interface FieldPresentationInstallOptions {
    presentationName?: string | null;
}

interface IFieldPresentationInstaller {
    install(
        valueHost: IFieldValueHost,
        element: IJivsElement,
        role: ElementRole | string,
        options?: FieldPresentationInstallOptions
    ): IFieldPresentation | null;
}

interface FormPresentationInstallOptions {
    presentationName?: string | null;
    group?: string;
}

interface IFormPresentationInstaller {
    install(
        valueHostsManager: IValueHostsManager,
        element: IJivsElement,
        role: ElementRole | string,
        options?: FormPresentationInstallOptions
    ): IFormPresentation | null;
}
```

### ARIA State

`jivsAriaValidationStateUpdater` records whether ARIA installation completed for the element and retains any specialized validation-state updater selected during installation:

| Value            | Meaning                                                                                                                         |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `undefined`      | ARIA installation did not complete. Validation-state processing skips the element.                                              |
| `null`           | ARIA installation completed without a specialized validation-state updater. The registered role updater remains eligible.       |
| Updater instance | ARIA installation completed with a specialized validation-state updater.     |

Static updaters run during installation and are not retained. The property is assigned only after static ARIA work succeeds. A failure therefore leaves it `undefined` so a later installation attempt can retry.

Field-role elements may store an updater instance or `null`. Form-role elements do not use field validation-state updaters and store `null` solely as their ARIA completion marker.

When `DomServices.ariaService` is `null`, installers skip ARIA work and leave this property `undefined`.

### Element Lifetime

Adapter and presentation instances belong to the element on which they are installed. For editor installation, that element is the installation jivsElement resolved by the selected editor adapter definition and may differ from the element originally supplied to `IEditorInstaller.install()`.

Replacing an installation jivsElement removes its installed Jivs behavior with it. The replacement element must be installed before dispatchers can use it.

Replacing any installed element also removes its ARIA completion state. Static ARIA work and validation-state updater selection must be performed for the replacement element.

A replacement element also lacks `jivsInstallCounter` until the next `FormInstaller` run stamps it. That is how Readers tell replaced editors from untouched ones. See [Replacing Part of the DOM](#replacing-part-of-the-dom).

Dispatchers and the ARIA service read these public properties but never create missing capabilities during dispatch. Presentation and adapter properties are skipped when `undefined` or `null`. ARIA validation-state processing skips `jivsAriaValidationStateUpdater` only when it is `undefined`; `null` still permits the registered role updater to run.

Applications may replace installed adapter and presentation instances through these public properties. The definition recorded by a completed editor installation remains assigned for the lifetime of the jivsElement.

## Editor Architecture

### Editor Adapter Contracts

An Editor Adapter gives a specific editor widget the value-transfer functions needed by `jivs-dom`. Different widget behaviors require different adapter implementations. Initial implementations will support input, textarea, and select elements, with specialized implementations where their value semantics differ.

Applications do not register adapters directly. They register an `IEditorAdapterDefinition` with `IEditorAdapterDefinitionFactory`. The factory maintains and selects from those definitions. After a definition is selected for an element, the definition directly instantiates the appropriate adapters. There is no separate adapter registry or adapter lookup.

Editor adapters support two directions of communication:

* The write methods support Jivs-to-DOM callbacks. `onTextValueChanged` ultimately calls `writeTextValue()`, while `onValueChanged` ultimately calls `writeValue()`.
* The read methods support DOM-to-Jivs event handling. An `IEditorAdapterDefinition` attaches the editor’s change events and uses the installed adapter to obtain the current value before sending it to the `IFieldValueHost`.

> Without the DOM-to-Jivs event-handling requirement, the read methods would not be part of these adapter contracts. They exist so adapter definitions can reuse the same widget-specific value access used by callback dispatchers in the opposite direction.

Text Value and Native Value support remain separate capabilities. An adapter definition may create a Text Value adapter, a Native Value adapter, or both:

```ts
interface ITextValueAdapter {
    readTextValue(): string | undefined;

    writeTextValue(
        textValue: string | undefined
    ): void;
}

interface IValueAdapter {
    readValue(): unknown;

    writeValue(
        value: unknown
    ): void;
}
```

> Text Value adapters preserve the `string | undefined` contract of `IFieldValueHost.getTextValue()` and `IFieldValueHost.setTextValue()`. A concrete adapter is responsible for translating `undefined` when its DOM widget cannot represent it directly.

Each adapter instance belongs to one element. The standard base classes give concrete implementations strongly typed access to that element while preserving normal class behavior:

```ts
abstract class TextValueAdapterBase<
    TElement extends HTMLElement = HTMLElement
> implements ITextValueAdapter {

    public constructor(
        protected readonly element: TElement
    ) {
    }

    public abstract readTextValue():
        string | undefined;

    public abstract writeTextValue(
        textValue: string | undefined
    ): void;
}

abstract class ValueAdapterBase<
    TElement extends HTMLElement = HTMLElement
> implements IValueAdapter {

    public constructor(
        protected readonly element: TElement
    ) {
    }

    public abstract readValue(): unknown;

    public abstract writeValue(
        value: unknown
    ): void;
}
```

Concrete adapters select the element type appropriate to their widget:

```ts
class InputTextValueAdapter
    extends TextValueAdapterBase<HTMLInputElement> {

    public readTextValue(): string {
        return this.element.value;
    }

    public writeTextValue(
        textValue: string | undefined
    ): void {
        this.element.value = textValue ?? "";
    }
}
```

Within adapter methods, `this` is the adapter instance. The associated DOM element is available through `this.element`.

The selected adapter definition constructs each adapter with the installation jivsElement and returns an instance ready for immediate use. No separate binding operation is required.

Adapters may retain additional element-specific state as class members. They do not retain an `IFieldValueHost` or `IValueHostsManager`.
### Editor Adapter Definitions

An editor adapter definition keeps the behaviors for one widget model together. Without this coordinating type, widget recognition, installation-jivsElement selection, Jivs-to-DOM value transfer, and DOM-to-Jivs event handling could be implemented independently and disagree about how the editor represents its value.

It operates around two element instances, albeit they may be the same instance.
- JivsElement is the element that retains the IJivsElement structure.
- Editor is the element that retains the actual value.


A definition is responsible for:

* recognizing fields and elements that use its widget model;
* resolving the element that serves as the jivsElement;
* directly constructing the Text Value and Native Value adapters;
* attaching DOM event handlers that send edited values to the `IFieldValueHost`;
* identifying the default field presentation associated with the widget, when applicable;
* optionally supplying specialized static and validation-state ARIA updaters for the widget.

```ts
interface IEditorAdapterDefinition {
    readonly adapterKey: string;
    readonly priority: number;

    readonly recommendedFieldPresentationName?:
        string | null;

    domServices: IJivsDomServices;

    matches(
        valueHost: IFieldValueHost,
        candidateElement: HTMLElement
    ): boolean;

    identifyJivsElement(
        valueHost: IFieldValueHost,
        element: HTMLElement
    ): IJivsElement;

    identifyEditor(valueHost: IFieldValueHost, 
        jivsElement: IJivsElement): HTMLElement;

    createTextValueAdapter(
        valueHost: IFieldValueHost,
        editor: HTMLElement, jivsElement: IJivsElement
    ): ITextValueAdapter | null;

    createValueAdapter(
        valueHost: IFieldValueHost,
        editor: HTMLElement, jivsElement: IJivsElement
    ): IValueAdapter | null;

    getStaticAriaUpdater():
        IAriaStaticUpdater | null;

    getValidationStateAriaUpdater():
        IAriaValidationStateUpdater | null;

    attachToSendValues(
        valueHost: IFieldValueHost,
        editor: HTMLElement, jivsElement: IJivsElement,
        options: EditorInstallOptions
    ): void;
}
```

The `IFieldValueHost` provides installation-time context to each operation. Neither the definition nor its returned adapters or ARIA updaters retain it.

A getter returning `null` means that the definition supplies no specialized updater of that kind. Returned updater instances are immutable and may be shared by every editor installed through the definition.

#### Definition Selection

`IEditorAdapterDefinitionFactory` registers and selects editor adapter definitions. It does not register, create, or look up adapter instances. Once the factory selects a definition, the definition resolves the installation jivsElement and directly instantiates the adapters appropriate to that jivsElement.

```ts
interface IEditorAdapterDefinitionFactory {
    register(
        definition: IEditorAdapterDefinition
    ): void;

    getDefinition(
        adapterKey: string
    ): IEditorAdapterDefinition | null;

    findDefinition(
        valueHost: IFieldValueHost,
        element: HTMLElement
    ): IEditorAdapterDefinition | null;
}
```

The factory preregisters all adapter definitions supplied with jivs-dom. They are given a low priority to allow easy overrides. It maintains an internal list of registrations ordered by priority in descending order for searching.

`getDefinition()` performs explicit selection by `adapterKey`. It does not use `priority` or call `matches()`.

`findDefinition()` performs automatic selection:

1. It evaluates definitions in descending numeric `priority` order.
2. It preserves registration order among definitions having the same priority.
3. It calls `matches(valueHost, element)` until the first definition returns `true`.
4. It returns `null` when no definition matches.

Priorities from `0` through `100` are the documented normal range, with larger values examined first. Negative values and values greater than `100` remain valid so applications are not prevented from placing definitions before or after the standard range.

`adapterKey` uniquely identifies a registered definition. Registering another definition with an existing key silently replaces it in the factory and uses the new definition for future explicit and automatic selection. JivsElements already installed with the earlier definition retain it.

`matches()` is a read-only predicate. It must not modify or retain either argument.

#### Resolving the JivsElement

The element passed into these functions may not be the right one to hold IJivsElement, the "JivsElement".
The `identifyJivsElement()` function allows the adapter definition to determine the most appropriate element to hold the IJivsElement structure.
Most of the time, the supplied element is the correct jivsElement, but this may not always be the case.

The use case to override is a radio button group. The caller will supply one radio button element,
but the AdapterDefinition will fix it to a specific radio button element representing the group,
such as the first.

JivsElement resolution occurs before the installer examines `jivsEditorAdapterDefinition` or performs any installation mutations. Once an jivsElement is resolved, the installer passes that jivsElement to the adapter creation, event attachment, and presentation installation operations.

#### Resolving the Editor Element
The Editor element is the actual element used for user interactions or contains the data value.
It is often the same as the JivsElement. The identifyEditor() function resolves the editor element based
on the jivsElement.

Use cases where Editor differs from JivsElement:
- Containing tag contains the actual HTML form control or editor widget.

#### Completed Installation State

`IJivsElement.jivsEditorAdapterDefinition` records that editor installation completed successfully on the jivsElement.

The definition does not assign this property. `IEditorInstaller` assigns it after installing the adapters, event handlers, and presentation.

When jivsElement resolution returns an element whose `jivsEditorAdapterDefinition` is already assigned, the installer returns without calling the definition’s adapter creation or event attachment methods.

The property therefore serves both as the installed definition and as the completed-installation marker. No additional symbol or event-attachment marker is used.

#### Adapter Creation

The adapter creation methods are independent:

* An omitted method indicates that the definition never supports that capability.
* A returned adapter installs that capability on the jivsElement.
* A returned `null` records that the capability is unavailable for this particular installation.

The definition directly constructs the adapter. There is no adapter-instance registry or secondary factory lookup.

#### Base Implementation

`EditorAdapterDefinitionBase` implements shared definition behavior, default jivsElement resolution, diagnostic logging, and the standard DOM-to-Jivs submission paths.

Its constructor initializes the immutable definition properties:

```ts
abstract class EditorAdapterDefinitionBase
    implements IEditorAdapterDefinition {

    protected constructor(
        public readonly adapterKey: string,
        public readonly priority: number,
        public readonly recommendedFieldPresentationName?:
            string | null
    ) {
    }

    public abstract matches(
        valueHost: IFieldValueHost,
        element: HTMLElement
    ): boolean;

    public identifyJivsElement(
        valueHost: IFieldValueHost,
        element: HTMLElement
    ): IJivsElement {
        return element;
    }
    public identifyEditor(valueHost: IFieldValueHost, jivsElement: IJivsElement): HTMLElement
    {
        return jivsElement;
    }

    public attachToSendValues(
        valueHost: IFieldValueHost,
        editor: HTMLElement, jivsElement: IJivsElement,
        options: EditorInstallOptions
    ): void {
        // Log the start of event attachment at Debug level.

        this.attachToSendValuesCore(
            valueHost,
            editor,
            jivsElement,
            options
        );

        // Log successful completion at Debug level.
    }

    protected abstract attachToSendValuesCore(
        valueHost: IFieldValueHost,
        editor: HTMLElement,
        jivsElement: IJivsElement,
        options: EditorInstallOptions
    ): void;

    public abstract sendValue(
        valueHost: IFieldValueHost,
        editor: HTMLElement,
        jivsElement: IJivsElement,
        duringEdit?: boolean,
        validate?: boolean
    ): void;
}
```

Concrete definitions override `attachToSendValuesCore()`, not `attachToSendValues()`. They choose and attach the DOM events appropriate to their widgets, while the public method provides consistent logging.

Concrete definitions also implement `sendValue()`. It does the editor-specific work of reading the editor's current value and passing it to the `IFieldValueHost`. Each definition chooses the helper that fits its widget: `sendTextValue()`, `sendNativeValue()`, or `sendParsedTextValue()`.

`sendValue()` is the single path from an editor to its `IFieldValueHost`. Two kinds of callers use it:

* **Event handlers.** The handlers attached by `attachToSendValuesCore()` call `sendValue()` with `validate: true`, because the user changed the value. `duringEdit` is `true` only for an intermediate-edit event such as `input`.
* **Initialization.** Code that transfers the editors' initial values into the `IFieldValueHost`s calls `sendValue()` directly, with `validate: false`. Validation then runs once, after all values have been transferred, using `ValueHostsManager.valuesInitialized()`.

Both callers get identical parsing, injected-error handling, and text/native value behavior, because the same method does the work.

When `duringEdit` is omitted it is `false`. When `validate` is omitted it is `true`.

Wrapped definitions forward `sendValue()` to their child definition, in the same way they forward `attachToSendValues()`. They have no `attachToSendValuesCore()` logic of their own.

Definitions for ordinary editors inherit `identifyJivsElement()`. Definitions for composite editors override it.

#### Diagnostic Logging

`attachToSendValues()` has access to `valueHost.services.loggingService`. It logs at `LoggingLevel.Debug` so normal applications do not receive installation noise unless diagnostic logging is enabled.

Useful entries include:

* attachment started, identifying the ValueHost and `adapterKey`;
* attachment completed successfully;
* a concrete definition intentionally attached no handler;
* a required installed adapter was unavailable when an event fired.

Concrete definitions may add Debug entries describing their selected event strategy, such as attaching `change` alone or attaching both `input` and `change`.

Logs should identify the ValueHost, adapter key, and relevant event names. They should not include the editor’s actual value because it may contain private application data.

#### Protected Submission Helpers

The base class provides protected methods that a definition's `sendValue()` calls to read the editor and submit the result. Event handlers reach them through `sendValue()`.

##### Send a Text Value

```ts
protected sendTextValue(
    valueHost: IFieldValueHost,
    editor: HTMLElement,
    jivsElement: IJivsElement,
    options?: SetValueOptions
): void;
```

This helper:

1. obtains `jivsElement.jivsTextValueAdapter`;
2. returns after a Warn log when the adapter is `undefined` or `null`;
3. calls `readTextValue()`;
4. calls `valueHost.setTextValue()` with the result;
5. passes the options object, initializing duringEdit to false and validate to true if not supplied.

Conceptually:

```ts
valueHost.setTextValue(
    adapter.readTextValue(), options
);
```

##### Send a Native Value

```ts
protected sendNativeValue(
    valueHost: IFieldValueHost,
    editor: HTMLElement, 
    jivsElement: IJivsElement,
    options?: SetValueOptions
): void;
```

This helper:

1. obtains `jivsElement.jivsValueAdapter`;
2. returns after a Warn log when the adapter is `undefined` or `null`;
3. calls `readValue()`;
4. calls `valueHost.setValue()` with the result;
5. passes the options object, initializing duringEdit to false and validate to true if not supplied.

Conceptually:

```ts
valueHost.setValue(
    adapter.readValue(),
    options
);
```

##### Send an Externally Parsed Text Value

Applications may need to parse editor text outside Jivs while still preserving both the Native Value and Text Value in the `IFieldValueHost`. `ParsedTextEditorAdapterDefinitionBase` adds this submission path.

```ts
abstract class ParsedTextEditorAdapterDefinitionBase
    extends EditorAdapterDefinitionBase {

    protected abstract parseTextValue(
        textValue: string | undefined,
        valueHost: IFieldValueHost,
        editor: HTMLElement, 
        jivsElement: IJivsElement
    ): {
        nativeValue: unknown | undefined;
        injectedError?: InjectedError;
    };

    protected sendParsedTextValue(
        valueHost: IFieldValueHost,
        editor: HTMLElement, 
        jivsElement: IJivsElement,
        options?: SetValueOptions
    ): void;
}
```

`sendParsedTextValue()`:

1. obtains `jivsElement.jivsTextValueAdapter`;
2. returns after a Warn log when the adapter is `undefined` or `null`;
3. obtains the current Text Value through `readTextValue()`;
4. passes it to `parseTextValue()`;
5. calls `valueHost.setValues()` with both values;
6. passes the options object, initializing duringEdit to false and validate to true if not supplied, and assigns injectedError from the returned `InjectedError`

Conceptually:

```ts
const textValue = adapter.readTextValue();

const result = this.parseTextValue(
    textValue,
    valueHost,
    editor,
    jivsElement
);

options.injectedError = result.injectedError;
valueHost.setValues(
    result.nativeValue,
    textValue,
    options
);
```

The helper methods do not catch errors from adapters, parsing, or the `IFieldValueHost`. Logging may record the failure, but the original exception remains observable.

#### Built-in Definitions

`jivs-dom` supplies these concrete descendants of `EditorAdapterDefinitionBase`:

* `InputAdapterDefinition` for ordinary input types other than checkbox, radio, and file, with adapter keys in `input:type` format;
* `CheckboxAdapterDefinition` for checkbox inputs with `adapterKey="input:checkbox"`;
* `RadioButtonsAdapterDefinition` for radio buttons with `adapterKey="input:radio"`.
It resolves all siblings as a group;
* `TextAreaAdapterDefinition` for textarea elements with `adapterKey="textarea"`;
* `SelectAdapterDefinition` for select elements with `adapterKey="select"`;
* `FileInputAdapterDefinition` for file inputs with `adapterKey="input:file"`.
* `PlaceholderAdapterDefinition` for to treat a span or div tag as a placeholder that will show text values from the FieldValueHost. `adapterKey="placeholder"`.

Each class supplies its matching rules, directly creates its adapters, and attaches its widget-specific events. The concrete definitions inherit diagnostic logging and the standard ValueHost submission helpers.

These are basically the same idea as above, however the editor is contained within another element.
They have a different jivsElement and editor.
* `WrappedInputAdapterDefinition` for ordinary input types other than checkbox, radio, and file, with adapter keys in `wrapper:input:type` format;
* `WrappedCheckboxAdapterDefinition` for checkbox inputs with `adapterKey="wrapper:input:checkbox"`;
* `WrappedRadioButtonsAdapterDefinition` for radio buttons with `adapterKey="wrapper:input:radio"`.
It resolves all siblings as a group;
* `WrappedTextAreaAdapterDefinition` for textarea elements with `adapterKey="wrapper:textarea"`;
* `WrappedSelectAdapterDefinition` for select elements with `adapterKey="wrapper:select"`;
* `WrappedFileInputAdapterDefinition` for file inputs with `adapterKey="wrapper:input:file"`.

`ParsedTextEditorAdapterDefinitionBase` is an abstract extension point for applications that parse editor text outside Jivs. It is not one of the built-in native HTML definitions.

A registered definition instance is shared by every element that selects it. It remains immutable after registration and does not retain element-specific, ValueHost-specific, or installation-specific state.

### Editor Installation

An editor element needs several related behaviors installed consistently:

- one adapter definition must be selected;
- one installation jivsElement must be resolved;
- the definition’s Text Value and Native Value capabilities must be examined;
- its DOM-to-Jivs event handlers must be attached;
- its field presentation and ARIA behavior must be installed independently;
- the completed installation must be recorded on the jivsElement.

`IEditorInstaller` coordinates these operations for one supplied element and `IFieldValueHost`. It does not discover editor elements or interpret SimpleDom attributes.

```ts
interface IEditorInstaller {
    install(
        valueHost: IFieldValueHost,
        element: IJivsElement,
        options?: EditorInstallOptions
    ): IJivsElement;
}

interface EditorInstallOptions {
    adapterKey?: string | null;
    presentationName?: string | null;
    duringEdit?: boolean;
}
```

SimpleDom discovers editor elements, interprets their attributes, and calls `install()` with the resulting options. Applications may also call `install()` directly.

There is no separate operation that merely binds an adapter key. Supplying an explicit adapter key is part of complete editor installation.

#### Selecting a Definition and Resolving the JivsElement and Editor

The installer must first obtain the definition because that definition determines how to resolve the installation jivsElement:

1. If `options.adapterKey` is a string, obtain the definition through `editorAdapterFactory.getDefinition()`.
2. Otherwise, call `editorAdapterFactory.findDefinition(valueHost, element)`.
3. If no definition can be selected, log the failure and throw.
4. Call `definition.identifyJivsElement(valueHost, element)` to obtain the jivsElement.
5. Call `definition.identifyEditor(valueHost, jivsElement)` to obtain the editor.

An explicit adapter key bypasses priority-based matching. An unregistered explicit key is an installation failure.

For ordinary editors, the supplied element is also the jivsElement. A definition for a composite editor may return another element. For example, a radio definition may return the radio-group member on which that group was already installed.

After resolving the jivsElement, every remaining installation decision and mutation uses the jivsElement rather than the originally supplied element.

#### Completed-Installation Guard

The installer next examines:

```ts
jivsElement.jivsEditorAdapterDefinition
```

If it is already assigned, `install()` returns the jivsElement immediately. The existing value means that installation for the jivsElement completed successfully.

The no-op is unconditional. The installer does not compare the current `valueHost`, definition, adapter key, presentation name, `duringEdit` setting, or any other argument with those used by the completed installation.

Consequently, the first successful installation establishes the permanent configuration for that anchor’s DOM lifetime. Replacing the jivsElement element creates a new installation lifetime.

For a composite editor, resolving several supplied elements to the same installed jivsElement makes later calls no-ops. This allows a DOM scrape to call `install()` for every discovered element without installing the composite editor more than once.

#### Installing Adapter Capabilities

When the jivsElement has not completed installation, the installer examines its two adapter properties independently.

For `jivsElement.jivsTextValueAdapter`:

* `undefined` causes the installer to call `definition.createTextValueAdapter()` when the definition supplies that method;
* an omitted creation method produces `null`;
* the returned adapter or `null` is assigned to the jivsElement;
* an existing adapter instance or `null` is preserved.

The same rules apply independently to `jivsElement.jivsValueAdapter` and `definition.createValueAdapter()`.

This preserves the three-state contract:

| State            | Installer behavior                              |
| ---------------- | ----------------------------------------------- |
| `undefined`      | Examine and install the capability.             |
| Adapter instance | Preserve the installed implementation.          |
| `null`           | Preserve the decision that it is not available. |

A definition may install either adapter, both adapters, or neither adapter.

#### Attaching DOM-to-Jivs Behavior

After examining the adapter capabilities, the installer calls:

```ts
definition.attachToSendValues(
    valueHost,
    editor,
    jivsElement,
    options
);
```

A completed installation never reaches this call again because the installer has already returned upon finding `jivsElement.jivsEditorAdapterDefinition`.

`duringEdit` controls intermediate Text Value handling:

* `undefined` or `false` installs only the definition’s completed-edit behavior;
* `true` permits the definition to attach an intermediate-edit event, such as `input`;
* intermediate Text Value and parsed Text Value events pass `options.duringEdit: true` to Jivs;
* Native Value submission does not support `duringEdit`, so native-only definitions ignore this option.

The option determines which DOM triggers are attached. It is not passed to callers as an unrestricted `FieldValueHostSetValueOptions` object.

The standard submission helpers always request validation. `EditorInstallOptions` does not expose Jivs options such as `validate`, `reset`, `skipIfUnchanged`, `injectedError`, `ensureEnabled`, `overrideDisabled`, `skipValueChangedCallback`, `disableParser`, or `disableFormatter`.

#### Installing the Editor Presentation

The editor installer always invokes `IFieldPresentationInstaller` for `ElementRole.editor` during a new editor installation.

It resolves the presentation name in this order:

1. If `options.presentationName` is `null`, use `definition.recommendedFieldPresentationName`.
2. Otherwise, use `options.presentationName`, including `undefined` when the option is omitted.
3. Pass the resolved value to the presentation installer. A `null` or `undefined` name allows the presentation factory to use the role-specific default.

The values have distinct meanings:

| Value       | Meaning                                                  |
| ----------- | -------------------------------------------------------- |
| String      | Request that named presentation.                         |
| `null`      | Use the definition recommendation; if it is also null, use the role-specific default. |
| `undefined` | Use the role-specific default.                           |

It then calls:

```ts
fieldPresentationInstaller.install(
    valueHost,
    jivsElement,
    ElementRole.editor,
    {
        presentationName:
            resolvedPresentationName
    }
);
```

`IDomJivsEditor.jivsPresentation` will retain the selected instance of FieldPresentation.

`IFieldPresentationInstaller` uses `IDomJivsEditor.jivsFieldPresentation` in several ways:
- When undefined, it allows installation to proceed. Upon conclusion, `jivsFieldPresentation` should no longer be undefined.
- When assigned to a `FieldPresentation`, that is the one that the `FieldValidationDispatcher` will use.
- When null, it indicates no `FieldPresentation` is available, but installation has completed.

`IFieldPresentationInstaller` takes no action when `IDomJivsEditor.jivsFieldPresentation` is not undefined.

#### Recording Completed Installation

`jivsElement.jivsEditorAdapterDefinition` is assigned only after the installation operations complete successfully:

```ts
jivsElement.jivsEditorAdapterDefinition = definition;
```

This assignment records completed installation. Once assigned, a later call resolving to the same jivsElement is an immediate no-op.

Conceptually:

```ts
public install(
    valueHost: IFieldValueHost,
    element: IJivsElement,
    options: EditorInstallOptions = {}
): IJivsElement {
    const definition = this.selectDefinition(
        valueHost,
        element,
        options.adapterKey
    );

    const jivsElement = definition.identifyJivsElement(
        valueHost,
        element
    );

    if (jivsElement.jivsEditorAdapterDefinition !== undefined) {
        return jivsElement;
    }
    const editor = definition.identifyEditor(valueHost, jivsElement);

    if (jivsElement.jivsTextValueAdapter === undefined) {
        jivsElement.jivsTextValueAdapter =
            definition.createTextValueAdapter?.(
                valueHost,
                editor,
                jivsElement
            ) ?? null;
    }

    if (jivsElement.jivsValueAdapter === undefined) {
        jivsElement.jivsValueAdapter =
            definition.createValueAdapter?.(
                valueHost,
                editor,
                jivsElement
            ) ?? null;
    }

    definition.attachToSendValues(
        valueHost,
        editor,
        jivsElement,
        options
    );

    const presentationName =
        options.presentationName !== undefined
            ? options.presentationName
            : definition.recommendedFieldPresentationName;

    this.fieldPresentationInstaller.install(
        valueHost,
        jivsElement,
        ElementRole.editor,
        {
            presentationName,
        }
    );

    valueHost.setEnabled(true);
    jivsElement.jivsInstallCounter =
        this.domServices.getInstallCounter(valueHost.valueHostsManager);

    jivsElement.jivsEditorAdapterDefinition = definition;
    return jivsElement;
}
```

After a successful (non-guarded) install, the editor installer does two more things:

- It calls `valueHost.setEnabled(true)`. This intentionally overrides the earlier instance setting, including the effect of `initialEnabled`. An enabler condition can still make `isEnabled()` return false. A Reader with `alignEnabled` may change the instance setting afterward when `initialEnabled` is undefined.
- It stamps `jivsInstallCounter` with the manager's current install counter.

Both happen only for editors installed by this run. An editor that already has `jivsEditorAdapterDefinition` returns early, so it keeps its old counter and its FieldValueHost's enabled state is not touched. `FieldPresentationInstaller` also stamps the counter on each element it creates a presentation for. That is harmless, because the Reader filter looks only at editor elements.

#### Installation Sequence

The complete installation sequence is:

1. Select the adapter definition for the supplied element.
2. Ask that definition to resolve the JivsElement.
3. Return immediately if the jivsElement already has `jivsEditorAdapterDefinition`.
4. Ask the definition to resolve the Editor.
5. Examine and install the anchor’s Text Value adapter capability.
6. Examine and install the anchor’s Native Value adapter capability.
7. Attach the definition’s DOM-to-Jivs event handling to the jivsElement.
8. Resolve the editor presentation name.
9. Ask `IFieldPresentationInstaller` to complete presentation.
10. Assign the definition to `jivsElement.jivsEditorAdapterDefinition`, recording successful completion.
11. Return the installation jivsElement.

Once installation completes, subsequent calls may repeat definition selection and jivsElement resolution, but they return without modifying the jivsElement or attaching additional event handlers.

The installer may write Debug-level entries describing definition selection, jivsElement resolution, adapter creation, unavailable capabilities, completed-installation no-ops, presentation selection, and installation completion. Installation failures are logged before being thrown.

### Built-in Native Editor Definitions

Native HTML editors expose superficially similar APIs, but several have materially different value and event behavior. The built-in definitions provide those differences without requiring application code to configure common HTML controls individually.

All initial built-in definitions use the Text Value path. They read strings from the DOM and let Jivs perform parsing, formatting, and validation. Native Value adapters remain available for application-defined widgets whose primary value is not textual.

| Editor case              | Registered definition              | Text Value adapter                | Default event behavior                              |
| ------------------------ | ---------------------------------- | --------------------------------- | --------------------------------------------------- |
| Ordinary `input`         | `InputAdapterDefinition`           | `InputTextValueAdapter`           | `change`, plus `input` when `duringEdit` is enabled |
| Checkbox `input`         | `CheckboxAdapterDefinition`        | `CheckboxTextValueAdapter`        | `change`                                            |
| Native input radio buttons | `RadioButtonsAdapterDefinition` | `RadioButtonTextValueAdapter` | One bubbling `change` handler on the group anchor   |
| `textarea`               | `TextAreaAdapterDefinition`        | `TextAreaTextValueAdapter`        | `change`, plus `input` when `duringEdit` is enabled |
| Single-value `select`    | `SelectAdapterDefinition`          | `SelectTextValueAdapter`          | `change`                                            |
| File `input`             | `FileInputAdapterDefinition`       | `FileInputTextValueAdapter`       | `change`                                            |
| 'span' or 'div' tags     | `PlaceholderAdapterDefinition`     | `PlaceholderTextValueAdapter`     | not used. Placeholders are read only |

#### Output-Only Placeholder Editor and Read-Only Presentation

The starter DOM configuration and UI demos also register `PlaceholderAdapterDefinition` for output-only text elements such as a `span`. Its match rule identifies an initially empty or whitespace-only element; after installation, the element retains its adapter association and does not need to match again after its text has been written.

`PlaceholderTextValueAdapter` reads and writes `textContent`, attaches no input or change handlers, and does not send values back to the field. For a calculated `FieldValueHost`, it uses `textForUndefinedCalculationValue()` when the text value is `undefined`. That method resolves the configured localization key and fallback using the manager's active culture. The adapter caches that display text when it is created; live culture changes do not update an existing adapter. Placeholder text is presentation-only and is not stored in the field's text value. Because writing uses `textContent`, placeholder markup should not depend on child nodes.

The placeholder definition is registered through application DOM configuration rather than the generic native-editor list. It uses the ordinary editor role, field presentation, and validation presentation flow.

`HtmlFormControlFieldPresentationBase` adds the `readonly` attribute when its `FieldValueHost` reports `readOnly`, unless the `forceReadOnly` presentation option disables that behavior. This attribute is effective for controls such as text inputs and textareas; subclasses such as select and checkbox presentations do not become non-editable merely because the attribute is present. Use a placeholder element or a control with native read-only support for calculated display. The field's setter guard enforces read-only state independently of the DOM attribute; callers may explicitly use `overrideReadOnly` when they intend to replace the calculated value.

None of these definitions creates an `IValueAdapter`. During installation, `jivsValueAdapter` is therefore set to `null`.

These are variants for native editors found inside of a wrapping element that together they represent the editor. 
They use the wrapper as the JivsElement which will manage presentation. They internally use those above to manage the editor.
- `WrapperInputAdapterDefinition`
- `WrapperCheckboxAdapterDefinition`
- `WrapperRadioButtonsAdapterDefinition`
- `WrapperTextAreaAdapterDefinition`
- `WrapperSelectAdapterDefinition`
- `WrapperFileInputAdapterDefinition`

#### Input Definition Registration

Each supported ordinary input type has its own adapter key and registered definition. This allows an application to override one input case without changing the others.

The factory registers a separate `InputAdapterDefinition` instance for each supported type:

```text
input:text
input:search
input:tel
input:url
input:email
input:password
input:number
input:range
input:date
input:month
input:week
input:time
input:datetime-local
input:color
```

The input type is passed to the definition’s constructor. Unless an adapter key is supplied explicitly, the constructor derives it using the standard `input:type` pattern.

We also have Wrapper-based versions, like WrapperInputAdapterDefinition. Their adapter keys are those from above prefixed with "wrapper:", such as "wrapper:input:text" and "wrapper:input:month".

Conceptually, built-in registration is:

```ts
const inputTypes = [
    "text",
    "search",
    "tel",
    "url",
    "email",
    "password",
    "number",
    "range",
    "date",
    "month",
    "week",
    "time",
    "datetime-local",
    "color"
];

for (const inputType of inputTypes) {
    editorAdapterFactory.register(
        new InputAdapterDefinition(inputType)
    );
}
```

`InputAdapterDefinition.matches()` requires an `HTMLInputElement` whose normalized `type` equals the definition’s configured input type. The type distinguishes registered definitions but does not change their adapter or event implementation.

All these definitions create `InputTextValueAdapter`. The adapter is type-agnostic: it reads and writes `HTMLInputElement.value`. Numeric, date, time, color, and other specialized browser input types do not cause `jivs-dom` to parse their values or adopt the browser’s interpretation as a Native Value.

#### Input Adapter Definition

`InputAdapterDefinition` illustrates the expected shape of a concrete definition:

```ts
class InputAdapterDefinition
    extends EditorAdapterDefinitionBase {

    private readonly inputType: string;

    public constructor(
        inputType: string,
        adapterKey?: string,
        priority: number = 0,
        recommendedFieldPresentationName?:
            string | null
    ) {
        const normalizedInputType =
            inputType.toLowerCase();

        super(
            adapterKey ??
                `input:${normalizedInputType}`,
            priority,
            recommendedFieldPresentationName
        );

        this.inputType = normalizedInputType;
    }

    public matches(
        _valueHost: IFieldValueHost,
        element: HTMLElement
    ): boolean {
        return element instanceof HTMLInputElement
            && element.type === this.inputType;
    }

    public createTextValueAdapter(
        _valueHost: IFieldValueHost,
        editor: HTMLElement,
        jivsElement: IJivsElement
    ): ITextValueAdapter {
        return new InputTextValueAdapter(
            this.requireInputElement(editor)
        );
    }

    protected attachToSendValuesCore(
        valueHost: IFieldValueHost,
        editor: HTMLElement,
        jivsElement: IJivsElement,
        options: EditorInstallOptions
    ): void {
        const input =
            this.requireInputElement(editor);

        input.addEventListener(
            "change",
            () => this.sendTextValue(
                valueHost,
                editor, jivsElement
            )
        );

        if (options.duringEdit) {
            input.addEventListener(
                "input",
                () => this.sendTextValue(
                    valueHost,
                    editor, jivsElement,
                    { duringEdit: true }
                )
            );
        }
    }

    private requireInputElement(
        element: IJivsElement
    ): HTMLInputElement {
        if (
            !(element instanceof HTMLInputElement)
            || element.type !== this.inputType
        ) {
            throw new Error(
                `Adapter definition '${this.adapterKey}' `
                + `requires input type '${this.inputType}'.`
            );
        }

        return element;
    }
}
```

The definition does not implement `createValueAdapter()`. The editor installer therefore records `null` in `jivsValueAdapter`.

`attachToSendValuesCore()` attaches the completed-edit `change` event in every installation. It additionally attaches the intermediate `input` event when `duringEdit` is enabled. The inherited public `attachToSendValues()` method provides diagnostic logging around this implementation.

#### Checkbox Adapter Definition

Checkboxes use a separate `CheckboxAdapterDefinition` registered with `adapterKey="input:checkbox"`. The ordinary `InputAdapterDefinition` does not select or configure checkboxes.

A checkbox remains on the Text Value path because `jivs-dom` cannot assume that the field’s Native Value is Boolean. The Text Value is passed through the field’s configured parser, which determines the appropriate Native Value type.

`CheckboxTextValueAdapter` maps the checked state to the checkbox element’s string value:

```ts
class CheckboxTextValueAdapter
    extends TextValueAdapterBase<HTMLInputElement> {

    public readTextValue(): string {
        return this.element.checked
            ? this.element.value
            : "";
    }

    public writeTextValue(
        textValue: string | undefined
    ): void {
        this.element.checked =
            textValue === this.element.value;
    }
}
```

This mapping is reciprocal:

* a checked checkbox reads as `element.value`;
* an unchecked checkbox reads as an empty string;
* writing `element.value` checks the checkbox;
* writing another string or `undefined` clears it.

Applications remain free to use a Native Value for checkboxes. For example, an application can register a higher-priority definition whose `matches()` requires both an `input[type="checkbox"]` and a Boolean field data type. That definition can create an `IValueAdapter` backed by `HTMLInputElement.checked` and submit through `setValue()`.

#### Native Input Radio Buttons

A native radio button group uses several `HTMLInputElement` instances to represent one Text Value. The 
RadioButtonsAdapterDefinition resolves the jivsElement as the first of the group, allowing the Editor Installer to supply
any of the buttons in the group, and it will find the first by matching for the same type and name attributes.

`RadioButtonsAdapterDefinition` uses a companion TextValueAdapter, `RadioButtonsTextValueAdapter` to interact with the same group of radiobuttons to read and write values.

##### Input Radio-Group Text Value Adapter

`InputRadioGroupTextValueAdapter` retains the installation jivsElement. It queries the anchor’s current descendants for `input[type="radio"]` whenever it reads or writes the Text Value.

```ts
class RadioButtonsTextValueAdapter
    implements ITextValueAdapter {

    public constructor(
        private readonly jivsElement: IJivsElement
    ) {
    }

    public readTextValue():
        string | undefined {

        for (const radio of this.getRadios()) {
            if (radio.checked) {
                return radio.value;
            }
        }

        return undefined;
    }

    public writeTextValue(
        textValue: string | undefined
    ): void {
        let matched = false;

        for (const radio of this.getRadios()) {
            const shouldCheck =
                !matched &&
                textValue !== undefined &&
                radio.value === textValue;

            radio.checked = shouldCheck;

            if (shouldCheck) {
                matched = true;
            }
        }
    }

    private getRadios():
        HTMLInputElement[] {

        return Array.from(
            this.jivsElement.querySelectorAll<HTMLInputElement>(
                'input[type="radio"]'
            )
        );
    }
}
```

The implementation establishes these rules:

| Situation                           | Result                                                        |
| ----------------------------------- | ------------------------------------------------------------- |
| No radio is checked                 | `readTextValue()` returns `undefined`.                        |
| More than one radio is checked      | The first checked radio in DOM order supplies the Text Value. |
| `writeTextValue(undefined)`         | Every radio is unchecked.                                     |
| The string matches one radio        | That radio is checked and all others are unchecked.           |
| The string matches duplicate values | Only the first matching radio in DOM order is checked.        |
| The string matches no radio         | Every radio is unchecked.                                     |
| The string is `""`                  | The first radio whose value is `""` is checked.               |

The adapter does not retain the discovered radio elements. Radios added or removed after installation therefore participate in the next read or write automatically.

#### Wrappers around Native Editors
Often the presentation can be enhanced by placing styles on a containing tag. 
Example:
```html
<div class="container">
    <input type="text" class="editor" />
</div>
```

The WrapperEditorAdapterDefinitionBase class supports these use cases.

It defines the JivsElement and editor elements separately:
- JivsElement: The container element gets the IJivsElement structure. This is used for presentation.
- Editor: The actual editor element. This is used by TextValueAdapter and ValueAdapter. It is also where the attachToSendValues() code adds its event handlers.

```ts
export abstract class WrapperEditorAdapterDefinitionBase<TEditor extends HTMLElement = HTMLElement>
    extends EditorAdapterDefinitionBase
{
    protected constructor(adapterKey: string, priority: number,
        wrapperSelector?: string | null, recommendedFieldPresentationName?: string | null)
    {
        super(adapterKey, priority, recommendedFieldPresentationName);

        this._wrapperSelector = wrapperSelector !== undefined
            ? wrapperSelector
            : this.defaultWrapperSelector();
    }

    public get wrapperSelector(): string | null {}

    protected defaultWrapperSelector(): string | null {}

    protected abstract get editorSelector(): string;

    protected get childEditorDefinitionAdapter(): IEditorAdapterDefinition {}

    protected abstract createChildEditorDefinitionAdapter(): IEditorAdapterDefinition;

    public override matches(valueHost: IFieldValueHost, candidateElement: HTMLElement): boolean
    {
        if (this.wrapperSelector !== null && !candidateElement.matches(this.wrapperSelector))
            return false;

        if (candidateElement.childElementCount === 0)
            return false;

        let editor = this.findEditorElement(candidateElement);
        return editor !== null && this.childEditorDefinitionAdapter.matches(valueHost, editor);
    }

    public override identifyEditor(valueHost: IFieldValueHost, jivsElement: IJivsElement): HTMLElement
    {
        let editor = this.findEditorElement(jivsElement);
        if (!editor)
        {
            throw new Error(msg);
        }
        return editor;
    }

    protected findEditorElement(container: HTMLElement): TEditor | null
    {
        return container.querySelector<TEditor>(this.editorSelector);
    }

    public override createTextValueAdapter(valueHost: IFieldValueHost, editor: HTMLElement, jivsElement: IJivsElement): ITextValueAdapter | null
    {
        return this.childEditorDefinitionAdapter.createTextValueAdapter(valueHost, editor, jivsElement);
    }
    public override createValueAdapter(valueHost: IFieldValueHost, editor: HTMLElement, jivsElement: IJivsElement | null): IValueAdapter | null
    {
        return this.childEditorDefinitionAdapter.createValueAdapter(valueHost, editor, jivsElement);
    }

    public override attachToSendValues(valueHost: IFieldValueHost, editor: HTMLElement, jivsElement: IJivsElement, options?: EditorInstallOptions): void
    {
        this.childEditorDefinitionAdapter.attachToSendValues(valueHost, editor, jivsElement, options ?? {});
    }

}
```

WrapperEditorAdapterDefinitionBase uses another EditorAdapterDefinition to handle the specifics needed
by the editor. That child definition is usually the one we built for when the editor is not within the container.
Thus we get the benefits of the TextValueAdapter, ValueAdapter and attachToSendValues() function from that
existing class.

Even though we use a child Definition adapter, any TextValueAdapter and ValueAdapter instance it creates
is still stored in properties of jivsElement. This allows the Dispatchers
to direct to anchors all of the time, while the TextValueAdapter internally has the editor element
from which to work.

##### Performance improved by assigning wrapperSelector property
The matches() function defaults to using anchorElement.querySelector(editorSelector) 
to locate the descendant editor. That is not very performant for large DOM trees
especially when matches is run against a list of Adapter definitions.
To improve performance, consider using a wrapperSelector to quickly filter 
out non-matching wrappers before performing a descendant search.

Example:
```html
<div class="wrapper">
    <input type="text" class="editor" />
</div>
```
In this example, the div has the class "wrapper" and the descendant editor has the class "editor".
The wrapperSelector could be "div.wrapper" and the editorSelector could be "input[type="text"].editor".

#### Excluded and Deferred Elements

The initial built-in definitions do not support:

* `select[multiple]`, pending a Jivs collection-value contract;
* `contenteditable`, which remains an application-defined widget scenario;
* radio inputs without an enclosing radio-group installation jivsElement;
* button, submit, reset, and image inputs, as they are not editors;
* `button`, `output`, `meter`, and `progress` elements, as they are not editors;
* reading file contents.

Action and display elements are not editors. File support is limited to the browser-exposed string available from `HTMLInputElement.value`.

## Field Presentation Adapters
A field presentation translates one field’s current validation state into changes to one widget. Each installed presentation is an element-bound object that may retain presentation-specific state.

### Field Presentation Contracts
Presentation installation occurs after the `ValueHostsManager` and its `IFieldValueHost` instances have been created. This allows installation to apply the field’s current validation state immediately, regardless of whether preliminary validation has already run.

`FieldValidationDispatcher` locates each relevant element, reads its installed `jivsFieldPresentation`, and invokes `apply()`. 

Although `ValueHostValidationState` includes the group that caused validation, `FieldValidationDispatcher` does not perform group routing. A field presentation is already scoped to one `IFieldValueHost` and reflects that field's current state regardless of which validation group produced it.

Field Presentation adapters can also supply their own ARIA guidance when their generated structure does not support the default behavior.

#### Field Presentation Interface and Base Class

```ts
interface IFieldPresentation {
    init(valueHost: IFieldValueHost): void;
    apply(
        state: ValueHostValidationState
    ): void;
    cultureChanged(): void;

    getStaticAriaUpdater():
        IAriaStaticUpdater | null;

    getAriaValidationStateUpdater():
        IAriaValidationStateUpdater | null;
}

abstract class FieldPresentationBase<
    TOptions extends FieldPresentationBaseOptions,
    TElement extends HTMLElement = HTMLElement
> extends PresentationBase<TOptions, TElement> 
  implements IFieldPresentation {

    public constructor(
        element: TElement,
        options?: TOptions,
        jivsElement?: IJivsElement | null
    ) {
    }

    public init(valueHost: IFieldValueHost): void {}

    public abstract apply(
        state: ValueHostValidationState
    ): void;

    public getStaticAriaUpdater(): IAriaStaticUpdater | null
    {
        return null;
    }

    public getAriaValidationStateUpdater(): IAriaValidationStateUpdater | null
    {
        return null;
    }    
//# region actually in PresentationBase    
    protected get presentationElement(): HTMLElement
    {
        return this.resolvePresentationElement(this.element);
    }

    protected resolvePresentationElement(element: TElement): HTMLElement
    {
        return element;
    }

    protected addClasses(list: string[]): void;
    protected removeClasses(list: string[]): void;
    protected variationClasses: string[];
    protected gatherPersistentClasses(list: string[]): void;
//#endregion presentationbase    
}

interface FieldPresentationBaseOptions extends PresentationBaseOptions
{
//#region actually in PresentationBaseOptions    
    /**
     * Style sheet class names to add to the presentation element that will always be present.
     * Defaults to an empty array.
     */
    variationClasses?: string[] | string | null;
//#endregion presentationBaseOptions    
}
```

An `IFieldPresentation` instance may retain its own state. Within `apply()`, `this` is the presentation instance; the target DOM element is available through `this.element` when the presentation derives from `FieldPresentationBase`.

`FieldPresentationBase.init()` retains the supplied `IFieldValueHost` and makes it available to subclasses through its protected `valueHost` property. It also retains the host's `ValueHostsManager` through `PresentationBase`. The host and current validation state continue to be supplied to each `apply()` call; the validation state is not retained by the base.

Applications may implement `IFieldPresentation` directly or derive from `FieldPresentationBase`.

`cultureChanged()` asks an installed presentation to refresh any content that depends on the active culture. `PresentationBase` supplies an empty implementation so presentations without culture-dependent content require no work. Implementations that localize content override it and resolve their content again using the associated manager's current active culture. It does not apply validation state or rerun initialization.

The style sheet classes are installed as described [below](#css-class-strategy). The user can supply their own classes in addition to the fixed ones through the `variationClasses` property on the options.

The optional ARIA getters allow a presentation whose generated HTML requires specialized accessibility behavior to supply immutable updater instances. A getter returning `null` means that the presentation supplies no specialized updater of that kind. The presentation itself does not mutate ARIA attributes through these getters.

#### Shared Presentation and Content Options

`FieldPresentationBase.init(valueHost)` and `FormPresentationBase.init(valueHostsManager)` call `PresentationBase.initCore(valueHostsManager)`. It retains the manager, obtains `IJivsDomServices`, and resolves options before applying persistent classes. Options are combined by a **shallow merge**, in this precedence order: component defaults, the component's global options group, and options supplied to the constructor. `getGlobalOptions()` selects the relevant group of `IJivsDomServices.options`. A constructor-supplied value overrides the corresponding global value; nested objects are not recursively merged.

`PresentationContentBase` provides the corresponding configuration mechanism for **both** `IMessageFrame` and `IErrorIndicatorContent` implementations. Their `setDomServices(domServices)` operation initializes access to services and resolves their options using the same precedence. In particular, `ColumnarErrorIndicatorContent` reads `domServices.options.columnarErrorIndicatorContent` and `PopupErrorMessageDisplayPresentation` reads `domServices.options.popupErrorMessageDisplay`. Message Frame implementations use their own component-specific global configuration where provided.

A presentation factory creates a fresh element-bound presentation; content objects are injected through its constructor and configured independently of the presentation. This preserves the distinction between presentation-level `variationClasses`, Message Frame `outerClasses`, and content-specific options.

#### Presentation Culture Changes

`PresentationBase` exposes `cultureChanged(): void` with an empty implementation. `IFieldPresentation` and `IFormPresentation` both include this method, so callers can notify either kind of installed presentation through its interface. A presentation with culture-dependent content overrides the method and resolves that content again using the associated manager's current active culture. It does not rerun `init()` or apply validation state.

The method is explicit rather than event-driven. Changing `ValueHostsManager.behaviors.activeCultureId` does not itself refresh presentation content. After changing it, the application calls `cultureChanged()` on that manager's Element Registry:

```ts
valueHostsManager.behaviors.activeCultureId = 'fr';
valueHostsManager.services.domServices
    .getElementRegistry(valueHostsManager)
    .cultureChanged();
```

The Registry refreshes each installed field or form presentation associated with its registered elements. It skips elements with no installed presentation and accounts for editor definitions that install a presentation on a `jivsElement` different from the original collected editor element. Presentations without localized content inherit the no-op implementation. A custom presentation may implement `cultureChanged()` directly.

`CompositeFieldPresentation` forwards the notification to each initialized child, using per-child failure logging so one failing child does not prevent other children from refreshing. Since it implements `IFieldPresentation` directly rather than deriving from `PresentationBase`, it must implement this method explicitly.

Adding `cultureChanged()` to the presentation interfaces is a source-breaking change for direct implementations. Custom implementations must add the method; presentations with no culture-dependent content can leave it empty.

#### CSS Class Strategy
##### Persistent classes
A persistent class remains applied to the presentation element throughout its installed lifetime, regardless of validation state. `FieldPresentationBase.init()` gathers these classes through `gatherPersistentClasses()` and then applies the classes supplied through `variationClasses`.

Concrete presentations and their base classes contribute identifiers for the behavior they provide. For example, `ErrorMessageDisplayPresentationBase` contributes `jivs-errormessagedisplay`, while `InlineErrorMessageDisplayPresentation` contributes `jivs-inlineerrormessagedisplay`.

A subclass overriding `gatherPersistentClasses()` must call its base implementation before adding its own classes:

```ts
protected override gatherPersistentClasses(list: string[]): void
{
    super.gatherPersistentClasses(list);
    list.push('jivs-inlineerrormessagedisplay');
}
```

Applications add persistent customizations through `variationClasses` when constructing a presentation.

##### Stateful classes
Stateful classes are added and removed as presentation state changes.

| CSS class | State |
|---|---|
| `jivs-invalid` | `ValueHostValidationState.isValid` is `false`. |
| `jivs-validated` | Validation completed with `ValidationStatus.Valid`. |
| `jivs-corrected` | A previously invalid value has been corrected. |
| `jivs-required` | `IFieldValueHost.required` is `true`. |
| `jivs-has-issues` | The current validation state contains one or more issues. |
| `jivs-open` | A triggered presentation is open. |
| `jivs-popup-open` | A popup is open. |

The first four belong to presentations derived from `IsValidFieldPresentationBase`. Error Message Display presentations use `jivs-has-issues`; triggered presentations use `jivs-open`, and Popup presentations additionally use `jivs-popup-open` to indicate popup state.

The supplied stylesheet uses stateful classes for essential behavior and persistent variation classes for optional appearance. Its selectors generally use `:where()` so application selectors can override them without escalating specificity.

For example, the absence of `jivs-has-issues` hides an Error Message Display:

```css
:where(.jivs-errormessagedisplay:not(.jivs-has-issues)) {
    display: none;
}
```

#### Field Presentation Classes and their CSS Classes

| Class name | Inherits | Persistent CSS classes | Stateful CSS classes |
|---|---|---|---|
| `FieldPresentationBase` | `PresentationBase` | Supplied by subclasses | Supplied by subclasses |
| `IsValidFieldPresentationBase` | `FieldPresentationBase` | `jivs-isvalidpresentation` | `jivs-invalid`; optionally `jivs-validated`, `jivs-corrected`, `jivs-required` |
| `EditorFieldPresentationBase` | `IsValidFieldPresentationBase` | `jivs-editor` | Inherited |
| `WrappedEditorFieldPresentationBase` | `IsValidFieldPresentationBase` | `jivs-wrapped-editor` | Inherited |
| `ErrorMessageDisplayPresentationBase` | `FieldPresentationBase` | `jivs-errormessagedisplay` | `jivs-has-issues` |
| `InlineErrorMessageDisplayPresentation` | `ErrorMessageDisplayPresentationBase` | `jivs-inlineerrormessagedisplay` | Inherited |
| `TriggeredErrorMessageDisplayPresentationBase` | `ErrorMessageDisplayPresentationBase` | `jivs-triggerederrormessagedisplay` | `jivs-open`, inherited |
| `PopupErrorMessageDisplayPresentation` | `TriggeredErrorMessageDisplayPresentationBase` | `jivs-popuperrormessagedisplay` | `jivs-popup-open`, inherited |
| `TargetErrorMessageDisplayPresentation` | `TriggeredErrorMessageDisplayPresentationBase` | `jivs-targeterrormessagedisplay` | Inherited |
| `CompositeFieldPresentation` | `IFieldPresentation` | None | Managed by its children |

Concrete implementations of `IsValidFieldPresentationBase` include `FieldContainerPresentation`, `LabelPresentation`, and `RequiredIndicatorPresentation`.

Concrete implementations of `EditorFieldPresentationBase` include `TextInputPresentation`, `CheckboxPresentation`, `FileInputPresentation`, `RadioButtonsPresentation`, `SelectPresentation`, `TextAreaPresentation`,  and `PlaceholderPresentation`.

Concrete implementations of `WrappedEditorFieldPresentationBase` include `WrapperTextInputPresentation`, `WrapperCheckboxPresentation`, `WrapperFileInputPresentation`, `WrapperRadioButtonsPresentation`, `WrapperSelectPresentation`, and `WrapperTextAreaPresentation`.

The concrete error displays include `InlineErrorMessageDisplayPresentation` (directly from `ErrorMessageDisplayPresentationBase`), `PopupErrorMessageDisplayPresentation`, and `TargetErrorMessageDisplayPresentation` (both from `TriggeredErrorMessageDisplayPresentationBase`). `CompositeFieldPresentation` is a general-purpose `IFieldPresentation` composer, but its primary use is combining Error Message Display behaviors while remaining the sole presentation installed on its element.

#### Field Presentation Factory

The field presentation factory creates element-bound presentation instances from registered presentation names. It is consumed by the Field Presentation Installer.

```ts
export interface IPresentationFactory<TResult>
{
    /**
     * Registers a presentation creator function under the specified presentation name.
     * Replaces any previously registered creator function for the same presentation name.
     * 
     * @param presentationName The name of the presentation to register.
     * @param creator The function that creates a presentation instance for the given element.
     */
    register(presentationName: string, creator: PresentationCreator<TResult>): void;

    /**
     * Provides lazy registration by requesting the user to add with factor.register() when the 
     * supplied function is called. It is initially wired to deliver the FieldPresentations supplied
     * by the framework with default presentation names.
     */
    lazyRegistration(registrationFunction: (factory: IPresentationFactory<TResult>) => void): void;

    /**
     * Sets the default presentation name for a given role.
     * 
     * @param role The role for which to set the default presentation name.
     * @param presentationName The default presentation name to associate with the role.
     */
    setDefaultPresentationName(role: ElementRole | string, presentationName: string): void;

    /**
     * Creates a presentation instance for the given element, role, and optional presentation name.
     * 
     * @param element The DOM element for which to create the presentation.
     * @param role The role of the element for which to create the presentation.
     * @param presentationName The optional presentation name to use for creating the presentation.
     * When supplied, it overrides the default presentation name set for the role.
     */
    create(element: IJivsElement, role: ElementRole | string, presentationName?: string | null): TResult;
}
type PresentationCreator<TResult> = (
    element: IJivsElement
) => TResult;
```

```ts
class FieldPresentationFactory implements IPresentationFactory<IFieldPresentation> {

}
```

Presentation names and roles are open-ended strings. The built-in `ElementRole` values provide the standard role vocabulary, while applications may register presentations and defaults for custom roles.

`register()` associates a presentation name with a creator. Registering the same name again replaces its creator for future installations. Presentations already installed on elements are unaffected.

`setDefaultPresentationName()` associates a role with the presentation name used when `create()` receives no explicit name. For editors, `IEditorInstaller` first considers `EditorInstallOptions.presentationName`, then `IEditorAdapterDefinition.recommendedFieldPresentationName`. Only when neither supplies a value does it pass `undefined`, allowing the factory to use the default registered for `ElementRole.editor`.

Assigning another default for the same role replaces the earlier string. The method does not require the named presentation to be registered at that time, allowing defaults and creators to be configured in either order.

The factory does not provide an operation for removing a role default after it has been assigned.

`create()` resolves the presentation name as follows:

1. When `presentationName` is supplied, use it directly.
2. Otherwise, obtain the default presentation name registered for `role`.
3. Resolve the creator registered under that name.
4. Invoke the creator with `element`
5. Return the resulting IFieldPresentation instance.

If an explicit name is not registered, or an omitted name has no role default, the factory logs the failure and throws. A role default that identifies an unregistered presentation also logs and throws when creation is attempted.

Each successful call creates a new presentation instance for the supplied element. The factory does not retain created presentations or DOM elements.

`DomServices` exposes the replaceable factory used by the installer:

```ts
domServices.fieldPresentationFactory
```

This public access allows applications to register their presentations and replace built-in registrations or role defaults during setup.

Because the factory uses logging, it requires a reference to DomServices which has a reference to JivsServices.loggingService.

#### Field Presentation Installer

```ts
interface IFieldPresentationInstaller {
    install(
        valueHost: IFieldValueHost,
        element: IJivsElement,
        role: ElementRole | string,
        options?: FieldPresentationInstallOptions
    ): IFieldPresentation | null;
}

interface FieldPresentationInstallOptions {
    presentationName?: string | null;
}
```

The three possible `options.presentationName` values have distinct meanings:

| Value       | Meaning                                                  |
| ----------- | -------------------------------------------------------- |
| String      | Create the presentation registered under that name.      |
| `undefined` | Use the default presentation name registered for `role`. |
| `null`      | Use the default presentation name registered for `role`. |

Presentation installation is idempotent through `IJivsElement.jivsFieldPresentation`:

| Existing property value | Installer behavior                                      |
| ----------------------- | ------------------------------------------------------- |
| `undefined`             | Perform presentation installation.                      |
| Presentation instance   | Preserve the existing instance without applying it.     |
| `null`                  | Preserve `null` without attempting presentation resolution. |

When the presentation property is `undefined`, the installer:

1. Calls `fieldPresentationFactory.create()` with the element, role, and requested presentation name.
2. Executes `init(valueHost)`.
3. Applies the current field state:

    ```ts
    presentation.apply(
        valueHost.currentValidationState
    );
    ```

4. Assigns the successfully initialized presentation to `element.jivsFieldPresentation`.

Using `currentValidationState` allows presentation installation to occur before or after an application calls:

```ts
valueHost.validate({
    preliminary: true
});
```

When validation has not run, `currentValidationState` supplies the field’s initial neutral state. When validation has already run, the newly installed presentation immediately reflects the resulting state.

A later validation callback may apply the same state again. Presentation implementations must therefore tolerate repeated `apply()` calls.

If factory resolution, presentation creation, or the initial `apply()` call throws, installation logs and propagates the failure. The presentation property remains `undefined`, identifying that installation did not complete successfully.

Replacing the DOM element creates a new installation lifetime. The replacement element begins with both `jivsFieldPresentation` and `jivsAriaValidationStateUpdater` set to `undefined` and must be installed separately.

### Built-in Field Presentations
`jivs-dom` supplies field presentations for common validation visualizations. Applications can replace their registrations, select another presentation explicitly, or derive from the exported base classes.

Presentation code owns visual content and CSS state. The initial presentation CSS will be supplied in one file:

```text
assets/jivs-dom.css
```

#### Presentations for non-error roles

Editors, labels, required indicators, and field containers all benefit from these values supplied by the apply function:

- ValueHostValidationState.isValid - when false, indicates invalid.
- ValueHostValidationState.status = ValidationStatus.Valid - indicates "validated"
- ValueHostValidationState.corrected = true - indicates "corrected"
- FieldValueHost.required = true - indicates "required"

The IsValidFieldPresentationBase class supplies the base structure for these. It knows how to address each of those states,
using these fixed style class names:
- 'jivs-invalid' - isValid=false
- 'jivs-validated' - ValidationStatus.Valid
- 'jivs-corrected' - corrected = true
- 'jivs-required' - required = true

jivs-dom.css supplies these style sheet class names to use with the class properties on IsValidFieldPresentationBase.

Implementations of IsValidFieldPresentationBase have these responsibilities:
- Provide a persistent class name through gatherPersistentClasses() to associate the HTML with the class you are creating.
- Provide either the default value or null for not used for each of the invalidClass, validatedClass, correctedClass, and requiredClass in their respective default() functions.
- Update jivs-dom.css with any specific implementation for those CSS classes they're using.

`WrappedEditorFieldPresentationBase` inherits `IsValidFieldPresentationBase` for an editor contained by a wrapper element that participates in the editor widget.

```ts
<tag class='editorwrapper'>
   <input />
</tag>
```
It directs presentation to the wrapper rather than the editor element, so presentation classes are assigned to the wrapper.

#### Self-Naming Label Presentation

`SelfNamingLabelPresentation` derives from `LabelPresentation` and supplies the label element's content from its associated Field Value Host. It retains the existing label presentation's validation and required-state CSS behavior. The existing `LabelPresentation` remains available for labels whose content is supplied by the page.

The presentation obtains the label through `valueHost.getLabel()`. This uses the configured `label` and, when provided, `labell10n` with the manager's active culture. Localization supports the feature, but the purpose of the presentation is to use the Value Host's label, whether or not a localization key is configured.

The presentation has two potentially distinct elements:

- The **presentation element** receives the presentation's CSS classes.
- The **label text container** receives the label content. The optional `contentTagSelector` identifies a descendant of the presentation element. When no selector is supplied, the presentation element is also the label text container.

If the selector finds no element, log an Error and use the presentation element as the label text container. Replacing its content can remove its existing descendants, so the log should identify the affected element.

The selector is available in a separate self-naming-label global options group and in the presentation's instance options. Instance options supplied by the factory creator override the global options. An instance may specify `null` to disable a global selector and use the presentation element without logging an error. Self-naming-label global options do not inherit the existing label global options.

During `init(valueHost)`, the presentation obtains the label and writes it as plain text using `textContent`, so label text is not interpreted as HTML. If `getLabel()` returns an empty string, leave the existing content unchanged. Validation updates continue to use the inherited `apply()` behavior; they do not rewrite the label.

The Field Presentation Factory can register the presentation as `SelfNamingLabel`. It remains a field presentation for `ElementRole.label`; SimpleDom can select a named presentation through `data-jivs-presentation`. SimpleDom does not supply presentation instance options from markup; factory creators provide them. Whether the Jivs DOM service configuration makes this the default label presentation remains a separate decision.

`cultureChanged()` reruns the same label resolution used by `init()`, so the label reflects the manager's current active culture. It leaves the existing content unchanged when `getLabel()` returns an empty string.

#### Error Display Presentations

##### Presentation Container, Message Frame, and Message Content

An error display separates three presentation responsibilities:

| Part | Owner | Responsibility |
|---|---|---|
| Presentation Container | Field Presentation or Form Presentation | Connects the display to Jivs validation state and owns state, visibility, positioning, and presentation-variation classes. |
| Message Frame | `IMessageFrame` implementation | Supplies the structure surrounding the messages, such as headers, footers, icons, and columns. |
| Message Content | `IssuesFoundFormatterService` | Produces the actual error-message HTML from the supplied `IssueFound` objects. |

For a Field Error Display, the Presentation Container is normally the application-supplied element having `data-jivs-role="error"`. The presentation applies its persistent, stateful, and variation classes to that element, while its injected `IMessageFrame` determines the displayed structure.

Inline and popup presentations compose the layers differently:

```mermaid
flowchart TB
    INLINE_PRESENTATION["Inline Presentation Container"]
    INLINE_FRAME["Message Frame"]
    INLINE_CONTENT["Message Content"]

    POPUP_PRESENTATION["Popup Presentation Container"]
    POPUP_TRIGGER["IErrorIndicatorContent: visible indicator"]
    POPUP["Popup container (IPopupMechanism)"]
    POPUP_FRAME["Message Frame"]
    POPUP_CONTENT["Message Content"]

    INLINE_PRESENTATION --> INLINE_FRAME
    INLINE_FRAME --> INLINE_CONTENT

    POPUP_PRESENTATION --> POPUP_TRIGGER
    POPUP --> POPUP_FRAME
    POPUP_FRAME --> POPUP_CONTENT
```

The popup Presentation Container does not contain the Message Frame. It remains the Jivs-connected anchor or trigger. The popup mechanism receives the `IMessageFrame`, supplies a popup-owned target element to it, and uses the resulting Message Frame as the popup content.

This separation allows the same Message Frame and Message Content implementations to be used by inline displays, popup displays, and form-level presentations.

##### Message Frame Types

`IMessageFrame` defines initialization, container requirements, and application of a Message Frame:

```ts
interface IMessageFrame
{
    setDomServices(domServices: IJivsDomServices): void;
    needsContainerUpdate(): boolean;
    apply(
        containerElement: HTMLElement,
        issuesFound: IssueFound[],
        valueHostsManager: IValueHostsManager,
        fieldValueHost: IFieldValueHost | null
    ): void;
}
```

`setDomServices()` follows the shared `PresentationContentBase` initialization and options-resolution pattern and supplies the services used to format issues and resolve localized presentation text. `needsContainerUpdate()` reports whether the presentation must apply `jivs-messagecontent` to the target element. `apply()` builds the frame and assigns it to that target.

| Type | Responsibility |
|---|---|
| `MessageFrameBase` | Supplies DOM-service access, Message Content generation, localized text resolution, summary-message selection, and message limits. |
| `MessageFrame` | Provides the minimal frame containing only Message Content. |
| `NotificationMessageFrame` | Displays one configured notification instead of listing individual issues. |
| `TemplatedMessageFrame` | Uses an application-supplied HTML template containing Message Frame tokens. |
| `LayoutMessageFrameBase` | Generates a fixed outer layout, persistent frame classes, and the standard Message Content container. |
| `HeaderFooterMessageFrame` | Generates an optional header, Message Content, and an optional footer. |
| `IconMessageFrame` | Generates an icon column and a content column containing an optional header and Message Content. |

The Message Frame hierarchy is:

```mermaid
classDiagram
    class IMessageFrame {
        <<interface>>
    }
    class MessageFrameBase {
        <<abstract>>
    }
    class MessageFrame
    class NotificationMessageFrame
    class TemplatedMessageFrame
    class LayoutMessageFrameBase {
        <<abstract>>
    }
    class HeaderFooterMessageFrame
    class IconMessageFrame

    IMessageFrame <|.. MessageFrameBase
    MessageFrameBase <|-- MessageFrame
    MessageFrameBase <|-- NotificationMessageFrame
    MessageFrameBase <|-- TemplatedMessageFrame
    TemplatedMessageFrame <|-- LayoutMessageFrameBase
    LayoutMessageFrameBase <|-- HeaderFooterMessageFrame
    LayoutMessageFrameBase <|-- IconMessageFrame
```

`MessageFrameBaseOptions` supplies `useSummaryMessages` and `messagesLimit`. `TemplatedMessageFrameOptions` adds localized or fallback header and footer text. `LayoutMessageFrameBaseOptions` adds `outerClasses`, which applies application classes to a generated Message Frame rather than to the Presentation Container.

`MessageFrame` adds `jivs-messageframe` to its target and places Message Content directly into that element. Because it does not generate a separate Message Content wrapper, `needsContainerUpdate()` returns `true` so the presentation also applies `jivs-messagecontent` to the target.

`NotificationMessageFrame` writes one notification into its target instead of generating individual issue messages. It is useful when a Validation Summary only needs to say that errors exist while field presentations show the details. Configure `contentHtml` and, optionally, the `contentHtmll10n` localization key; the default content is `Fix the errors.`. Resolved content supports `{Count}` and, when a Field Value Host is supplied, its HTML-encoded `{Label}`. Instance options override `domServices.options.notificationMessageFrame`, which overrides defaults. The frame uses its target as the content container, so `needsContainerUpdate()` returns `true`. Its inherited issue-message selection and limit options do not affect the notification.

`HeaderFooterMessageFrame` generates:

```html
<div class="jivs-layoutmessageframe
            jivs-headerfootermessageframe
            [outerClasses]">
    <div class="jivs-header">{Header}</div>
    <div class="jivs-messagecontent">{IssuesFound}</div>
    <div class="jivs-footer">{Footer}</div>
</div>
```

The header and footer elements are each omitted when their corresponding text and localization options are absent. Message Content is always present.

`IconMessageFrame` generates:

```html
<div class="jivs-layoutmessageframe
            jivs-iconmessageframe
            [outerClasses]">
    <div class="jivs-column1">
        <span class="jivs-icon" aria-hidden="true"></span>
    </div>
    <div class="jivs-column2">
        <div class="jivs-header">{Header}</div>
        <div class="jivs-messagecontent">{IssuesFound}</div>
    </div>
</div>
```

Its optional header is omitted when no header text is configured. `iconContent` inserts supplied HTML into `span.jivs-icon`; otherwise `imageSrc` generates `img.jivs-icon`. When neither is supplied, the empty span allows CSS to provide a glyph through `::after`. `iconContent` takes precedence when both options are supplied.

##### Message Frame Templates and Tokens

`TemplatedMessageFrame` supports three structural tokens:

| Token | Purpose |
|---|---|
| `{IssuesFound}` | Required location for generated Message Content HTML. |
| `{Header}` | Optional location for resolved header text. |
| `{Footer}` | Optional location for resolved footer text. |

TemplatedMessageFrameOptions include:
- headerHtml - The text that replaces the {Header} token. It can contain HTML. Be sure to HTML encode where necessary.
- headerHtmll10n - The localization key for the header text. 
- footerHtml - The text that replaces the {Footer} token. It can contain HTML. Be sure to HTML encode where necessary.
- footerHtmll10n - The localization key for the footer text. 
- useSummaryMessages - Whether to use summary messages instead of detailed messages.
- messagesLimit - The maximum number of messages to display, if any.

Resolved header and footer text can use `{Count}` for the number of supplied issues and `{Label}` for the HTML-encoded label of a supplied Field Value Host. Localized text selected through `headerHtmll10n` and `footerHtmll10n` supports the same tokens.

`{IssuesFound}` is deliberately inserted as prepared HTML. Validation-message tokens are resolved before that insertion and may produce purpose-specific spans:

```html
The value for <span class="token label">Password</span> must contain at least
<span class="token value">12</span> characters.
```

The common `token` class supports shared styling. The additional `label`, `parameter`, `value`, or `message` class identifies the token purpose. Detailed message-token resolution remains the responsibility of `jivs-engine` and `IssuesFoundFormatterService`.

##### Error Indicator Content

Popup error displays use two independently configurable content components. `IErrorIndicatorContent` generates the **visible, interactive trigger** within the installed Field Error Display element. `IMessageFrame` generates the actual validation messages within the popup mechanism's separate container. An indicator is not itself a Message Frame, and the popup's content does not become a descendant of the indicator.

`ColumnarErrorIndicatorContent` is the built-in indicator content implementation. It emits the persistent classes `jivs-errorindicatorcontent` and `jivs-columnarerrorindicatorcontent`, with three child elements: `jivs-column1`, `jivs-column2`, and `jivs-column3`. All three elements are always generated, even for empty content. `column1Html` defaults to `&#9888;` (⚠); `column2Html` and `column3Html` may supply additional text, HTML, or symbols. Each column has an independent localization-key option (corresponding `...l10n` property) and can be customized through the global `columnarErrorIndicatorContent` options group or constructor options.

`ColumnarErrorIndicatorContent` derives its shared service and options behavior from `PresentationContentBase`, just as the Message Frame implementations do. Content HTML is generated by TypeScript rather than by indicator CSS pseudo-elements. CSS remains responsible for fonts, spacing, color, and interactive appearance, including each column's independent hover treatment.

##### Error Display Architecture

The error-display foundation separates five responsibilities:

* validation-state handling and common CSS state;
* construction of the Message Frame;
* generation of Message Content;
* event-driven opening and closing;
* coordination between popup presentations.

Inline error displays use the first three responsibilities. Triggered presentations add triggers, transition state, and delays. Popup coordination is a separate responsibility of `PopupErrorMessageDisplayPresentation`; Target presentations do not register with or affect `IPopupService`.

##### Types and Responsibilities

| Type | Responsibility |
|---|---|
| `IMessageFrame` | Builds the reusable Message Frame in a target selected by the presentation. |
| `ErrorMessageDisplayPresentationBase` | Common Field Presentation base for `ElementRole.error`. Owns the injected `IMessageFrame`, initializes common CSS, and routes validation state to `applyIssuesFound()` or `removeIssuesFound()`. |
| `InlineErrorMessageDisplayPresentation` | Places the Message Frame directly into the installed presentation element. It does not use triggers. |
| `IErrorMessageDisplayController` | Defines the `open()`, `close()`, and `toggle()` operations invoked by triggers and, for popup controllers, `IPopupService`. |
| `IErrorMessageDisplayTriggerContext` | Supplies one operation with its anchor, DOM services, Field Value Host, and controller. |
| `ErrorMessageDisplayTriggerContext` | Standard context implementation. It can release its retained references through `dispose()`. |
| `IErrorMessageDisplayTrigger` | Installs event handlers or another triggering mechanism through `install(context)`. |
| `EditorTriggerBase` | Base for triggers that locate editor anchors and attach handlers through their `EditorAdapterDefinition`. It owns the trigger’s opening and closing delays. |
| `EditorFocusTrigger` | Opens on `focusin` and closes on `focusout` in the editor element. |
| `EditorHoverTrigger` | Opens on `mouseenter` and closes on `mouseleave` in the editor element. |
| `TriggerState` | Identifies whether a controller is `closed`, `opening`, `open`, or `closing`. |
| `TriggeredErrorMessageDisplayPresentationBase` | Implements `IErrorMessageDisplayController`, owns triggers, transition state, and the pending timer, and delegates actual presentation work to `openCore()` and `closeCore()`. It does not coordinate popup openings. |
| `TargetErrorMessageDisplayPresentation` | Uses the shared Message Frame to publish show and clear events on a target element. It uses triggers without registering with `IPopupService`. |
| `CompositeFieldPresentation` | Resolves named child presentations through the field presentation factory and delegates lifecycle and updater queries. The first child supplying each ARIA updater wins; failures are logged without stopping other children. At most one child should write message content into the shared element. |
| `IPopupService` | Coordinates popup controllers belonging to one `ValueHostsManager`. It supports controller registration, one-popup-at-a-time opening, forced closure, and disposal. Only popup presentations participate in this coordination. |
| `PopupService` | Standard manager-owned implementation of `IPopupService`. |
| `IErrorIndicatorContent` | Generates the popup presentation's visible trigger content. |
| `ColumnarErrorIndicatorContent` | Standard three-column trigger content, configured independently from its presentation. |
| `PopupErrorMessageDisplayPresentation` | Concrete triggered presentation that composes indicator content and a Message Frame and delegates popup behavior to `IPopupMechanism`. |
| `IPopupMechanism` | Abstraction responsible for popup container creation, placement, visibility, and container styling. |

`PopupErrorMessageDisplayPresentation` is the concrete popup presentation. It inherits `TriggeredErrorMessageDisplayPresentationBase`, writes `IErrorIndicatorContent` into its installation element, and supplies its injected `IMessageFrame` for display in a separate popup managed through `IPopupMechanism`. Popup-container generation, positioning, and styling are the mechanism's responsibility, not Jivs-DOM's.

##### Type Relationships

```mermaid
flowchart TB
    ANCHOR("IJivsElement")
    BASE("ErrorMessageDisplayPresentationBase")
    INLINE("InlineErrorMessageDisplayPresentation")
    TRIGGERED("TriggeredErrorMessageDisplayPresentationBase")
    POPUP("PopupErrorMessageDisplayPresentation")
    TARGET("TargetErrorMessageDisplayPresentation")
    COMPOSITE("CompositeFieldPresentation")
    FRAME("IMessageFrame")

    CONTROLLER("IErrorMessageDisplayController")
    TRIGGERS("IErrorMessageDisplayTrigger[]")
    CONTEXT("IErrorMessageDisplayTriggerContext")
    STATE("TriggerState and timer")

    VALUE_HOST("IFieldValueHost")
    MANAGER("ValueHostsManager metadata")
    POPUP_SERVICE("IPopupService / PopupService")

    ANCHOR -->|"jivsFieldPresentation"| BASE
    ANCHOR -->|"or"| COMPOSITE
    INLINE -->|"extends"| BASE
    TRIGGERED -->|"extends"| BASE
    POPUP -->|"extends"| TRIGGERED
    TARGET -->|"extends"| TRIGGERED
    BASE -->|"owns"| FRAME
    COMPOSITE -->|"creates named children"| FACTORY["Field Presentation Factory"]
    COMPOSITE -->|"delegates to"| INLINE
    COMPOSITE -->|"or"| TARGET

    TRIGGERED -.->|"implements"| CONTROLLER
    TRIGGERED -->|"owns"| TRIGGERS
    TRIGGERED -->|"owns"| STATE
    CONTEXT -->|"references"| CONTROLLER
    CONTEXT -->|"references"| ANCHOR
    CONTEXT -->|"references"| VALUE_HOST

    VALUE_HOST -->|"valueHostsManager"| MANAGER
    MANAGER -->|"metadata owns"| POPUP_SERVICE
    POPUP -->|"registers"| POPUP_SERVICE
    POPUP_SERVICE -->|"coordinates"| POPUP
```

##### Common Error Display Processing

`ErrorMessageDisplayPresentationBase` receives:

* the installed presentation element;
* a fresh `IMessageFrame`;
* presentation options.

During `init()`, the base implementation applies persistent and variation classes and supplies DOM services to the injected `IMessageFrame`.

Each `apply()` call first removes the earlier Issue Found state. When `state.issuesFound` contains entries, it invokes `applyIssuesFound()`; otherwise the presentation remains without Issue Found state.

The common base manages the `jivs-has-issues` class but does not assume where Issue Found content belongs. An inline presentation uses the installed element. A popup presentation may use a generated popup content element.

##### Inline Error Messages

`InlineErrorMessageDisplayPresentation` adds `jivs-inlineerrormessagedisplay` and uses the installed presentation element as its Message Frame target.

When `IMessageFrame.needsContainerUpdate()` returns `true`, the presentation also applies `jivs-messagecontent`. This supports a minimal `MessageFrame` that uses the Presentation Container directly as the Message Content container.

When issues exist, it:

1. Applies `jivs-has-issues`.
2. Passes the Presentation Container and issues to `IMessageFrame.apply()`.

When issues are removed, it:

1. Removes the common Issue Found CSS state.
2. Clears the element’s content.

Inline presentations do not install triggers or participate in popup coordination.

##### Trigger Collaboration

A trigger receives an `IErrorMessageDisplayTriggerContext` through:

```ts
install(context: IErrorMessageDisplayTriggerContext): void;
```

The context provides:

```ts
interface IErrorMessageDisplayTriggerContext
{
    readonly jivsElement: IJivsElement;
    readonly domServices: IJivsDomServices;
    readonly valueHost: IFieldValueHost;
    readonly controller: IErrorMessageDisplayController;

    dispose(): void;
}
```

The context’s `jivsElement` is the anchor for the error-display presentation. It is not necessarily an editor jivsElement.

Editor triggers use `IJivsDomServices.resolveFieldElement()` to obtain the editor anchors associated with the Field Value Host. For each editor jivsElement, they call its `EditorAdapterDefinition.attachEventHandler()` operation. The adapter definition resolves the actual editor widget and maps the requested DOM event name when necessary.

Triggers associated with other roles may install ordinary DOM event listeners directly.

`EditorFocusTrigger` installs:

* `focusin` to request opening on the editor element;
* `focusout` to request closing on the editor element.

`focusin` and `focusout` are used because they bubble and therefore support composite editor widgets more reliably than `focus` and `blur`.

`EditorHoverTrigger` installs:

* `mouseenter` to request opening on the editor element;
* `mouseleave` to request closing on the editor element.

##### Popup Indicator Activation

`PopupErrorMessageDisplayPresentation` provides click activation by default: its click trigger requests `controller.toggle(context, 0, 0)` for immediate toggling. `ErrorMessageDisplayKeyAsClickTrigger` supports keyboard activation by handling Enter and Space on `keydown`, calling `preventDefault()` and then `context.jivsElement.click()`. `keyboardPopupEnabled` defaults to `true`.

Optional event triggers are controlled by presentation options:

| Option or event | Default | Open delay | Close delay |
|---|---|---|---|
| Click | Enabled | 0 ms | 0 ms |
| `keyboardPopupEnabled` (Enter / Space) | `true` | Delegates to click | Delegates to click |
| `popupOnHover` | `false` | 250 ms | 750 ms |
| `popupOnFocus` | `false` | 250 ms | 750 ms |

When keyboard or focus interaction is enabled, initialization sets `tabindex` only when the installation element lacks that attribute. The instance-only `tabIndex` option supplies the value; its default is `0`. Existing authored `tabindex` is preserved. No element-tag detection is required for this rule. Trigger installation does not determine `role`, `aria-label`, or other accessibility naming, which are handled separately by ARIA updaters.

##### Trigger-Owned Delays

Each trigger owns the delays appropriate to the interaction it installs.

For example, an editor-focus trigger may delay opening so that quickly tabbing through a field does not display a popup. It may delay closing long enough to allow focus or pointer movement into the popup.

A trigger passes its delays to the controller:

```ts
context.controller.open(context, openDelay);
context.controller.close(context, closeDelay);
```

The controller operations return `void`. They represent transition requests rather than a promise that the eventual core operation will succeed.

A zero delay requests immediate processing. It is also used when validation or popup coordination must force closure and cancel pending activity.

##### Trigger State

```ts
enum TriggerState
{
    closed,
    opening,
    open,
    closing
}
```

`TriggeredErrorMessageDisplayPresentationBase` owns one `TriggerState` value and at most one pending timer.

| Current state | Request | Behavior |
|---|---|---|
| `closed` | `open()` | Opens immediately or enters `opening` and schedules opening. |
| `closed` | `close()` | No action. |
| `opening` | `open()` | Leaves the existing opening request unchanged. |
| `opening` | `close()` | Cancels the opening timer and becomes `closed`. |
| `open` | `open()` | No action. |
| `open` | `close()` | Closes immediately or enters `closing` and schedules closure. |
| `closing` | `close()` with a delay | Leaves the existing closing request unchanged. |
| `closing` | `close()` with zero delay | Cancels the delayed closure and attempts closure immediately. |
| `closing` | `open()` | Cancels the closing timer and restores `open` without calling `openCore()` again. |

A delayed timer clears its stored handle before invoking other code. Before and after each potentially reentrant operation, the controller verifies that the expected transitional state remains active.

This protects a newer transition when DOM work synchronously raises another focus, pointer, or application event.

##### Core Operations

Subclasses implement:

```ts
protected abstract openCore(
    context: IErrorMessageDisplayTriggerContext
): boolean;

protected abstract closeCore(
    context: IErrorMessageDisplayTriggerContext
): boolean;
```

These operations are synchronous.

`openCore()` returns `true` when the presentation was opened successfully. The controller then enters `TriggerState.open`. A failure returns it to `TriggerState.closed`.

`closeCore()` returns `true` when the presentation was closed successfully. The controller then enters `TriggerState.closed`. A failure returns it to `TriggerState.open`.

`PopupErrorMessageDisplayPresentation` uses these methods to coordinate the popup mechanism and the `jivs-popup-open` state class. `TargetErrorMessageDisplayPresentation` uses them to publish and clear target events and inherits the `jivs-open` state class. The popup mechanism owns popup-container generation, positioning, visibility, and appearance.

##### Triggered Opening and Popup Coordination

`TriggeredErrorMessageDisplayPresentationBase` executes `openCore()` when an opening request takes effect, either immediately or after its configured delay. It does not consult `IPopupService`. `PopupErrorMessageDisplayPresentation` overrides this path to call `prepareToOpen()` when an `IPopupService` is available, immediately before its own `openCore()`; `TargetErrorMessageDisplayPresentation` uses the base path directly.

```mermaid
flowchart TB
    EVENT("Installed trigger event")
    REQUEST("IErrorMessageDisplayController.open")
    DELAY("Immediate execution or opening timer")
    POPUP{"Popup presentation?"}
    SERVICE("Popup calls IPopupService.prepareToOpen when available")
    OTHERS("Other registered popup presentations close with delay 0")
    DIRECT("Base path calls openCore directly")
    CORE("openCore")
    OPEN("TriggerState.open")

    EVENT -->|"supplies context and delay"| REQUEST
    REQUEST --> DELAY
    DELAY --> POPUP
    POPUP -->|"yes"| SERVICE
    POPUP -->|"no"| DIRECT
    SERVICE --> OTHERS
    OTHERS --> CORE
    DIRECT --> CORE
    CORE -->|"successful"| OPEN
```

Popup coordination occurs when the popup opening delay expires, not when the delayed opening is initially requested. This allows the currently visible popup to remain available until its replacement is ready to open. Opening a Target presentation never closes a popup, and `closePopups()` never closes a Target presentation.

##### Popup Service

One `PopupService` belongs to one `ValueHostsManager` and is retained in manager metadata. `IJivsDomServices` remains stateless and provides access to the manager-specific service through `getPopupService()`.

The service retains:

```ts
Map<IErrorMessageDisplayController, TriggerContextFactory>
```

The controller is the registration identity. Registering the same controller again replaces its earlier context factory. In the current design, `PopupErrorMessageDisplayPresentation` is the only presentation that registers.

The factory creates a fresh context when the service must force that controller closed. A context instance is not retained in the registration.

`prepareToOpen(controller)` invokes:

```ts
otherController.close(context, 0);
```

for every registered popup controller except the controller preparing to open. This closes visible popups and cancels popups whose delayed opening has not yet completed.

`closePopups()` performs the same forced closure for every registered popup controller. It is the developer-facing operation for dismissing popup presentations associated with the manager. Target presentations are not registered and are unaffected.

`dispose()` closes the registered popups and clears the controller/factory map so the service no longer retains presentations or Field Value Hosts through their context factories.

##### Context Lifetimes

Trigger contexts have two distinct lifetimes.

An installation context is passed to each trigger during initialization. Installed event-handler closures capture that context, so it remains alive for the lifetime of those handlers. It cannot be disposed while those handlers remain installed.

A temporary context is created for operations such as:

* validation-driven forced closure;
* `IPopupService.prepareToOpen()`;
* `IPopupService.closePopups()`.

These operations call `close(context, 0)` synchronously. Their temporary contexts can therefore be disposed immediately afterward, releasing their jivsElement, DOM service, Field Value Host, and controller references.

Trigger detachment is not currently part of the presentation contract. If detachment is introduced later, it must remove installed handlers before disposing their captured installation context.

##### Validation-Driven Closure

When a later validation state contains no issues, `TriggeredErrorMessageDisplayPresentationBase.apply()` forces closure:

```ts
this.close(context, 0);
```

This operation does not depend on the presentation already being `open`.

It also handles a presentation in `opening` state by canceling its opening timer and establishing `closed`. This prevents a delayed popup from appearing after its issues have been removed.

##### CSS State

Error-display CSS follows the same three-layer division as its HTML.

Presentation Container classes control display state, outer appearance, and positioning:

| CSS class | Purpose |
|---|---|
| `jivs-errormessagedisplay` | Identifies every Error Message Display presentation. |
| `jivs-inlineerrormessagedisplay` | Identifies an inline Error Message Display. |
| `jivs-triggerederrormessagedisplay` | Identifies a trigger-controlled Error Message Display. |
| `jivs-popuperrormessagedisplay` | Identifies the concrete popup trigger presentation. |
| `jivs-targeterrormessagedisplay` | Identifies the concrete target-event presentation. |
| `jivs-errorindicatorcontent` and `jivs-columnarerrorindicatorcontent` | Identify generated indicator content and its columnar layout. |
| `jivs-has-issues` | Indicates that validation supplied one or more issues. |
| `jivs-open` | Indicates that a triggered presentation is open. |
| `jivs-popup-open` | Indicates that a popup is open. |

Applications pass outer appearance and positioning classes through `variationClasses`. The supplied stylesheet includes `jivs-inlineerrormessagedisplay-variant-accent`, `jivs-inlineerrormessagedisplay-variant-panel`, `jivs-position-below`, and `jivs-position-beside`. Popup indicators offer `jivs-popuperrormessagedisplay-variant-button` and `jivs-popuperrormessagedisplay-variant-pill` as alternative appearances; without either, the indicator remains unadorned.

Message Frame classes identify generated structure:

| CSS class | Purpose |
|---|---|
| `jivs-messageframe` | Basic `MessageFrame`. |
| `jivs-layoutmessageframe` | Frame generated through `LayoutMessageFrameBase`. |
| `jivs-headerfootermessageframe` | `HeaderFooterMessageFrame`. |
| `jivs-iconmessageframe` | `IconMessageFrame`. |
| `jivs-header` and `jivs-footer` | Generated frame header and footer. |
| `jivs-column1` and `jivs-column2` | Icon and content columns. |
| `jivs-icon` | Generated icon `span` or `img`. |

Applications pass additional classes for a generated Message Frame through `outerClasses`. These classes are distinct from the Presentation Container's `variationClasses`.

The element immediately containing formatter output has `jivs-messagecontent`. Resolved values within messages use `token` together with a purpose class such as `label`, `parameter`, `value`, or `message`.

CSS variables follow the same ownership:

| Variable prefix | Target |
|---|---|
| `--jivs-messagecontent-` | Message Content and resolved tokens. |
| `--jivs-messageframe-` | Frame layout, headers, footers, and icons. |
| `--jivs-variant-` | Presentation Container appearance variations. |
| `--jivs-position-` | Presentation Container positioning variations. |
| `--jivs-error-indicator-` | Columnar Error Indicator Content colors, typography, spacing, and popup focus styling. |
| `--jivs-popup-variant-` | Shared Button and Pill backgrounds, border, padding, radius, and hover treatment. |

The three indicator columns may use icons, text, or HTML, with distinct font/color variables and hover colors. Button and Pill share border, tinted background, padding, and hover treatment but have different border-radius defaults. The popup indicator uses `:focus-visible` for keyboard focus feedback. No disabled-state or popup-open-state visual styling is provided.

**Popup-container appearance and positioning are owned by the selected `IPopupMechanism`.** Jivs-DOM supplies indicator and message-content styling, not generic styling for the popup container. The Message Frame styles remain reusable regardless of which popup mechanism owns that container.

`assets/jivs-dom.css` provides the complete selectors, defaults, alternatives, HTML examples, and customization guidance.

##### Popup Error Message Display Presentation

`PopupErrorMessageDisplayPresentation` extends `TriggeredErrorMessageDisplayPresentationBase`. The application supplies one installation element (typically carrying `data-jivs-role="error"`); the presentation generates and maintains the visible indicator there. Its constructor accepts the installation element, an `IErrorIndicatorContent` implementation, an `IMessageFrame` implementation, optional popup-mechanism options, and optional presentation options, in that order:

```ts
new PopupErrorMessageDisplayPresentation(
    element,
    new ColumnarErrorIndicatorContent(),
    new MessageFrame(),
    popupOptions,
    presentationOptions
);
```

During `init()`, the presentation resolves options, establishes its persistent and variation classes, inits triggers, and prepares the indicator content. Each `apply()` uses the current `IssueFound` results to update or clear the indicator and the `jivs-has-issues` class. When issues disappear, a pending or open popup is closed immediately through the existing controller state machine; delayed opening is cancelled.

The popup mechanism, abstracted by `IPopupMechanism`, owns **the separate popup container**: its creation, placement relative to the trigger, visibility, appearance, and any popup-owned event behavior. The presentation coordinates opening and closing through its controller and `IPopupService`, and the injected `IMessageFrame` produces the validation content shown within the mechanism's target. Jivs-DOM does not prescribe a descendant/sibling structure, a specific positioning library, or popup-container CSS. The popup-mechanism implementation determines those details.

The presentation does not need the caller to author or register internal popup DOM separately. It exposes the trigger's styling through its persistent classes and `variationClasses` (`jivs-popuperrormessagedisplay-variant-button` or `jivs-popuperrormessagedisplay-variant-pill`), while `ColumnarErrorIndicatorContent` controls which icon/text/HTML appears in its three columns. The popup's `IMessageFrame` retains responsibility for headers, icons, and message formatting, independent of indicator appearance.

##### Target Error Message Display Presentation

`TargetErrorMessageDisplayPresentation` extends `TriggeredErrorMessageDisplayPresentationBase` but does not open a popup or write message markup into its presentation element. Instead, it formats the current issues through its `IMessageFrame`, puts the result in a detached `div.jivs-messagecontent`, and dispatches a bubbling `jivs-message-show` event on the resolved target. The target element and the application listener own where that content is inserted and how it is presented.

The show event detail contains:

| Property | Meaning |
|---|---|
| `content` | The detached `HTMLElement` containing the framed message content. A listener can insert this node into the target or ignore it and render from `issuesFound`. |
| `issuesFound` | The current `IssueFound[]` from the field's validation state. |
| `valueHost` | The `IFieldValueHost` whose validation issues are being shown. |

When the presentation closes or its validation issues are removed, it dispatches a bubbling `jivs-message-clear` event with the associated `valueHost`. The presentation does not restore any original or usage content; the listener decides what to show on clear. A typical listener pair is:

```ts
target.addEventListener('jivs-message-show', event => {
    const detail = (event as CustomEvent<TargetMessageShowDetail>).detail;
    target.replaceChildren(detail.content);
});

target.addEventListener('jivs-message-clear', event => {
    const detail = (event as CustomEvent<TargetMessageClearDetail>).detail;
    target.textContent = `Enter a value for ${ detail.valueHost.getElementIdentifier() }`;
});
```

Applications can listen on the target itself or on one of its ancestors because the events bubble. `TargetMessageShowDetail`, `TargetMessageClearDetail`, `jivsMessageShowEventName`, and `jivsMessageClearEventName` are exported for typed listeners.

`targetSelector` selects the event target. Its optional `{FieldName}` token is replaced with the CSS-escaped `valueHost.getElementIdentifier()`. The selector is searched within the form container first and then `document.body`. If it is omitted or does not resolve, the presentation element itself is used. This makes the presentation element a usable event target by default while allowing a shared banner, status bar, or other application-owned region to receive the events.

Focus display is enabled by default through an immediate `EditorFocusTrigger`; hover display is disabled by default and can be enabled with `showOnHover`, which adds an immediate `EditorHoverTrigger`. Applications can also supply custom triggers. Global defaults belong to `targetErrorMessageDisplay`; presentation-specific options override them.

On validation refresh, an already-open Target display is closed and reopened with the latest issues. A newly focused editor also causes the current issues to be shown. Hover state cannot be recovered during validation refresh, so refresh does not reopen a Target display solely because the pointer remains over the editor.

Each target element tracks the most recent Target presentation that dispatched a show event. A later close from an older presentation therefore does not dispatch a clear event that could erase a newer field's message. The tracking uses a `WeakMap`, so it does not keep a target element alive solely because it was once used. Target displays are not ARIA live regions: the field's associated `aria-error` element provides the validation announcement. They also do not register with `IPopupService`; opening or closing a Target display does not affect popup presentations, and `closePopups()` does not affect Targets.

##### Composite Field Presentation

`CompositeFieldPresentation` implements `IFieldPresentation` and delegates one installed presentation's lifecycle to an ordered list of child presentation names. Although it can combine any registered field presentations, its primary use is an Error Message Display that needs more than one behavior—for example, an inline message and a Target event for the same validation state.

Register each child creator and then register a creator for the composite. The child names are resolved through the same field presentation factory and must already be registered when the composite initializes:

```ts
fieldPresentationFactory.register('inlineError', element =>
    new InlineErrorMessageDisplayPresentation(element, new MessageFrame()));

fieldPresentationFactory.register('targetError', element =>
    new TargetErrorMessageDisplayPresentation(element, new MessageFrame(), {
        targetSelector: '#validation-status'
    }));

fieldPresentationFactory.register('inlineAndTargetErrors', element =>
    new CompositeFieldPresentation(element, ['inlineError', 'targetError']));
```

The installer installs only the composite on the element. During `init()`, the composite asks the factory to create each child using that same element, its role (or `ElementRole.error` when no role is assigned), and the explicitly registered child name. Children are initialized directly; they are not separately installed and do not replace `element.jivsFieldPresentation`. Any child that modifies its presentation element—including its classes and direct content—operates on the shared element. A Target child may also publish events that let application code update a separate resolved target. Each child's own creator and global options provide its configuration.

`apply()` forwards the same `IFieldValueHost` and validation state to initialized children in registration order. For each ARIA updater kind independently, the first initialized child returning a non-null updater supplies the composite's updater. This order matters when multiple children could provide an updater.

The shared element imposes an important content constraint: at most one child should write its primary message content into that element. Other children should contribute behavior that does not overwrite that content. For example, `InlineErrorMessageDisplayPresentation` writes its message into the shared element, while `TargetErrorMessageDisplayPresentation` formats content in a detached node and publishes it through events, so the two can be composed. Combining two presentations that both replace the shared element's content can make one child erase the other's output.

An unregistered child name is an initialization error. Child initialization, application, or ARIA-updater failures are logged and do not prevent other children from being initialized, applied, or queried; a child whose initialization failed is skipped for subsequent application and ARIA queries. Disposal is attempted for every created child even if another child's disposal fails. This isolation keeps the composite useful when one optional behavior fails, while a missing registration remains a configuration error that must be corrected.

## Form Presentation Adapters
Form Presentation is an Adapter to adjust the presentation of a widget at the form-level.
Typically that are the roles: summary and submit.

It translates the `ValueHostsManager` validation state into changes to one form-level element,
and attaches both persistent and stateful style sheet classes.

### Form Presentation Contracts
Form presentations are separate from field presentations because they receive an `IValueHostsManager` and `ValidationState` rather than an individual `IFieldValueHost` and `ValueHostValidationState`.

`FormValidationDispatcher` locates each relevant element, reads its installed `IJivsElement.jivsFormPresentation`, and invokes `apply()` with the callback's `ValidationState`. That state may cover all groups or a specific group.

#### Form Presentation Interface and Base Class

```ts
interface IFormPresentation {
    init(valueHostsManager: IValueHostsManager): void;
    apply(
        state: ValidationState
    ): void;
    cultureChanged(): void;

    getStaticAriaUpdater():
        IAriaStaticUpdater | null;
}

abstract class FormPresentationBase<
    TOptions extends FormPresentationBaseOptions,
    TElement extends IJivsElement =IJivsElement
> 
extends PresentationBase<TOptions, TElement>
implements IFormPresentation {
    public constructor(element: TElement, options?: TOptions, jivsElement?: IJivsElement) {
        super(element, options, jivsElement);
    }
    public init(valueHostsManager: IValueHostsManager): void {}

    public apply(
        state: ValidationState
    ): void {
        const presentationGroup =
            this.element.jivsFormPresentationGroup;

        const presentationIsWildcard =
            this.isWildcardGroup(
                presentationGroup
            );

        if (presentationIsWildcard) {
            this.applyCore(state);
            return;
        }

        const stateIsWildcard =
            this.isWildcardGroup(state.group);

        if (stateIsWildcard) {
            if (!this.options.respondToWildcardGroup) {
                return;
            }

            this.applyCore(
                this.valueHostsManager
                    .currentValidationState({
                        group: presentationGroup
                    })
            );
            return;
        }

        if (groupsMatch(presentationGroup, state.group)) {
            this.applyCore(state);
        }
    }

    protected abstract applyCore(
        state: ValidationState
    ): void;

    private isWildcardGroup(
        group: string | null | undefined
    ): boolean {
        return group === null
            || group === undefined
            || group === ""
            || group === "*";
    }
//#region actually in PresentationBase
    protected get presentationElement(): HTMLElement
    {
        return this.resolvePresentationElement(this.element);
    }

    protected resolvePresentationElement(element: TElement): HTMLElement
    {
        return element;
    }    
//#endregion PresentationBase    
}

interface FormPresentationBaseOptions extends PresentationBaseOptions
{
    respondToWildcardGroup?: boolean;
}
```

An `IFormPresentation` instance may retain presentation-specific state belonging to its element. The base class retains its element and the `IValueHostsManager` supplied to `init()`, but not a validation state. Each `apply()` call receives a `ValidationState`.

`FormPresentationBase.apply()` owns the standard group-routing behavior. Derived presentations implement `applyCore()` to update their element after the base class has determined that the state applies.

Group routing distinguishes an All presentation from a presentation dedicated to one group:

| Presentation group | Validation-state group | Result |
| --- | --- | --- |
| All | All or any specific group | Apply the supplied state. |
| Specific group | Same group | Apply the supplied state. |
| Specific group | Different specific group | Ignore the notification; leave the presentation unchanged. |
| Specific group | All, with `respondToWildcardGroup` omitted or `false` | Ignore the notification; leave the presentation unchanged. |
| Specific group | All, with `respondToWildcardGroup: true` | Apply the current state for the presentation's own group. |

Group names are compared case-insensitively using jivs-engine's `groupsMatch()` function. `null`, `undefined`, `""`, and `"*"` are treated as All (wildcard) forms for routing.

When wildcard response is enabled for a group-specific presentation, the base class obtains a group-specific snapshot:

```ts
valueHostsManager.currentValidationState({ group: presentationGroup });
```

The resulting state is passed intact to `applyCore()`; this does not run validation again. The option applies to a notification whose state covers All, whether it came from an explicit `validate()` call or another validation-state change.

`respondToWildcardGroup` defaults to `false`. It affects only a presentation dedicated to a specific group when the incoming state is All. It has no effect on an All presentation. It is presentation configuration rather than an installation option; use global options or pass it to the presentation constructor in a registered creator.

#### Choosing summaries for a form with groups

Imagine a form with an Attendee tab and an Order tab. Give the ValueHosts on each tab the corresponding validation group. The presentation's group is a separate choice: it determines which results update that summary.

**One shared summary.** Leave `data-jivs-group` off the summary, so it represents All:

```html
<div data-jivs-role="summary" data-jivs-presentation="SharedSummary"></div>
```

```ts
domServices.formPresentationFactory.register('SharedSummary', element =>
    new ValidationSummaryPresentation(element, new MessageFrame( {useSummaryMessages: true}), {}));
```

Call `valueHostsManager.validate({ group: 'Attendee' })` for the Attendee tab and `valueHostsManager.validate({ group: 'Order' })` for the Order tab. The same summary shows the results of the group just validated, replacing its previous contents. A group with no issues clears the summary. Calling `validate()` without a group shows results for all groups. The summary does not combine the results of separate group-specific validations on its own. Other validation-state notifications, including those from field edits, can also refresh it with the state they supply.

**One summary per group.** Give each summary its own group:

```html
<div data-jivs-role="summary" data-jivs-group="Attendee"
     data-jivs-presentation="GroupSummary"></div>
<div data-jivs-role="summary" data-jivs-group="Order"
     data-jivs-presentation="GroupSummary"></div>
```

Each summary responds when its own group is validated and leaves its existing content alone when a different group is validated. To refresh both summaries when the whole form is validated, register the presentation with `respondToWildcardGroup: true`:

```ts
domServices.formPresentationFactory.register('GroupSummary', element =>
    new ValidationSummaryPresentation(element, new MessageFrame({ useSummaryMessages: true }), {
        respondToWildcardGroup: true
    }));
```

After `validate()`, the Attendee summary shows Attendee issues and the Order summary shows Order issues. Without that option, an All notification leaves both summaries unchanged; their content can therefore be stale until their own group is validated again. Alternatively, set `domServices.options.validationSummary.respondToWildcardGroup` globally before installation. Constructor options override the global setting.

These choices apply to other form presentations as well. In particular, an All submit presentation uses the supplied state's `doNotSave`; after a group-specific notification that reflects only that group, not necessarily the whole form. Decide whether the button represents one step or the entire form, and validate the intended scope before saving.

Implementation follow-up: group-specific issue lists can currently include external issues from other ValueHosts, and validation with `group: '*'` can affect subsequent group-specific snapshots. The engine filtering issues discussed for this work must be addressed before strict group isolation can be assumed. The visibility of model-level external issues in a group-specific result remains to be decided.

Applications may implement `IFormPresentation` directly instead of deriving from `FormPresentationBase`. A direct implementation receives every state supplied by the dispatcher and is responsible for its own group-routing policy.

The optional ARIA getter allows a form presentation whose generated HTML requires specialized accessibility behavior to supply an immutable static updater. A getter returning `null` means that the presentation supplies no specialized updater. Form presentations do not supply field validation-state updaters.

### Form Presentation Factory

Form presentations use a factory separate from the field presentation factory.

```ts
class FormPresentationFactory implements IPresentationFactory<IFormPresentation> {

}
```

Presentation names and roles are open-ended strings. The standard form roles are `ElementRole.summary` and `ElementRole.submit`.

`register()` associates a presentation name with a creator. Registering the same name again replaces its creator for future installations. Presentations already installed on elements are unaffected.

A creator constructs and configures the presentation before returning it. Configuration such as `respondToWildcardGroup` is therefore associated with the registered presentation name rather than supplied through `FormPresentationInstallOptions`.

`setDefaultPresentationName()` associates a role with the presentation name used when `create()` receives no explicit name. Assigning another default for the same role replaces the earlier string. The method does not require the presentation to be registered at that time, allowing defaults and creators to be configured in either order.

The factory does not provide an operation for removing a role default after it has been assigned.

`create()` resolves the presentation as follows:

1. When `presentationName` is supplied, use it directly.
2. Otherwise, obtain the default presentation name registered for `role`.
3. If the role has no default, return `null`.
4. Resolve the creator registered under the selected name.
5. Invoke the creator with `element` and return the resulting `IFormPresentation`.

An explicit name that is not registered logs and throws. A role default that identifies an unregistered presentation also logs and throws. In contrast, omitting the name when the role has no configured default is an expected no-presentation case and returns `null` without error.

Each successful call creates a new presentation instance for the supplied element. The factory does not retain created presentations or DOM elements.

`DomServices` exposes the replaceable form presentation factory:

```ts
domServices.formPresentationFactory
```

This factory has registrations and role defaults independent of `fieldPresentationFactory`.

### Form Presentation Installer

```ts
interface FormPresentationInstallOptions {
    presentationName?: string | null;
    group?: string;
}

interface IFormPresentationInstaller {
    install(
        valueHostsManager: IValueHostsManager,
        element: IJivsElement,
        role: ElementRole | string,
        options?: FormPresentationInstallOptions
    ): IFormPresentation | null;
}
```

The possible `options.presentationName` values have these meanings:

| Value       | Meaning                                                            |
| ----------- | ------------------------------------------------------------------ |
| String      | Create the presentation registered under that name.                |
| `undefined` | Use the default presentation registered for `role`, if one exists. |
| `null`      | Explicitly disable form presentation for this element.             |

`options.group` selects the validation group represented by the presentation. The value is preserved exactly as supplied:

| Supplied value | Stored value                 |
| -------------- | ---------------------------- |
| Omitted        | `undefined`                  |
| `"*"`          | `"*"`                        |
| `""`           | `""`                         |
| Named group    | Original spelling and casing |

The installer does not normalize the stored value. Group comparison and current-state caching apply the established group semantics when the value is used.

Presentation installation is idempotent through `IJivsElement.jivsFormPresentation`:

| Existing property value | Installer behavior                                             |
| ----------------------- | -------------------------------------------------------------- |
| `undefined`             | Perform presentation installation.                            |
| Presentation instance   | Preserve the existing instance and its installed group.       |
| `null`                  | Preserve `null` without attempting presentation resolution.   |

The first completed presentation installation permanently binds both the presentation and its group to the element. Later installation calls ignore newly supplied presentation and group options.

When presentation installation is required and `options.presentationName` is `null`, the installer assigns `null` to `element.jivsFormPresentation` without calling the factory. `jivsFormPresentationGroup` remains `undefined`.

Otherwise, when presentation installation is required, the installer calls `formPresentationFactory.create()`. If the factory returns `null` because neither an explicit name nor a role default exists, the installer assigns `null` to `element.jivsFormPresentation`. The group remains unassigned.

When the factory creates a presentation, the installer performs these steps:

1. Assigns the requested group to `element.jivsFormPresentationGroup`.
2. Obtains the manager’s current validation state for that group.
3. Executes init().
4. Calls the presentation’s initial `apply()`.
5. Assigns the successfully initialized presentation to `element.jivsFormPresentation`.

Conceptually:

```ts
let presentation =
    element.jivsFormPresentation;

if (presentation === undefined) {
    if (options?.presentationName === null) {
        presentation = null;
        element.jivsFormPresentation = null;
    }
    else {
        presentation =
            formPresentationFactory.create(
                element,
                role,
                options?.presentationName
            );

        if (presentation === null) {
            element.jivsFormPresentation = null;
        }
        else {
            const group = options?.group;

            element.jivsFormPresentationGroup =
                group;

            try {
                const state =
                    valueHostsManager
                        .currentValidationState({ group });
                presentation.init(valueHostsManager);
                presentation.apply(state);

                element.jivsFormPresentation =
                    presentation;
            }
            catch (error) {
                delete element
                    .jivsFormPresentationGroup;

                throw error;
            }
        }
    }
}
```

Assigning the group before the initial `apply()` allows `FormPresentationBase` to read it from the element while performing routing.

The initial call does not invoke validation or notify validation callbacks. `currentValidationState({ group })` returns the ValueHostsManager’s cached current state for that group or creates it when no cached state exists.

A later validation callback may apply the same effective state again. Form presentations must therefore tolerate repeated `apply()` calls.

If factory resolution, presentation creation, or the initial `apply()` call throws, installation logs and propagates the failure. Both `jivsFormPresentation` and `jivsFormPresentationGroup` remain `undefined`, identifying that installation did not complete successfully.

Replacing the DOM element creates a new installation lifetime. The replacement element begins with both form-presentation properties and `jivsAriaValidationStateUpdater` set to `undefined` and must be installed separately.

### Form Validation Dispatcher

`FormValidationDispatcher` does not evaluate validation groups. Group-routing policy belongs to each form presentation.

For every discovered form-level element, the dispatcher:

1. Reads `element.jivsFormPresentation`.
2. Skips the element when the property is `undefined` or `null`.
3. Calls the installed presentation with the callback’s `ValidationState`.

Conceptually:

```ts
const presentation =
    element.jivsFormPresentation;

if (presentation) {
    presentation.apply(
        state
    );
}
```

The dispatcher does not compare group names, call `groupsMatch()`, filter `state.issuesFound`, replace the state, or obtain another state from the manager.

Presentations derived from `FormPresentationBase` receive the standard routing behavior described earlier. Direct `IFormPresentation` implementations determine for themselves whether and how to respond.

The dispatcher does not call `IAriaService`. Form roles use static ARIA only, which `FormPresentationInstaller` applies during installation. Dynamic validation-state ARIA uses the field-specific updater contract and does not apply to form roles.

### SimpleDom Form Presentation Selection

The `SimpleDomElementCollector` in `jivs-dom` discovers both `data-jivs-role="summary"` and `data-jivs-role="submit"` elements whether or not they declare `data-jivs-presentation`.

When `data-jivs-presentation` is present, its value supplies `FormPresentationInstallOptions.presentationName`. When it is absent, SimpleDom leaves that option `undefined` so the form presentation factory can use the role-specific default.

The `data-jivs-group` attribute supplies `FormPresentationInstallOptions.group`. When the attribute is absent, the group is `undefined`. SimpleDom preserves the supplied attribute value without normalizing its casing or wildcard form.

Both Validation Summaries and submit-role elements use the same selection rules:

* an explicit presentation name takes precedence;
* otherwise, the form presentation factory consults the default for that role;
* when the role has no default, installation records `jivsFormPresentation = null`; registered static ARIA for the role may still modify the element.

### Localize Text Presentation

`LocalizeTextPresentation` is a form presentation for text that is not supplied by a Field Value Host, such as a heading or explanatory text. SimpleDom collects the `localize` role as a form element; it does not require `data-field`. The form presentation factory registers the presentation and maps the role to it by default.

```html
<p data-jivs-role="localize" data-jivs-localizekey="Order.Instructions">
    Enter your order details.
</p>
```

The presentation reads `data-jivs-localizekey` from the element carrying the role. The key applies only to the `localize` role; it does not add localization behavior to elements with other roles. A missing or empty key logs an Error and leaves the content unchanged.

During `init(valueHostsManager)`, the presentation resolves the key through `ErrorMessagesService` using the manager's active culture and a null fallback. A null or empty result leaves the content unchanged. A nonempty result replaces the presentation element's `textContent` directly. No HTML encoding or token resolution is performed.

Replacing `textContent` removes the element's existing inner HTML. Localizing input values is outside the scope of this presentation.

Validation-driven `apply()` does not update the content. `cultureChanged()` reruns the same localization lookup using the manager's current active culture. A missing or empty key continues to log an Error and preserve the content; a null or empty localization result also preserves the existing content.

### Culture Change API Documentation

The user-facing API localization guidance should explain that changing `ValueHostsManager.behaviors.activeCultureId` does not automatically refresh installed UI text. After changing it, applications call `cultureChanged()` on the Element Registry returned by `JivsDomServices.getElementRegistry(valueHostsManager)`. Include this workflow in the `CultureServices` and `ErrorMessagesService` API guides.

## Built-in Form Presentations

Both classes live in `packages/jivs-dom/build/FormPresentations/`, derive from `FormPresentationBase`, and inherit its group routing. Their global options are read from `domServices.options.validationSummary` and `domServices.options.submitButton`. Each has a test file of the same name in `packages/jivs-dom/tests/FormPresentations/` with full statement and branch coverage.

### ValidationSummaryPresentation

`ValidationSummaryPresentation(element, messageFrame, options)` (`messageFrame` is required) displays the issues of the supplied `ValidationState` in the container element it is installed on.

* Persistent classes: `jivs-validationsummary`, then `jivs-messagecontent` when `messageFrame.needsContainerUpdate()`, then `options.variationClasses`.
* Stateful class: `jivs-has-issues` while `state.issuesFound` is not empty.
* `applyCore()` first clears the earlier state (class and `textContent`), then asks the `IMessageFrame` to render the issues into the element.
* A click on any descendant with a `data-identifier` attribute dispatches an `IssueClickedEvent` (`'IssueClicked'`, property `elementIdentifier`) from the container element so application code can focus the field. Clicks without an identifier, or with an empty one, raise nothing. `dispose()` removes the listener.
* Options: `ValidationSummaryPresentationOptions`; adds nothing beyond `FormPresentationBaseOptions` (`variationClasses`, `respondToWildcardGroup`).

#### Use case: filter issues per summary

A form can need more than one summary for the same validation state, with each summary showing a different subset of issues. For example, the MarketingLife Expo payment dialog has a notification beside Cancel for field issues and a separate summary for payment-processor errors. Both summaries receive the payment manager's state; validation groups do not distinguish these two kinds of issues.

Today each summary requires a `ValidationSummaryPresentation` subclass that filters `state.issuesFound` before calling `super.applyCore()`. See [expoPaymentPresentations.ts](../packages/jivs-ui-demos/dom/marketinglife-expo/expoPaymentPresentations.ts). Consider supporting a per-presentation issue predicate so applications can register summary variations without creating subclasses.

Any such filtering should affect only that summary's display, not the manager's issues or validation state, other presentations, or the submit button. Apply it before deciding whether there are issues to display: when no issues match, clear the summary and its `jivs-has-issues` class and do not render the message frame. When issues match, pass only those issues to the frame, including for notification frames and `{Count}`. Group routing remains a separate concern.

The shared Issues Found Formatter Service is not a per-summary filter: changing it can affect field presentations and other consumers, and filtering there happens after the summary has decided whether it has issues. CSS can hide formatted messages, but likewise does not change that decision or the issues passed to a notification frame. The predicate's API and its interaction with global options are design decisions for a future change.

### SubmitButtonPresentation

`SubmitButtonPresentation(element, options)` disables a submit control while `ValidationState.doNotSave` is true. It supports `<button>`, `<input type="submit">` and `<input type="button">`.

* Persistent classes: `jivs-submitbutton`, then `options.variationClasses`.
* Stateful class: `jivs-do-not-save` while `doNotSave` is true. It is added and removed together with the `disabled` property.
* `applyCore()` always clears the earlier state first, then reapplies when `doNotSave` is true. Because of this, a button disabled in the markup becomes enabled when `doNotSave` is false. Pages that manage `disabled` themselves set `allowDisable: false`, which maintains only the class.
* `allowDisable` (`SubmitButtonPresentationGlobalOptions`, default behavior is `true`) can be set globally or per instance; the instance wins.
* An unsupported element (for example a `div` or `<input type="text">`) logs a `Warn` through `DomLoggingFacade` during `init()` and is ignored by `apply()`.

### Registration

The built-in configuration:

* registers `ValidationSummary` and assigns it as the default presentation for `ElementRole.summary`
* registers `SubmitButton` and assigns it as the default presentation for `ElementRole.submit`
* registers `LocalizeText` and assigns it as the default presentation for `ElementRole.localize`

Consequently, a Validation Summary or submit-role element receives its standard presentation unless it requests another one. Submit-role elements are not limited to buttons, and additional submit presentations may implement other approaches.

The built-in `validationSummary` registration leaves `respondToWildcardGroup` at its default value of `false`. Applications that want a group-specific summary to respond when wildcard validation occurs can register another presentation name whose creator enables the property.

Applications may register additional form presentations and may assign their own default for these roles. The detailed HTML, group-display policy, and CSS design of the initial presentations remain part of the focused presentation-design work.


## Issues Found Formatter Service

`jivs-dom` provides reusable formatting of `IssueFound` objects through `IIssuesFoundFormatterService`. The service produces either prepared HTML for DOM presentations or plain text for elements such as native browser tooltips and ARIA-only content.

This service is distinct from the jivs-engine `ErrorMessagesService`. The engine service prepares an issue’s message, including message-token resolution. The DOM service formats already-prepared messages for presentation.

### Service Contract

```ts
interface IIssuesFoundFormatterService {
    buildAsHtml(
        valueHostsManager: IValueHostsManager,
        issues: IssueFound[],
        useSummaryMessage?: boolean, 
        limit?: number
    ): string;

    buildAsText(
        valueHostsManager: IValueHostsManager,
        issues: IssueFound[],
        useSummaryMessage?: boolean,
        separator?: string, 
        limit?: number
    ): string;
}
```

When `useSummaryMessage` is `false` or omitted, the formatter uses `IssueFound.errorMessage`. When it is `true`, the formatter uses `IssueFound.summaryMessage` when supplied and otherwise falls back to `IssueFound.errorMessage`.

When `limit` is assigned to 1 or higher, this limits the total number of issues to include.

The interface does not prescribe an HTML structure, issue ordering, filtering policy, metadata attributes, text separator, or internal conversion technique. Applications may replace the service with an implementation that constructs its content differently.

`DomServices` exposes the replaceable service:

```ts
domServices.issuesFoundFormatter
```

### Abstract Base Class

`IssuesFoundFormatterServiceBase` provides reusable utilities without prescribing how a subclass implements the two public build operations.

```ts
abstract class IssuesFoundFormatterServiceBase
    implements IIssuesFoundFormatterService {

    public abstract buildAsHtml(
        valueHostsManager: IValueHostsManager,
        issues: IssueFound[],
        useSummaryMessage?: boolean, 
        limit?: number
    ): string;

    public abstract buildAsText(
        valueHostsManager: IValueHostsManager,
        issues: IssueFound[],
        useSummaryMessage?: boolean,
        separator?: string, 
        limit?: number
    ): string;

    public static htmlToText(
        html: string
    ): string;

    protected orderIssuesFound(
        issues: IssueFound[]
    ): IssueFound[];

    protected buildIssueAsHtml(
        tagName: keyof HTMLElementTagNameMap,
        issue: IssueFound,
        useSummaryMessage: boolean
    ): string;

    protected buildErrorCodeAttribute(
        issue: IssueFound,
        attributeName?: string
    ): string;

    protected buildSeverityAttribute(
        issue: IssueFound,
        attributeName?: string
    ): string;
    protected buildValueHostAttribute(
        issue: IssueFound,
        attributeName?: string
    ): string;
    protected retrieveMessage(
        issue: IssueFound,
        useSummaryMessage: boolean
    ): string;

    protected retrieveSeverityName(
        severity:
            ValidationSeverity | undefined
    ): string;
}
```

Applications may derive from this class and use any combination of its utilities. They may instead implement `IIssuesFoundFormatterService` directly when the base behavior is not useful.

The base class retains no formatting state and does not modify supplied `IssueFound` objects or arrays.

#### Issue Ordering

`orderIssuesFound()` provides an override point for subclasses that need a particular issue order. The base implementation returns the supplied array unchanged.

An override must not reorder or otherwise modify the supplied array. When changing the order, it returns a separate array:

```ts
protected orderIssuesFound(
    issues: IssueFound[]
): IssueFound[] {
    return [...issues].sort(
        this.compareIssues
    );
}
```

The standard formatter calls `orderIssuesFound()` before generating either HTML or text. A subclass can therefore retain the standard output behavior while replacing only its ordering policy.

#### Message Retrieval

`retrieveMessage()` implements the established `useSummaryMessage` behavior:

* `false` selects `errorMessage`;
* `true` selects `summaryMessage` and falls back to `errorMessage`.

#### Metadata Attributes

`buildErrorCodeAttribute()` returns an attribute for the IssueFound.errorCode property.
 It is complete HTML attribute without leading whitespace. Its default attribute name is `data-errorcode`.

```html
data-errorcode="RequireText"
```

The method uses the `encodeHtml()` function supplied by jivs-engine to encode the attribute value. `jivs-dom` does not duplicate or re-export that function.

When `IssueFound.errorCode` is missing, the attribute value is an empty string:

```html
data-errorcode=""
```

A caller may supply another attribute name while retaining the prescribed value handling.

`buildSeverityAttribute()` returns an attribute for the IssueFound.severity property.
Its default name is `data-severity`, and it delegates value selection to `retrieveSeverityName()`.

```html
data-severity="warning"
```

`retrieveSeverityName()` returns:

| Source severity              | Result      |
| ---------------------------- | ----------- |
| Missing                      | `"error"`   |
| `ValidationSeverity.Error`   | `"error"`   |
| `ValidationSeverity.Warning` | `"warning"` |
| `ValidationSeverity.Severe`  | `"severe"`  |

The lookup used by `retrieveSeverityName()` is a module-private readonly `severityNames` array. Subclasses can override the method without receiving a mutable lookup array.

`buildValueHostAttribute()` returns an attribute based on IssueFound.valueHostName.
It looks up the FieldValueHost and uses its Element Identifer.
Its default attribute name is `data-identifier`.

```html
data-identifier="FirstName"
```

The value is html encoded.

#### One-Issue HTML

`buildIssueAsHtml()` combines the two metadata attributes with the selected message. The attribute builders return complete attribute strings without leading whitespace; `buildIssueAsHtml()` joins them using single spaces.

For example:

```html
<span data-errorcode="RequireText" data-severity="error">The First name requires a value.</span>
```

The selected message is inserted as prepared HTML rather than encoded as plain text. This preserves markup produced during message-token resolution, such as:

```html
The <span class="token label">First name</span> is invalid.
```

The established message-token resolver is responsible for HTML-encoding replacement values before adding token markup. The formatter separately passes `errorCode` through the engine’s `encodeHtml()` function because the value is inserted into an HTML attribute.

#### HTML-to-Text Conversion

`htmlToText()` is a public static utility that converts arbitrary prepared HTML into plain text. It assigns the HTML to a detached DOM element and returns the element’s `textContent`, or an empty string when `textContent` is `null`.

For example:

```html
The <span class="token label">First name</span> is invalid.
```

becomes:

```text
The First name is invalid.
```

The utility can be used without creating a formatter instance:

```ts
IssuesFoundFormatterServiceBase.htmlToText(
    html
);
```

### Standard Implementation

`IssuesFoundFormatterService` is the default implementation:

```ts
class IssuesFoundFormatterService
    extends IssuesFoundFormatterServiceBase
```

It calls `orderIssuesFound()` and then formats every returned issue without additional filtering or deduplication. Because the base ordering implementation returns the supplied array unchanged, the standard formatter preserves the original issue order.

The standard implementation leaves the supplied array and `IssueFound` objects unchanged.

#### Standard HTML Output

`buildAsHtml()` uses these structures:

| Issue count | Result                                       |
| ----------- | -------------------------------------------- |
| Zero        | An empty string                              |
| One         | One `<span>` containing the selected message |
| Multiple    | A `<ul>` containing one `<li>` per issue     |

Every generated `<span>` or `<li>` includes both standard metadata attributes.

One issue produces:

```html
<span
    data-errorcode="RequireText"
    data-severity="error">
    The First name requires a value.
</span>
```

Multiple issues produce:

```html
<ul>
    <li
        data-errorcode="RequireText"
        data-severity="error">
        The First name requires a value.
    </li>
    <li
        data-errorcode="UnusualValue"
        data-severity="warning">
        This value is unusual.
    </li>
</ul>
```

The metadata belongs to each issue element rather than the enclosing `<ul>`.

#### Standard Text Output

`buildAsText()` calls `orderIssuesFound()`, retrieves each returned issue’s selected message, converts it through `htmlToText()`, and joins the resulting strings.

The default separator is:

```text
 • 
```

A caller may supply another plain-text separator, including an empty string:

```ts
issuesFoundFormatter.buildAsText(
    issues,
    false,
    "\n"
);
```

The separator is already plain text and is not passed through `htmlToText()`. An empty issue array produces an empty string.

## ARIA Service

ARIA Service applies accessibility attributes and content to relevant editor, error-message, field-presentation, and form-presentation elements.

ARIA support is an optional, replaceable `DomServices` child service. Setting `DomServices.ariaService` to `null` disables all Jivs-managed ARIA work. `FormInstaller` and validation dispatchers skip ARIA processing, and `FormInstaller` does not assign an ARIA completion value to an element. Jivs does not provide a late-assignment or replay lifecycle for assigning an ARIA service after `DomServices` construction.

The ARIA service coordinates accessibility work but contains very little element-specific behavior. Immutable updater objects perform the work required by a role, editor widget, or presentation.

Its responsibilities include:

- fixed accessibility semantics established during installation;
- required state obtained from the `IFieldValueHost`;
- validation state applied after field presentations have run;
- the relationship between an editor and its separate error-message element;
- role-based composition of standard and specialized accessibility behavior.

The standard service manages an editor or another element representing it, a separate error-message element, a Validation Summary, a Required Indicator, and editor-specific structures such as a radio-group container.

Labels, general field containers, and buttons do not have standard Jivs-managed ARIA behavior. The developer remains responsible for their accessibility, including accessible names and relationships Jivs cannot infer.

Editor Adapter Definitions and presentations may supply specialized updater objects for markup or widget requirements. ARIA processing remains independent of visual presentation: presentations own visual content and styling, while ARIA updaters own the accessibility attributes and dedicated ARIA content described here.

The module does not attempt to detect whether assistive technology is active.

### Updater Concept

An updater is an immutable object that applies one category of accessibility behavior to an element. It receives the target element and all operation-specific data as method parameters. It does not retain the element, ValueHost, validation state, registry, or other operation-specific state.

There are two updater kinds:

- A Static Updater establishes fixed semantics during installation, such as `role`, `aria-hidden`, or an error-message element ID.
- A Validation State Updater synchronizes changing semantics or content, such as required state, invalid state, `aria-errormessage`, or dedicated plain-text error content.

An element may receive behavior from two sources:

- The `AriaService` registry supplies at most one updater registered for the element’s role.
- An Editor Adapter Definition or presentation may supply one specialized updater for its widget or generated markup.

Field presentations may supply both updater kinds. Form presentations supply only Static Updaters.

#### Updater Interactions

| Updater kind | Source | When | Operation |
| --- | --- | --- | --- |
| Static | `AriaService` | `install()` | Selects and executes the registered and specialized Static Updaters. |
| Validation State | `AriaService` | `install()` | Selects and retains the specialized updater, then applies the field’s current validation state. |
| Validation State | `FieldValidationDispatcher` | `applyValidationState()` | Executes the registered and retained specialized updaters for a later validation-state change. |

### Architecture

ARIA installation is coordinated by the concrete `AriaService`. It uses the populated `IElementRegistry` as its source of element, role, and field information. It does not discover elements through a subclass or query the DOM.

```mermaid
flowchart TB
    FormInstaller["FormInstaller"]
    Registry["IElementRegistry"]
    AriaService["AriaService"]
    StaticUpdaters["Static Updaters"]
    ValidationUpdaters["Validation State Updaters"]
    Elements["IJivsElement instances"]

    FormInstaller -->|"install(registry)"| AriaService
    Registry -->|"registered element information"| AriaService
    AriaService -->|"calls"| StaticUpdaters
    AriaService -->|"selects, attaches, and calls with current validation state"| ValidationUpdaters
    StaticUpdaters -->|"updates attributes"| Elements
    ValidationUpdaters -->|"updates attributes or content"| Elements
```

`FormInstaller` calls `AriaService.install()` after the registered elements and their presentations have been installed. The service uses each applicable field or form registry record to select and execute its Static Updaters.

For applicable field elements, the service also selects the Validation State Updater, retains it in `IJivsElement.jivsAriaValidationStateUpdater`, and calls it with the field’s current validation state. Form elements do not receive Validation State Updaters.

Later field validation-state changes enter through `FieldValidationDispatcher`.

```mermaid
flowchart TB
    Dispatcher["FieldValidationDispatcher"]
    AriaService["AriaService"]
    Registry["IElementRegistry"]
    Updaters["Validation State Updaters"]
    Elements["IJivsElement instances"]

    Dispatcher -->|"applyValidationState()"| AriaService
    AriaService -->|"getFieldAriaElementInfo()"| Registry
    AriaService -->|"calls attached updaters"| Updaters
    Updaters -->|"updates attributes or content"| Elements
```

After applying the installed field presentations, `FieldValidationDispatcher` calls `AriaService.applyValidationState()`. The service obtains the field’s editor and selected error-message elements through `IElementRegistry.getFieldAriaElementInfo()`. It then invokes the Validation State Updater retained on each applicable element.

### Managed Accessibility Attributes

This table defines the attributes written by the standard ARIA updaters. Later sections explain element selection and special cases without repeating these assignment rules.

| Attribute | Applied during | Target element | Purpose | Presence and value | Comments |
| --- | --- | --- | --- | --- | --- |
| `role="status"` | Installation — static | Validation Summary | Makes summary updates advisory live-region content. | Assigned when `role` is absent. | Implies `aria-live="polite"` and `aria-atomic="true"`. An existing role is preserved. |
| `aria-atomic="true"` | Installation — static | Validation Summary | Requests announcement of the complete summary when its content changes. | Assigned when `aria-atomic` is absent. | Assigned explicitly even though `role="status"` implies it. An existing value is preserved. |
| `aria-hidden="true"` | Installation — static | Required Indicator | Prevents the visual indicator from duplicating the required state communicated by the editor. | Assigned when `aria-hidden` is absent. | The Required Indicator presentation controls visual state but does not assign this attribute. |
| `role="radiogroup"` | Installation — static | Radio-group editor anchor | Identifies the container as representing one radio-group value and makes it the target for group-level ARIA state. | Assigned by the specialized updater supplied by `RadioGroupAdapterDefinition` when `role` is absent. | An existing role is preserved. The developer remains responsible for the group’s accessible name. |
| `id="{generatedId}"` | Installation — static | Field Error Display or dedicated ARIA error-message element | Supplies the target required by `aria-errormessage` when the developer did not provide an ID. | Assigned when the element lacks a nonempty ID. | Uses the `error` or `ariaerror` suffix. A developer-supplied ID is preserved. |
| `required` | Validation-state synchronization — dynamic | Native `input`, `select`, or `textarea` supporting required semantics | Uses the control’s native required behavior and accessibility semantics. | Present when `valueHost.required` is `true`; removed otherwise. | Determined by field configuration rather than `ValueHostValidationState`. `aria-required` is not also assigned. |
| `aria-required="true"` | Installation — static for `ElementRole.editor`; validation-state synchronization — dynamic for specialized radio-group editors | Editor Jivs element or radio-group container | Communicates that the represented value is required. | `EditorAriaStaticUpdater` assigns it when `valueHost.required` is `true`, only when absent. Specialized radio-group validation updaters may synchronize it dynamically. | Static editor behavior preserves developer-supplied values. |
| `aria-invalid="true"` | Validation-state synchronization — dynamic | Installed editor jivsElement | Communicates that the editor’s current value is invalid. | Present when `state.isValid === false`; removed otherwise. | Applied even when no eligible error-message element exists. |
| `aria-errormessage="{id}"` | Validation-state synchronization — dynamic | Installed editor jivsElement | Associates an invalid editor with its separate error-message element. | Present while invalid when an eligible error-message ID is available; removed otherwise and whenever valid. | A radio group uses its group container rather than duplicating the attribute on descendant radio inputs. |

Static Updaters assign their attributes only when the attribute is absent. Developer-supplied values are preserved.

Validation State Updaters fully own the dynamic attributes they manage. They set or remove those attributes according to current Jivs configuration and validation state, even when authored markup initially supplied them.

### Error-Message Containment and Selection

`aria-errormessage` always references an element separate from the editor. That element must have a unique ID, contain the error-message text, and remain available to assistive technology.

Jivs supports two alternatives:

| Error-message element | When to use it | Content owner |
| --- | --- | --- |
| Accessible Field Error Display | The visible display remains in the accessibility tree whenever it contains an error. | Field Error Display presentation |
| Dedicated ARIA error-message element | The visible display may be hidden by a popup, tooltip, `display: none`, `visibility: hidden`, or `aria-hidden="true"`. | Registered ARIA validation-state updater |

#### Selection Method

`AriaService` uses:

```ts
IElementRegistry.getFieldAriaElementInfo(
    elementIdentifier: string
): IFieldAriaElementInfo;
```

The returned object identifies the editor jivsElement, the selected error-message element, and its content owner:

```ts
interface IFieldAriaElementInfo {
    readonly jivsElement:
        IJivsElement | null;

    readonly errorMessageElement:
        IJivsElement | null;

    readonly errorMessageRole:
        ElementRole.error |
        ElementRole.ariaError |
        null;
}
```

`errorMessageRole` identifies content ownership:

- `ElementRole.error` means a field presentation owns the element's content.
- `ElementRole.ariaError` means the registered ARIA validation-state updater owns the element's plain-text content.
- `null` means no eligible error-message element was selected.

The anchors determine which element is passed to each updater. Updaters do not receive the complete anchors object.

`IElementRegistry.getFieldAriaElementInfo()` applies this precedence:

1. Select the field’s editor jivsElement from its `ElementRole.editor` record.
2. Select the field’s `ElementRole.ariaError` element when one exists.
3. Otherwise, select the field’s `ElementRole.error` element.
4. When neither error-message role exists, return `null` for the error-message element and role.

`AriaService.install()` uses these anchors while installing ARIA behavior. `AriaService.applyValidationState()` obtains them again when applying a later validation state. The service does not retain the selected elements between calls.

The editor cannot serve as its own error-message element. The absence of an eligible error-message element does not prevent required or invalid state from being applied to the editor.

#### Accessible Field Error Display

A Field Error Display registered with `ElementRole.error` may serve as the error-message element.

In SimpleDom:

```html
<div
    id="first-name-errors"
    data-field="FirstName"
    data-jivs-role="error">
</div>
```

The Field Error Display presentation owns this element's content. A registered static updater may assign its missing ID, and the editor's validation-state updater may reference that ID. ARIA validation-state processing never writes or clears the display's content.

#### Dedicated ARIA Error-Message Element

When the visible Field Error Display is not eligible, the developer supplies a dedicated element:

```html
<span
    id="first-name-aria-errors"
    data-field="FirstName"
    data-jivs-role="aria-error"
    class="jivs-visually-hidden">
</span>
```

The dedicated element:

- has no field presentation;
- remains in the accessibility tree;
- is visually hidden by the published `jivs-visually-hidden` class, which `HiddenErrorMessagesAriaStaticUpdater` adds during `AriaService.install()` when the author did not (the `class` attribute in the example above is therefore optional);
- receives plain-text error content from its registered ARIA validation-state updater;
- is cleared by that updater when the field becomes valid.

The published class hides the element visually without removing it from the accessibility tree:

```css
.jivs-visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
}
```

SimpleDom presentation creation and presentation dispatch exclude the `aria-error` role. The element remains registered in `IElementRegistry`, allowing `AriaService.install()` to install its static and validation-state ARIA updaters.

The registered `aria-error` validation-state updater writes:

```ts
element.textContent = state.isValid
    ? ""
    : issuesFoundFormatter.buildAsText(
        state.issuesFound,
        false,
        "; "
    );
```

The semicolon-and-space delimiter is supplied explicitly instead of using the formatter's default bullet delimiter.

The developer may supply the selected element's ID. When it is absent, the registered static updater assigns:

```text
error_{elementIdentifier}_{random numbers}
```

The updater gets the Element Identifier from `valueHost.getElementIdentifier()`. It follows the `IFieldValueHost` reference to its associated `ValueHostsManager` and obtains the Container Identifier from `ValueHostsManager.getContainerIdentifier()`.

The updater encodes both identifier values as needed for use within a DOM ID rather than treating raw query-selector syntax as ID text.

### ARIA Implementation Inventory

The ARIA implementation requires the following public contracts and classes.

| Type or class | Purpose |
| --- | --- |
| `IAriaStaticUpdater` | Defines installation-time accessibility work for one field or form element. |
| `IAriaValidationStateUpdater` | Defines validation-state accessibility work for one field element. Its application method does not receive the element’s role. |
| `IAriaService` | Defines updater registration, registry-based installation, static application, and field validation-state orchestration. |
| `IFieldAriaElementInfo` | Identifies the editor and selected error-message elements returned by `IElementRegistry.getFieldAriaElementInfo()`. |
| `AriaService` | Implements updater registries, composition, registry-based installation, static application, and validation-state orchestration. |
| `EditorAriaStaticUpdater` | Applies aria-required if FieldValueHost.required = true |
| `ValidationSummaryAriaStaticUpdater` | Applies the standard static Validation Summary semantics. |
| `RequiredIndicatorAriaStaticUpdater` | Makes the required indicator widget have aria-hidden because the editor will establish aria-required. |
| `RadioGroupAriaStaticUpdater` | Applies the static `radiogroup` role required by the built-in radio-group editor. |
| `EditorAriaValidationStateUpdater` | Applies validation state to editors that support the aria
attributes on the element passed in. |
| `AriaRequiredEditorValidationStateUpdater` | Applies ARIA required and validation state to editors without equivalent native semantics. |
| `HiddenErrorMessagesAriaStaticUpdater` | Adds the `jivs-visually-hidden` class (replaceable through its constructor) to the dedicated `aria-error` element. |
| `HiddenErrorMessagesAriaValidationStateUpdater` | Writes and clears plain-text error content in the dedicated `aria-error` element. |

### Public Service Contract

#### Static Updater

```ts
interface IAriaStaticUpdater {
    applyStaticAttributes(
        element: IJivsElement,
        role: ElementRole | string,
        valueHost?: IFieldValueHost
    ): void;
}
```

`valueHost` is supplied for field roles and omitted for form roles.

#### Validation-State Updater

```ts
interface IAriaValidationStateUpdater {
    applyValidationState(
        element: IJivsElement,
        valueHost: IFieldValueHost,
        state: ValueHostValidationState,
        errorMessageId?: string
    ): void;
}
```

`errorMessageId` is the existing ID of the selected, ARIA-installed error-message element. Editor updaters consume it when managing `aria-errormessage`. It is established during installation on IJivsElement.jivsErrorMessageId.

The element’s role is not passed to `applyValidationState()`. It comes from IJivsElement.jivsElementRole. `AriaService` uses the role while selecting and composing the updaters that apply to the element.

#### IAriaService interface

```ts
interface IAriaService {
    registerStaticUpdater(
        role: ElementRole | string,
        updater: IAriaStaticUpdater
    ): void;

    registerValidationStateUpdater(
        role: ElementRole | string,
        updater: IAriaValidationStateUpdater
    ): void;


    install(registry: IElementRegistry): void;

    applyStaticAttributes(
        element: IJivsElement,
        valueHost: IFieldValueHost | undefined
    ): void;

    applyValidationState(
        element: IJivsElement,
        valueHost: IFieldValueHost,
    ): void;
}
```

`registerStaticUpdater()` and `registerValidationStateUpdater()` maintain separate role registries.

Registration and lookup normalize role values with:

```ts
role.trim().toLowerCase()
```

The normalized role is used for registry lookup and is passed to Static Updaters.

Registration rejects a role that is empty after trimming. An unregistered normalized role remains valid: it has no role updater, but a specialized updater may still run.

A role may have zero or one registered updater of each kind. Registering another updater for the same normalized role silently replaces the previous registration. There are no unregister operations.

Role lookup occurs during each applicable operation:

- Replacing a Static Updater affects future `install()` operations.
- Replacing a Validation State Updater affects installed field elements on their next validation-state application.

### Updater Composition and Lifetime

Updaters may be supplied by an Editor Adapter Definition, field presentation, or form presentation as a way to override the role-specific default. Form presentations supply only Static Updaters.

Composition follows these rules:

- When no specialized updater is supplied, the registered role updater runs when available.
- If the role updater throws, the specialized updater is not invoked.

All updater instances are immutable after construction.

They may expose immutable configuration established during construction, but they do not retain elements, ValueHosts, validation states, or other operation-specific data.

Registration methods accept updater instances rather than creator functions. Editor Adapter Definitions and presentations may return shared updater instances.

### Specialized-Updater Providers

Editor Adapter Definition and presentation contracts expose optional updater getters directly:

```ts
interface IEditorAdapterDefinition {
    // Existing members.

    getStaticAriaUpdater():
        IAriaStaticUpdater | null;

    getValidationStateAriaUpdater():
        IAriaValidationStateUpdater | null;
}

interface IFieldPresentation {
    // Existing members.

    getStaticAriaUpdater():
        IAriaStaticUpdater | null;

    getValidationStateAriaUpdater():
        IAriaValidationStateUpdater | null;
}

interface IFormPresentation {
    // Existing members.

    getStaticAriaUpdater():
        IAriaStaticUpdater | null;
}
```

A getter returning `null` means that the provider supplies no specialized updater of that kind.

Specialized-updater ownership is:

- For `ElementRole.editor`, the Editor Adapter Definition is the sole specialized-updater provider.
- `AriaService.install()` obtains the definition from the editor anchor’s `jivsEditorAdapterDefinition` property.
- An editor presentation is never consulted for editor ARIA updaters.
- For non-editor field roles, `AriaService.install()` obtains specialized updaters from the installed field presentation’s `jivsFieldPresentation` property.
- `FieldPresentationInstallOptions` participates only in selecting the field presentation. It does not supply ARIA updaters.
- `ElementRole.ariaError` has no presentation and therefore relies on the default updaters registered with `AriaService`.
- Form presentations may supply only Static Updaters. Form roles do not use the field Validation State Updater contract.
- `AriaService.install()` obtains a form presentation’s Static Updater from the element’s `jivsFormPresentation` property.

### Installed Element State

`IJivsElement` stores the specialized Validation State Updater selected during ARIA installation:

```ts
interface IJivsElement extends HTMLElement {
    jivsAriaValidationStateUpdater?:
        IAriaValidationStateUpdater | null;
    jivsErrorMessageId?: string;
    // Existing installed capabilities.
}
```

The `jivsAriaValidationStateUpdater` property has three states:

| Value | Meaning |
| --- | --- |
| `undefined` | ARIA installation did not complete. Validation-state processing skips the element. |
| `null` | ARIA installation completed without a specialized updater. The Validation State Updater registered for the role remains eligible. |
| Updater instance | ARIA installation completed with a specialized updater. |

The `jivsAriaValidationStateUpdater` property is also the completion guard for the element's complete ARIA installation. Static Updaters are applied immediately and are not stored.

The `jivsErrorMessageId` property is used by Validation State Updaters for editors to setup the aria-errormessage attribute

#### Resolving ErrorMessageId for the editors aria-errormessage attribute
Each editor requires aria-errormessage attribute to specify the id 
of the container of the error messages. It is used by the editor's validation state updater. The AriaService.install() function resolves the ID prior to executing that updater.
- Only gets setup when both editor and an error message element are present
- The ID is stored in IJivsElement.jivsErrorMessageId.
- The ID is retrieved from the error message element. If that attribute is not present, one will be generated and assigned to it by AriaService.install().
- The ID is a parameter to AriaValidationStateUpdater.applyValidationState. Editor implementations are expected to consume it.

**Which error element supplies the ID**

A field may have both role='error' (the Field Error Display) and role='aria-error' (the dedicated ARIA error element).
Only one element can supply the ID, because `aria-errormessage` must not reference two elements.
- When role='aria-error' exists, it always supplies the ID, no matter how role='error' is set up
  (inline display, popup, or anything else). It also receives the plain text of the messages.
- When only role='error' exists, it supplies the ID.
- The element that does not supply the ID still receives its own static and validation state updaters, as every other
  role does. For example, a popup indicator with role='error' keeps its button role and aria-label
  from `PopupErrorMessageDisplayStaticUpdater` even when role='aria-error' supplies the ID.


### ElementRole

The standard role vocabulary includes:

```ts
enum ElementRole {
    // Existing members.
    ariaError = "aria-error"
}
```

`ElementRole.ariaError` identifies the dedicated, visually hidden error-message element owned entirely by ARIA processing. It does not support a field presentation.

### AriaService

`jivs-dom` exports the concrete `AriaService` implementation.

`AriaService`:

- owns the Static and Validation State Updater role registries;
- implements role normalization, registration, and replacement;
- implements updater composition;
- installs ARIA behavior from a populated `IElementRegistry`;
- applies Static Updaters to eligible field and form elements;
- selects and retains specialized Validation State Updaters on eligible field elements;
- applies initial and later validation states;
- obtains field ARIA anchors through `IElementRegistry.getFieldAriaElementInfo()`;
- retrieves the selected error-message element’s existing ID;
- performs no role-specific attribute or content mutation itself.

`AriaService` does not query the DOM or require a SimpleDom-specific subclass. Alternative DOM conventions populate `IElementRegistry` differently while using the same service implementation.

The service does not retain an `IElementRegistry`, `IFieldValueHost`, `ValueHostsManager`, or discovered DOM element after an operation returns.

### Validation-State Synchronization

`AriaService.applyValidationState()` performs these operations:

1. Resolves the ValidationState Updater, using the first found here:
    - Editor adapter definition (not available on non-editor roles): 
        jivsEditorAdapterDefinition.getAriaValidationStateUpdater()
    - Field presentation: 
        jivsFieldPresentation.getAriaValidationStateUpdater()
    - AriaServices' default updaters based on role:
        jivsElementRole
2. Executes the updater's applyValidationState or logs a warning when not found.
3. Returns the updater or null.

### Built-in Updater Implementations

All built-in updater classes are exported from `jivs-dom`.

#### Static Updaters

| Class | Standard use | Behavior |
| --- | --- | --- |
| `EditorAriaStaticUpdater` | Registered for `ElementRole.editor` | Assigns `aria-required` when FieldValueHost.required is true. |
| `ValidationSummaryAriaStaticUpdater` | Registered for `ElementRole.summary` | Assigns missing `role="status"` and `aria-atomic="true"`. |
| `RequiredIndicatorAriaStaticUpdater` | Registered for `ElementRole.required` | Assigns missing `aria-hidden="true"`. |
| `PopupErrorMessageDisplayStaticUpdater` | Supplied by `PopupErrorMessageDisplayPresentation.getStaticAriaUpdater()` | Supplies the popup trigger's missing button role and accessible name without overriding authored accessibility attributes. |
| `RadioGroupAriaStaticUpdater` | Returned by `RadioGroupAdapterDefinition` | Assigns missing `role="radiogroup"` to the editor jivsElement. |
| `HiddenErrorMessagesAriaStaticUpdater` | Registered for `ElementRole.ariaError`|Adds the `jivs-visually-hidden` class (replaceable through its constructor) to the dedicated `aria-error` element. |

#### Popup Error Indicator Static ARIA

`PopupErrorMessageDisplayPresentation.getStaticAriaUpdater()` returns a `PopupErrorMessageDisplayStaticUpdater`, independently of the configured click, focus, mouseover, and keyboard triggers. It assigns `role="button"` only when no role is already present. It assigns `aria-label` only when neither `aria-label` nor `aria-labelledby` is present. Its default accessible name is **"Show validation errors"**; presentation options `ariaPopupMessage` and `ariaPopupMessagel10n` allow a replacement and localization through `valueHost.valueHostsManager.services.errorMessagesService.localize()`.

The updater does not add `aria-haspopup`: ordinary error-message content need not be a dialog, menu, or another ARIA popup widget. The presentation handles keyboard event activation and `tabindex`; the updater handles semantic role and accessible naming.

#### Validation State Updaters

| Class | Standard use | Behavior |
| --- | --- | --- |
| `EditorAriaValidationStateUpdater` | Registered for `ElementRole.editor` | Synchronizes `aria-invalid`, and `aria-errormessage`. It does not assign `aria-required`, which is handled by EditorAriaStaticUpdater. |
| `AriaRequiredEditorValidationStateUpdater` | Returned by adapter definitions for editors without equivalent native required semantics | Synchronizes `aria-required`, `aria-invalid`, and `aria-errormessage`. It is not registered by default. |
| `HiddenErrorMessagesAriaValidationStateUpdater` | Registered for `ElementRole.ariaError` | Writes selected field error messages as plain text and clears the content when appropriate. |

There is no Validation State Updater registered for `ElementRole.error`. Its field presentation owns state-dependent content. A field presentation may supply a specialized updater when its generated markup requires additional accessibility behavior.

### RadioGroupAdapterDefinition

`RadioGroupAdapterDefinition` supplies:

- a `RadioGroupAriaStaticUpdater` that assigns `role="radiogroup"` to the installation jivsElement only when `role` is absent;
- an `AriaRequiredEditorValidationStateUpdater`.

The containing jivsElement receives group-level required, invalid, and error-message relationship state. Descendant radio inputs do not receive duplicate group-level ARIA state.

The developer remains responsible for the radio group's accessible name.

### Failure Handling and Custom Implementations

`AriaService` does not suppress exceptions from updater or registry operations. They propagate to the caller, whose established failure policy applies.

- A registered updater failure stops processing before the specialized updater for that element.
- A Static Updater failure leaves `jivsAriaValidationStateUpdater` as `undefined`, allowing a later installation attempt to retry.
- Installation failures follow `FormInstaller` failure handling.
- Runtime validation failures follow `FieldValidationDispatcher` failure handling.

Applications customize role behavior by registering different default updaters with `AriaService`. Editor Adapter Definitions and presentations may provide specialized updaters for individual installed elements.

Alternative DOM conventions are handled by the `ElementCollector` and `IElementRegistry`. They do not require an `AriaService` subclass.

An application may replace the complete `IAriaService` implementation when it requires different ARIA coordination or policy.


ARIA Service applies ARIA attributes to relevant editor and error message widgets.

ARIA support is an optional, replaceable `DomServices` child service. Setting `DomServices.ariaService` to `null` disables all Jivs-managed ARIA work. Installers and validation dispatchers skip ARIA processing, and installers do not assign an ARIA completion value to an element. Jivs does not provide a late-assignment or replay lifecycle for assigning an ARIA service after `DomServices` construction.

The ARIA service coordinates accessibility work but contains very little element-specific behavior. Immutable updater objects perform the work required by a role, editor widget, or presentation.

Its responsibilities include:

- fixed accessibility semantics established during installation;
- required state obtained from the `IFieldValueHost`;
- validation state applied after field presentations have run;
- the relationship between an editor and its separate error-message element;
- role-based composition of standard and specialized accessibility behavior.

The standard service manages an editor or another element representing it, a separate error-message element, a Validation Summary, a Required Indicator, and editor-specific structures such as a radio-group container.

Labels, general field containers, and buttons do not have standard Jivs-managed ARIA behavior. The developer remains responsible for their accessibility, including accessible names and relationships Jivs cannot infer.

Editor Adapter Definitions and presentations may supply specialized updater objects for markup or widget requirements. ARIA processing remains independent of visual presentation: presentations own visual content and styling, while ARIA updaters own the accessibility attributes and dedicated ARIA content described here.

The module does not attempt to detect whether assistive technology is active.


## Dispatchers and Callback Attachment

DOM dispatchers connect the four `ValueHostsManager` callbacks to capabilities installed on DOM elements.

| Callback | Dispatcher | Installed capability |
| --- | --- | --- |
| `onTextValueChanged` | `TextValueDispatcher` | `jivsTextValueAdapter` |
| `onValueChanged` | `ValueDispatcher` | `jivsValueAdapter` |
| `onValueHostValidationStateChanged` | `FieldValidationDispatcher` | `jivsFieldPresentation` and field ARIA |
| `onValidationStateChanged` | `FormValidationDispatcher` | `jivsFormPresentation` |

Each dispatcher is created for one callback attachment. It retains its `IJivsDomServices` and may retain creator options and discovery policy. It must not retain a `ValueHostsManager`, DOM elements, element collections, or DOM subtrees.

### Dispatcher Contracts

Each dispatcher contract preserves every parameter supplied by its corresponding Jivs callback.

```ts
interface ITextValueDispatcher {
    dispatch(
        valueHost: IFieldValueHost,
        oldTextValue: string | undefined
    ): void;
}

interface IValueDispatcher {
    dispatch(
        valueHost: IFieldValueHost,
        oldValue: unknown
    ): void;
}

interface IFieldValidationDispatcher {
    dispatch(
        valueHost: IFieldValueHost,
        state: ValueHostValidationState
    ): void;
}

interface IFormValidationDispatcher {
    dispatch(
        valueHostsManager: IValueHostsManager,
        state: ValidationState
    ): void;
}
```

The standard Text Value and Native Value dispatchers obtain the new current value from the supplied `IFieldValueHost`. The old value remains available to custom dispatchers and overrides.

### Shared Dispatcher Bases

`jivs-dom` supplies abstract bases that implement root resolution, element iteration, failure handling, and access to DOM services. Concrete subclasses implement markup-specific element discovery.

```ts
abstract class FieldDispatcherBase {
    protected constructor(
        protected readonly domServices:
            IJivsDomServices
    ) {
    }

    protected forEachElement(
        valueHost: IFieldValueHost,
        operation: (
            element: IJivsElement
        ) => void
    ): HTMLElement | null;

    protected abstract findElements(
        root: HTMLElement,
        valueHost: IFieldValueHost
    ): Iterable<IJivsElement>;
}

abstract class FormDispatcherBase {
    protected constructor(
        protected readonly domServices:
            IJivsDomServices
    ) {
    }

    protected forEachElement(
        valueHostsManager: IValueHostsManager,
        operation: (
            element: IJivsElement
        ) => void
    ): HTMLElement | null;

    protected abstract findElements(
        root: HTMLElement,
        valueHostsManager: IValueHostsManager
    ): Iterable<IJivsElement>;
}
```

The base operation:

1. Resolves the manager’s DOM root.
2. Abandons dispatch when a configured Container Identifier cannot be resolved.
3. Calls `findElements()` for the current dispatch.
4. Processes every returned element in discovery order.
5. Does not retain the discovered elements after returning.
6. Returns the resolved root when successful so field validation can perform ARIA processing after presentation.

Root resolution is defined with element resolution and installation coordination.

### Text Value Dispatcher

```ts
abstract class TextValueDispatcherBase
    extends FieldDispatcherBase
    implements ITextValueDispatcher {

    public dispatch(
        valueHost: IFieldValueHost,
        oldTextValue: string | undefined
    ): void;
}
```

`dispatch()` obtains the new current Text Value through:

```ts
valueHost.getTextValue()
```

For each discovered element, it reads `jivsTextValueAdapter`. An adapter instance receives the current Text Value through `writeTextValue()`, including `undefined`. This lets an adapter define how an undefined text value is displayed; for example, `PlaceholderTextValueAdapter` substitutes its configured calculation fallback. The standard Text Value type is `string | undefined`.

The standard implementation does not use `oldTextValue`. It remains part of the contract so subclasses and direct interface implementations receive the complete callback information.

Dispatch does not create or install an adapter.

### Native Value Dispatcher

```ts
abstract class ValueDispatcherBase
    extends FieldDispatcherBase
    implements IValueDispatcher {

    public dispatch(
        valueHost: IFieldValueHost,
        oldValue: unknown
    ): void;
}
```

`dispatch()` obtains the new current Native Value through:

```ts
valueHost.getValue()
```

For each discovered element, it reads `jivsValueAdapter`. An adapter instance receives the current Native Value through `writeValue()`. Both `undefined` and `null` are skipped.

The standard implementation does not use `oldValue`. It remains part of the contract so subclasses and direct interface implementations receive the complete callback information.

Dispatch does not create or install an adapter.

### Field Validation Dispatcher

```ts
abstract class FieldValidationDispatcherBase
    extends FieldDispatcherBase
    implements IFieldValidationDispatcher {

    public dispatch(
        valueHost: IFieldValueHost,
        state: ValueHostValidationState
    ): void;
}
```

For each discovered element, `dispatch()` reads `jivsFieldPresentation`. A presentation instance receives the supplied ValueHost and state through `apply()`. Both `undefined` and `null` are skipped.

After all discovered field presentations have been processed, the dispatcher calls:

```ts
this.domServices.ariaService
    ?.applyValidationState(
        valueHost,
        state
    );
```

ARIA runs after every field presentation so presentation-owned error content is current before the editor’s error-message relationship is synchronized.

### Form Validation Dispatcher

```ts
abstract class FormValidationDispatcherBase
    extends FormDispatcherBase
    implements IFormValidationDispatcher {

    public dispatch(
        valueHostsManager: IValueHostsManager,
        state: ValidationState
    ): void;
}
```

For each discovered element, `dispatch()` reads `jivsFormPresentation`. A presentation instance receives the supplied manager and complete state through `apply()`. Both `undefined` and `null` are skipped.

The dispatcher does not interpret validation groups. Group routing belongs to the installed form presentation.

Form dispatch does not invoke `IAriaService`. Form-role ARIA is static and is applied during installation.

### Registry Queries and Refresh

Every dispatch queries the manager's current `ElementRegistry`. Dispatchers do not retain the returned arrays or their elements.

The Registry is refreshed by calling `FormInstaller.install()` again. That operation clears retained references and completely recollects the form before dispatch resumes. Newly added or replacement elements do not participate until installation has repopulated the Registry.

### Failure Handling

Dispatcher failures are logged through:

```ts
this.domServices
    .services
    .loggingService
```

They do not propagate into Jivs or interrupt the end-user interaction.

A missing element or missing installed capability is a normal no-op and does not require an error log.

If an installed adapter or presentation throws:

1. the dispatcher logs the element failure;
2. processing continues with the next discovered element.

If Registry acquisition or a Registry query throws, the dispatcher logs the operation failure and abandons that dispatch.

When a configured Container Identifier cannot be resolved, the dispatcher logs the failure and abandons dispatch. It does not fall back to `document.body`.

If `IAriaService.applyValidationState()` throws, the field dispatcher logs the failure and returns without propagating it.

This policy applies to dispatcher-owned behavior. An exception thrown by an application callback composed ahead of the dispatcher remains observable and prevents DOM dispatch for that callback invocation.

Logs identify the dispatcher operation, ValueHost or manager context, and failing capability when available. They do not include field values or error-message content.

### Dispatcher Creators

There can be one or more dispatchers supported in each dispatcher category.
The DispatcherService allows supplying different values based on a selector string name.
The select can be omitted to work with just one.

Standard dispatchers are markup-independent because their element queries belong to `IElementRegistry`. Selectors remain available for applications that register alternative dispatcher behavior.

A Dispatcher Creator constructs one dispatcher for one callback attachment:

```ts
type DispatcherCreator<TDispatcher> = (
    selector?: string
) => TDispatcher;
```

`IJivsDomServices` gives the new dispatcher access to the complete `jivs-dom` service scope and to its parent `IJivsServices`.

The `variantIdentifier` argument allows the developer to ask for different Dispatchers,
making the creator into a factory.

### Dispatcher Service

`IDispatcherService` coordinates creator registration and callback attachment:

```ts
interface IDispatcherService {
    registerTextValueChangedDispatcher(
        creator:
            DispatcherCreator<ITextValueDispatcher>, selector?: string
    ): void;

    registerValueChangedDispatcher(
        creator:
            DispatcherCreator<IValueDispatcher>, selector?: string
    ): void;

    registerValueHostValidationStateChangedDispatcher(
        creator:
            DispatcherCreator<
                IFieldValidationDispatcher
            >, selector?: string
    ): void;

    registerValidationStateChangedDispatcher(
        creator:
            DispatcherCreator<
                IFormValidationDispatcher
            >, selector?: string
    ): void;

    attach(valueHostsManager: IValueHostsManager, addTextValueAdapter?: boolean, addValueAdapter?: boolean): void

    attachTextValueChanged(
        valueHostsManager: IValueHostsManager,
        selector?: string
    ): ITextValueDispatcher | null;

    attachValueChanged(
        valueHostsManager: IValueHostsManager,
        selector?: string
    ): IValueDispatcher | null;

    attachValueHostValidationStateChanged(
        valueHostsManager: IValueHostsManager,
        selector?: string
    ): IFieldValidationDispatcher | null;

    attachValidationStateChanged(
        valueHostsManager: IValueHostsManager,
        selector?: string
    ): IFormValidationDispatcher | null;
}
```

`DispatcherService` is the standard implementation.

This class can serve as a factory or a one instance per dispatcher category.
Use the select parameter to offer difference dispatchers.
Omit it to use just one.

`IJivsDomServices` exposes the replaceable service:

```ts
domServices.dispatchers
```

`JivsDomServices` registers creators for the standard Registry-backed dispatchers. Applications may replace those registrations.

### Missing Creator

When an attachment method has no registered creator for its category, it:

1. logs that no dispatcher can be attached;
2. leaves the existing callback unchanged;
3. returns `null`.

A missing creator is not an exception because applications may intentionally omit any of the four integrations.

### Callback Attachment

Each attachment method:

1. obtains the registered creator;
2. creates one dispatcher with `IJivsDomServices` and the supplied options;
3. captures the callback currently assigned to the corresponding ValueHostsManager property;
4. assigns a composed callback;
5. returns the created dispatcher.

The composed callback first invokes the existing callback and then invokes the dispatcher.

Conceptually:

```ts
const previous =
    vhm.onTextValueChanged;

const dispatcher =
    creator(selector);

vhm.onTextValueChanged =
    function (...args): void {
        previous?.apply(this, args);
        dispatcher.dispatch(...args);
    };

return dispatcher;
```

Both calls receive every argument supplied by Jivs.

The existing callback receives its original dynamic `this` value. Its return value is ignored.

The dispatcher is invoked as an object method, preserving the dispatcher instance as its `this` value.

If the existing callback throws, the exception propagates and DOM dispatch does not run.

### Attachment Lifetime

The composed callback retains the dispatcher instance. No separate dispatcher registry or disposal contract is required.

When the manager and callback become unreachable, the dispatcher can also be collected.

Attaching different dispatcher categories to the same ValueHostsManager is valid. Attaching the same category more than once is unsupported caller misuse. The service does not track or detect duplicate attachment; another attachment naturally composes another callback and may cause duplicate DOM dispatch.

Attachment changes only the `ValueHostsManager`. It does not discover or install elements.

## Form Installation Coordination

### Overview

The DOM installation architecture separates discovery, retained form data, element installation, ARIA installation, and callback attachment:

- `ElementCollector` discovers participating DOM elements and interprets the application's markup convention.
- `ElementRegistry` stores normalized records for one `ValueHostsManager`.
- `FormInstaller` installs editors and presentations and coordinates the complete installation sequence.
- `AriaService` enumerates the Registry to install static and validation-state ARIA updaters.
- `DispatcherService` attaches manager callbacks independently of the instance `FormInstaller`.
- The static `FormInstaller.install()` utility combines installation and dispatcher attachment for normal application setup.

The normal setup should make connecting Jivs to a form look straightforward to the user:

1. Create the Jivs services.
2. Create the Rules and `ValueHostsManager`.
3. Install the form’s DOM behavior.
4. Load the initial values by running a Reader (`ModelReader`, `DictionaryReader`, `FormReader`, or `EditorReader`).
5. Establish its initial validation state. The Reader does this when it finishes.

However, there are numerous details underlying these actions, and the user may choose to implement them directly.

The normal setup is deliberately concise:

```ts
const services = createJivsServices('en-US');
const rules = new PersonFormRules(services);
const valueHostsManager = new ValueHostsManager(rules.configure());

FormInstaller.install(valueHostsManager, new PersonFormElementCollector());

const model = getPerson();
const reader = new ModelReader(valueHostsManager, model, {});   // any Reader: FormReader, DictionaryReader, EditorReader
reader.read();
```

The static operation attaches validation dispatchers and Text Value dispatching by default. Native Value dispatching remains disabled unless requested. Applications requiring separate control may instead construct `FormInstaller` and call `DispatcherService.attach()` independently. There is no expectation that the application retain the Collector or installer afterward.


The static operation is the recommended convenience API. The same work can be controlled separately when needed:

```ts
const collector = new PersonFormElementCollector();
const installer = new FormInstaller(valueHostsManager, collector);
installer.install();

valueHostsManager.services.domServices.dispatchers.attach(
    valueHostsManager,
    true,
    false
);
```

For fields intentionally managed without an editor, the instance constructor accepts their ValueHost names as `preserveEnabledStateFor`:

```ts
const installer = new FormInstaller(valueHostsManager, collector, ['DiscountFromCode']);
installer.install();
```

Attach dispatchers separately as shown above. The static convenience method does not accept this list. Alternatively, configure a field's `initialEnabled` to prevent `FormInstaller` from disabling it when no editor is found. Both approaches preserve the current state; neither forces a disabled field to become enabled. Their effect on later Reader alignment differs, as described under [Enabled State](#enabled-state).

### Detail look at the steps to fully initialize a page
1. Create `JivsServices` itself
    ```ts
    const services = createJivsServices('en-US');
    ```
2. Create a `ValueHostRules` subclass to describe each ValueHost along with its rules like validators on `FieldValueHosts`.
3. Create an instance of that rules class, execute its configure method, and create the instance of the `ValueHostsManager`.
    ```ts
    const rules = new PersonFormRules(services);
    const valueHostsManager = new ValueHostsManager(rules.configure());    
    ```    
4. Extend with `JivsDomServices`, which becomes the domServices property on IJivsServices.
    ```ts
    new JivsDomServicesInstaller();  // install the domServices service property on JivsServices
    configureJivsDom(services); // supplied function that the user will edit to register services as needed. Found in the repo's starter_code folder as createJivsDom.ts
    ```
    `configureJivsDom()` is often placed by the user inside of `createJivsServices()`
    but if not, they have to add it explicitly.
5. Select an ElementCollector, which is the tool to retrieve HTML elements and register them with the `ElementRegistry`.
    - Using Jivs-SimpleDom, use `SimpleDomElementCollector`.
    - Otherwise, subclass ElementCollectorBase, calling methods on ElementRegistry like `addEditor`, `addField`, and `addForm`.
        - You can have a different rules oriented approach from Jivs-SimpleDom to "scrape the page" for the data: MyFormScraperElementCollection.
        - You can build one for each form that knows each individual editor, label, error message display, summary, etc: FormNameElementCollection
6. Prepare the HTML to work with the ElementCollector.
    - Using Jivs-SimpleDom, use its attributes like data-field, data-jivs-role, data-jivs-presentation, data-jivs-adapter, and data-jivs-group.
7. Execute the FormInstaller using your ElementCollector:
    ```ts
    const collector = new SimpleDomElementCollector();
    const installer = new FormInstaller(valueHostsManager, collector);
    installer.install();
    ```
8. Attach jivs-dom's Dispatchers to ValueHostsManager's callbacks, so validation status changes are reported and values sent into ValueHostsManager can update editors.
    ```ts
    valueHostsManager.services.domServices.dispatchers.attach(valueHostsManager);
    ```
    NOTE: This and the previous step are encapsulated in this shortform syntax:
    ```ts
    FormInstaller.install(valueHostsManager, new SimpleDomElementCollector());
    ```
9. Initialize the values of each field and associated FieldValueHost. Depends on the source of those values:
    - From a model, use the `ModelReader`.
    - From an HTTP post request containing an HTML form's data, use the `FormReader`.
    - From the editors within the HTML itself, use the `EditorReader`.
    - From the editors of a page the server regenerated after a round trip, where the new `ValueHostsManager` was built with `config.capturedState`, use the `ServerPageValuesReader`. See "Server page round trip" below.
    - From a dictionary with native values, use the `DictionaryReader`.
    - Otherwise, use the `setValue()`, `setTextValue()`, or `setValues()` functions on each `FieldValueHost` being initialized. Pass `{ reset: true }` to identify a fresh value, then call `valuesInitialized()` after all values are supplied.

    `reset: true` publishes the supplied value through the applicable value-changed callbacks even when it equals the current value, while resetting change tracking and, unless validation is requested or an injected error is supplied, validation state. Attach the relevant dispatcher first and do not set `skipValueChangedCallback` when the editor needs the update. For `setTextValue()`, `skipIfUnchanged: true` takes precedence: an unchanged text value is skipped before reset can apply. A native `setValue()` requires the formatting path to update text; formatting opt-outs leave the text unchanged.

    ```ts
    // After installation and dispatcher attachment:
    valueHostsManager.getFieldValueHost('FirstName')!.setValue('Ada', { reset: true });
    valueHostsManager.getFieldValueHost('Notes')!.setTextValue('Ready', { reset: true });
    valueHostsManager.valuesInitialized();
    ```

    When using `ModelReader`, `FormReader`, or `DictionaryReader`, you have the option to let this tool also populate the HTML editors.
    - Ensure the TextValueDispatcher was attached to the ValueHostManager's onTextValueChanged callback. This is the default behavior from the previous steps.
    - Ensure the options parameter on each reader does not have disableFormatter = true and skipValueChangedCallback = true. Both default to false.

    `ModelReader` example:
    ```ts
    const model = getPerson();
    const reader = new ModelReader(valueHostsManager, model);   // without options, expect editors to be updated too
    reader.read();        
    ```
    `EditorReader` example:
    ```ts
    const reader = new EditorReader(valueHostsManager);
    ```
10. Execute a preliminary validation on all fields, without reporting any required field errors.
    `Reader.read()` calls `ValueHostsManager.valuesInitialized()` by default; it calculates calculated fields before preliminary validation. If you do not use a Reader, call:
    ```ts
    valueHostsManager.valuesInitialized();
    ```

    Calculated fields are evaluated in manager configuration order. A calculated consumer listed before its calculated provider can initially retain a stale value; this known limitation will be revisited.
#### The Long Form of setup
```ts
const services = createJivsServices('en-US');
const rules = new PersonFormRules(services);    // WORK: Create this class first!
const valueHostsManager = new ValueHostsManager(rules.configure());

configureJivsDom(services); // WORK: Configure within this function first!

const collector = new SimpleDomElementCollector();  // WORK: If not using Jivs-SimpleDom, create a ElementCollector class first
// WORK: Prepare your HTML for the collector, such as adding Jivs-SimpleDom attributes
const installer = new FormInstaller(valueHostsManager, collector);
installer.install();
valueHostsManager.services.domServices.dispatchers.attach(valueHostsManager);

const model = getPerson();
const reader = new ModelReader(valueHostsManager, model, {});   // any Reader: FormReader, DictionaryReader, EditorReader
reader.read();
```
#### Preliminaries
The following are prequisites if you intend to just add the setup code.
1. Have configureJivsDom() configured - one time
2. Establish a call to configureJivsDom() within createJivsServices() - one time
3. Created a ValueHostsRules subclass for the model or form involved - each use case
4. Selected an approach for using an ElementCollector, and if needed, built the ElementCollector class - one time
5. Setup your HTML with:
    - syntax for a "page scrape" ElementCollector like SimpleDomElementCollector - each page
    - installed placeholder tags for error message display, required indicator, aria errors (if error message display will popup its messages), and validation summary. - each page
6. Determined how you will establish initial values in ValueHostsManager (pick a reader or write code to use FieldValueHost.setValue/Values/TextValue) - each page

End result: The user could feel overwhelmed with the work involved and we have to make this process seem easier. We do this with the SimpleDom convention in `jivs-dom`, the readers, and good default service configuration.

### Form Reinstallation after DOM has changed
The user is expected to modify the DOM as needed on the client side, after running the installation process.
That is impactful and the user is expected to coordinate those changes with jivs-dom.

1. We expect that `ValueHostsManager` itself remains the same. Note that it should have been configured with all possible editors, not those that were offered at the time.
2. Most of the work involves: Rerunning FormInstaller, initializing values - this time on both editor and `ValueHostsManager` side, and using `ValueHostsManager.valuesInitialized()`

The design allows `ValueHostsManager` to establish connections and values associated the replaced editors only. Yet, FormInstaller and the Readers all enumerate through all existing editors and FieldValueHosts.
To ensure this works:
- `FormInstaller`, `EditorInstaller`, and `PresentationInstallers` all know to skip installation when they find the `IJivsElement` properties they need to setup already established. Those immediate become existing editors. The rest are replaced.
- Those three installers mark replaced elements by assigning the Install Counter value to `IJivsElement.jivsInstallCounter`. The Install Counter is stored in `ValueHostsManager` metadata and is incremented each time `FormInstaller` runs.
- Readers and Writers have a filter option. We supply the function `onlyReplacedEditors()` to use on that option during form reinstallation. It knows how to use `IJivsElement.jivsInstallCounter` to include only those that are up-to-date.

This is what the user should execute after updating the DOM.
```ts
FormInstaller.install(valueHostsManager, new YourElementCollector());   // In Jivs-simpleDom, SimpleDomElementCollector

const reader = new SomeReader(valueHostsManager, model, {
    filter: onlyReplacedEditors
});   // any Reader: FormReader, DictionaryReader, EditorReader. Also EditorWriter. See below.
reader.read();
```
A Reader is intended initialize values of FieldValueHosts, and in this case, only those where the editor was replaced.
The EditorWriter is intended to assign values from FieldValueHosts to the editors, because FieldValueHost is still holding the last value.

- Use `EditorReader` to transfer values from the editor. Use it when your fresh DOM editors already have the correct values.
    ```ts
    FormInstaller.install(valueHostsManager, new YourElementCollector());   // In Jivs-simpleDom, SimpleDomElementCollector

    const reader = new EditorReader(valueHostsManager,  { filter: onlyReplacedEditors });
    reader.read();  // automatically reruns preliminary validation to align validation state in the UI
    ```
- Use `EditorWriter` to transfer values to the editor. Use it when you want fresh DOM editors to reflect values retained in their FieldValueHosts.
    ```ts
    FormInstaller.install(valueHostsManager, new YourElementCollector());   // In Jivs-simpleDom, SimpleDomElementCollector

    const writer = new EditorWriter(valueHostsManager,  { filter: onlyReplacedEditors });
    writer.write();
    valueHostsManager.valuesInitialized();
    ```
- Use `ModelReader`, `DictionaryReader`, or `FormReader` if you have values that need to be assigned to both the editor and `FieldValueHost`. They send data first to `FieldValueHost`, and through callbacks, the value is sent to the editor too.
    ```ts
    FormInstaller.install(valueHostsManager, new YourElementCollector());   // In Jivs-simpleDom, SimpleDomElementCollector

    const model = getModel();
    const reader = new ModelReader(valueHostsManager, model,  { filter: onlyReplacedEditors });
    reader.read();  // automatically reruns preliminary validation to align validation state in the UI
    ```

### ElementRegistry

#### Purpose and Ownership

`ElementRegistry` stores the DOM elements collected for one `ValueHostsManager`. It owns normalized records, Element Identifier resolution, a case-insensitive identifier index, delayed editor-jivsElement assignment, purpose-specific queries, insertion-order enumeration, and reference release.

It does not query the DOM, interpret markup, select participating elements, install capabilities, attach dispatchers, or log unmatched identifiers.

One Registry belongs to one manager. It is stored in manager metadata and is disposed when the manager is disposed.

#### Record Categories

```ts
interface IEditorElementRegistryRecord {
    readonly kind: 'field';
    readonly role: 'editor';
    readonly elementIdentifier: string;
    readonly fieldValueHost: IFieldValueHost | null;
    readonly element: IJivsElement;
    readonly jivsElement: IJivsElement | null;
    readonly editorOptions: EditorInstallOptions | null;
}

interface IFieldElementRegistryRecord {
    readonly kind: 'field';
    readonly role: ElementRole | string;
    readonly elementIdentifier: string;
    readonly fieldValueHost: IFieldValueHost | null;
    readonly element: IJivsElement;
    readonly presentationOptions: FieldPresentationInstallOptions | null;
}

interface IFormElementRegistryRecord {
    readonly kind: 'form';
    readonly role: ElementRole | string;
    readonly elementIdentifier: null;
    readonly fieldValueHost: null;
    readonly element: IJivsElement;
    readonly presentationOptions: FormPresentationInstallOptions | null;
}

type ElementRegistryRecord =
    | IEditorElementRegistryRecord
    | IFieldElementRegistryRecord
    | IFormElementRegistryRecord;
```

For an editor, `element` is the original widget supplied by the Collector. `jivsElement` is initially `null` and is assigned after `EditorInstaller` selects the element that owns the installed adapters and field presentation. It may be different from `element`.

Field records represent labels, containers, error displays, required indicators, dedicated `aria-error` elements, and other field roles. A field record does not imply that it has a Field Presentation. An `aria-error` record never has one.

All public properties are read-only. Private mutable implementations permit the Registry to assign the editor's `jivsElement` and release references.

A collected element has one Jivs role and appears in at most one record. Identifier and role are not a unique key: several field elements may use the same combination. Multiple editors for one identifier are unsupported, but not defensively rejected.

#### Storage and Identifier Index

The Registry retains a master insertion-order array:

```ts
private readonly records: ElementRegistryRecord[] = [];
```

It also maintains:

```ts
interface ElementIdentifierRegistryEntry {
    readonly fieldValueHost: IFieldValueHost | null;
    readonly records: (IEditorElementRegistryRecord | IFieldElementRegistryRecord)[];
}

private readonly entriesByElementIdentifier =
    new Map<string, ElementIdentifierRegistryEntry>();
```

Entry record lists reference the same objects as the master array. Form records appear only in the master array. Both structures preserve Collector order.

Keys use `elementIdentifier.toLowerCase()`. The original identifier remains on the record. The first occurrence calls `valueHostsManager.getFieldByElementIdentifier()` and caches the returned field or `null`. Later records reuse that resolution.

`ValueHostsManager.getFieldByElementIdentifier()` must also compare case-insensitively. Fields cannot be distinguished solely by Element Identifier casing.

#### Iterable Contract and Commands

`IElementRegistry` is directly iterable:

```ts
interface IElementRegistry extends Iterable<ElementRegistryRecord> {
    // Registry commands and purpose-specific queries.
}
```

The Collector populates it through:

```ts
addEditor(element: IJivsElement, elementIdentifier: string, options?: EditorInstallOptions): void;

addField(element: IJivsElement, elementIdentifier: string, role: ElementRole | string, options?: FieldPresentationInstallOptions): void;

addForm(element: IJivsElement, role: ElementRole | string, options?: FormPresentationInstallOptions): void;
```

Only an Element Identifier is accepted for editor and field records. The Registry resolves the FieldValueHost and retains unmatched records with `fieldValueHost: null`. It performs no duplicate detection.

#### Delayed Editor JivsElement Assignment

`IElementRegistry` exposes:

```ts
setEditorJivsElement(record: IEditorElementRegistryRecord, jivsElement: IJivsElement): void;
```

`FormInstaller` supplies the exact record after calling `EditorInstaller`.

#### Culture Change Refresh

`IElementRegistry` exposes:

```ts
cultureChanged(): void;
```

The method visits the installed presentation references associated with Registry records in record order. For editor records, it uses `record.jivsElement`, because that is where `EditorInstaller` installs the field presentation; for other field and form records, it uses `record.element`. It invokes each available `jivsFieldPresentation.cultureChanged()` and `jivsFormPresentation.cultureChanged()`, and skips elements whose presentation has not been installed. If two records refer to the same installed Jivs element, refresh that element only once.

The call is synchronous. Presentation exceptions are not swallowed by the Registry. The Registry does not change the manager's culture, subscribe to culture changes, or apply validation state.

This changes `IEditorInstaller.install()` to return the selected jivsElement:

```ts
install(
    valueHost: IFieldValueHost,
    element: IJivsElement,
    options?: EditorInstallOptions
): IJivsElement;
```

The standard implementation returns the jivsElement on every successful path, including an idempotent early return. Custom implementations, mocks, tests, and API documentation must adopt the new return type.

#### Purpose-Specific Queries

```ts
getTextValueAdapterElements(elementIdentifier: string): IJivsElement[];

getValueAdapterElements(elementIdentifier: string): IJivsElement[];

getFieldPresentationElements(elementIdentifier: string): IJivsElement[];

getFormPresentationElements(): IJivsElement[];

getElementsByRole(role: ElementRole | string, elementIdentifier: string | null): IJivsElement[];
```

Results preserve Registry order. Adapter queries return installed editor anchors. The field-presentation query includes editor anchors with Field Presentations. Dispatchers still check the installed property before invoking it.

ARIA uses:

```ts
interface IFieldAriaElementInfo {
    editorJivsElement: IJivsElement | null;
    errorMessageElement: IJivsElement | null;
    errorMessageRole: ElementRole.error | ElementRole.ariaError | null;
}

getFieldAriaElementInfo(elementIdentifier: string): IFieldAriaElementInfo;
```

The query selects the last editor jivsElement and last `aria-error` record. If no `aria-error` record exists, it selects the first `error` record. It returns the selected role for updater selection.

The index also supplies distinct resolved identifier entries, including their associated FieldValueHost and field records, in first-Identifier order:

```ts
getResolvedElementIdentifiers(): ElementIdentifierRegistryEntry[];
```

#### Clear and Dispose

`clear()` nulls retained element, jivsElement, and FieldValueHost references, then clears the master array and identifier index. Installation options are retained on any record references held by callers. It retains the manager and remains reusable.

`dispose()` performs the same release and then releases the manager and other owned references. The Registry is unusable afterward.

### Registry Access Through JivsDomServices

`IJivsDomServices` provides:

```ts
getElementRegistry(valueHostsManager: IValueHostsManager): IElementRegistry;
```

`JivsDomServices` provides:

```ts
protected createElementRegistry(valueHostsManager: IValueHostsManager): IElementRegistry;
```

The public method returns the Registry stored in manager metadata or creates, stores, and returns the default. DOM services remain stateless with respect to forms and do not retain a Collector or FormInstaller.

### ElementCollector

`ElementCollector` discovers elements and supplies records directly to the Registry. It owns markup interpretation but does not resolve fields, install capabilities, attach dispatchers, apply ARIA, clear the Registry, retain form runtime state, or log.

```ts
interface IElementCollector {
    collect(root: HTMLElement, registry: IElementRegistry): void;
}

abstract class ElementCollectorBase implements IElementCollector {
    public abstract collect(root: HTMLElement, registry: IElementRegistry): void;
}
```

Subclasses call `registry.addEditor()`, `addField()`, and `addForm()` directly. The base class does not hide the Registry behind equivalent wrapper methods.

Constructor dependencies may describe discovery policy, but a Collector must not retain the root, manager, Registry, or collected elements after returning. Normal usage creates it with the installation operation and does not retain it.

The `SimpleDomElementCollector` supplied by `jivs-dom` screen-scrapes the complete resolved container and interprets SimpleDom attributes. It may add both a visible `error` element and a dedicated `aria-error` element.

The Collector has no logging dependency. It may throw; `FormInstaller` logs and rethrows. An unmatched identifier is not a Collector failure.

### FormInstaller

#### Contract and Workflow

```ts
class FormInstaller {
    public constructor(
        private readonly valueHostsManager: IValueHostsManager,
        private readonly collector: IElementCollector,
        preserveEnabledStateFor?: Array<string>
    );

    public install(): void;
}
```

The installer obtains DOM services from `valueHostsManager.services.domServices`. It accepts no root override and resolves the container through `domServices.resolveContainerElement(valueHostsManager)`. When a configured identifier does not resolve to an `HTMLElement`, that resolver logs a warning and falls back to `document.body`.

`install()`:

1. Increments the manager's install counter.
2. Obtains or creates the manager's Registry.
3. Clears the Registry.
4. Resolves the container.
5. Invokes the Collector.
6. Enumerates the Registry once for editor and presentation installation.
7. Records each returned editor jivsElement.
8. Disables each `FieldValueHost` without an editor in the Registry, unless its `initialEnabled` is defined or its name is in `preserveEnabledStateFor`.
9. Asks `AriaService` to enumerate the completed Registry and install ARIA.
10. Applies initial dynamic ARIA once per resolved field.

The editor and presentation work uses one insertion-order pass. ARIA installation is a separate operation after anchors and presentations are ready.

Editor records with a non-null element and field are passed to `EditorInstaller` and their returned anchors are recorded.

Presentation-capable field records with a non-null element and field are passed to `FieldPresentationInstaller`. `ElementRole.ariaError` is excluded. A dedicated `aria-error` element participates only in ARIA processing.

Form records with non-null elements are passed to `FormPresentationInstaller`.

When an editor or field record has a null FieldValueHost, `FormInstaller` logs a warning containing the identifier, kind, role, and element, skips that installation, and continues.

#### ARIA Installation

After editor and presentation installation:

```ts
domServices.ariaService?.install(elementRegistry);
```

`AriaService` enumerates the Registry. For each applicable element it executes the selected static updater immediately, then assigns the selected validation-state updater or `null` to `jivsAriaValidationStateUpdater`.

ARIA uses the editor's resolved jivsElement. Field and Form Presentation Installers do not execute static ARIA updaters or assign the validation-state updater property. A dedicated `aria-error` element is installed entirely through this path.

Initial dynamic ARIA follows:

```ts
for (const fieldValueHost of elementRegistry.getResolvedElementIdentifiers()) {
    domServices.ariaService?.applyValidationState(
        fieldValueHost,
        fieldValueHost.currentValidationState
    );
}
```

Later, `FieldValidationDispatcher` applies Field Presentations and calls `AriaService.applyValidationState()`. The service obtains selected elements from the Registry and executes their installed updaters.

#### Failure and Repeated Installation

Collector, installer, or ARIA installation failures are logged and rethrown. Installation stops without rollback, and the Registry is not cleared a second time.

A later `install()` clears and completely recollects the Registry, reprocesses all records through idempotent installers, reinstalls incomplete ARIA behavior, and reapplies initial dynamic ARIA. No separate `refresh()` operation is defined. Installed editors are detected by `jivsEditorAdapterDefinition` and skipped, so a repeat install over unchanged markup adds no dispatchers and changes no counters. The next section builds on this.

### Replacing Part of the DOM

Scenario: the browser replaces part of the DOM tree, such as a fragment returned by an AJAX call. Elements outside the replacement keep their values, attributes, handlers and `IJivsElement` extensions. Elements inside are new and need everything `FormInstaller` does on a first load. The design reuses the first-load code path rather than adding a second one.

#### The Four Steps

1. Create the `ElementCollector`.
2. Run `FormInstaller.install(valueHostsManager, collector)`. It recollects a fresh Registry. Untouched editors are skipped as already installed. New editors are installed in full.
3. Initialize values, in whichever direction the application needs (see below).
4. Run `valueHostsManager.valuesInitialized()`. A Reader does this when it finishes.

Steps 1, 2 and 4 are the same as for the initial form. Only step 3 differs. The initial form usually reads a model. A replaced fragment may read the new editors, read the model, or have the application call `setValue()`.

`valuesInitialized()` recalculates all calculated fields in manager configuration order before preliminary validation. The order limitation for a calculated consumer listed before its provider also applies here.

A field whose elements must be added later needs its `FieldValueHost` in the manager before the install. That means the ValueHost configuration exists even though the page has no markup for it yet.

#### The Install Counter

`FormInstaller.install()` increments an `installCounter` number kept in the manager's metadata. `EditorInstaller` stamps the new value on each editor it installs as `IJivsElement.jivsInstallCounter`. An editor that was not installed this run keeps its old value. So after any install, the editors that were replaced are exactly those whose `jivsInstallCounter` equals the manager's current counter. On the initial load every editor gets the current value, so every editor counts as replaced.

The counter lives on `IJivsElement`, not in the `ElementRegistry`, because the Registry is rebuilt on every install. Only the element itself survives or is replaced with its markup.

Access goes through `JivsDomServices`:

```ts
getInstallCounter(valueHostsManager: IValueHostsManager): number;   // seeds the metadata to 1 when missing
incrementInstallCounter(valueHostsManager: IValueHostsManager): void;
```

Only equality matters. A first install after a call to `getInstallCounter()` reports 2, not 1.

#### Enabled State

`FormInstaller` coordinates enabled state with the editors found on each install:

- When installing a new editor, `EditorInstaller` calls `setEnabled(true)` even if `initialEnabled` is set or the field is listed in `preserveEnabledStateFor`. An already installed editor returns early and does not change the state.
- During `installFromRegistry`, the installer lists all `FieldValueHost`s and removes each one that has an editor. For each remaining field, it calls `setEnabled(false)` only when `initialEnabled` is undefined and the field's name is not in `preserveEnabledStateFor`. Other kinds, such as `ModelValidatorsValueHost`, are not touched.
- A field left with only a label or other non-editor elements counts as having no editor.

`IValueHost.initialEnabled` exposes the configured value as a readonly `boolean | undefined`. Setting `ValueHostConfig.initialEnabled` to either `true` or `false` excludes the field from the installer's missing-editor change. `preserveEnabledStateFor` is a list of ValueHost names for the same installer-specific purpose. Neither restores the configured value: a field that was already disabled stays disabled when the installer skips it.

A disabled field normally refuses `setValue`, is skipped by validation, and drops out of the summary. When a new editor returns and is installed, `EditorInstaller` sets the field's instance state to enabled. The effective state from `isEnabled()` can still be false when an enabler condition does not match.

Reader alignment is separate from installation. By default, a `ValueRulesReaderBase` Reader with `alignEnabled` changes the instance enabled state only when `initialEnabled` is undefined. It disables a field when the source field is missing, its value is skipped by a reader rule, or its value is undefined without a rule; it enables the field when a value is to be assigned. The protected `canChangeEnabled()` hook allows a subclass to customize that decision. Skipping alignment preserves the current state rather than restoring `initialEnabled`.

The installer's `preserveEnabledStateFor` list does not protect a field from later Reader alignment. Configure `initialEnabled` when both the installer and the default Reader alignment should leave its state alone. This matters for calculated and application-managed fields without editors, especially when they are absent from the source model. Alternatively, use the Reader's filter when excluding a field from reading is appropriate.

Enabler conditions are not inputs to the alignment decision. After alignment, the Reader still checks effective `isEnabled()` before assigning a value, so an enabler can block loading and the Reader logs a warning rather than reporting a successful assignment. The normal setter options `overrideDisabled` and `ensureEnabled` can alter that behavior when supplied by a Reader subclass; they are not Reader constructor options. Because `EditorReader` extends `ReaderBase` rather than `ValueRulesReaderBase`, it does not align enabled state.

#### Reading Only Replaced Editors

Readers must work without jivs-dom, so `ReaderBase` knows nothing about `IJivsElement`. It has an optional callback, `ReaderOptions.filter`:

```ts
type ReaderWriterFilterHandler = (valueHost: IFieldValueHost) => boolean;
```

`read()` skips each field when the filter returns false. `readField()` ignores the filter, because the caller named the field.

jivs-dom supplies `onlyReplacedEditors` in `Editors/ReaderAssistance.ts`:

```ts
export function onlyReplacedEditors(valueHost: IFieldValueHost): boolean
{
    const valueHostsManager = valueHost.valueHostsManager;
    const domServices = valueHostsManager.services.domServices;
    const registry = domServices.getElementRegistry(valueHostsManager);
    const elements = Array.from(
        registry.getTextValueAdapterElements(valueHost.getElementIdentifier()));
    if (elements.length === 0)
        return true;    // no editor: let the Reader decide whether to align the field

    const currentCounter = domServices.getInstallCounter(valueHostsManager);
    return elements.some(element => element.jivsInstallCounter === currentCounter);
}
```

Usage:

```ts
FormInstaller.install(valueHostsManager, collector);
new EditorReader(valueHostsManager, { filter: onlyReplacedEditors }).read();
```

The function reads the Registry and counter at call time, so one instance serves any number of installs. Fields with no editor pass the filter so that a Reader with `alignEnabled` still reaches them; the Reader's `initialEnabled` check still applies.

The filter is not wired in automatically. The user passes it.

#### Choosing How to Initialize Values

- **New editors hold the correct value.** Use `EditorReader` with `onlyReplacedEditors`. The untouched editors keep their state, and validating them again would give the same result, but skipping them is cleaner.
- **The ValueHosts hold the correct value and the new editors must show it.** The `EditorWriter` (ValueHost to editor) covers this. It is the counterpart a user picks instead of a Reader.
- **The application sets values after install.** Call `setValue()`, `setTextValue()`, or `setValues()` with `{ reset: true }` on each field being initialized, then call `valueHostsManager.valuesInitialized()`. Choose the fields explicitly so unrelated editable fields are not reset.

Same-value caution: without `reset: true`, an unchanged text value does not notify the text dispatcher. Explicit `reset: true` requests publication even for an unchanged value, except that `setTextValue()` with `skipIfUnchanged: true` skips unchanged text. `EditorWriter` can instead write the current value without resetting the field, while `EditorReader` reads editor to ValueHost.

**Partial replacement and calculated fields:** `valuesInitialized()` recalculates every calculated field with `reset: true`, including those whose editors were not replaced. This is safe: the reset-driven callbacks republish each current result to both existing and replaced editors. No per-replacement suppression is needed.

#### Test Coverage

`tests/Integration_Tests/FieldReplacement.integration.test.ts` covers injected values, replaced elements with and without ARIA, a removed field, a field left with only its label, a planned field added later, an unchanged reinstall, and the Reader filter with and without `onlyReplacedEditors`. Unit tests cover the counter in `JivsDomServices`, `EditorInstaller`, `FieldPresentationInstaller` and `FormInstaller`, `onlyReplacedEditors` in `ReaderAssistance.test.ts`, and `filter` in the engine's `Reader.test.ts`. `FormInstaller.test.ts` covers the missing-editor exceptions and editor installation for a listed field; the engine's `Reader.test.ts` covers enabled-state alignment and its exceptions.

### Server page round trip

The server regenerates the whole page, so the browser builds a **new** `ValueHostsManager` with `config.capturedState` (the string saved from `vhm.captureState()` in a hidden input). The editors hold the values, so they are the source and must not be overwritten. The steps are the ones in Form Installation Coordination, with `ServerPageValuesReader` as the Reader (step 9):

```ts
const vhm = new ValueHostsManager({ ...rules.configure(), capturedState: hiddenInput.value });
FormInstaller.install(vhm, new SimpleDomElementCollector());
new ServerPageValuesReader(vhm).read();
```

What each part contributes:
- **Restoring `capturedState`** gives every FieldValueHost its previous value, text and validation state. It fires no callbacks.
- **`FormInstaller.install()`** draws that restored state into the DOM, because the presentation installers apply `currentValidationState` when they install. Fields without editors are disabled unless excluded by `initialEnabled` or `preserveEnabledStateFor`; newly installed editors have their fields' instance state set to enabled.
- **`ServerPageValuesReader`** extends `EditorReader`.
  - It reads every editor, with no filter, using `setTextValue` and `skipIfUnchanged`, `skipValueChangedCallback`, `validate: false` and `reset: true`.
  - A field with unchanged text and enabled state keeps its captured state. A field whose text changed, or that became enabled, is reset to NotAttempted and then validated by the preliminary validation.
  - A parse error from the parser (`injectedError`) survives the reset, because `reset` and `injectedError` are mutually exclusive.
  - It then calls `broadcastState(true, false)`: the validation state of the form and of each enabled field reaches the application's `onValidationStateChanged` and `onValueHostValidationStateChanged` callbacks. Text values are not broadcast, so no editor is written.
  - `initializingValues: false` skips wrap up that calls `ValueHostsManager.valuesInitialized()`.
- **Why `EditorReader` alone is not enough.** It skips unchanged fields, so the application's validation-state callbacks never hear about them. The DOM looks the same with either reader. The difference is only in the application's own callbacks, for example one that enables a submit button.

A callback may be called more than once for the same state, because install draws it and the broadcast reports it again. Drawing is idempotent.

#### Server page round trip test coverage

`tests/Integration_Tests/RoundTrip.integration.test.ts` covers unchanged values, a removed editor (with and without ARIA), revised values, an added editor for a planned field, unparseable text surviving, revised malformed text keeping its parser error, a field coming back enabled with unchanged text, a captured state that does not match the page, the application callbacks, and a user edit after the restore. Unit tests cover `ServerPageValuesReader.test.ts`, the `EditorReader` disabled-field branch, `broadcastState` in the engine's `ValueHostsManager.test.ts` and `FieldValueHost.test.ts`, and `reset` with `injectedError` in `ValidatorsValueHostBase.test.ts`.

### Consolidated Static Installation

```ts
public static install(
    valueHostsManager: IValueHostsManager,
    collector: IElementCollector,
    useTextValue = true,
    useValue = false
): void;
```

The static operation constructs and runs an instance installer, then calls:

```ts
valueHostsManager.services.domServices.dispatchers.attach(
    valueHostsManager,
    useTextValue,
    useValue
);
```

Installation completes before callback attachment. Attachment completes before `ModelReader.read()` so initial Text Values can reach installed editors. If instance installation throws, dispatchers are not attached.

`DispatcherService.attach()` always attaches field and form validation-state dispatching. Its Boolean parameters opt into Text Value and Native Value dispatching. It owns one `dispatchersAttached` flag in manager metadata; later standard calls are no-ops. The first call determines the optional dispatchers.

Individual attachment methods remain public. Mixing them with standard `attach()` may produce duplicate category attachment and remains the caller's responsibility. The service does not inspect callback chains; existing callbacks run before the DOM dispatcher.


## DomServices and Module Installation

### Conceptual Role

`IJivsDomServices` is the root service contract for `jivs-dom`. It provides the shared DOM services, factories, installers, and element-resolution operations used by dispatchers, form installers, presentations, and ARIA processing.

The service object belongs to one `IJivsServices` instance. It does not belong to a `ValueHostsManager` or form and does not retain managers, fields, DOM elements, element collections, or DOM subtrees.

Applications use the standard `JivsDomServices` collection. SimpleDom applications pair it with `SimpleDomElementCollector`; applications using another markup convention can provide a different collector.

* `jivs-dom` supplies `IJivsDomServices`, `JivsDomServices`, and the `SimpleDomElementCollector`;
* applications may replace child services through the `IJivsDomServices` properties or supply a custom `IElementCollector`;


```mermaid
classDiagram
    class JivsDomServices
    class IElementCollector
    class SimpleDomElementCollector
    class CustomElementCollector
    class FormInstaller

    IElementCollector <|.. SimpleDomElementCollector
    IElementCollector <|.. CustomElementCollector
    FormInstaller --> IElementCollector
```

`JivsDomServices` is the standard concrete service collection supplied with Jivs and used with SimpleDom. Markup discovery belongs to the `IElementCollector` supplied to `FormInstaller`, not to a separate DOM services subclass.

### Relationship with JivsServices

`IJivsDomServices` participates in the existing Jivs service architecture. It includes the contracts implemented by `ServiceBase` and `ServiceWithAccessorBase`.

Conceptually:

```ts
interface IJivsDomServices
    extends IService, IServicesAccessor {
    // DOM child services and element-resolution methods.
}

class JivsDomServices
    extends ServiceWithAccessorBase
    implements IJivsDomServices {
}
```

The inherited property is:

```ts
services: IJivsServices;
```

There is no separate `jivsServices` property.

The DOM service object may be created before its associated `JivsServices`. Assigning it to the `domServices` property of `JivsServices` supplies the inherited `services` reference using the established `IServicesAccessor` behavior.

`JivsDomServices` does not accept an `IJivsServices` constructor parameter. Its constructor establishes no form-specific or element-specific state.

#### Hooking JivsDomServices as a property on JivsServices
Uses the ModuleServicesInstaller and its guidance to expose a new property on IJivsServices interface:
```ts
declare module "@plblum/jivs-engine/build/Interfaces/JivsServices"
{
    export interface IJivsServices
    {
        domServices: IJivsDomServices;
    }
}

class JivsDomServicesInstaller
    extends ModuleServicesInstaller<IJivsDomServices> { }
const jivsDomServicesInstaller = new JivsDomServicesInstaller();
```
The consumer app must execute include the file with JivsDomServicesInstaller through an import
in the create_JivsServices() function like this:
```ts
import { JivsDomServicesInstaller } from '@plblum/jivs-dom/build/Services/JivsDomServicesInstaller';
new JivsDomServicesInstaller();  // install the buildersFactory service property on JivsServices
```

### Service Collection

`IJivsDomServices` exposes the following replaceable child services and factories:

```ts
interface IJivsDomServices
    extends IService, IServicesAccessor {

    dispatchers: IDispatcherService;

    editorAdapterDefinitionFactory:
        IEditorAdapterDefinitionFactory;

    fieldPresentationFactory:
        IPresentationFactory<IFieldPresentation>;

    formPresentationFactory:
        IPresentationFactory<IFormPresentation>;

    editorInstaller:
        IEditorInstaller;

    fieldPresentationInstaller:
        IFieldPresentationInstaller;

    formPresentationInstaller:
        IFormPresentationInstaller;

    ariaService:
        IAriaService | null;

    issuesFoundFormatter:
        IIssuesFoundFormatterService;

    getElementRegistry(
        valueHostsManager: IValueHostsManager
    ): IElementRegistry;

    getPopupService(valueHostManager: IValueHostManager): IPopupService;

    resolveContainerElement(
        valueHostsManager: IValueHostsManager
    ): HTMLElement | null;

    resolveFieldElement(
        valueHost: IFieldValueHost,
        role: ElementRole | string
    ): HTMLElement | null;

    resolveValueHostsManager(element: Element): IValueHostsManager | undefined;
   
}
```

`IJivsDomServices` does not expose or retain:

* a `FormInstaller`;
* an `ElementCollector`;
* separate Text Value or Native Value installers;
* form-specific installation state outside manager metadata.

Applications construct the appropriate Collector and call `FormInstaller` explicitly or through its static convenience operation.

### Lazy Child-Service Construction

The `JivsDomServices` instance is the installed DOM service object. Its child-service properties are created lazily.

Each property getter:

1. returns the currently assigned implementation when one exists;
2. otherwise calls the corresponding protected creation method;
3. retains and returns the created implementation.

Each setter replaces the implementation used by future operations.

The non-nullable properties reject `null` and `undefined`. `ariaService` is intentionally nullable because assigning `null` disables Jivs-managed ARIA behavior.

The `ariaService` backing state distinguishes:

| State            | Meaning                                 |
| ---------------- | --------------------------------------- |
| `undefined`      | The property has not yet been resolved. |
| `null`           | ARIA support is explicitly disabled.    |
| Service instance | The resolved ARIA service.              |

Replacing a child service affects later operations that retrieve that property. It does not alter adapters, presentations, callbacks, or other behavior already installed on DOM elements.

Replacing a factory affects later creations. It does not replace objects already created by the earlier factory.

### Protected Creation Methods

`JivsDomServices` supplies a protected creation method for each lazy child property.

The standard class provides the default implementations. Applications may replace public child-service properties or subclass the service to customize a protected creation method; SimpleDom itself does not require a separate service subclass.

The intended ownership is:

| Property                     | Default ownership                                                                                                    |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `dispatchers`                | `JivsDomServices` creates `DispatcherService` and registers the standard Registry-backed Dispatcher Creators. |
| `editorAdapterFactory`       | `JivsDomServices` creates and populates the standard factory from the editor definitions supplied by `jivs-dom`. |
| `fieldPresentationFactory`   | `JivsDomServices` creates and populates the standard factory from the field presentations supplied by `jivs-dom`. |
| `formPresentationFactory`    | `JivsDomServices` creates and populates the standard factory from the form presentations supplied by `jivs-dom`. |
| `editorInstaller`            | `JivsDomServices` creates the concrete `EditorInstaller`. |
| `fieldPresentationInstaller` | `JivsDomServices` creates the concrete `FieldPresentationInstaller`. |
| `formPresentationInstaller`  | `JivsDomServices` creates the concrete `FormPresentationInstaller`. |
| `ariaService`                | `JivsDomServices` returns `null` by default; applications may opt into an ARIA service. |
| `issuesFoundFormatter`       | `JivsDomServices` creates `IssuesFoundFormatterService`. |
| Element Registry             | `getElementRegistry()` creates the default `ElementRegistry` and stores it in manager metadata. |

The protected methods remain override points even when the base class supplies a standard implementation. Applications may alternatively replace the resulting public property.

### Dispatcher Service Construction

`DispatcherService` is markup-independent. It owns Dispatcher Creator registration, callback composition, missing-creator handling, and creation of one dispatcher for each callback attachment.

`JivsDomServices` therefore creates the standard `DispatcherService` and registers creators for:

* Text Value dispatch;
* Native Value dispatch;
* field validation dispatch;
* form validation dispatch.

Conceptually, the base construction performs:

```ts
protected createDispatcherService():
    IDispatcherService {

    const result =
        new DispatcherService(this);

    result.registerTextValueChangedDispatcher(
        this.createTextValueDispatcher
    );

    result.registerValueChangedDispatcher(
        this.createValueDispatcher
    );

    result.registerValueHostValidationStateChangedDispatcher(
        this.createFieldValidationDispatcher
    );

    result.registerValidationStateChangedDispatcher(
        this.createFormValidationDispatcher
    );

    return result;
}
```

The exact protected creator signatures must preserve the established `DispatcherCreator<TDispatcher>` contract:

```ts
type DispatcherCreator<TDispatcher> = (
    domServices: IJivsDomServices,
    options?: unknown
) => TDispatcher;
```

The standard dispatchers query `IElementRegistry` and do not depend on a markup convention. An application may replace individual creator registrations when it needs different dispatch behavior.

A separate `SimpleDispatcherService` subclass is not required.

### Factory Ownership

The three public factories are owned by the DOM service collection because applications need access to their registration APIs.

#### Editor Adapter Factory

`editorAdapterFactory` contains the registered `IEditorAdapterDefinition` objects.

The standard creation method constructs `EditorAdapterFactory` and registers the built-in definitions supplied by `jivs-dom`, including:

* ordinary input definitions;
* `CheckboxAdapterDefinition`;
* `RadioGroupAdapterDefinition`;
* `TextAreaAdapterDefinition`;
* `SelectAdapterDefinition`;
* `FileInputAdapterDefinition`.

The registrations are markup-independent. They recognize native editor behavior rather than SimpleDom attributes.

Applications may register additional definitions or replace built-in adapter keys through the public factory. A service subclass may override the protected factory-creation method when it needs a different initial registry.

#### Field Presentation Factory

`fieldPresentationFactory` contains field-presentation creators and role defaults.

The standard creation method constructs the concrete field presentation factory and registers the presentations supplied by `jivs-dom`. It also establishes the standard role defaults defined by the field-presentation architecture.

Applications may add or replace registrations after retrieving the factory.

#### Form Presentation Factory

`formPresentationFactory` contains form-presentation creators and role defaults.

The standard creation method constructs the concrete form presentation factory and registers the form presentations supplied by `jivs-dom`. It establishes the standard Validation Summary default and leaves the submit role without a default, as defined by the form-presentation architecture.

Applications may add or replace registrations after retrieving the factory.

### Installer Ownership and Construction

The three specialized element installers have complete, markup-independent implementations in `jivs-dom`. `JivsDomServices` therefore creates their concrete implementations.

#### Field Presentation Installer

The default property value is a concrete `FieldPresentationInstaller`.

It uses the current DOM service collection to obtain:

* `fieldPresentationFactory`;
* `ariaService`;
* `services.loggingService`.

It does not retain a field, element, presentation, or validation state between calls.

#### Form Presentation Installer

The default property value is a concrete `FormPresentationInstaller`.

It uses the current DOM service collection to obtain:

* `formPresentationFactory`;
* `ariaService`;
* `services.loggingService`.

It does not retain a manager, element, presentation, or validation state between calls.

#### Editor Installer

The default property value is a concrete `EditorInstaller`.

`JivsDomServices` owns its construction because all editor-installation coordination is defined by `jivs-dom`. The `IElementCollector` discovers the editor and supplies its installation options; it does not replace the coordination algorithm.

`EditorInstaller` uses the current DOM service collection to obtain:

* `editorAdapterFactory`;
* `fieldPresentationInstaller`;
* `services.loggingService`.

Retaining `IJivsDomServices` rather than captured child-service instances allows later replacement of the factory or field presentation installer to affect subsequent editor installations.

Conceptually:

```ts
protected createEditorInstaller():
    IEditorInstaller {

    return new EditorInstaller(this);
}
```

`EditorInstaller` does not perform element discovery and does not interpret SimpleDom attributes.

### ARIA Service Construction

The AriaService is optional. It can be null to disable it. 
It starts out null and requires the user to assign new AriaService to domService.ariaService during initialization to enable it.

### Issues Found Formatter Construction

`JivsDomServices` creates `IssuesFoundFormatterService` as the default `issuesFoundFormatter`.

The formatter is markup-independent and requires no SimpleDom behavior. Presentations, ARIA updaters, and applications obtain it through the DOM service collection.

A replacement affects later formatting operations. Existing generated HTML and text are not revised.

### Element Resolution

Element resolution belongs directly to `IJivsDomServices`:

```ts
interface IJivsDomServices {
    resolveContainerElement(
        valueHostsManager: IValueHostsManager
    ): HTMLElement;

    resolveValueHostsManager(
        element: Element
    ): IValueHostsManager | undefined;

    resolveFieldElement(
        valueHost: IFieldValueHost,
        role: ElementRole | string
    ): HTMLElement[];
}
```

These methods are implemented by `JivsDomServices`. Applications with different markup conventions customize element discovery through their `IElementCollector`.

#### Container Resolution

`resolveContainerElement()` obtains the Container Identifier from the supplied manager.

When no Container Identifier is configured, it tries for a Form element.
So long as only one is matched, that element is returned. Otherwise, it throws.

#### Container Association

`resolveContainerElement()` associates a `ValueHostsManager` with the `HTMLElement` in addition to returning it. The manager must have a `containerIdentifier` that resolves to its container before it can be attached.

After attachment, `resolveValueHostsManager()` starts at the supplied element and walks through its `parentElement` chain until it finds an associated manager. This allows code handling a field or other descendant element to recover the manager that owns its DOM region. If nested containers are associated with different managers, the nearest association wins. If no association is found, the method returns `undefined`.

Attaching another manager to a container that is already associated does not replace the existing association. This preserves the first manager's ownership of that DOM region.

#### Field Element Resolution

`resolveFieldElement()` obtains the field’s Element Identifier and retrieves all matching elements from the Registry associated with the field’s `ValueHostsManager`:

```ts
const elementIdentifier = valueHost.getElementIdentifier();
const registry = this.getElementRegistry(valueHost.valueHostsManager);
return registry.getElementsByRole(role, elementIdentifier);
```

No matching elements produces an empty array. A custom markup convention populates the Registry through its `IElementCollector`; it does not require a service subclass.

### SimpleDom Integration


SimpleDom's markup-specific discovery belongs to `SimpleDomElementCollector`, which interprets SimpleDom attributes and populates the supplied Registry. It is passed to `FormInstaller`; it is not owned by or retained in `JivsDomServices`.

`JivsDomServices` does not create or retain an `IElementCollector` or `FormInstaller`.

### Installation into JivsServices

The DOM module augments `IJivsServices` with:

```ts
interface IJivsServices {
    domServices: IJivsDomServices;
}
```

The service is installed using the existing Jivs module-service mechanism. Assignment of the service to `JivsServices` also assigns its inherited `services` accessor.

`@plblum/jivs-dom` supplies and installs `JivsDomServices` as the standard concrete `domServices` implementation. SimpleDom applications use this same service collection.

The installed DOM service object is available through:

```ts
const domServices =
    jivsServices.domServices;
```

Its child services remain lazy and are created when their properties are first requested.

### Package Initialization Responsibilities

`@plblum/jivs-dom` is responsible for:

* declaring the `IJivsServices.domServices` module augmentation;
* exporting `IJivsDomServices`;
* exporting `JivsDomServices`;
* exporting the reusable module-service installation support;
* exporting the standard child-service, factory, installer, dispatcher, adapter, presentation, formatter, and ARIA types;
* supplying all markup-independent default construction.

`@plblum/jivs-dom` also supplies the standard SimpleDom convention:

* exporting the `SimpleDomElementCollector`;
* interpreting SimpleDom attributes during complete form collection.

An application using `jivs-dom` without the SimpleDom convention is responsible for:

* supplying an Element Collector for each form;
* calling `FormInstaller`.

### Disposal

`JivsDomServices` participates in the existing `ServiceBase.dispose()` lifecycle.

Its disposal implementation releases references to child services and factories that were created or assigned. It does not search the DOM, remove event handlers from installed elements, or dispose form-specific state.

Form-specific Registry state is stored in `ValueHostsManager` metadata. Manager disposal calls `dispose()` on the Registry, which releases its retained elements, anchors, FieldValueHosts, options, and manager reference.

Installed DOM elements retain their installed behavior until they are removed or become unreachable.

The exact child-disposal policy should follow the established Jivs service conventions: the service collection must not unexpectedly dispose a replacement object that may be owned elsewhere.

### Required Consistency Changes

The following settled sections require narrow terminology changes after this section is approved:

* references to `DomServices` as the concrete root type become `IJivsDomServices` or `JivsDomServices`, according to context;
* `domServices.jivsServices.loggingService` becomes `domServices.services.loggingService`;
* references to default `DomServices` construction use the standard concrete `JivsDomServices` model;
* the provisional service-retrieval line in Section 11 becomes `jivsServices.domServices`.

No installer, dispatcher, presentation, ARIA, or form-installation behavior changes as a result.

## Package Boundaries and Implementation Guide

### Package Responsibilities

The workspace boundaries are:

| Workspace                    | Published | Responsibility                                                                                                                                                                                      |
| ---------------------------- | --------: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/jivs-dom`          |       Yes | Reusable DOM APIs and CSS, plus SimpleDom's attribute conventions, Element Collector, concrete services, and SimpleDom-specific CSS.                                                                |
| `packages/jivs-dom-tippy`    |       Yes | Optional Tippy.js implementation of `IPopupMechanism` for applications that choose Tippy.js.                                                                                                       |
| `packages/jivs-ui-demos`     |        No | Runnable demonstrations, manual browser verification, learning examples, and package integration coverage.                                                                                         |

SimpleDom is part of `jivs-dom`, not a separate package. Its small footprint and high profile as Jivs's ready-to-use DOM convention make it appropriate to ship alongside the reusable DOM APIs. `jivs-dom-tippy` remains separate and optional: this keeps the third-party Tippy.js dependency and its library-specific options and styling out of `jivs-dom`, while allowing applications to select another `IPopupMechanism` or none at all.

The dependency direction is:

```mermaid
flowchart TB
    WEBSITE["jivs-ui-demos"]
    TIPPY["jivs-dom-tippy"]
    DOM["jivs-dom"]
    ENGINE["jivs-engine"]
    TIPPYJS["tippy.js"]

    WEBSITE --> DOM
    WEBSITE --> TIPPY
    TIPPY --> DOM
    TIPPY --> ENGINE
    TIPPY --> TIPPYJS
    DOM --> ENGINE
```

The website consumes the package build outputs. The current implementation deep-imports package `build/` paths rather than importing sibling-package source files. This makes the website an integration check for generated JavaScript, declaration files, and published CSS assets.

### Website Strategy

The implementation should use one website for `jivs-dom`, its built-in SimpleDom convention, and optional popup integrations.

The website should contain:

* a home page linking to the demonstrations;
* SimpleDom demonstrations representing the normal developer experience;
* selected low-level `jivs-dom` demonstrations showing customization without SimpleDom;
* pages focused on editors, field presentation, form presentation, ARIA, DOM replacement, and multiple managers.

A second website should be introduced only when a future framework integration requires its own build system or runtime. Angular, React, and Vue examples should not determine the architecture of the initial DOM website.

### Implemented Demo Package and Playground

The demo site is implemented in the private Vite package `packages/jivs-ui-demos`. It is a multi-page site for exploring Jivs UI packages, not the product documentation. The current playground is at `dom/playground/`; its setup uses the real Jivs engine, SimpleDom element collection, `FormInstaller`, and the Tippy popup integration.

The playground offers 14 error-message presentation examples (6 inline, 5 popup, Target, and two Composite examples), five first-field editor types (text, select, textarea, checkbox, and radio buttons), a multiple-message toggle, and side-by-side or stacked layout. An optional second text field has its own label and validation rules; it is enabled by default for Target and Composite. Both fields share the selected presentation, allowing visitors to tab between invalid editors and see the shared target change. The target is application-managed through the presentation's show and clear events; the Composite examples combine it with inline or popup messages.

Controls reset all editors, enter sample valid or invalid values in the first field, run normal or preliminary validation, and let visitors type into either editor. The label, required indicator, and field container are independently optional destinations for both fields, all enabled by default. Toggling a destination preserves editor values but rebuilds the form and runs preliminary validation. A role that is not selected has no `data-jivs-role`, so Jivs ignores the element; a selected one gets SimpleDom markup and the demo's own presentation. Each example displays presentation instantiation samples preceded by role and presentation-name comments, and the Jivs CSS classes currently in use. The SimpleDom HTML panel shows the first field only, with a choice between the initial markup before Jivs setup and the current live DOM markup. The latter does not necessarily include current editor values, which may be DOM properties rather than attributes. Target examples also show the shared target markup and event handlers. The playground is a demonstration of the current examples, not a complete selector for every Jivs presentation option.

The code panels use Prism to highlight HTML and TypeScript; the SimpleDom HTML is formatted with js-beautify before highlighting. Shared target markup and its event handlers appear as separate HTML and TypeScript examples.

For popup and Popup + Target Composite examples, the Popup anchor control selects the error display, editor, label, or field container. The selected `anchorSelector` uses `{FieldName}` to resolve each field's own element; the editor anchor uses the radio group for radio buttons. Label and container anchors work even when their Jivs roles are detached. Changing the anchor preserves editor values, rebuilds the form, and runs preliminary validation. The registration sample shows the selected selector.

The site's `README.md` documents the package layout and VS Code debugging setup. To prepare the workspace, run `npm install` and `npm run compile` from the repository root; compile again after changing a dependent package because the site imports package `build/` output. The site itself can then be started as follows.

For a developer using VS Code, open the repository root and select **Run and Debug** → **jivs-ui-demos: Playground (Edge)** or **jivs-ui-demos: Playground (Chrome)**. The launch configuration starts the Vite task on port 5173 and opens `http://localhost:5173/dom/playground/`. Alternatively, in a PowerShell terminal:

```powershell
Set-Location packages/jivs-ui-demos
npx vite --port 5199 --strictPort
```

Then open `http://localhost:5199/dom/playground/` in a browser. Use `--strictPort` so Vite exits instead of silently choosing another port when the requested one is occupied.

For an assistant using the integrated browser, first reuse a playground tab shared by the user, if one is available. Otherwise start Vite from `packages/jivs-ui-demos` in a persistent terminal, for example:

```powershell
npx vite --host 0.0.0.0 --port 5199 --strictPort
```

Open the resulting URL in the browser tool and use the shared page for inspection and interaction. The integrated browser may run in a different environment from the Vite process: if it reports a connection error, verify the server from its own terminal (for example, request `http://localhost:5199/dom/playground/` and confirm HTTP 200) before restarting it. A successful local request confirms Vite is serving; it does not guarantee that an isolated browser can reach that loopback address. In that case, try the IPv6 loopback address `http://[::1]:5199/dom/playground/` (this is what worked when `localhost` and `127.0.0.1` were refused), or use a browser tab shared by the user rather than repeatedly changing the server port.

### Vite Website

The current implementation is `packages/jivs-ui-demos`, a private Vite application using plain HTML, CSS, and TypeScript. The following package and organization details describe the original website blueprint; consult the package's `README.md`, `planning.md`, and configuration for its current concrete commands and layout.

Vite is appropriate because it provides:

* a Node-based development server;
* direct TypeScript module loading during development;
* linked-package support in a monorepo;
* multiple HTML entry points;
* a static production build;
* no required UI framework.

The website package should be marked:

```json
{
    "private": true
}
```

It must not participate in NPM publishing.

Its scripts should provide the equivalent of:

```json
{
    "scripts": {
        "dev": "vite",
        "build": "tsc --noEmit && vite build",
        "preview": "vite preview"
    }
}
```

The exact TypeScript command should follow the repository’s existing project-reference or package-build convention.

The website's core internal package dependencies should use the same version and workspace-linking convention already used elsewhere in the repository:

```json
{
    "dependencies": {
        "@plblum/jivs-engine": "...",
        "@plblum/jivs-dom": "..."
    },
    "devDependencies": {
        "typescript": "...",
        "vite": "..."
    }
}
```

Add `@plblum/jivs-dom-tippy` and `tippy.js` only if a website demonstration exercises that optional integration.

Version values should not introduce a new workspace dependency convention solely for the website.

### Website Organization

A multi-page structure keeps each demonstration independent and makes its HTML easy to inspect:

| Location                                | Purpose                                                   |
| --------------------------------------- | --------------------------------------------------------- |
| `index.html`                            | Demonstration index and package introduction.             |
| `examples/basic/index.html`             | Basic SimpleDom form.                                     |
| `examples/presentations/index.html`     | Field and form presentations.                             |
| `examples/aria/index.html`              | ARIA attributes and dedicated error-message elements.     |
| `examples/replacement/index.html`       | Partial DOM replacement and reinstallation.               |
| `examples/multiple-managers/index.html` | Container Identifier isolation.                           |
| `examples/custom-dom/index.html`        | Direct `jivs-dom` use without SimpleDom.                  |
| `src/shared/`                           | Website-only layout, logging, and demonstration helpers.  |
| `src/examples/`                         | TypeScript entry modules for individual demonstrations.   |
| `public/`                               | Static website assets that are not produced by a package. |

Each demonstration page should load one small TypeScript entry module. Shared website code must remain presentation or demonstration infrastructure rather than becoming an undocumented library implementation.

The Vite production configuration must list every demonstration HTML file as a build input. The resulting `dist` directory is a deployable static website.

### Consuming Workspace Packages

The website should import only public package entry points:

```ts
import {
    ValueHostsManager
} from "@plblum/jivs-engine";

import {
    ElementRole,
    FormInstaller
} from "@plblum/jivs-dom";

import {
    SimpleDomElementCollector
} from "@plblum/jivs-dom";
```

CSS should also use explicit public exports when possible:

```ts
import "@plblum/jivs-dom/styles.css";
```

A demonstration of the optional Tippy integration may import `TippyPopupMechanism` from `@plblum/jivs-dom-tippy` and the application's Tippy CSS from `tippy.js`.

The corresponding package `exports` maps must expose those CSS files.

Avoid Vite aliases that point directly into sibling `src` directories. Such aliases can make development convenient while bypassing the package entry points that elements actually receive.

When the repository’s normal package build produces JavaScript before consumption, the website build must run after its dependent libraries. During active development, the repository may use its existing watch orchestration to rebuild those packages while Vite serves the website.

### Website Runtime

The initial website requires no application server.

Node.js runs:

* the Vite development server;
* the Vite production build;
* the local production preview server.

The generated site is static and can later be hosted by GitHub Pages or another static host.

A custom Node server should be added only when a demonstration genuinely requires server behavior, such as server-side validation or round-trip examples. That server should remain demonstration infrastructure and should not become a runtime dependency of `jivs-dom` or `jivs-dom-tippy`.

### TypeScript DOM Configuration

The TypeScript configurations for `jivs-dom` and the website must include browser declarations.

Their effective compiler options must include the appropriate ECMAScript library together with:

```json
{
    "lib": [
        "ES2022",
        "DOM",
        "DOM.Iterable"
    ]
}
```

The exact ECMAScript version should follow the repository’s current target rather than adopting `ES2022` merely from this example.

Node-only packages should not acquire DOM declarations through the root configuration unless they already intentionally include them. DOM libraries can extend the shared configuration and add the browser libraries locally.

### Jest DOM Environment

`jivs-dom` should continue using Jest and the repository's existing TypeScript transformation. The website is verified through its build and browser demonstrations rather than a second library-package test suite.

Each DOM package adds a development dependency on:

```text
jest-environment-jsdom
```

Its major version should match the installed Jest major version.

The effective Jest configuration for those packages sets:

```ts
testEnvironment: "jsdom"
```

The configuration may also establish a stable document URL:

```ts
testEnvironmentOptions: {
    url: "http://localhost/"
}
```

The existing Node test environment should remain in effect for `jivs-engine` and other packages that do not require browser globals.

Do not change the entire monorepo to JSDOM merely because `jivs-dom` requires it.

### Jest Configuration Reuse

If the repository has a shared Jest configuration, the DOM packages should extend it and override only their environment-specific settings.

Conceptually:

```ts
export default {
    ...sharedJestConfig,
    testEnvironment: "jsdom",
    testEnvironmentOptions: {
        url: "http://localhost/"
    },
    setupFilesAfterEnv: [
        "<rootDir>/test/setupTests.ts"
    ]
};
```

The exact module syntax and transform settings must match the existing Jest and `ts-jest` configuration.

The DOM packages should not establish a second, competing TypeScript-to-Jest pipeline.

### DOM Test Setup

JSDOM supplies `document`, `HTMLElement`, native element classes, selectors, attributes, and DOM events.

Tests should construct actual simulated elements:

```ts
const input = document.createElement("input");
input.type = "text";
input.value = "New value";

document.body.append(input);

input.dispatchEvent(
    new Event("change", {
        bubbles: true
    })
);
```

Do not replace standard DOM elements, selector behavior, or event bubbling with handwritten mocks.

A shared package-local setup file may reset document state after each test:

```ts
afterEach(() => {
    document.head.replaceChildren();
    document.body.replaceChildren();
});
```

Tests must also reset or recreate mutable service registrations that are not owned by the removed elements.

Each test should normally create its own:

* `JivsServices`;
* DOM services;
* `ValueHostsManager`;
* elements;
* adapter and presentation registrations that differ from defaults.

This prevents registration replacement or installed element state from leaking between tests.

### What JSDOM Tests Should Verify

JSDOM unit tests should verify observable logic, including:

* `resolveContainerElement()` and `resolveFieldElement()`;
* root-self matching before descendant matching;
* valid selectors with no matches;
* invalid-selector propagation;
* Element Registry population, indexing, queries, clearing, and disposal;
* case-insensitive Element Identifier matching;
* delayed editor-jivsElement assignment;
* installed `IJivsElement` properties;
* adapter-definition selection and priority;
* adapter read and write behavior;
* actual DOM event submission to an `IFieldValueHost`;
* bubbling behavior for composite editors;
* presentation-created content and CSS classes;
* ARIA attributes and dedicated error-message text;
* dispatcher Registry queries on every invocation;
* behavior after Registry recollection for removed or replacement elements;
* complete form installation;
* installation idempotency;
* Collector statelessness;
* ARIA error-host precedence;
* standard dispatcher attachment idempotence;
* generated error-message HTML.

Queries should be made through normal DOM APIs such as:

```ts
element.matches(selector);
element.querySelector(selector);
root.querySelectorAll(selector);
```

Events should use the same event names, bubbling settings, and target relationships expected in the browser.

### JSDOM Limitations

JSDOM is not a rendering engine.

Unit tests should not use it to prove:

* visual layout;
* computed element dimensions;
* popup positioning;
* actual screen-reader announcements;
* browser focus behavior in every browser;
* complete native constraint-validation behavior;
* CSS appearance;
* browser-specific file-input security behavior.

CSS-related unit tests may verify that code assigns or removes the expected classes and attributes. They should not claim that the resulting page is visually correct.

The demonstration website supplies manual browser verification during the initial implementation.

A later browser integration suite may use Playwright when behavior depends on layout, focus, native browser controls, or complete page interaction. Playwright is not required to begin implementation of the DOM packages.

### Test Organization

Each DOM package should keep tests near its established package test location and group them by public responsibility.

Recommended `jivs-dom` test areas include:

* installed element state;
* adapter factory;
* individual native adapter definitions;
* editor installer;
* field presentation factory and installer;
* form presentation factory and installer;
* Issues Found formatter;
* ARIA updater classes;
* dispatcher service and callback composition;
* dispatcher base failure behavior;
* Element Registry;
* Element Collector base;
* Form Installer;
* `JivsDomServices`.

SimpleDom-specific tests belong in the `jivs-dom` suite and should cover:

* attribute parsing;
* role discovery;
* `SimpleDomElementCollector` population;
* standard `JivsDomServices` behavior when used with `SimpleDomElementCollector`;
* repeated complete installation;
* installation after DOM replacement.

Keep generic DOM behavior tests separate from SimpleDom-specific tests. Tests of generic behavior should not use SimpleDom attributes unless verifying that the generic behavior ignores them.

### Public Exports

`@plblum/jivs-dom` should export its public contracts, abstract bases, concrete reusable implementations, option and Registry-record interfaces, `ElementRegistry`, `ElementCollectorBase`, `FormInstaller`, standard editor definitions, presentations, ARIA updaters, formatter, and CSS entry point.

`@plblum/jivs-dom` should also export the SimpleDom convention:

* SimpleDom attribute-name constants;
* `SimpleDomElementCollector`;
* public SimpleDom option types;
* its CSS entry point.

Internal selector-building helpers and package-registration implementation details do not need public exports unless applications require them to implement documented customization.

The website exports nothing.

### CSS and Published Assets

`@plblum/jivs-dom` publishes its framework-independent CSS, including:

* standard presentation classes;
* validation-state classes;
* Required Indicator classes;
* Field Error Display classes;
* `jivs-visually-hidden`.

`@plblum/jivs-dom` also publishes CSS that depends on SimpleDom attributes or markup convention.

The `jivs-dom` package must:

* copy its CSS into the package output;
* include the CSS in the NPM `files` list;
* expose stable CSS subpaths through `package.json`;
* verify the packed package rather than relying only on repository-local imports.

The website may add demonstration layout and navigation CSS, but it must not silently provide CSS required by the published libraries.

### Root Commands

The root package should provide convenient commands using the repository’s existing workspace or Lerna convention.

The intended capabilities are:

| Command capability | Result                                                             |
| ------------------ | ------------------------------------------------------------------ |
| Build DOM packages | Builds `jivs-dom` and, when needed, `jivs-dom-tippy`.               |
| Test DOM packages  | Runs the `jivs-dom` JSDOM suite and optional integration tests.     |
| Start DOM website  | Builds or watches dependencies and starts Vite.                     |
| Build DOM website  | Builds dependencies and then produces the static website.           |
| Test all           | Includes the DOM suite and tests for any optional integration.      |
| Build all          | Includes the DOM package, optional integrations, and the website.   |

Exact command text should be based on the current root scripts and task orchestration rather than introducing a second monorepo command style.

### Publishing Order

When engine changes are required, the publishing order is:

1. `@plblum/jivs-engine`
2. `@plblum/jivs-dom`
3. `@plblum/jivs-dom-tippy` when publishing that optional integration

The website is not published to NPM. Its static build is deployed separately.

`jivs-dom` declares its engine dependency according to the repository’s existing dependency policy. The Tippy integration declares `jivs-dom` as a peer dependency and Tippy.js as its popup-library peer dependency.

### Starter-Code and Documentation Migration

Reusable DOM behavior moves from starter code into the published packages.

The migration must identify:

* starter code replaced by `jivs-dom`;
* starter code replaced by the SimpleDom convention now included in `jivs-dom`;
* submission-related code that remains outside the DOM package;
* Learning Jivs examples that should import `jivs-dom`;
* CSS references that must use the published assets;
* obsolete SimpleDom initialization functions.

The demonstration website becomes the executable source for current examples. Documentation may quote or link to those examples, but duplicate implementations should not remain authoritative in both starter code and the website.

### Implementation Checklist

1. Apply the required `jivs-engine` API changes.
2. Create `packages/jivs-dom`.
3. Add DOM TypeScript libraries and package-scoped JSDOM Jest configuration.
4. Implement and test the installed-element contracts.
5. Implement and test dispatchers, adapters, factories, and callback attachment.
6. Implement and test presentations, formatting, and ARIA updaters.
7. Implement and test Element Registry queries.
8. Implement and test Element Collector and Form Installer coordination.
9. Implement and test SimpleDom services and its screen-scraping Element Collector within `packages/jivs-dom`.
10. Publish and test CSS package assets.
11. Create the optional `packages/jivs-dom-tippy` popup integration.
12. Create the private `packages/jivs-dom-website` Vite workspace.
13. Add the demonstration index and focused example pages.
14. Build the website exclusively through public package exports.
15. Migrate applicable starter code and Learning Jivs examples.
16. Run package tests, package builds, packing verification, and the website production build.
17. Publish in dependency order.
18. Deploy the static demonstration website separately.
