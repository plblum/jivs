/**
 * Presentation for a text input element within a wrapper.
 * 
 * @module jivs-dom/FieldPresentations/ConcreteClasses/WrappedTextInputPresentation
 */

import type { IJivsElement } from '../Interfaces/IJivsElement';
import { WrappedEditorFieldPresentationBase, WrappedEditorFieldPresentationBaseOptions } from './WrappedEditorFieldPresentationBase';
import { IsValidFieldPresentationOptions } from './IsValidFieldPresentationBase';

/**
 * Presentation for HTML input element contained within a specific wrapper.
 * The input should be a textbox style. checkboxes, radio buttons, and file are 
 * handled elsewhere.
 * 
 * ## CSS Classes
 * CSS classes are applied to the wrapper.
 * - persistent classes: `jivs-wrapped-editor-input`, `jivs-wrapped-editor`, `jivs-isvalidpresentation`
 *   Add your own permanent classes within the options.variationClasses property.
 *   See {@link jivs-dom/FieldPresentations/AbstractClasses/FieldPresentationBase} for more guidance.
 * - supports these stateful classes: 'jivs-invalid', 'jivs-validated', 'jivs-corrected', 'jivs-required'
 *   See {@link jivs-dom/FieldPresentations/AbstractClasses/IsValidFieldPresentationBase} for more guidance.
 * 
 * Registered with FieldPresentationFactory as presentation name 'wrappedInputEditor'.
 * WrappedInputAdapterDefinition should use this presentation name: 'wrappedInputEditor'.
 */
export class WrappedTextInputPresentation extends WrappedEditorFieldPresentationBase<WrappedEditorFieldPresentationBaseOptions>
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
        list.push('jivs-wrapped-editor-input');
    }    
}

/**
 * For registering this presentation with the FieldPresentationFactory
 * and consumed as default for WrappedInputAdapterDefinition.
 */
export const defaultWrappedTextInputPresentationName = 'wrappedInputEditor';