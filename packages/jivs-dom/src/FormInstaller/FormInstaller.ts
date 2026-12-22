/**
 * FormInstaller is a utility class that simplifies the installation and management of form elements within the DOM.
 * 
 * @module jivs-dom/FormInstaller/ConcreteClasses/FormInstaller
 */

import { LoggingLevel } from '@plblum/jivs-engine/build/Interfaces/LoggingService';
import { IValueHostsManager } from '@plblum/jivs-engine/build/Interfaces/ValueHostsManager';
import { assertNotNull } from '@plblum/jivs-engine/build/Utilities/ErrorHandling';
import { IElementCollector } from '../Interfaces/ElementCollector';
import { IEditorElementRegistryRecord, IElementRegistry, IFieldElementRegistryRecord, IFormElementRegistryRecord } from '../Interfaces/ElementRegistry';
import { IJivsDomServices } from '../Interfaces/JivsDomServices';
import { ElementRole } from '../Interfaces/Types';
import { IFieldValueHost } from '@plblum/jivs-engine/build/Interfaces/FieldValueHost';
import { FieldValueHost } from '@plblum/jivs-engine/build/ValueHosts/FieldValueHost';


/**
 * End user focused tool to install all aspects of jivs-dom to a form.
 * 
 * Together with ElementCollector and ElementRegistry,
 * it facilitates the installation and management of form elements within the DOM.
 * - Uses ElementCollector to populate ElementRegistry.
 * - Enumerates the registered elements, and uses role specific installers to finish the work:
 *    - EditorInstaller - installs and manages editor elements (role='editor')
 *    - FieldPresentationInstaller - installs and manages field presentation elements 
 *          (all field oriented roles except aria-error)
 *    - FormPresentationInstaller - installs and manages form presentation elements 
 *          (all form oriented roles) 
 * - Allows the AriaService to initialize after all relevant elements have been installed.
 * 
 * The results:
 *    - IJivsElement properties are populated
 *    - Presentations have been applied to the corresponding elements.
 *    - AriaService has run its static phase and a first application of validation state updaters
 *      using the FieldValueHost's current Validation State.
 * 
 * Example usage:
 * ```ts
 * let collector = new myElementCollector();
 * const formInstaller = new FormInstaller(valueHostsManager, collector);
 * formInstaller.install();
 * ```
 * 
 * It provides a static install function that simplifies the installation process
 * further, by including the DispatcherService.attach() step, resulting in 
 * a one-liner installation process.
 * Static install example:
 * ```ts
 * FormInstaller.install(valueHostsManager, collector);
 * ```
 */
export class FormInstaller
{
    /**
     * Initializes a new instance of the FormInstaller class.
     * @param valueHostsManager The manager responsible for handling FieldValueHosts.
     * @param collector The element collector used to gather form elements.
     * @param preserveEnabledStateFor By default, every FieldValueHost is disabled if it lacks an editor.
     * Add the names of FieldValueHosts that should not be disabled despite lacking an editor.
     * Alternative, you can set the initialEnabled configuration property of the FieldValueHost to prevent it 
     * from being disabled.
     */
    public constructor(
        valueHostsManager: IValueHostsManager,
        collector: IElementCollector,
        preserveEnabledStateFor?: Array<string>
    )
    {
        assertNotNull(valueHostsManager, 'valueHostsManager');
        assertNotNull(collector, 'collector');
        this._valueHostsManager = valueHostsManager;
        this._collector = collector;
        this._preserveEnabledStateFor = preserveEnabledStateFor ?? [];
    }

    protected get valueHostsManager(): IValueHostsManager {
        return this._valueHostsManager;
    }
    private readonly _valueHostsManager: IValueHostsManager;

    protected get collector(): IElementCollector {
        return this._collector;
    } 
    private readonly _collector: IElementCollector;

    /**
     * Gets the list of FieldValueHost names that are known to lack editors.
     * Supplied in the constructor.
     * By default, every FieldValueHost is disabled if it lacks an editor.
     * That allows setup a form without all ValueHosts having editors.
     * But if a FieldValueHost initially does not have an editor, it will be disabled
     * unless it is listed here, or has its initialEnabled configuration property set.
     */
    protected get preserveEnabledStateFor(): Array<string> {
        return this._preserveEnabledStateFor;
    }
    private readonly _preserveEnabledStateFor: Array<string>;

    protected get domServices(): IJivsDomServices {
        return this.valueHostsManager.services.domServices;
    }

