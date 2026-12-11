/**
 * Defines the types around the Submitter interface and related constructs.
 * 
 * @module jivs-engine/Types/Submitter
 */

import { IValueHostsManager } from './ValueHostsManager';

/**
 * Submission is a workflow that handles the process of submitting data, including validation, 
 * transformation, and final dispatch to the appropriate endpoint or service.
 * 
 * As a workflow, it involves predictable steps and stages that ensure data is correctly processed 
 * and submitted according to the defined rules and requirements.
 * 
 * At its most basic level:
 * 1. Something invokes submission. At this point, ValueHostsManager already has the values from all editors,
 * as they are interactively updated by the form editors.
 * 2. Execute validation for all the values managed by the ValueHostsManager to ensure they meet the defined rules.
 *    `ValueHostsManager.validate()`.
 * 3. If validation fails (ValidationState.doNotSave = true), the submission process is halted and no data is saved.
 * 4. Transform the data into a model.
 * 5. Perform business logic validation against the model if needed.
 * 6. If validation fails, the submission process is halted and no data is saved.
 * 7. The user supplies code that submits the transformed and validated data to the appropriate endpoint or service.
 *    They handle a variety of tasks at this point, such as ensuring the server does the same validations,
 *    handling validation and operational errors, and providing IssueFound objects back to the client
 *    where they are handed to Jivs through ValueHostsManager.addExternalIssuesFound or fromValidationPayload.
 * 
 * The ISubmitter interface defines the contract for objects that handle the submission process.
 * It has several implementations to address various use cases:
 * - SubmitterBase - Core implementing only what jivs-engine supplies: the validation prior to actual submission.
 *   It wraps its work in the tryResolveValidatedModel method.
 * - ApiSubmitterBase - Extends SubmitterBase to handle submissions specifically to API endpoints, 
 *   which have a predictable response for which we've supplied another part of the workflow through
 *   its applyResponse method, which processes the API response and integrates it into the submission workflow.
 * - NodeJsApiSubmitterBase - Extends ApiSubmitterBase to handle API submissions specifically in a Node.js environment, 
 *   where applyResponse expects data to be passed into ValueHostsManager.fromValidationPayload.
 * 
 * There is a single Submitter per ValueHostsManager because submission can be invoked from multiple points
 * at the same time. Only one submission process should be active for a given ValueHostsManager to avoid conflicts and ensure data integrity.
 * 
 * Thus when starting a submission, we create a Submission object to reflect the context of the current submission process.
 * The developer works with it like this:
 * 
 * ```ts
 * vhm.setSubmitter(new PersonSubmitter()); // installed up front with the ValueHostsManager
 * ```
 * ```ts
 * const submission = vhm.startSubmission<Person>(applicationContext);
 * try {
 *     if (!submission.canProceed)
 *         return;
 *     await submission.tryResolveValidatedModel();
 *     if (!submission.canProceed) {
 *         // finally releases any guard owned by this attempt.
 *         return;
 *     }
 * 
 *     const response = await savePerson(submission.model); // app specific function
 *     await submission.applyResponse(response);
 *     if (submission.canProceed)
 *         showSaved(submission.model);    // app specific function
 * }
 * catch (error) {
 *     submission.applyError(error);
 * }
 * finally {
 *     submission.finish();
 * }
 * ```
 */
export interface ISubmitter
{
    /**
     * Attaches the manager. Called by ValueHostsManager.setSubmitter().
     * A submitter already attached to another manager cannot be attached again.
     */
    attachValueHostsManager(manager: IValueHostsManager): void;
    /**
     * The one its attached to.
     */
    readonly valueHostsManager: IValueHostsManager | null;

    /**
     * Creates a new attempt for ValueHostsManager.startSubmission().
     * Tracks that ISubmission object until its finished with the finish() function.
     * 
     * TModel must agree with the configured submitter.
     * The type argument is not checked at runtime. Throws if no manager is attached.
     * Correct installation through ValueHostsManager.setSubmitter() is the caller's responsibility.
     * 
     * @param context - Optional application specific context information for this submission attempt.
     * It will reside in ISubmission.context for use by the customized methods
     * you introduce in your ISubmitter. For example, it could be an object with a writer property 
     * that holds the IWriter instance used by the ISubmitter implementation during the submission process.
     */
    startSubmission<TModel = undefined, TContext = undefined>(context?: TContext): ISubmission<TModel, TContext>;

    /**
     * Runs the pre-submission validation and preparation steps.
     * 1. ValueHostsManager.validate() - Values within jivs are validated
     * 2. Create the model from ValueHostsManager
     * 3. Optional business logic validation using the model.
     * 
     * Failures caught by submission preparation resolve with canProceed=false and
     * a failure issue. Manager validation retains its own error handling.
     */
    tryResolveValidatedModel(submission: ISubmission): Promise<void>;

