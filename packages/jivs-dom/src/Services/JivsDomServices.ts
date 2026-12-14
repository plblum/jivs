/**
 * Provides access to various DOM-related services within the Jivs framework.
 * 
 * @module jivs-dom/Services/ConcreteClasses/JivsDomServices
 */

import { IFieldValueHost } from "@plblum/jivs-engine/build/Interfaces/FieldValueHost";
import { LoggingLevel } from '@plblum/jivs-engine/build/Interfaces/LoggingService';
import { IValueHostsManager } from "@plblum/jivs-engine/build/Interfaces/ValueHostsManager";
import { ServiceWithAccessorBase } from '@plblum/jivs-engine/build/Services/ServiceWithAccessorBase';
import { assertNotNull } from '@plblum/jivs-engine/build/Utilities/ErrorHandling';
import { DispatcherService } from '../Dispatchers/DispatcherService';
import { EditorAdapterDefinitionFactory } from '../EditorAdapterDefinitions/EditorAdapterDefinitionFactory';
import { EditorInstaller } from '../Editors/EditorInstaller';
import { FieldPresentationFactory } from '../FieldPresentations/FieldPresentationFactory';
import { FieldPresentationInstaller } from '../FieldPresentations/FieldPresentationInstaller';
import { FormPresentationFactory } from '../FormPresentations/FormPresentationFactory';
import { FormPresentationInstaller } from '../FormPresentations/FormPresentationInstaller';
import { IAriaService } from '../Interfaces/AriaService';
import { IDispatcherService } from '../Interfaces/Dispatchers';
import { IEditorAdapterDefinitionFactory } from '../Interfaces/EditorAdapterDefinitions';
import { IEditorInstaller } from '../Interfaces/EditorInstaller';
import { IFieldPresentation, IFieldPresentationInstaller } from '../Interfaces/FieldPresentations';
import { IFormPresentation, IFormPresentationInstaller } from '../Interfaces/FormPresentations';
import { IIssuesFoundFormatterService } from '../Interfaces/IssuesFoundFormatterService';
import { IJivsDomServices, initJivsDomGlobalOptions, JivsDomGlobalOptions } from '../Interfaces/JivsDomServices';
import { IPresentationFactory } from '../Interfaces/Presentations_common';
import { ElementRole } from '../Interfaces/Types';
import { DomLoggingFacade } from '../Utilities/DomLoggingFacade';
import { IssuesFoundFormatterService } from './IssuesFoundFormatterService';
import { IElementRegistry } from '../Interfaces/ElementRegistry';
import { ElementRegistry } from '../FormInstaller/ElementRegistry';
import { IPopupMechanism, IPopupService } from '../Interfaces/PopupErrorMessageDisplays';
import { PopupService } from './PopupService';
/**
 * @inheritdoc jivs-dom/Types/JivsDomServices
 */
