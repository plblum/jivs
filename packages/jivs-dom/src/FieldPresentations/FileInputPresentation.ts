/**
 * Provides a field presentation for HTML file input elements.
 * @module jivs-dom/FieldPresentations/ConcreteClasses/FileInputPresentation
 */
import { IJivsElement } from '../Interfaces/IJivsElement';
import { HtmlFormControlFieldPresentationBase, HtmlFormControlFieldPresentationBaseOptions } from './HtmlFormControlFieldPresentationBase';

/**
 * Presentation for HTML input tags that feature a file input.
 * That includes these type= attribute values: file.
 * 
 * ## CSS Classes
 * - persistent classes: 'jivs-editor-file-input', 'jivs-isvalidpresentation', 'jivs-editor'
 *   Add your own permanent classes within the options.variationClasses property.
 *   See {@link jivs-dom/FieldPresentations/AbstractClasses/FieldPresentationBase} for more guidance.
 * - supports these stateful classes: 'jivs-invalid', 'jivs-validated', 'jivs-corrected', 'jivs-required'
 *   See {@link jivs-dom/FieldPresentations/AbstractClasses/IsValidFieldPresentationBase} for more guidance.
 * 
 * Registered with FieldPresentationFactory as presentation name 'fileInputEditor'.
 * InputAdapterDefinition should use this presentation name: 'fileInputEditor'.
 */
export class FileInputPresentation
    extends HtmlFormControlFieldPresentationBase<HtmlFormControlFieldPresentationBaseOptions, HTMLInputElement>
{
    /**
     * Constructor for the FileInputPresentation class.
     * @param element The HTML input element of type file associated with this presentation.
     * @param options Configuration options for the field presentation, including CSS classes.
     * @param jivsElement The Jivs DOM element associated with this field presentation, if any.
     */
    constructor(element: HTMLInputElement,
        options?: HtmlFormControlFieldPresentationBaseOptions,
        jivsElement?: IJivsElement | null
    )
    {
        super(element, options, jivsElement);
    }

    protected override gatherPersistentClasses(list: string[]): void
    {
        super.gatherPersistentClasses(list);
        list.push('jivs-editor-file-input');
    }
}
/**
 * For registering this presentation with the FieldPresentationFactory
 * and consumed as default for InputAdapterDefinition.
 */
export const defaultFileInputPresentationName = 'fileInputEditor';