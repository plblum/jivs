/**
 * Provides the interfaces around Field Presentations.
 * Field Presentations are responsible for translating the validation state of a field 
 * into visual changes on the associated DOM element.
 * They are installed onto elements and can retain presentation-specific state.
 * 
 * - onValueHostValidationStateChanged -> IFieldValidationDispatcher -> IFieldPresentation -> elements changed
 * 
 * @module jivs-dom/Types/FieldPresentations
 */


import { IFieldValueHost } from "@plblum/jivs-engine/build/Interfaces/FieldValueHost";
import { ValueHostValidationState } from "@plblum/jivs-engine/build/Interfaces/ValidatableValueHostBase";
import type { IValueHostsManager } from "@plblum/jivs-engine/build/Interfaces/ValueHostsManager";
import { IJivsElement } from "./IJivsElement";
import { ElementRole } from './Types';
import { IAriaStaticUpdater, IAriaValidationStateUpdater } from './AriaUpdaters';

/**
 * A field presentation translates one field’s current validation state into changes to one widget. 
 * Each installed presentation is an element-bound object that may retain presentation-specific state.
 * 
 * Instances are registered with the field presentation registry, along with a name that 
 * is used for lookup purposes.
 * 
 * The Field Presentation should make any HTML edits to the element it is bound to, or those 
 * it has control over. 
 * However, "Presentation" should not address ARIA attributes directly; 
 * those are managed separately through the ARIA element updaters
 * that IFieldPresentation can optionally supply if there is a specific HTML element that
 * needs those attributes other than the element it is bound to.
 * 
 * IFieldPresentationInstaller is responsible for installing field presentations onto elements, 
 * by creating the instance, calling its init(), and assigning it to IJivsElement.jivsFieldPresentation.
 * 
 * The FieldValidationDispatcher identifies which elements have this installed
 * and calls the apply() method on the installed field presentation to update 
 * the element's presentation based on the current validation state.
 */
export interface IFieldPresentation
{
    /**
     * Establishes the FieldValueHost in the valueHost property.
     * Gives the presentation an opportunity to perform any necessary initialization.
     * It may install elements or attributes that are expected to be ready for 
     * use by the apply() method to adjust the presentation based on the validation state.
     * 
     * For example, a Field Error Display might create its internal elements that surround 
     * the error messages it will display.
     */
    init(valueHost: IFieldValueHost): void;

    /**
     * Apply the current validation state to the field presentation.
     * Make HTML adjustments based on the current validation state including classes, attributes, and content.
     * It must be able to handle "valid" and "invalid" states, effectively reversing 
     * any previous presentation adjustments when the state changes.
     * 
     * This method is typically invoked by the FieldValidationDispatcher when the validation state of the field changes.
     * 
     * Its parameters mimic those on the ValueHostsManager.onValueHostValueChanged callback as this
     * is the target of that callback.
     * 
     * @param state - The current validation state of the field value.
     */
    apply(state: ValueHostValidationState): void;

    /**
     * Allows a presentation whose generated HTML requires specialized accessibility behavior 
     * to supply its own Static ARIA Element Updater. An omitted getter and a getter returning null 
     * both mean that the presentation supplies no specialized updater of that kind. 
     * The presentation itself does not mutate ARIA attributes through these getters.
     */
    getStaticAriaUpdater(): IAriaStaticUpdater | null;

    /**
     * Allows a presentation whose generated HTML requires specialized accessibility behavior 
     * to supply its own Validation State ARIA Element Updater. An omitted getter and a getter returning null 
     * both mean that the presentation supplies no specialized updater of that kind. 
     * The presentation itself does not mutate ARIA attributes through these getters.
     */
    getAriaValidationStateUpdater(): IAriaValidationStateUpdater | null;

    /**
     * Allow the presentation to respond to changes in the current culture.
     * Subclasses will override this method to update any culture-specific aspects of the presentation.
     * Generally expected to be invoked through ElementRegistry.cultureChanged().
     */
    cultureChanged(): void;

    /**
     * Allows for release of resources and nulling properties to facilitate garbage collection.
     */
    dispose(): void;
}

/**
 * Handles installation of IFieldPresentations to a specific element.
 * It uses the role and valueHost to determine how to install the field presentation.
 * ValueHost's field name from getElementIdentifier() and data type from getDataType() are often
 * used to resolve the appropriate field presentation for the element.
 * IJivsDomServices owns the sole instance of IFieldPresentationInstaller.
 */
export interface IFieldPresentationInstaller
{
    /**
     * Installs a field presentation for the specified element and role using the provided value host and options.
     * @param valueHost The host providing the field value.
     * @param element The DOM element for which the field presentation is being installed.
     * @param role The role of the field presentation.
     * @param options Optional installation options.
     */
    install(valueHost: IFieldValueHost, element: IJivsElement, role: ElementRole | string,
        options?: FieldPresentationInstallOptions): IFieldPresentation | null;
}

/**
 * Options for installing a field presentation.
 */
export interface FieldPresentationInstallOptions
{
    /**
     * The name of the presentation to be installed. 
     * If not specified, the default presentation for the role will be used.
     */
    presentationName?: string | null;
}
