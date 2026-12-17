/**
 * @inheritdoc IElementRegistry
 * @module jivs-dom/Types/ElementRegistry
 */

import { EditorInstallOptions } from './EditorInstaller';
import { FieldPresentationInstallOptions } from './FieldPresentations';
import { FormPresentationInstallOptions } from './FormPresentations';
import { IJivsElement } from './IJivsElement';
import { ElementRole } from './Types';
import { IFieldValueHost } from '@plblum/jivs-engine/build/Interfaces/FieldValueHost'

/**
 * ElementRegistry stores the DOM elements collected for one ValueHostsManager. 
 * It owns normalized records, Element Identifier resolution, a case-insensitive identifier index, 
 * delayed editor-JivsElement assignment, purpose-specific queries, insertion-order enumeration, 
 * and reference release.
 * 
 * It does not query the DOM, interpret markup, select participating elements, 
 * install capabilities, attach dispatchers, or log unmatched identifiers.
 * 
 * One Registry belongs to one manager. It is stored in manager metadata and is disposed 
 * when the manager is disposed.
 * 
 * # Consumers
 * - ElementCollector populates it
 * - FormInstaller requests ElementCollector to do that population and enumerates
 *   through the collected elements to run the EditorInstaller, FieldPresentationInstaller, 
 *   FormPresentationInstaller.
 * - The Dispatchers consume values through queries defined for their use cases.
 * - AriaService consumes it to manage ARIA attributes and accessibility-related interactions.
 */
export interface IElementRegistry extends Iterable<ElementRegistryRecord>
{
    /**
     * Adds an editor element to the registry.
     * @param element 
     * @param elementIdentifier 
     * @param options 
     */
    addEditor(element: IJivsElement, elementIdentifier: string,
        options?: EditorInstallOptions): void;

    /**
     * Adds a field element to the registry. Use it for any field-related role
     * except editor.
     * @param element 
     * @param elementIdentifier 
     * @param role 
     * @param options 
     */
    addField(element: IJivsElement, elementIdentifier: string, role: ElementRole | string,
        options?: FieldPresentationInstallOptions): void;

    /**
     * Adds a form element to the registry. Use it for any form-related role.
     * @param element 
     * @param role 
     * @param options 
     */
    addForm(element: IJivsElement, role: ElementRole | string,
        options?: FormPresentationInstallOptions): void;
    
    /**
     * The consumer (FormInstaller) determines the value of 
     * IEditorElementRegistryRecord.jivsElement. 
     * This is used to assign that property.
     * @param record 
     * @param jivsElement 
     */
    setEditorJivsElement(record: IEditorElementRegistryRecord, jivsElement: IJivsElement): void;  
    
    /**
     * Query designed for ITextValueDispatcher. 
     * Query uses role='editor' and elementIdentifier to locate the relevant editor elements.
     * @param elementIdentifier 
     * @returns An array of DOM elements corresponding to the text value adapters 
     * for the specified element identifier. It may return an empty list.
     */
    getTextValueAdapterElements(elementIdentifier: string): IJivsElement[];

    /**
     * Query designed for IValueDispatcher.
     * Query uses role='editor' and elementIdentifier to locate the relevant elements.
     * @param elementIdentifier 
     * @returns An array of DOM elements corresponding to the value adapters 
     * for the specified element identifier. It may return an empty list.
     */
    getValueAdapterElements(elementIdentifier: string): IJivsElement[];

    /**
     * Query designed for IFieldValidationDispatcher.
     * Query uses kind='field' and elementIdentifier to locate the relevant elements.
     * Omits role='aria-error' which is a member of kind='field'.
     * @param elementIdentifier 
     * @returns An array of DOM elements corresponding to the elements 
     * for the specified element identifier. It may return an empty list.
     */
    getFieldPresentationElements(elementIdentifier: string): IJivsElement[];

    /**
     * Query designed for IFormValidationDispatcher.
     * Query uses kind='form' to locate the relevant elements.
     * @returns An array of DOM elements corresponding to the elements.
     * It may return an empty list.
     */
    getFormPresentationElements(): IJivsElement[];

    /**
     * General purpose query applying a required role and optional element identifier filter.
     * @param role The role to filter elements by.
     * @param elementIdentifier The optional element identifier to further filter elements by. If null, all elements with the specified role are returned.
     * @returns An array of DOM elements corresponding to the specified role and optional element identifier. It may return an empty list.
     */
    getElementsByRole(role: ElementRole | string, elementIdentifier: string | null): IJivsElement[];