    /**
     * The steps that process the response.
     * Apply the validation errors the application extracted from its API response.
     * The application owns the request, the response contract, and its success action.
     * 
     * An API call will implement this. An HTTP form call never supplies its response,
     * and so this method will simply return Promise.resolve().
     * 
     * @param response - The application's API response to be processed.
     * It is often a fetch Response object, but it can be any shape.
     * When it is a fetch Response object, it should be the raw response from the API call,
     * requiring await response.json() or similar to extract the data.
     */
    applyResponse(submission: ISubmission, response: unknown): Promise<void>;

    /**
     * Record an operational error from the application's API call.
     * Response extraction is application-owned. This synchronous handler
     * blocks saving and must not throw.
     */
    applyError(submission: ISubmission, error: unknown): void;

    /**
     * Finish and dispose this attempt after the API operation or native post.
     * Release the shared guard only if this attempt owns it.
     */
    finish(submission: ISubmission): void;    
}

/**
 * The interface representing a single submission attempt.
 * You get this from ISubmitter.startSubmission() before starting an actual submission.
 * Then use its methods to prepare, validate, and submit the model instead of ISubmitter.
 * 
 * The Model is created for you as part of tryResolveValidatedModel().
 * Save it instead of any you may have created because it represents the validated and 
 * resolved model for this submission attempt.
 */
export interface ISubmission<TModel = unknown, TContext = unknown>
{
    /**
     * Provides an application specific context object that exposes information
     * used within the ISubmitter implementation.
     * For example, it could be an object with a writer property that holds the IWriter instance
     * used by the ISubmitter implementation during the submission process.
     * A context is optional and will be undefined if not provided.
     */
    context: TContext | undefined;
    /**
     * The resolved model after calling tryResolveValidatedModel. 
     * Save it instead of any you may have created because it represents the validated and 
     * resolved model for this submission attempt.
     * Throws until a model has been resolved; it remains
     * available after a later response blocks the attempt.
     */
    model: TModel;
    
    /** 
     * True when the application may continue to the next step of this attempt,
     * such as sending the request before the response or running its success
     * action afterward. False when Jivs or the response contract says to stop.
     * When starting a submission, it may immediately be false because another
     * submission is already in progress.
     */
    canProceed: boolean;

    /**
     * Error caught by a Jivs-owned submission operation, or null when none
     * was caught. Errors handled inside manager validation are not repeated here.
     */
    error: Error | null;

    /**
     * Runs the pre-submission validation and preparation steps. Call once
     * per submission; repeated calls are a programming error.
     * Calls upon ISubmitter.tryResolveValidatedModel() to perform the actual preparation and validation steps.
     */
    tryResolveValidatedModel(): Promise<void>;

    /**
     * The steps that process the response.
     * Apply the validation errors the application extracted from its API response.
     * The application owns the request, the response contract, and its success action.
     * Calls upon ISubmitter.applyResponse() to handle the errors.
     * 
     * An API call will implement this. An HTTP form call never supplies its response,
     * and so this method will simply return Promise.resolve().
     * 
     * @param response - The application's API response to be processed.
     * It is often a fetch Response object, but it can be any shape.
     * When it is a fetch Response object, it should be the raw response from the API call,
     * requiring await response.json() or similar to extract the data.

     */
    applyResponse(response: unknown): Promise<void>;

    /**
     * Record an operational error from the application's API call.
     * Response extraction is application-owned. This synchronous handler
     * blocks saving and must not throw.
     * Calls upon ISubmitter.applyError() to handle the error.
     */
    applyError(error: unknown): void;

    /**
     * Finish and dispose this attempt after the API operation or native post.
     * Calls upon ISubmitter.finish(); only the guard-owning attempt releases
     * the shared guard.
     */
    finish(): void;    

    readonly isDisposed: boolean;
    dispose(): void;
}

/** 
 * Settings used to configure the behavior of submission workflows.
 */
export interface SubmissionWorkflowSettings
{
    /**
     * Maximum stale-preparation retries after the initial pass.
     * The default is five. This does not retry the application's request.
     * 
     * "Stale preparation" refers to the situation where the values being prepared 
     * for submission have changed during the asynchronous resolution process.
     * 
     * A call to Submitter.tryResolveValidatedModel() runs asynchronously. 
     * The user may be still editing the value hosts while the preparation is in progress,
     * changing the values that are being prepared for submission.
     * We don't want to build a model based on stale values, and we may prefer 
     * to retry the preparation until the values are stable or the maximum retries are reached.
     */
    maxPreparationRetries: number;

    /**
     * Operational errors are reported as IssueFound objects but do not reflect
     * the details behind the operational error because such details may be sensitive or irrelevant to the user.
     * So we substitute a general failure message for the user instead of exposing the raw error details.
     * This is the error code used for this message. It gets assigned to IssueFound.errorCode.
     * Error code used to localize the general workflow failure message
     * through ErrorMessagesService.
     * Defaults to 'OperationalFailure'
     */
    failureErrorCode: string;

    /** 
     * Operational errors are replaced with a general failure message for the user.
     * This is a companion to failureErrorCode.
     * 
     * Fallback message when no localized failure message is available. 
     * Defaults to 'An unexpected error occurred. Please try again later.'
     */
    failureErrorMessage: string;
}