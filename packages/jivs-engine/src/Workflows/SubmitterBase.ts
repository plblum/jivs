/**
 * Base class for submitters that implements common functionality for ISubmitter.
 * 
 * @module jivs-engine/Workflows/AbstractClasses/SubmitterBase
 */

import { IJivsServices } from '../Interfaces/JivsServices';
import { WriterOptions } from '../Interfaces/ReaderAndWriter';
import { ISubmission, ISubmitter } from '../Interfaces/Submitter';
import { IssueFound, ValidateOptions, ValidationRunOutcome, ValidationState } from '../Interfaces/Validation';
import { IValueHost } from '../Interfaces/ValueHost';
import { IValueHostsManager } from '../Interfaces/ValueHostsManager';
import { ModelWriter } from '../ReaderWriter/Writer_classes';
import { assertNotNull, CodingError, ensureError } from '../Utilities/ErrorHandling';
import { LoggingFacade } from '../Utilities/LoggingFacade';
import { ErrorIssuesConverter } from '../Validation/ErrorIssuesConverter';
import { ChangeTracker } from '../ValueHosts/ChangeTracker';
import { IExternalIssuesConverter } from './../Interfaces/Validation';
import { Submission } from './Submission';

/**
 * Provides a base implementation for ISubmitter.
 * It builds out the tryResolveValidatedModel fully, and leaves response handling to the derived classes
 * because not all workflows delegate response handling to an ISubmitter. 
 * (For example HTTP form post)
 * 
 * Important design strategy:
 * Workflows are built around steps that are often expected to be coded by the user.
 * Any steps where the user might provide custom logic is abstract instead of having a default handler
 * to ensure that the user is explicitly aware of and responsible for implementing the custom logic.
 */
export abstract class SubmitterBase implements ISubmitter
{
    constructor() {
    }

    public attachValueHostsManager(manager: IValueHostsManager): void {
        if (this._valueHostsManager) {
            throw new CodingError('Already attached.');
        }
        this._valueHostsManager = manager;
    }

    public get valueHostsManager(): IValueHostsManager | null {
        return this._valueHostsManager;
    }
    protected _valueHostsManager: IValueHostsManager | null = null;
    protected get services(): IJivsServices {
        if (!this._valueHostsManager) {
            throw new CodingError('ValueHostsManager not attached.');
        }
        return this._valueHostsManager.services;
    }
    /**
     * Provides an API for logging, sending entries to the loggingService.
     */
    protected get logger(): LoggingFacade
    {
        if (!this._logger)
            this._logger = new LoggingFacade(this.services.loggingService,
                'Submitter', this, null, false);
        return this._logger;
    }
    private _logger: LoggingFacade | null = null;
    /**
     * Only one submission is tracked at a time.
     * Any attempts to startSubmission while another submission is being tracked will
     * create one with canProceed set to false.
     */
    private _trackedSubmission: ISubmission | null = null;

    /**
     * Creates a new Submission instance. It becomes the tracked guard owner
     * only when no other submission is active; otherwise it starts blocked.
     * @param context - Optional application specific context information for this submission attempt.
     * The context will be assigned to submission.context for use by the customized methods in the 
     * ISubmitter implementation.
     * For example, it could be an object with a writer property that holds the IWriter instance 
     * used by the ISubmitter implementation during the submission process.
     */
    public startSubmission<TModel = undefined, TContext = undefined>(context?: TContext): ISubmission<TModel, TContext>
    {
        assertNotNull(this._valueHostsManager, 'ValueHostsManager not attached.');
        const submission = new Submission<TModel, TContext>(this);
        submission.context = context;
        if (this._trackedSubmission) {
            submission.canProceed = false;
        }
        else 
        {
            this._trackedSubmission = submission;
        }
        return submission;
    }
//#region Pre-submission validation    
    /**
     * Runs the pre-submission validation and preparation steps for the given submission.
     * Handles using ValuesHostManager.validate() to perform validation on the value hosts before building the model.
     * Then offloads optional business logic validation using the model.
     * If all is fine, it provides the model back to the submission object and leaves submission.canProceed as true.
     * If there are validation errors, submission.canProceed will be set to false and the ui will have
     * any issues found from either the value hosts validation or the business logic validation.
     * 
     * The validation process returns immediately if canProceed is false or error is set.
     * Call once per submission; repeated calls are a programming error and are not guarded.
     * It observes each ValueHost's changeCounter at each step
     * looking for changes to ensure the model is built from the most up-to-date values.
     * It restarts the preparation process if it detects that the values have changed during validation or model building.
     * 
     * @param submission 
     * @returns A promise that resolves when the validation and preparation process is complete.
     * It lacks a payload because the submission object itself carries the necessary state and 
     * results of the validation and preparation process.
     */
    public async tryResolveValidatedModel(submission: ISubmission): Promise<void>
    {
        return new Promise<void>(async (resolve, reject) =>
        {
            if (!submission.canProceed || submission.error != null)
            {
                resolve();
                return;
            }

            try
            {
                const valueHosts = Array.from(this.valueHostsManager?.enumerateValueHosts() ?? []) as Array<IValueHost>;
                const changeTracker = new ChangeTracker(valueHosts);
                let maxAttempts = Math.max(this.services.settings.submissionWorkflow.maxPreparationRetries, 0) + 1;
                for (let attempt = 0; attempt < maxAttempts; attempt++)
                {
                    const attemptSuccessful = await this.processOneAttempt(submission, changeTracker);
                    if (attemptSuccessful)
                    {
                        resolve();
                        return;
                    }
                }

                throw new Error('Maximum preparation attempts reached.');
                         
            }
            catch (error)
            {
                this.applyError(submission, error);
                resolve();
            }
        });
    }

