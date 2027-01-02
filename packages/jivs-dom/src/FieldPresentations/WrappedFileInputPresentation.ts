/**
 * Presentation for a text input type='file' element within a wrapper.
 * 
 * @module jivs-dom/FieldPresentations/ConcreteClasses/WrappedFileInputPresentation
 */

import type { IJivsElement } from '../Interfaces/IJivsElement';
import { WrappedEditorFieldPresentationBase, WrappedEditorFieldPresentationBaseOptions } from './WrappedEditorFieldPresentationBase';
import { IsValidFieldPresentationOptions } from './IsValidFieldPresentationBase';

/**
 * Presentation for HTML input type='file' element contained within a specific wrapper.
 * 
 * ## CSS Classes
 * CSS classes are applied to the wrapper.
 * - persistent classes: `jivs-wrapped-editor-file-input`, `jivs-wrapped-editor`, `jivs-isvalidpresentation`
 *   Add your own permanent classes within the options.variationClasses property.
 *   See {@link jivs-dom/FieldPresentations/AbstractClasses/FieldPresentationBase} for more guidance.
 * - supports these stateful classes: 'jivs-invalid', 'jivs-validated', 'jivs-corrected', 'jivs-required'
 *   See {@link jivs-dom/FieldPresentations/AbstractClasses/IsValidFieldPresentationBase} for more guidance.   
 * 
 * Registered with FieldPresentationFactory as presentation name 'wrappedFileInputEditor'.
 * WrappedFileInputAdapterDefinition should use this presentation name: 'wrappedFileInputEditor'.
 */
export class WrappedFileInputPresentation extends WrappedEditorFieldPresentationBase<WrappedEditorFieldPresentationBaseOptions>
{
    constructor(element: HTMLElement,
        options?: WrappedEditorFieldPresentationBaseOptions,
        jivsElement?: IJivsElement | null
    )
    {
        super(element, options, jivsElement);
    }

    protected override gatherPersistentClasses(list: string[]): void
    {
        super.gatherPersistentClasses(list);
        list.push('jivs-wrapped-editor-file-input');
    }
}

/**
 * For registering this presentation with the FieldPresentationFactory
 * and consumed as default for WrappedFileInputAdapterDefinition.
 */
export const defaultWrappedFileInputPresentationName = 'wrappedFileInputEditor';