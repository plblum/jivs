/**
 * Base class for API submitters within the Jivs workflow.
 * 
 * @module jivs-engine/Workflows/AbstractClasses/ApiSubmitterBase
 */
import { LoggingLevel } from '../Interfaces/LoggingService';
import { ISubmission } from '../Interfaces/Submitter';
import { IExternalIssuesConverter, IssueFound } from '../Interfaces/Validation';
import { SubmitterBase } from './SubmitterBase';

/**
 * Base class for workflows built around API submission.
 * The high level workflow has 3 main steps: 
 * - preparing the request. Executed within ApiSubmitterBase.tryResolveValidatedModel
 * - submitting it to the API. Implemented by application logic
 * - handling the response. Executeed within ApiSubmitterBase.applyResponse().
 * 
 * This class has numerous extension points for customizing the workflow at different stages.
 * Most are abstract to ensure the developer provides the necessary implementation for each stage of the workflow.
 * 
 */
export abstract class ApiSubmitterBase extends SubmitterBase
{
    /**
     * The response's structure is determined by the application's API call.
     * While it may be the HTTP Response class with HTTP status codes and headers, 
     * it could also be a custom response object defined by the application.
     * 
     * This function depends on supporting methods that extract relevant information from the response
     * and apply it to the submission object as needed.
     * 
     * This method limits its investigation of the response to jivs-specific purposes.
     * For example, if the HTTP status is not acceptable for capturing validation errors,
     * it will set submission.canProceed=false but will not create an IssueFound to display.
     * 
     * @param submission 
     * @param response 
     */
    public override applyResponse(submission: ISubmission, response: unknown): void
    {
        if (this.isHttpStatusError(submission, response))
        {
            submission.canProceed = false;
            this.logger.message(LoggingLevel.Info, ()=> 'Http status rejected');
            return; // stop further processing if HTTP status is an error
        }
        if (this.handleResponseFailure(submission, response))
        {
            submission.canProceed = false;
            this.logger.message(LoggingLevel.Info, () => 'Response failure detected');
            return;
        }
        if (this.handleIssuesFound(submission, response))
        {
            submission.canProceed = false;  // even if there is only a warning, because we are offering it to the user.
            this.logger.message(LoggingLevel.Info, () => 'Issues found');
        }

    }
    /**
     * Confirm that the http status of the response is acceptable.
     * @param submission The submission object being processed.
     * @param response The response object to evaluate.
     * @returns True if the response is considered acceptable, false otherwise
     * and applyResponse will stop with doNotSave set to true.
     */
    protected isHttpStatusError(submission: ISubmission, response: unknown): boolean
    {
        const status = this.tryGetHttpStatus(response);
        if (status !== null)
            return !this.httpResponseAccepted(status);

        throw new Error('Override isHttpStatusError to handle your response type.');
    }
    /**
     * Utility to extract the HTTP status code from a response object, if available.
     * Anticipates that the fetch() response object may not be available to test
     * response instanceof Response.
     * @param response 
     * @returns 
     */
    protected tryGetHttpStatus(response: unknown): number | null
    {
        if (typeof response === 'object' &&
            response !== null &&
            'status' in response &&
            'statusText' in response &&
            'url' in response &&
            typeof response.status === 'number')
        {
            return response.status;
        }
        return null;
    }
    /**
     * Utility for applyResponse() that checks if the HTTP response status is considered acceptable.
     * The http status codes considered acceptable are defined by acceptedHttpStatusCodes().
     * @param status - The HTTP status code to check for acceptance.
     * @returns True if the status is considered acceptable, false otherwise.
     */

    protected httpResponseAccepted(status: number): boolean
    {
        return this.acceptedHttpStatusCodes().includes(status);
    }

    protected acceptedHttpStatusCodes(): number[]
    {
        return [200, 201, 422];
    }

    /**
     * Evaluates the response for non-validation errors, especially operational failures
     * and unexpected responses.
     * Returns true if a failure was detected and handled, false otherwise.
     * Generally look at the http status and response content to determine if an operational failure occurred.
     * When a failure is detected and you want the pass it through jivs to the user,
     * call applyError() with an Error object to propagate the failure.
     * The Error object does not need to have anything special on it. Its message will be logged
     * and the user will see the error message supplied in JivsServices.settings.submissionWorkflow.errorMessage.
     * @param submission 
     * @param response 
     * @returns True if a failure was detected and handled, false otherwise.
     * The caller will set submission.canProceed to false if a failure is detected.
     */
    protected abstract handleResponseFailure(submission: ISubmission, response: unknown): boolean;

    /**
     * At this point, the response is either no issue or contains issues that need to be presented to the user.
     * This method determines if there are issues by calling extractIssuesFromResponse(). If none are found,
     * there are no issues and the function returns false.
     * If there are issues found, they will be converted into IssueFound object using
     * the IExternalIssuesConverter from createResponseIssuesConverter()
     * and pass them to ValueHostsManager.addExternalIssuesFound, which directs them into the UI.
     * @param submission 
     * @param response 
     * @returns When true, issues were found and handled; false otherwise.
     */
    protected handleIssuesFound(submission: ISubmission, response: unknown): boolean
    {
        let issues = this.extractIssuesFromResponse(response);
        if (issues)
        {
            const issuesConverter = this.createResponseIssuesConverter();
            if (issuesConverter)
            {
                this.valueHostsManager!.addExternalIssuesFound(issues,
                    issuesConverter, false);
            }
            else
            {
                this.valueHostsManager!.addExternalIssuesFound(issues as IssueFound[], false);
            }
            return true;
        }
        return false;
    }

    /**
     * Evaluates the response to determine if there are any issues. 
     * For those found, it return them a structure supported by the IExternalIssuesConverter
     * defined in createResponseIssuesConverter().
     * For none found, it returns null.
     * @param response 
     * @returns An array of issues if any are found, or null if none are found.
     */
    protected abstract extractIssuesFromResponse(response: unknown): unknown[] | null;

    /**
     * Provides conversion between the application's representation of issues and 
     * jivs' IssueFound object.
     * Used by handleIssuesFound() to convert extracted issues into IssueFound objects for the UI.
     * Returns null if the data is already IssueFound objects.
     */
    protected abstract createResponseIssuesConverter(): IExternalIssuesConverter | null;
}