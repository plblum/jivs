/**
 * Represents a single submission attempt in the submission workflow.
 * 
 * @module jivs-engine/Workflows/ConcreteClasses/Submission
 */

import { ISubmission, ISubmitter } from '../Interfaces/Submitter';
import { assertNotNull, CodingError } from '../Utilities/ErrorHandling';

/**
 * @inheritdoc jivs-engine/Types/Submitter!ISubmission
 */
export class Submission<TModel = unknown, TContext = unknown>
    implements ISubmission<TModel, TContext>
{
    constructor(submitter: ISubmitter)
    {
        assertNotNull(submitter, 'submitter');
        this._submitter = submitter;
    }
    protected get submitter(): ISubmitter
    {
        return this._submitter;
    }
    private _submitter: ISubmitter;

    /**
     * Provides an application specific context object that exposes information
     * used within the ISubmitter implementation.
     * For example, it could be an object with a writer property that holds the IWriter instance
     * used by the ISubmitter implementation during the submission process.
     * A context is optional and will be undefined if not provided.
     */
    public get context(): TContext | undefined
    {
        return this._context;
    }
    public set context(context: TContext | undefined)
    {
        this._context = context;
    }
    private _context: TContext | undefined = undefined;
    /**
     * The resolved model after calling tryResolveValidatedModel. 
     * Save it instead of any you may have created because it represents the validated and 
     * resolved model for this submission attempt.
     * Throws until a model has been resolved; it remains
     * available after a later response blocks the attempt.
     */
    public get model(): TModel
    {
        if (this._model === null) {
            throw new CodingError('Model has not been resolved yet.');
        }
        return this._model;
    }
    public set model(model: TModel)
    {
        this._model = model;
    }
    private _model: TModel | null = null;

    /**
     * True when the application may continue to the next step of this attempt,
     * such as sending the request before the response or running its success
     * action afterward. False when Jivs or the response contract says to stop.
     * When starting a submission, it may immediately be false because another
     * submission is already in progress.
     */
    public get canProceed(): boolean
    {
        return this._canProceed;
    }
    public set canProceed(value: boolean)
    {
        this._canProceed = value;
    }
    private _canProceed: boolean = true;

    /**
     * Error caught by a Jivs-owned submission operation, or null when none
     * was caught. Errors handled inside manager validation are not repeated here.
     */
    public get error(): Error | null
    {
        return this._error;
    }
    public set error(error: Error | null)
    {
        this._error = error;
        if (error) {
            this.canProceed = false;
        }
    }
    private _error: Error | null = null;

    /**
     * Runs the pre-submission validation and preparation steps.
     * 1. ValueHostsManager.validate() - Values within jivs are validated
     * 2. Create the model from ValueHostsManager
     * 3. Optional business logic validation using the model.
     * 
     * Failures caught by submission preparation resolve with canProceed=false and
     * a failure issue. Manager validation retains its own error handling.
     */
    public tryResolveValidatedModel(): Promise<void>
    {
        return this.submitter.tryResolveValidatedModel(this);
    }

    /**
     * The steps that process the response for an API call. It is ignored when
     * using an HTTP form call.
     * Apply the application's API response contract and any validation issues.
     * The application owns the request and its success action.
     * 
     * @param response - The application's API response to be processed.
     * It is often a fetch Response object, but it can be any shape.
     * When it is a fetch Response object, it should be the raw response from the API call,
     * requiring await response.json() or similar to extract the data.
     */
    public applyResponse(response: unknown): Promise<void>
    {
        return this.submitter.applyResponse(this, response);
    }

    /**
     * Record an operational error from the application's API call.
     * Response extraction is application-owned. This synchronous handler
     * blocks saving and must not throw.
     */
    public applyError(error: unknown): void
    {
        this.submitter.applyError(this, error);
    }

    /**
     * Finish this attempt after the API operation or native post.
     * The Submitter releases the guard only if this attempt owns it.
     */
    public finish(): void
    {
        this.submitter.finish(this);
    }

    public get isDisposed(): boolean
    {
        return this._disposed;
    }

    private _disposed: boolean = false;
    public dispose(): void
    {
        this._disposed = true;
        this._submitter = null as any;
        this._error = null;
        this._model = null;
        this._context = undefined;
    }
}