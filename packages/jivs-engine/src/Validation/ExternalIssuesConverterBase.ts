import { IExternalIssuesConverter, IssueFound } from '../Interfaces/Validation';
import { IValueHostsManager } from '../Interfaces/ValueHostsManager';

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
        const issues = this.toIssuesFound(externalErrors, valueHostsManager);
        for (const issue of issues)
            this.cleanupIssueFound(issue, valueHostsManager);
        return issues;
    }

    /**
     * Create an IssueFound for each external error provided.
     * Property values will be processed later using these rules:
     * - errorCode: mapping from mapErrorCode property. If not found, it will remain unchanged.
     * - errorMessage: common intake localizes, resolves tokens, and prepares output later.
     * @param externalErrors 
     * @param valueHostsManager 
     */
    protected abstract toIssuesFound(externalErrors: string | unknown | object,
        valueHostsManager: IValueHostsManager): Array<IssueFound>;

    /**
     * Reviews an converted IssueFound before it enters common external-issue intake.
     *
     * Common intake now owns localization, token resolution, and output preparation,
     * so this base implementation intentionally makes no changes. Subclasses may
     * override this hook to apply converter-specific cleanup.
     * @param issue - IssueFound produced by {@link toIssuesFound}.
     * @param valueHostsManager - Manager that supplied the conversion request.
     * @returns The IssueFound, unchanged unless an override replaces or adjusts it.
     */
    protected cleanupIssueFound(
        issue: IssueFound,
        valueHostsManager: IValueHostsManager
    ): IssueFound
    {
        return issue;
    }
}