    /**
     * Processes one attempt at validating and preparing the submission.
     * Returns a boolean indicating whether the attempt was successful and no further retries are needed.   
     * @param submission 
     * @param changeTracker 
     * @returns When true, the attempt was completed, with no further retries needed. 
     * When false, the attempt should be retried.
     */
    protected async processOneAttempt(submission: ISubmission, changeTracker: ChangeTracker): Promise<boolean>
    {
        submission.canProceed = true;
        // 1. Perform value hosts validation
        let validationState = await this.validateValueHosts(submission);
        if (validationState.runOutcome === ValidationRunOutcome.Obsolete)
        {
            changeTracker.refresh();
            return false;
        }
        if (validationState.runOutcome !== ValidationRunOutcome.Completed || validationState.doNotSave)
        {
            submission.canProceed = false;
            return true;
        }
        if (changeTracker.inputChanged())
        {
            changeTracker.refresh();
            return false;
        }
        // 2. Resolve the model from the value hosts
        let model = this.resolveModel(submission);
        submission.model = model;

        // 3. Validate the business model
        await this.validateBusinessModel(submission, model);
        if (submission.error == null && changeTracker.inputChanged())
        { // error takes precedence over input changes, but canProceed does not because it reflects out-of-date data.
            changeTracker.refresh();
            return false;
        }
        return true;
    }
    /**
     * Invokes the validation process for the value hosts associated with the submission.
     * @param submission 
     * @returns 
     */
    protected async validateValueHosts(submission: ISubmission): Promise<ValidationState>
    {
        return await this.valueHostsManager!.validate(this.resolveValidateOptions(submission));
    }
    /**
     * Provides the validation options used by ValueHostsManager.validate().
     * By default, this provides an object that indicates all validation options are their defaults.
     * @param submission 
     * @returns 
     */
    protected resolveValidateOptions(submission: ISubmission): ValidateOptions
    {
        return {};
    }

    /**
     * Resolves the model for the given submission by creating an empty model and populating it using the ModelWriter.
     * A model's properties are always expected to come from ValueHosts, and not from other sources.
     * 
     * Subclasses may override this when there is a different way to move data from
     * ValueHostsManager into the model. However, ModelWriter generally handles this task well.
     * By default, the contain for the model is a plain object. If you need a different structure, 
     * override the emptyModel() method accordingly.
     * ModelWriter takes options that can be set via the resolveWriterOptions() method.
     * @param submission The submission instance for which the model is being resolved.
     * @returns The resolved model object.
     */
    protected resolveModel(submission: ISubmission): object
    {
        let model = this.emptyModel();
        new ModelWriter(this.valueHostsManager!, model, this.resolveWriterOptions(submission)).write();
        return model;
    }
    /**
     * Creates an empty model object that will be populated by the ModelWriter.
     * This class returns an empty plain object by default.
     * Subclasses can override this to provide a different initial structure for the model.
     * @returns An empty model object.
     */
    protected emptyModel(): object
    {
        return {};
    }

    /**
     * Support for the default resolveModel implementation which uses the ModelWriter.
     * It supports options from the WriterOptions object.
     * 
     * @param submission 
     * @returns WriterOptions
     */
    protected resolveWriterOptions(submission: ISubmission): WriterOptions
    {
        return {} as WriterOptions;
    }

    /**
     * Run optional business model validation.
     * If supported, override validateBusinessModelWorker to implement custom business model validation logic.
     * Any validation errors will be converted to IssueFound objects and delivered
     * to the UI through the standard issue reporting mechanism.
     * Once complete, the submission.canProceed flag will be set accordingly based on the validation results.
     * @param submission The submission instance being validated.
     * @param model The resolved model object to validate.
     * @returns A promise that resolves when the validation is complete.
     */
    protected async validateBusinessModel(submission: ISubmission, model: object): Promise<void>
    {
        try
        {
            const issues = await this.validateBusinessModelWorker(submission, model);
            if (issues)
            {
                let converter = this.createBusinessIssueConverter(submission);
                if (converter)
                    this.valueHostsManager?.addExternalIssuesFound(issues, converter, true);
                else
                    this.valueHostsManager?.addExternalIssuesFound(issues as Array<IssueFound>, true);
                submission.canProceed = !this.valueHostsManager!.doNotSave; // because a single IssueFound with severity = warning can affect the overall save decision
            }
        }
        catch (error)
        {
            this.applyError(submission, error);
        }
    }

