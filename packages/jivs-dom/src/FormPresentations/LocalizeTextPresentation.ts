/**
 * Provides a form presentation for localized text.
 * @module jivs-dom/FormPresentations/ConcreteClasses/LocalizeTextPresentation
 */

import type { IValueHostsManager } from '@plblum/jivs-engine/build/Interfaces/ValueHostsManager';
import { LoggingLevel } from '@plblum/jivs-engine/build/Interfaces/LoggingService';
import { FormPresentationBase, FormPresentationBaseOptions } from './FormPresentationBase';

/**
 * The attribute containing the localization key on the installed element.
 */
export const localizeKeyAttribute = 'data-jivs-localizekey'; // eslint-disable-line @typescript-eslint/naming-convention

/**
 * The default factory registration name for LocalizeTextPresentation.
 */
export const defaultLocalizeTextPresentationName = 'LocalizeText'; // eslint-disable-line @typescript-eslint/naming-convention

/**
 * Localizes the text content of a form element from its `data-jivs-localizekey` attribute.
 *
 * During `init()`, the key is resolved through ErrorMessagesService using the manager's
 * active culture. A missing or empty key logs an Error; a null or empty localization result
 * leaves the existing content unchanged. A nonempty result replaces the presentation
 * element's `textContent` and removes its existing child content.
 *
 * Text is assigned directly, without HTML interpretation or token resolution. Validation
 * updates do not refresh it, and changing the culture does not automatically update it.
 * This presentation does not localize input values.
 *
 * The factory registers this presentation as `LocalizeText` for `ElementRole.localize`.
 * 
 * ## CSS Classes
 *
 * - `jivs-localize-text`: Applied to the presentation element to indicate it is a localized text presentation.
 */
export class LocalizeTextPresentation extends FormPresentationBase<FormPresentationBaseOptions>
{
    protected override getGlobalOptions(): object | undefined
    {
        return undefined;
    }

    protected override gatherPersistentClasses(list: string[]): void
    {
        super.gatherPersistentClasses(list);
        list.push('jivs-localize-text');
    }

    /**
     * Initializes the presentation and localizes its content.
     * @param valueHostsManager - The manager supplying the active culture and localization service.
     */
    public override init(valueHostsManager: IValueHostsManager): void
    {
        super.init(valueHostsManager);
        this.assignContent();
    }

    /**
     * Reads the key from the installed element and applies a localized result, if available.
     * Subclasses may override this step to customize how the content is assigned.
     */
    protected assignContent(): void
    {
        const key = this.element.getAttribute(localizeKeyAttribute);
        if (!key)
        {
            this.domServices.loggingFacade.log(LoggingLevel.Error, facade =>
                facade.prepareLogDetails(
                    `Missing or empty ${ localizeKeyAttribute } attribute.`,
                    this.element,
                    null,
                    this
                ));
            return;
        }

        const services = this.valueHostsManager.services;
        const cultureId = this.valueHostsManager.behaviors.activeCultureId!;
        const text = services.errorMessagesService.localize(cultureId, key, null);
        if (text !== null && text !== '')
            this.presentationElement.textContent = text;
    }

    /**
     * Validation state does not affect localized text.
     */
    protected override applyCore(): void
    {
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
