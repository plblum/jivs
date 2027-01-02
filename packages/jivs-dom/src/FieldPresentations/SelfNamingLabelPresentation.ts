/**
 * Provides a field presentation for labels, where the jivs-dom ElementRole is 'label'.
 * @module jivs-dom/FieldPresentations/ConcreteClasses/LabelPresentation
 */

import type { IFieldValueHost } from '@plblum/jivs-engine/build/Interfaces/FieldValueHost';
import type { IJivsElement } from '../Interfaces/IJivsElement';
import { LabelPresentation, LabelPresentationGlobalOptions, LabelPresentationOptions } from './LabelPresentation';
import { LoggingLevel } from '@plblum/jivs-engine/build/Interfaces/LoggingService';

/**
 * Presentation for HTML label tags or tags used for labels. Extension of LabelPresentation
 * that automatically derives its label text ValueHost.getLabel() which can be configured
 * using builder.field('fieldname', { label: 'Custom Label' })
 * This has several benefits:
 * - Ensures that the label text is always consistent with the underlying field's label.
 * - Localizes if builder.field('fieldname', { labell10n: 'Key' }) is setup.
 * 
 * You can supply your own label text as the content of your presentation element.
 * But expect it to be replaced by the automatically derived label text.
 * If you don't supply either a custom label or a localization key, no change will be made to the inner content of the label element.
 * 
 * Like its ancestor, LabelPresentation, this presentation supports persistent and stateful CSS classes for styling
 * the presentation element.
 * 
 * ## Usage
 * Your HTML can nest the placement of the content.
 * ```html
 * <label>
 *     <span class="jivs-label">Field Label</span>
 * </label>
 * ```
 * Use the contentTagSelector option to specify which child element should be used as the content container for the label text.
 * It takes a selector that starts at the presentation element itself.
 * Example:
 * ```javascript
 * const labelPresentation = new SelfNamingLabelPresentation(labelElement, {
 *     contentTagSelector: 'span.jivs-label'
 * });
 * ```
 * 
 * ## CSS Classes
 * - persistent classes: 'jivs-label', 'jivs-isvalidpresentation'
 *   Add your own permanent classes within the options.variationClasses property.
 *   See {@link jivs-dom/FieldPresentations/AbstractClasses/FieldPresentationBase} for more guidance.
 * - supports these stateful classes: 'jivs-invalid', 'jivs-validated', 'jivs-corrected', 'jivs-required'
 *   See {@link jivs-dom/FieldPresentations/ConcreteClasses/LabelPresentation} for more guidance.
 * 
 * Registered with FieldPresentationFactory as presentation name 'SelfNamingLabel'.
 */
export class SelfNamingLabelPresentation<TOptions extends SelfNamingLabelPresentationOptions = SelfNamingLabelPresentationOptions>
    extends LabelPresentation<TOptions>
{
    /**
     * Constructor for the LabelPresentation class.
     * @param element The HTML label or tags used for labels element associated with this presentation.
     * @param options Configuration options for the field presentation, including CSS classes.

     * @param jivsElement The Jivs DOM element associated with this field presentation, if any.
     */
    constructor(element: HTMLElement,
        options?: TOptions,
        jivsElement?: IJivsElement | null
    )
    {
        super(element, options, jivsElement);
    }


    public override getGlobalOptions(): object | undefined
    {
        return this.domServices.options.selfNamingLabel;
    }

    public override init(valueHost: IFieldValueHost): void
    {
        super.init(valueHost);
        this.assignContent();
    }
    /**
     * Resolves the element that should contain the label text and updates its content.
     * @returns 
     */
    public assignContent(): void
    {
        const text = this.getLabelText();
        if (!text)    // null/undefined/emptystring
        {
            return;
        }
        let contentElement = this.presentationElement;
        if (this.options.contentTagSelector)
        {
            contentElement = this.presentationElement.querySelector(this.options.contentTagSelector) as HTMLElement;
            if (!contentElement)
            {
                this.domServices?.loggingFacade.log(LoggingLevel.Error,
                    (facade) => facade.prepareLogDetails('Content element not found for selector: ' + this.options.contentTagSelector, this.element));
                contentElement = this.presentationElement;  // fallback
            }
        }
        if (contentElement)
        {
            contentElement.textContent = text;
        }
    }    
    /**
     * Provides the label text for this field presentation.
     * It defaults to using ValueHost.getLabel() which will localize
     * if ValueHostConfig.labell10n is assigned and localization data for localization key 
     * is available.
     * @returns The label text if available, otherwise null.
     */
    protected getLabelText(): string | null
    {
        return this.valueHost?.getLabel() ?? null;
    }

    /**
     * Updates the presentation to reflect any changes in the current culture.
     */
    public override cultureChanged(): void
    {
        super.cultureChanged();
        this.assignContent();
    }
}
/**
 * For registering this presentation with the FieldPresentationFactory.
 */
export const defaultSelfNamingLabelPresentationName = 'SelfNamingLabel';

/**
 * "Global Options" are for options that can be setup in 
 * globally and supply a default when not overridden in the Presentations options.
 */
export interface SelfNamingLabelPresentationGlobalOptions extends LabelPresentationGlobalOptions
{
    /**
     * The selector for the child element that contains the label text.
     * Should start at the presentation element itself.
     */
    contentTagSelector?: string | null;
}

/**
 * Options specific to the label presentation instance.
 * Includes both the base options and the global options for labels.
 * Only add options here that are used situationally.
 */
export interface SelfNamingLabelPresentationOptions
    extends LabelPresentationOptions, SelfNamingLabelPresentationGlobalOptions
{
}