    /**
     * Override to implement custom business model validation logic.
     * It must check aspects of the model that were not covered by the ValueHostsManager
     * and ensure that all business rules and constraints are satisfied.
     * If not needed, implement to return Promise.resolve().
     * 
     * The task is to return a structure representing validation issues found in the model
     * or null which means no issues found. That structure is converted into IssueFound objects
     * using the IExternalIssuesConverter interface supplied by the application
     * in the createBusinessIssueConverter, or if it is already an array of IssueFound objects, 
     * it will be used directly.
     * 
     * @param submission The submission instance being validated.
     * @param model The resolved model object to validate.
     * @returns A promise that resolves when the validation is complete.
     */ // NOTE: Intentionally abstract to enforce implementation in derived classes.
    protected abstract validateBusinessModelWorker(submission: ISubmission, model: object): Promise<unknown | null>;

    /**
     * Supports validateBusinessModelWorker's validation issues found structure
     * by creating an appropriate external issues converter instance.
     * The data structure returned by validateBusinessModelWorker will be processed using this converter.
     * If the structure is actually an array of IssueFound objects, return null.
     * 
     * If you do not support business model validation, implement to return null.
     * 
     * @param submission The submission instance for which the external issues converter is being created.
     * @returns An instance of IExternalIssuesConverter or null if the structure is an array of IssueFound objects.
     */
    protected abstract createBusinessIssueConverter(submission: ISubmission): IExternalIssuesConverter | null;


//#endregion pre-submission validation
    /**
     * Processes the application's API response for the given submission.
     * Applies the application's API response contract and any validation issues.
     * The application owns the request and its success action.
     * 
     * An API call will implement this. An HTTP form call never supplies its response,
     * and so this method will simply return Promise.resolve().
     * 
     * @param submission The submission instance to apply the response to.
     * @param response - The application's API response to be processed.
     * It is often a fetch Response object, but it can be any shape.
     * When it is a fetch Response object, it should be the raw response from the API call,
     * requiring await response.json() or similar to extract the data.

     */
    public abstract applyResponse(submission: ISubmission, response: unknown): Promise<void>;

    /**
     * Report any thrown error or operational (non-validation) error encountered during the submission process.
     * It is converted into an IssueFound with a more user friendly message,
     * ensuring that technical and internal details are abstracted from the user.
     * 
     * This function uses the external issues converter created by createErrorIssueConverter 
     * to transform the error into an IssueFound. By default, it uses ErrorIssueConverter for handling Error objects.
     * 
     * It is synchronous and must not throw. It does not extract or process responses.
     * It also logs an LoggingLevel.Error message for the encountered error, but just enough
     * to follow a jivs log. The application should still handle the error appropriately, including
     * logging it according to application standards.
     * @param submission 
     * @param error 
     */
    public applyError(submission: ISubmission, error: unknown): void
    {
        if (error == null)
        {
            error = new Error('Unknown error');
        }
        submission.error = ensureError(error);
        this.logger.error(submission.error);
        const converter = this.createErrorIssueConverter(submission);
        this.valueHostsManager?.addExternalIssuesFound(error!, converter, true)
    }
    /**
     * Supports applyError to convert its payload --- error --- into an IssueFound.
     * The premise is that ExternalIssuesConverterBase already handles html encoding and localization
     * based on error code. We provide ErrorIssueConverter as a concrete implementation for handling Error objects
     * by replacing the error's message with our more user friendly one in 
     * JivsServices.settings.submissionWorkflow.failureErrorCode and failureErrorMessage.
     * 
     * Note that IExternalIssuesConverters return an array of IssueFound objects when converting external issues.
     * So even if this is setup for a single Error object, the converter should return an array of IssueFound objects.
     * 
     * @param submission The submission instance for which the external issues converter is being created.
     * @returns An instance of IExternalIssuesConverter or null if the structure is an array of IssueFound objects.
     */
    protected createErrorIssueConverter(submission: ISubmission): IExternalIssuesConverter
    {
        return new ErrorIssuesConverter();
    }


    /**
     * Releases the tracked submission if it matches the provided submission and disposes it.
     * @param submission 
     * @returns 
     */
    public finish(submission: ISubmission): void
    {
        if (submission.isDisposed) {
            return;
        }
        if (this._trackedSubmission === submission) {
            this._trackedSubmission = null;
        }
        submission.dispose();
    }

}