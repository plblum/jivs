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
 * - preparing and validating the model. Executed within ApiSubmitterBase.tryResolveValidatedModel
 * - submitting the model to the API. Implemented by application logic
 * - handing the outcome to Jivs. The application passes the API response to applyResponse().
 * 
 * There are several abstract methods that the application must implement to handle the specifics of its API, such as creating the response issues converter and submitting the request.
 * Expect the following to setup your class:
 * - If your model requires additional validation, implement it within the validateBusinessModelWorker() method.
 *   If it does not, validateBusinessModelWorker() must return Promise.resolve(null).
 * - Implement the API submission logic, typically in a method that triggers the request and handles the response.
 *   This is external to the ApiSubmitterBase class and must be implemented by the application.
 *   See the Submission object's workflow for guidance on where it fits.
 * - Prepare and process the response issues for Jivs to consume.
 *      - Implement resolveResponse() to evaluate the Response object and extract validation issues.
 *          - If there are no issues, return null.
 *          - If there are non-validation errors, throw an Error. It will be handled by applyError() which will route it appropriately within Jivs.
 *          - Otherwise, return the extracted validation errors in its native shape.
 *      - Create a converter, inheriting from ExternalIssuesConverterBase, and return it from createResponseIssuesConverter().
 *          It will be used to convert the extracted validation errors into IssueFound objects for Jivs to process.
 */
export abstract class ApiSubmitterBase extends SubmitterBase
{
    /**
     * Applies the server's validation errors, already extracted from the response by the application.
     * 
     * Jivs blocks progression based on the presence of IssueFound objects, so:
     * - null or undefined means there are no issues. submission.canProceed is not changed.
     * - Any other value is converted into IssueFound objects using the converter from
     *   createResponseIssuesConverter() and applied to the ValueHostsManager as issues
     *   not determined locally. If there are issues, submission.canProceed becomes false,
     *   even if there are only warnings, because they are offered to the user.
     *   If conversion produces no issues, submission.canProceed is unchanged.
     * 
     * Operational failures (HTTP 500, network errors, unrecognized responses) do not belong here.
     * Pass an Error to applyError() instead, which presents the configured failure issue.
     * 
     * @param submission 
     * @param response - The application's API response to be processed.
     * It is often a fetch Response object, but it can be any shape.
     * When it is a fetch Response object, it should be the raw response from the API call,
     * requiring await response.json() or similar to extract the data.

     * @param errorData The server's validation errors in the structure supported by
     * createResponseIssuesConverter(), or null when there are none.
     * If createResponseIssuesConverter() returns null, it must be an array of IssueFound objects.
     */
    public override async applyResponse(submission: ISubmission, response: unknown): Promise<void>
    {
        const errorData = await this.resolveResponse(submission, response);
        if (errorData != null && this.handleIssuesFound(submission, errorData))
        {
            submission.canProceed = false;
            this.logger.message(LoggingLevel.Info, () => 'Issues found');
            return;
        }
        this.logger.message(LoggingLevel.Debug, () => 'No issues found');
    }

    /**
     * Resolves the raw API response into data for Jivs:
     * - No errors: Return null.
     * - Validation errors: Return the error data in its native form to Jivs. Later we'll use a Converter for Jivs to consume it.
     * - Any HTTP status that does not reflect a successful call: throw an Error.
     * - Any information on the response that indicates a non-validation error: throw an Error.
     * 
     * Example:
     * ```ts
     * // Example implementation
     * // In this API, all API calls return HTTP 200 when successful, even if there are validation errors.
     * protected async resolveResponse(submission: ISubmission, response: unknown): Promise<unknown | null> {
     *      if (response.status !== 200)
     *          throw new Error(`Unexpected HTTP status ${response.status}`);
     *      
     *      const body: ApiResponse = await response.json();
     *      if (body.success || body.errors?.length === 0)
     *          return Promise.resolve(null);
     *      return Promise.resolve(body.errors);
     * }
     * interface ApiError {
     *     code: string;
     *     message: string;
     * }
     * 
     * type ApiResponse = {
     *    success: boolean;
     *    errors?: ApiError[];
     *    model?: any;
     * };
     * ```
     * 
     * @param submission The submission instance being processed.
     * @param response The application's API response to be resolved into error data.
     */
    protected abstract resolveResponse(submission: ISubmission, response: unknown): Promise<unknown | null>;

    /**
     * Converts the errors into IssueFound objects using the IExternalIssuesConverter
     * from createResponseIssuesConverter() and passes them to
     * ValueHostsManager.addExternalIssuesFound, which directs them into the UI.
     * Override to support a different contract, such as a Jivs Validation Payload.
     * An override must report whether it found issues so applyResponse can decide
     * whether to block progression.
     * @param submission - The submission being processed.
     * @param errorData - The application's error data, never null or undefined.
     * @returns True when one or more issues were found; false otherwise.
     */
    protected handleIssuesFound(submission: ISubmission, errorData: unknown): boolean
    {
        const issuesConverter = this.createResponseIssuesConverter();
        const issues = issuesConverter
            ? issuesConverter.convert(errorData as string | unknown[] | object, this.valueHostsManager!)
            : errorData as IssueFound[];
        if (issues.length === 0)
            return false;
        this.valueHostsManager!.addExternalIssuesFound(issues, false);
        return true;
    }

    /**
     * Provides conversion between the application's representation of issues and 
     * jivs' IssueFound object.
     * Used by handleIssuesFound() to convert the errorData passed to applyResponse().
     * Returns null if the data is already IssueFound objects.
     */
    protected abstract createResponseIssuesConverter(): IExternalIssuesConverter | null;
}
