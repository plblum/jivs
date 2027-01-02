/**
 * Base class for field presentations applied to a wrapper surrounding one or
 * more native HTML form controls.
 *
 * @module jivs-dom/FieldPresentations/AbstractClasses/WrappedIsValidFieldPresentationBase
 */

import { IJivsElement } from '../Interfaces/IJivsElement';
import { IsValidFieldPresentationBase, IsValidFieldPresentationGlobalOptions, IsValidFieldPresentationOptions } from './IsValidFieldPresentationBase';

/**
 * Base class for wrapped-editor presentations where the editor is an
 * HTML form control contained within a surrounding wrapper.
 * There should only be exactly one descendant form control
 * except for a radio group implementation.
 * 
 * ```html
 * <div class="jivs-wrapped-editor [more-classes]">
 *     <input type="text" name="example" />
 * </div>
 * ```
 * 
 * It can be any level of depth below the wrapper,
 * although it can be nested at any depth within the wrapper.
 * ```html
 * <div class="jivs-wrapped-editor [more-classes]">
 *  <div>
 *      <input type="text" name="example" />
 *  </div>
 * </div>
 * ```
 * 
 * Uses:
 * - If you want to apply styles with corrected, validated, or required states
 *   using ::after, it needs a wrapper so that the pseudo-element can be applied 
 *   to the wrapper rather than the form control itself.
 *   ```css
 *   .jivs-corrected::after {
 *       content: 'checkmark character';
 *       display: block;
 *   }
 *   ```
 * - Radio button groups can have enclosing presentation around all of the fields.
 * - Third party or custom widgets that have a wrapper but use an HTML form control inside.
 *
 * The element passed to the constructor is the wrapper and remains the
 * presentation element. 
 * 
 * ## CSS Classes
 * CSS classes are applied to the wrapper.
 * - persistent classes: `jivs-wrapped-editor`, `jivs-isvalidpresentation`
 *   Add your own permanent classes within the options.variationClasses property.
 *   See {@link jivs-dom/FieldPresentations/AbstractClasses/FieldPresentationBase} for more guidance.
 * - supports these stateful classes: 'jivs-invalid', 'jivs-validated', 'jivs-corrected', 'jivs-required'
 *   See {@link jivs-dom/FieldPresentations/AbstractClasses/IsValidFieldPresentationBase} for more guidance.
 * 
 * CSS that targets the editor must be framed through the wrapper's classes.
 * ```css
 * .jivs-wrapped-editor.jivs-invalid input[type="text"] {
 *     border-color: red;
 * }
 * ```
 */
export abstract class WrappedEditorFieldPresentationBase<
    TOptions extends WrappedEditorFieldPresentationBaseOptions,
    TElement extends HTMLElement = HTMLElement>
    extends IsValidFieldPresentationBase<TOptions, TElement>
{
    /**
     * Creates a wrapped-editor presentation.
     *
     * @param element The wrapper that receives all presentation classes.
     * @param options Configuration options for the field presentation, including CSS classes.
     * @param jivsElement The Jivs DOM element associated with this field presentation, if any.
     */
    public constructor(
        element: TElement,
        options?: TOptions,
        // intentionally placed last because its usually used internally
        jivsElement?: IJivsElement | null
    )
    {
        super(element, options, jivsElement);
    }
    protected override gatherPersistentClasses(list: string[]): void
    {
        super.gatherPersistentClasses(list);
        list.push('jivs-wrapped-editor');
    }

    public override getGlobalOptions(): object | undefined
    {
        return this.domServices.options.wrappedEditor;
    }
}

/**
 * "Global Options" are for options that can be setup in 
 * globally and supply a default when not overridden in the Presentations options.
 */
export interface WrappedEditorFieldPresentationBaseGlobalOptions extends IsValidFieldPresentationGlobalOptions
{
}

/**
 * Options specific to the wrapped editor field presentation instance.
 * Includes both the base options and the global options for wrapped editors.
 * Only add options here that are used situationally.
 */
export interface WrappedEditorFieldPresentationBaseOptions
    extends IsValidFieldPresentationOptions, WrappedEditorFieldPresentationBaseGlobalOptions
{
}