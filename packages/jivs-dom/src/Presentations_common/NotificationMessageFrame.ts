/**
 * NotificationMessageFrame provides a way to display static notification messages within a message frame.
 * @module jivs-dom/Presentations_common/ConcreteClasses/NotificationMessageFrame
 */
import type { IFieldValueHost } from '@plblum/jivs-engine/build/Interfaces/FieldValueHost';
import type { IssueFound } from '@plblum/jivs-engine/build/Interfaces/Validation';
import type { IValueHostsManager } from '@plblum/jivs-engine/build/Interfaces/ValueHostsManager';
import { assertNotNull } from '@plblum/jivs-engine/build/Utilities/ErrorHandling';
import { MessageFrameBase, MessageFrameBaseGlobalOptions, MessageFrameBaseOptions } from './MessageFrameBase';

/**
 * Provides a way to show a static notification message within a message frame instead of listing the Issues Found.
 * Use case: In Validation Summary, show a static notification message instead of listing individual issues.
 * For example, "Fix the errors below."
 */
export class NotificationMessageFrame<TOptions extends NotificationMessageFrameOptions = NotificationMessageFrameOptions>
    extends MessageFrameBase<TOptions>
{

    /**
     * Initializes a new instance of the NotificationMessageFrame class.
     * 
     * ## Options
     * contentHtml - The text to show. It can contain HTML. 
     *      Be sure to HTML encode where necessary.
     *      If not supplied, the value is "Fix the errors."
     * contentHtmll10n - The localization key for the contentHtml text.
     * 
     * @param options - The options for configuring the Notification Message Frame.
     */
    constructor(options: TOptions)
    {
        super(options);
    }
    override getOptionDefaults(): Partial<TOptions>
    {
        return {
            ...super.getOptionDefaults(),
            contentHtml: 'Fix the errors.',
            contentHtmll10n: ''
        };
    }
    protected override getGlobalOptions(): object | undefined
    {
        return this.domServices.options.notificationMessageFrame;
    }

    public needsContainerUpdate(): boolean
    {
        return true;
    }

    /**
     * The content text to be displayed. It can contain HTML and expects the source content text 
     * to already be HTML encoded where needed.
     * @param issuesFound 
     * @param valueHostsManager 
     * @param fieldValueHost 
     * @returns 
     */
    protected getContent(issuesFound: IssueFound[], valueHostsManager: IValueHostsManager, fieldValueHost: IFieldValueHost | null): string
    {
        return this.resolveText(this.options.contentHtmll10n!, this.options.contentHtml!, issuesFound, valueHostsManager, fieldValueHost);
    }

    /**
     * Applies the template to the specified container element, replacing tokens with the appropriate content.
     * @param containerElement - The HTML element where the template will be applied.
     * @param issuesFound - The list of issues found. It supports the {Count} token in content. 
     * @param valueHostsManager - The manager for value hosts.
     * @param fieldValueHost - The field value host, if any. If provided, the {Label} token can be used to insert the field's label into the content.
     */
    public override apply(containerElement: HTMLElement, issuesFound: IssueFound[],
        valueHostsManager: IValueHostsManager, fieldValueHost: IFieldValueHost | null): void
    {
        assertNotNull(containerElement, 'containerElement');
        containerElement.innerHTML = this.getContent(issuesFound, valueHostsManager, fieldValueHost);
    }    
}

/**
 * "Global Options" are for options that can be setup in 
 * globally and supply a default when not overridden in the Presentations options.
 */
export interface NotificationMessageFrameGlobalOptions extends MessageFrameBaseGlobalOptions
{

    /**
     * The text to be displayed in the content section. 
     * It can contain HTML and expects the source text to already be HTML encoded where needed.
     */
    contentHtml?: string | null;
    /**
     * The localized text to be displayed in the content section.
     * It can contain HTML and expects the source text to already be HTML encoded where needed.
     * The mapping is setup in the ErrorMessagesService. If not found there for the active culture,
     * it will fall back to contentHtml.
     */
    contentHtmll10n?: string | null;
}
/**
 * Options specific to the presentation instance which includes globals.
 * Only add here options are are used situationally.
 */
export interface NotificationMessageFrameOptions
    extends MessageFrameBaseOptions,
    NotificationMessageFrameGlobalOptions
{

}