export class JivsDomServices extends ServiceWithAccessorBase
    implements IJivsDomServices
{ 

    /**
     * Gets the global options for the Jivs DOM services.
     * These options provide default configurations for various presentations and components.
     * Instance-specific values can override these global options.
     * If a child property is defined, it supplies a default.
     */
    public get options(): JivsDomGlobalOptions
    {
        if (!this._options)
        {
            this._options = initJivsDomGlobalOptions();
        }
        return this._options;
    }
    private _options: JivsDomGlobalOptions | undefined = undefined;

    /**
     * Gets the installer responsible for setting up one Editor widget.
     * You can use it directly:
     * ```ts
     * services.editorInstaller.install(valueHost, element);
     * ```
     * You can use the FormInstaller run this for you against all editor widgets within a form.
     */
    public get editorInstaller(): IEditorInstaller
    {
        if (!this._editorInstaller) {
            this._editorInstaller = this.createDefaultEditorInstaller();
        }
        return this._editorInstaller;
    }
    public set editorInstaller(value: IEditorInstaller)
    {
        this._editorInstaller = value;
    }
    protected createDefaultEditorInstaller(): IEditorInstaller
    {
        return new EditorInstaller(this);
    }
    private _editorInstaller: IEditorInstaller | undefined = undefined;

    /**
     * Gets the installer responsible for setting up field presentations on one element.
     * 
     * You can use it directly:
     * ```ts
     * services.fieldPresentationInstaller.install(valueHost, element, ElementRole.rolename);
     * ```
     * Consumed by the FormInstaller to create field presentations.
     */
    public get fieldPresentationInstaller(): IFieldPresentationInstaller
    {
        if (!this._fieldPresentationInstaller) {
            this._fieldPresentationInstaller = this.createDefaultFieldPresentationInstaller();
        }
        return this._fieldPresentationInstaller;
    }
    public set fieldPresentationInstaller(value: IFieldPresentationInstaller)
    {
        this._fieldPresentationInstaller = value;
    }
    protected createDefaultFieldPresentationInstaller(): IFieldPresentationInstaller
    {
        return new FieldPresentationInstaller(this);
    }
    private _fieldPresentationInstaller: IFieldPresentationInstaller | undefined = undefined;

    /**
     * Gets the installer responsible for setting up form presentations on one element.
     * 
     * You can use it directly:
     * ```ts
     * services.formPresentationInstaller.install(valueHost, element, ElementRole.rolename);
     * ```
     * Consumed by the FormInstaller to create form presentations.
     */
    public get formPresentationInstaller(): IFormPresentationInstaller
    {
        if (!this._formPresentationInstaller) {
            this._formPresentationInstaller = this.createDefaultFormPresentationInstaller();
        }
        return this._formPresentationInstaller;
    }
    public set formPresentationInstaller(value: IFormPresentationInstaller)
    {
        this._formPresentationInstaller = value;
    }
    protected createDefaultFormPresentationInstaller(): IFormPresentationInstaller
    {
        return new FormPresentationInstaller(this);
    }
    private _formPresentationInstaller: IFormPresentationInstaller | undefined = undefined;

    /**
     * Gets the DOM dispatcher service responsible for handling DOM events 
     * and dispatching them to the appropriate handlers.
     * Use it to attach the ValueHostsManager callbacks.
     * ```ts
     * services.dispatchers.attach(config);
     * ```
     */
    public get dispatchers(): IDispatcherService
    {
        if (!this._dispatchers) {
            this._dispatchers = this.createDefaultDispatcherService();
        }
        return this._dispatchers;
    }
    public set dispatchers(value: IDispatcherService)
    {
        this._dispatchers = value;
    }
    protected createDefaultDispatcherService(): IDispatcherService
    {
        return new DispatcherService(this);
    }
    private _dispatchers: IDispatcherService | undefined = undefined;

    /**
     * Gets the ARIA service responsible for managing ARIA attributes and roles.
     * Set it to null to disable ARIA attribute and role management.
     */
    public get ariaService(): IAriaService | null
    {
        if (this._ariaService === undefined) {
            this._ariaService = this.createDefaultAriaService();
        }
        return this._ariaService;
    }
    public set ariaService(value: IAriaService | null)
    {
        this._ariaService = value;
    }
    protected createDefaultAriaService(): IAriaService | null
    {
        return null;    // user has to opt-in
    }
    private _ariaService?: IAriaService | null;

    /**
     * Gets the service responsible for creating either HTML or textual content
     * from ValidationState.IssuesFound. It can handle both field and form level,
     * using the summaryMessage for form level if supplied.
     * Built-in FieldPresentations and FormPresentations call upon this to get their 
     * error message content.
     */
    public get issuesFoundFormatterService(): IIssuesFoundFormatterService
    {
        if (!this._issuesFoundFormatterService) {
            this._issuesFoundFormatterService = this.createDefaultIssuesFoundFormatterService();
        }
        return this._issuesFoundFormatterService;
    }
    public set issuesFoundFormatterService(value: IIssuesFoundFormatterService)
    {
        this._issuesFoundFormatterService = value;
    }
    protected createDefaultIssuesFoundFormatterService(): IIssuesFoundFormatterService
    {
        return new IssuesFoundFormatterService(this);
    }
    private _issuesFoundFormatterService: IIssuesFoundFormatterService | undefined = undefined;

    /**
     * Gets the popup mechanism responsible for displaying popup error messages.
     * Implementations are usually connected to a specific popup library or
     * approach of using native DOM elements and custom logic to display popups.
     * It is optional and may not be configured in all environments.
     * Typically, it is a singleton set up during app initialization.
     */
    public get popupMechanism(): IPopupMechanism | null
    {
        return this._popupMechanism;
    }
    public set popupMechanism(value: IPopupMechanism | null)
    {
        this._popupMechanism = value;
    }
    private _popupMechanism: IPopupMechanism | null = null;

    /**
     * Provides a logging facade for all services that retain IJivsDomServices.
     * Generally do this:
     * ```ts
     * services.loggingFacade.log(LoggingLevel.Level, 
     *      facade => facade.prepareLogDetails('Message', element, valueHost, this, 'identity'));
     * ```
     */
    public get loggingFacade(): DomLoggingFacade
    {
        if (!this._loggingFacade) {
            this._loggingFacade = new DomLoggingFacade(this.services);
        }
        return this._loggingFacade;
    }
    private _loggingFacade: DomLoggingFacade | undefined = undefined;

    /**
     * Returns an HTMLElement representing the container element such as the form
     * associated with the ValueHostsManager. 
     * It is setup through the ValueHostsManagerConfig.containerIdentifier property
     * or builder's containerIdentifier property.
     * If not setup, it will look for a single 'form' element.
     * Expect an error if no container element is found or if multiple elements match the selector.
     * @param valueHostsManager 
     */
    public resolveContainerElement(valueHostsManager: IValueHostsManager): HTMLElement
    {
        assertNotNull(valueHostsManager, 'valueHostsManager');
        let containerIdentifier = valueHostsManager.getContainerIdentifier();
        if (!containerIdentifier)
            containerIdentifier = 'form';

        const elements = document.querySelectorAll(containerIdentifier);
        if (elements.length === 1) {
            const containerElement = elements[0];
            if (containerElement instanceof HTMLElement) {
                return containerElement;
            }
        }
        let msg = '';
        if (elements.length === 0) {
            msg = `No container element found for identifier: ${ containerIdentifier }`;
        }
        else if (elements.length === 1) {
            msg = `Container element is not an HTMLElement for identifier: ${ containerIdentifier }`;
        }
        else {
            msg = `Multiple container elements found for identifier: ${ containerIdentifier }`;
        }
        msg += ' Set containerIdentifier property on the builder or directly on the ValueHostsManagerConfig.';
        this.loggingFacade.log(LoggingLevel.Error, 
            facade => facade.prepareLogDetails(
                msg,
                null, null, this, containerIdentifier));
        throw new Error(msg);

    }
    /** 
     * An easy way to identify the ValueHostsManager that owns a particular DOM container
     * is to attach the manager to its DOM container using this method.
     * The ValueHostsManagerConfig.containerIdentifier must be setup to specify the container.
     * Once this is called, use getValueHostsManager to retrieve the manager from any element
     * within the container.
     * @param valueHostsManager The ValueHostsManager instance to attach to its container.
     */
    public attachToContainerElement(valueHostsManager: IValueHostsManager): void
    {
        assertNotNull(valueHostsManager, 'valueHostsManager');
        const containerElement = this.resolveContainerElement(valueHostsManager);   // throws
        if ((containerElement as any)['__valueHostsManager'])
            return;
        (containerElement as any)['__valueHostsManager'] = valueHostsManager; 
    }

    /** 
     * Finds the nearest associated container, starting at the supplied element. 
     * Requires that the container has been previously associated with 
     * a ValueHostsManager using attachToContainer.
     * @param element The DOM element from which to start the search for the associated container.
     * @returns The ValueHostsManager instance associated with the nearest container, or undefined if none is found.
     */
    public resolveValueHostsManager(element: Element): IValueHostsManager | undefined
    {
        assertNotNull(element, 'element');
        let current: Element | null = element;
        while (current) {
            const valueHostsManager = (current as any)['__valueHostsManager'] as IValueHostsManager | undefined;
            if (valueHostsManager)
                return valueHostsManager;
            current = current.parentElement;
        }
        return undefined;
    }

    /**
     * Helper to resolve the field element based on the FieldValueHost and role.
     * 
     * Returns an array of HTML elements representing the resolved field elements, or empty array if none are found.
     * 
     * @param valueHost The field value host associated with the field element. 
     * It specifies which field element to resolve within the root element.
     * @param role The role of the element, either as an ElementRole or a string.
     * @returns An array of HTML elements representing the resolved field elements, or empty array if none are found.
     */
    public resolveFieldElement(valueHost: IFieldValueHost, role: ElementRole | string): HTMLElement[]
    {
        assertNotNull(valueHost, 'valueHost');
        const elementIdentifier = valueHost.getElementIdentifier();
        const elementRegistry = this.getElementRegistry(valueHost.valueHostsManager);
        return elementRegistry.getElementsByRole(role, elementIdentifier);
    }
    
    /**
     * Retrieves the element registry associated with the specified ValueHostsManager instance.
     * ValueHostsManager retains it in metadata under the key 'elementRegistry'.
     * If not there, this function must create it and store it under the same key.
     * @param valueHostsManager The ValueHostsManager instance for which to retrieve the element registry.
     */
    public getElementRegistry(valueHostsManager: IValueHostsManager): IElementRegistry
    {
        let elementRegistry = valueHostsManager.getMetadata('elementRegistry') as IElementRegistry | null;
        if (!elementRegistry) {
            elementRegistry = this.createElementRegistry(valueHostsManager);
            valueHostsManager.setMetadata('elementRegistry', elementRegistry);
        }
        return elementRegistry;
    }
    protected createElementRegistry(valueHostsManager: IValueHostsManager): IElementRegistry
    {
        return new ElementRegistry(valueHostsManager);
    }

    /**
     * Retrieves the popup service associated with the specified ValueHostsManager instance.
     * Use this service to close open popups.
     * FieldPresentations that implement IErrorMessageDisplayController should register themselves with this service.
     * @param valueHostsManager The ValueHostsManager instance for which to retrieve the popup service.
     * @returns The popup service associated with the specified ValueHostsManager instance.
     */
    public getPopupService(valueHostsManager: IValueHostsManager): IPopupService
    {
        let popupService = valueHostsManager.getMetadata('popupService') as IPopupService | null;
        if (!popupService) {
            popupService = this.createPopupService();
            valueHostsManager.setMetadata('popupService', popupService);
        }
        return popupService;
    }
    protected createPopupService(): IPopupService
    {
        return new PopupService();
    }

    /**
     * The Install Counter keeps track of invocations of FormInstaller, and its value is assigned
     * to the IJivsElement.jivsInstallCounter property each time the editor is installed.
     * It allows FormInstaller and Readers to know which elements were replaced during installation 
     * that occurs due to replacement of elements. Its intended to ensure that Readers can skip updating
     * values on editors that didn't get replaced.
     * Gets the current value of the 'installCounter' metadata element.
     * If not available, it gets assigned to 1.
     * @param valueHostsManager The ValueHostsManager instance for which to retrieve the installer counter.
     */
    public getInstallCounter(valueHostsManager: IValueHostsManager): number
    {
        let counter = valueHostsManager.getMetadata('installCounter') as number | null;
        if (!counter) {
            counter = 1;
            valueHostsManager.setMetadata('installCounter', counter);
        }
        return counter;
    }
    

    /**
     * Increments the installer counter for the specified ValueHostsManager instance in 'installCounter' metadata.
     * If not available, it gets initialized to 1, without incrementing.
     * @param valueHostsManager The ValueHostsManager instance for which to increment the installer counter.
     */
    public incrementInstallCounter(valueHostsManager: IValueHostsManager): void
    {
        let counter = valueHostsManager.getMetadata('installCounter') as number | null;
        if (!counter) {
            counter = 1;
            valueHostsManager.setMetadata('installCounter', counter);
        } else {
            counter++;
            valueHostsManager.setMetadata('installCounter', counter);
        }
    }
    /**
     * Gets the factory responsible for creating IEditorAdapterDefinitions.
     * Use it to register editor adapter definitions.
     * ```ts
     * services.editorAdapterDefinitionFactory.register(new MyAdapterDefinition());
     * ```
     * Consumed by the IEditorInstaller to create editor adapters.
     */
    public get editorAdapterDefinitionFactory(): IEditorAdapterDefinitionFactory
    {
        if (!this._editorAdapterDefinitionFactory) {
            this._editorAdapterDefinitionFactory = this.createEditorAdapterDefinitionFactory();
        }
        return this._editorAdapterDefinitionFactory;
    }
    public set editorAdapterDefinitionFactory(value: IEditorAdapterDefinitionFactory)
    {
        this._editorAdapterDefinitionFactory = value;
    }
    protected createEditorAdapterDefinitionFactory(): IEditorAdapterDefinitionFactory
    {
        return new EditorAdapterDefinitionFactory(this);
    }
    private _editorAdapterDefinitionFactory: IEditorAdapterDefinitionFactory | undefined = undefined;

    /**
     * Gets the factory responsible for creating IFieldPresentations.
     * Use it to register your presentations, mapping a name to a creator function.
     * ```ts
     * services.fieldPresentationFactory.register("myPresentation", () => new MyFieldPresentation());
     * ```
     * Consumed by the IFieldPresentationInstaller to create field presentations.
     */
    public get fieldPresentationFactory(): IPresentationFactory<IFieldPresentation>
    {
        if (!this._fieldPresentationFactory) {
            this._fieldPresentationFactory = this.createFieldPresentationFactory();
        }
        return this._fieldPresentationFactory;
    }
    private _fieldPresentationFactory: IPresentationFactory<IFieldPresentation> | undefined = undefined;

    protected createFieldPresentationFactory(): IPresentationFactory<IFieldPresentation>
    {
        return new FieldPresentationFactory(this);
    }

    /**
     * Gets the factory responsible for creating IFormPresentations.
     * Use it to register your form presentations, mapping a name to a creator function.
     * ```ts
     * services.formPresentationFactory.register("myFormPresentation", () => new MyFormPresentation());
     * ```
     * Consumed by the IFormPresentationInstaller to create form presentations.
     */
    public get formPresentationFactory(): IPresentationFactory<IFormPresentation>
    {
        if (!this._formPresentationFactory) {
            this._formPresentationFactory = this.createFormPresentationFactory();
        }
        return this._formPresentationFactory;
    }
    private _formPresentationFactory: IPresentationFactory<IFormPresentation> | undefined = undefined;

    protected createFormPresentationFactory(): IPresentationFactory<IFormPresentation>
    {
        return new FormPresentationFactory(this);
    }

    override dispose(): void
    {
        // There is an order of operations
        // where IPopupService may not execute popup mechanism after this.
        // ValueHostsManager.dispose may run after this point and it disposes IPopupService.
        this.popupMechanism?.dispose();
        this._popupMechanism = null;
    }
}