    /**
     * Executes the installation process against all elements added into the ElementRegistry.
     * Its process includes:
     * 1. Collecting elements into the ElementRegistry using the ElementCollector.
     * 2. Installing entries from the registry using specialized installers:
     *    - EditorInstaller - installs and manages editor elements.
     *    - FieldPresentationInstaller - installs and manages field presentation elements.
     *    - FormPresentationInstaller - installs and manages form presentation elements (all form oriented roles).
     *    The results:
     *    - IJivsElement properties are populated, except for Aria specific ones.
     *    - Presentations have been applied to the corresponding elements.
     *    - FieldValueHosts that lack editors will be disabled unless they are configured with initialEnabled set.
     * 3. Letting AriaService handle its own installation based on ElementRegistry.
     */
    public install(): void
    {
        let domServices = this.domServices;
        domServices.incrementInstallCounter(this.valueHostsManager);

        // will create ElementRegistry if it doesn't exist yet
        let registry = domServices.getElementRegistry(this.valueHostsManager);
        registry.clear();   // if it did exist, start fresh
        let root = domServices.resolveContainerElement(this.valueHostsManager);
        this.collector.collect(root, registry);
        this.installFromRegistry(registry);

        domServices.ariaService?.install(registry); 

    }
    protected installFromRegistry(registry: IElementRegistry): void
    {
        let domServices = this.domServices;

        // retain a list of FieldValueHosts, to eliminate those that are found in our registry
        let fvhWithEditors = new Map<IFieldValueHost, string>();
        for (let item of this.valueHostsManager.enumerateValueHosts((item)=> item instanceof FieldValueHost))
        {
            fvhWithEditors.set(item as IFieldValueHost, item.getName());
        }

        // enumerate through Iterable registry class
        for (let entry of registry)
        {
            // installers will also do this, but this covers cases where 
            // the entry is not sent to an installer.
            if (!entry.element.jivsElementRole)
                entry.element.jivsElementRole = entry.role;

            if (entry.role === ElementRole.editor)
            {
                if (entry.fieldValueHost)
                {
                    let jivsElement = domServices.editorInstaller.install(
                        entry.fieldValueHost,
                        entry.element,
                        (<IEditorElementRegistryRecord> entry).editorOptions ?? {});
                    registry.setEditorJivsElement((<IEditorElementRegistryRecord> entry), jivsElement);

                    fvhWithEditors.delete(entry.fieldValueHost);
                }
                else
                    domServices.loggingFacade.log(LoggingLevel.Warn,
                        (facade) => facade.prepareLogDetails(
                            `Editor element for '${ entry.elementIdentifier }' is missing a fieldValueHost.`,
                            entry.element,
                            null,
                            'FormInstaller'
                        ));
                continue;
            }
            if (entry.kind === 'field')
            {
                if (entry.fieldValueHost)
                    domServices.fieldPresentationInstaller.install(
                        entry.fieldValueHost,
                        entry.element,
                        entry.role,
                        (<IFieldElementRegistryRecord> entry).presentationOptions ?? {});
                else
                    domServices.loggingFacade.log(LoggingLevel.Warn,
                        (facade) => facade.prepareLogDetails(
                            `Element with identifier '${ entry.elementIdentifier }' and role '${ entry.role }' is missing a fieldValueHost.`,
                            entry.element,
                            null,
                            'FormInstaller'
                        ));
                continue;
            }
            if (entry.kind === 'form')
            {
                domServices.formPresentationInstaller.install(
                    this.valueHostsManager,
                    entry.element,
                    entry.role,
                    (<IFormElementRegistryRecord> entry).presentationOptions ?? {});

                continue;
            }
        }        
        for (let item of fvhWithEditors)
        {
            let vh = item[0];
            if (vh.initialEnabled === undefined && !this.preserveEnabledStateFor.includes(vh.getName()))
                vh.setEnabled(false);
        }
    }

    /**
     * A one-line convenience method to install the form installer and attach dispatchers.
     * It goes beyond the FormInstaller by also attaching the necessary dispatchers to the DOM services.
     * @param valueHostsManager - the manager responsible for value hosts
     * @param collector - the element collector to be used
     * @param useTextValue - when true, attach the text value dispatcher. Default=true
     * @param useNativeValue - when true, attach the native value dispatcher. Default=false (rarely used)
     * @param preserveEnabledStateFor By default, every FieldValueHost is disabled if it lacks an editor.
     * Add the names of FieldValueHosts that should not be disabled despite lacking an editor.
     * Alternative, you can set the initialEnabled configuration property of the FieldValueHost to prevent it 
     * from being disabled.
     */
    public static install(valueHostsManager: IValueHostsManager, collector: IElementCollector,
        useTextValue: boolean = true, useNativeValue: boolean = false,
        preserveEnabledStateFor?: Array<string>): void
    {
        let formInstaller = new FormInstaller(valueHostsManager, collector, preserveEnabledStateFor);
        formInstaller.install();
        let domServices = valueHostsManager.services.domServices;
        domServices.dispatchers.attach(valueHostsManager, useTextValue, useNativeValue);
    }
}