import { JivsEnvironment } from '../Interfaces/JivsServices';
import { IExternalIssuesConverter, IssueFound } from '../Interfaces/Validation';
import { IValueHostsManager } from '../Interfaces/ValueHostsManager';
import { encodeHtml } from '../Services/HtmlMessageTokenResolverService';

/**
 * Abstract base class for implementing external issues converters.
 * Provides a template for converting external errors into internal IssueFound representations.
 * 
 * It supplies access to the JivsServices in the services property
 */
export abstract class ExternalIssuesConverterBase implements IExternalIssuesConverter
{
    public convert(
        externalErrors: string | unknown[] | object,
        valueHostsManager: IValueHostsManager
    ): IssueFound[]
    {
        let issues = this.toIssuesFound(externalErrors, valueHostsManager);
        for( let issue of issues)
        {
            this.cleanupIssueFound(issue, valueHostsManager);
        }
        return issues;

    }

    /**
     * Create an IssueFound for each external error provided.
     * Property values will be processed later using these rules:
     * - errorCode: mapping from mapErrorCode property. If not found, it will remain unchanged.
     * - errorMessage: will be HTML encoded if the environment is not the server.
     * @param externalError 
     * @param valueHostsManager 
     */
    protected abstract toIssuesFound(externalError: string | unknown | object,
        valueHostsManager: IValueHostsManager): Array<IssueFound>;

    /**
     * Reviews the properties of the IssueFound and performs any necessary cleanup or adjustments based on the value hosts manager.
     * - errorCode: no change. Required
     * - errorMessage: gets HTML encoded when the environment is not the server.
     * @param issue 
     * @param valueHostsManager 
     */
    protected cleanupIssueFound(issue: IssueFound, valueHostsManager: IValueHostsManager): IssueFound
    {
        const services = valueHostsManager.services;
        // revise error messages through the ErrorMessagesService.
        if (issue.errorCode)
        {
            let temp = services.errorMessagesService.getErrorMessage(valueHostsManager.behaviors.activeCultureId!,
                issue.errorCode, null);
            if (temp)
                issue.errorMessage = temp;
            temp = services.errorMessagesService.getSummaryMessage(valueHostsManager.behaviors.activeCultureId!,
                issue.errorCode, null);
            if (temp)
                issue.summaryMessage = temp;

        }
        // determine if encoding is needed
        if (services.settings.environment !== JivsEnvironment.Server)
        {
            if (typeof issue.errorMessage === 'string' && issue.errorMessage)
                issue.errorMessage = encodeHtml(issue.errorMessage);
            if (typeof issue.summaryMessage === 'string' && issue.summaryMessage)
                issue.summaryMessage = encodeHtml(issue.summaryMessage);
        }
        return issue;
    }
}