    /**
     * Query designed to retrieve these specific roles for a field element
     * given a matching Element Identifier.
     * - editor
     * - either 'aria-error' or 'error'. If both exists, it always uses 'aria-error'. 
     * Both may not exist, and it will return null for the element property in that case.
     * @param elementIdentifier 
     */
    getFieldAriaElementInfo(elementIdentifier: string): IFieldAriaElementInfo;   
    
    /**
     * Returns each unique Element Identifier associated with the registered elements
     * so long as they have a matching FieldValueHost.
     */
    getResolvedElementIdentifiers(): ElementIdentifierRegistryEntry[];

    /**
     * Retrieves the registry record for the specified element.
     * @param element The IJivsElement for which to retrieve the registry record.
     * @returns The ElementRegistryRecord associated with the element, or null if none exists.
     */
    getRecordForElement(element: IJivsElement): ElementRegistryRecord | null;

    /**
     * Clears all registered elements from the registry.
     * It is aggressive in that it nulls references from the records 
     * to promote rapid garbage collection and memory cleanup.
     */
    clear(): void;

    /**
     * Notify the registry that the current culture has changed, allowing presentations to update accordingly.
     * The ElementRegistry will propagate this notification to all registered presentations that need to respond to culture changes.
     */
    cultureChanged(): void;

    /**
     * Disposes of the element registry, releasing any resources and references it holds.
     * It is as aggressive as clear() in nulling references to 
     * promote rapid garbage collection and memory cleanup.
     */
    dispose(): void;
}

//#region Element Registry Records
export interface IEditorElementRegistryRecord
{
    readonly kind: 'field';
    readonly role: 'editor';
    /**
     * The DOM element representing this editor.
     * It is the value supplied by the EditorCollector.
     */
    readonly element: IJivsElement;    
    /**
     * Key used to align the editor with the FieldValueHost through 
     * the Element Identifier found on the FieldValueHost.
     * Typically this is a field name.
     */
    readonly elementIdentifier: string;
    /**
     * The FieldValueHost associated with this editor, or null if none is assigned.
     */
    readonly fieldValueHost: IFieldValueHost | null;

    /**
     * The DOM element serving as the JivsElement for this editor, or null if none is assigned.
     * It is often the same as element.
     * It is determined by and assigned using IEditorAdapterDefinition.identifyJivsElement().
     * Its value is never supplied by ElementCollector.
     */
    readonly jivsElement: IJivsElement | null;
    readonly editorOptions: EditorInstallOptions | null;
}

export interface IFieldElementRegistryRecord
{
    readonly kind: 'field';
    readonly role: ElementRole | string;
    /**
     * The DOM element representing this editor.
     * It is the value supplied by the EditorCollector.
     */
    readonly element: IJivsElement;    
    /**
     * Key used to align the editor with the FieldValueHost through 
     * the Element Identifier found on the FieldValueHost.
     * Typically this is a field name.
     */
    readonly elementIdentifier: string;
    /**
     * The FieldValueHost associated with this editor, or null if none is assigned.
     */
    readonly fieldValueHost: IFieldValueHost | null;

    readonly presentationOptions: FieldPresentationInstallOptions | null;
}

export interface IFormElementRegistryRecord
{
    readonly kind: 'form';
    readonly role: ElementRole | string;
    /**
     * The DOM element representing this editor.
     * It is the value supplied by the EditorCollector.
     */
    readonly element: IJivsElement;    
    /**
     * Key used to align the editor with the FieldValueHost through 
     * the Element Identifier found on the FieldValueHost.
     * Typically this is a field name.
     */
    readonly elementIdentifier: null;
    /**
     * The FieldValueHost is never assigned on form elements.
     */
    readonly fieldValueHost: IFieldValueHost | null;
    readonly presentationOptions: FormPresentationInstallOptions | null;
}

export type ElementRegistryRecord =
    | IEditorElementRegistryRecord
    | IFieldElementRegistryRecord
    | IFormElementRegistryRecord;

//#endregion Element Registry Records

/**
 * Results from IElementRegistry.getFieldAriaElementInfo()
 */
export interface IFieldAriaElementInfo
{
    editorJivsElement: IJivsElement | null;
    errorMessageElement: IJivsElement | null;
    errorMessageRole: ElementRole.error | ElementRole.ariaError | null;
    elementIdentifier: string;
}

/**
 * Maintains a map between each Element Identifier and its associated records.
 */
export interface ElementIdentifierRegistryEntry
{
    readonly fieldValueHost: IFieldValueHost | null;
    readonly records: (IEditorElementRegistryRecord | IFieldElementRegistryRecord)[];
}