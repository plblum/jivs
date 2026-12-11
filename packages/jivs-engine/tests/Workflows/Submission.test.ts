import { ISubmission, ISubmitter } from '../../src/Interfaces/Submitter';
import { IValueHostsManager } from '../../src/Interfaces/ValueHostsManager';
import { CodingError } from '../../src/Utilities/ErrorHandling';
import { Submission } from '../../src/Workflows/Submission';

/**
 * Records delegation from Submission without implementing the submitter workflow.
 */
class RecordingSubmitter implements ISubmitter
{
    public valueHostsManager: IValueHostsManager | null = null;
    public preparationCalls: ISubmission[] = [];
    public responseCalls: Array<{ submission: ISubmission, response: unknown }> = [];
    public errorCalls: Array<{ submission: ISubmission, error: unknown }> = [];
    public finishCalls: ISubmission[] = [];
    public preparationResult: Promise<void> = Promise.resolve();
    public responseResult: Promise<void> = Promise.resolve();

    public attachValueHostsManager(manager: IValueHostsManager): void
    {
        this.valueHostsManager = manager;
    }

    public startSubmission<TModel = undefined, TContext = undefined>(
        context?: TContext
    ): ISubmission<TModel, TContext>
    {
        throw new Error('Not used by Submission tests.');
    }

    public tryResolveValidatedModel(submission: ISubmission): Promise<void>
    {
        this.preparationCalls.push(submission);
        return this.preparationResult;
    }

    public applyResponse(submission: ISubmission, response: unknown): Promise<void>
    {
        this.responseCalls.push({ submission, response });
        return this.responseResult;
    }

    public applyError(submission: ISubmission, error: unknown): void
    {
        this.errorCalls.push({ submission, error });
    }

    public finish(submission: ISubmission): void
    {
        this.finishCalls.push(submission);
        submission.dispose();
    }
}

/**
 * Creates an attempt and its isolated recording submitter.
 */
function setupSubmission(): {
    testItem: Submission<{ name: string }, { requestId: string }>,
    submitter: RecordingSubmitter
}
{
    let submitter = new RecordingSubmitter();
    let testItem = new Submission<{ name: string }, { requestId: string }>(submitter);
    return { testItem, submitter };
}

// A Submission requires a submitter because it delegates the workflow to it.
describe('Submission.constructor', () => {
    test('rejects a null or undefined submitter', () => {
        expect(() => new Submission(null!)).toThrow(CodingError);
        expect(() => new Submission(null!)).toThrow(/submitter required/);
        expect(() => new Submission(undefined!)).toThrow(/submitter required/);
    });

    test('starts without context, model, error, or a save blocker', () => {
        let { testItem } = setupSubmission();

        expect(testItem.context).toBeUndefined();
        expect(() => testItem.model).toThrow(CodingError);
        expect(() => testItem.model).toThrow(/Model has not been resolved yet/);
        expect(testItem.error).toBeNull();
        expect(testItem.canProceed).toBe(true);
        expect(testItem.isDisposed).toBe(false);
    });
});

// Context belongs to the individual attempt and is available to submitter hooks.
describe('Submission.context', () => {
    test('retains the assigned context and allows it to be replaced or cleared', () => {
        let { testItem } = setupSubmission();
        let first = { requestId: 'first' };
        let second = { requestId: 'second' };

        testItem.context = first;
        expect(testItem.context).toBe(first);
        testItem.context = second;
        expect(testItem.context).toBe(second);
        testItem.context = undefined;
        expect(testItem.context).toBeUndefined();
    });
});

// The prepared model remains available even when a later response blocks saving.
describe('Submission.model', () => {
    test('returns the assigned model by identity, including after saving is blocked', () => {
        let { testItem } = setupSubmission();
        let model = { name: 'Person' };

        testItem.model = model;
        expect(testItem.model).toBe(model);
        testItem.canProceed = false;
        expect(testItem.model).toBe(model);
    });

    test('accepts a falsy model that is not null', () => {
        let submitter = new RecordingSubmitter();
        let testItem = new Submission<number>(submitter);

        testItem.model = 0;
        expect(testItem.model).toBe(0);
    });
});

// The submitter can update the stop signal as the attempt progresses.
describe('Submission.canProceed', () => {
    test('allows the blocker to be set and cleared', () => {
        let { testItem } = setupSubmission();

        testItem.canProceed = false;
        expect(testItem.canProceed).toBe(false);
        testItem.canProceed = true;
        expect(testItem.canProceed).toBe(true);
    });
});

// An operational error is retained on the attempt and blocks the operation.
describe('Submission.error', () => {
    test('records an error, blocks saving, and allows the error to be cleared', () => {
        let { testItem } = setupSubmission();
        let error = new Error('Preparation failed');

        testItem.error = null;
        expect(testItem.canProceed).toBe(true);
        testItem.error = error;
        expect(testItem.error).toBe(error);
        expect(testItem.canProceed).toBe(false);
        testItem.error = null;
        expect(testItem.error).toBeNull();
    });
});

// Preparation is owned by the submitter, which receives the exact attempt.
describe('Submission.tryResolveValidatedModel', () => {
    test('forwards the attempt and waits for submitter preparation', async () => {
        let { testItem, submitter } = setupSubmission();
        let model = { name: 'Person' };
        submitter.preparationResult = Promise.resolve().then(() => {
            testItem.model = model;
        });
        let result = testItem.tryResolveValidatedModel();

        expect(submitter.preparationCalls).toHaveLength(1);
        expect(submitter.preparationCalls[0]).toBe(testItem);
        await expect(result).resolves.toBeUndefined();
        expect(testItem.model).toBe(model);
    });
});

// Response processing is delegated with both the attempt and the original response.
describe('Submission.applyResponse', () => {
    test('forwards the attempt and response and returns the submitter promise', async () => {
        let { testItem, submitter } = setupSubmission();
        let response = { status: 200 };
        let completeResponse!: () => void;
        submitter.responseResult = new Promise(resolve => { completeResponse = resolve; });
        let result = testItem.applyResponse(response);

        expect(result).toBe(submitter.responseResult);
        expect(submitter.responseCalls).toHaveLength(1);
        expect(submitter.responseCalls[0].submission).toBe(testItem);
        expect(submitter.responseCalls[0].response).toBe(response);
        completeResponse();
        await expect(result).resolves.toBeUndefined();
    });

    test('propagates a rejection from the submitter response handler', async () => {
        let { testItem, submitter } = setupSubmission();
        let error = new Error('Response handling failed');
        submitter.responseResult = Promise.reject(error);

        await expect(testItem.applyResponse(null)).rejects.toBe(error);
        expect(submitter.responseCalls[0].submission).toBe(testItem);
        expect(submitter.responseCalls[0].response).toBeNull();
    });
});

// Error handling is synchronous and is delegated with the original error value.
describe('Submission.applyError', () => {
    test('forwards an operational error to the submitter and returns void', () => {
        let { testItem, submitter } = setupSubmission();
        let error = new Error('Request failed');

        expect(testItem.applyError(error)).toBeUndefined();
        expect(submitter.errorCalls).toHaveLength(1);
        expect(submitter.errorCalls[0].submission).toBe(testItem);
        expect(submitter.errorCalls[0].error).toBe(error);
    });

    test('forwards a non-Error value unchanged', () => {
        let { testItem, submitter } = setupSubmission();

        testItem.applyError('request failed');
        expect(submitter.errorCalls[0].submission).toBe(testItem);
        expect(submitter.errorCalls[0].error).toBe('request failed');
    });
});

// Finishing delegates lifecycle ownership to the submitter with the exact attempt.
describe('Submission.finish', () => {
    test('passes the attempt to the submitter, which can dispose it', () => {
        let { testItem, submitter } = setupSubmission();

        expect(testItem.finish()).toBeUndefined();
        expect(submitter.finishCalls).toHaveLength(1);
        expect(submitter.finishCalls[0]).toBe(testItem);
        expect(testItem.isDisposed).toBe(true);
    });
});

// Disposal releases the attempt's references and marks it as disposed.
describe('Submission.dispose', () => {
    test('clears the stored context, model and error', () => {
        let { testItem } = setupSubmission();
        testItem.context = { requestId: 'request' };
        testItem.model = { name: 'Person' };
        testItem.error = new Error('Request failed');

        testItem.dispose();

        expect(testItem.isDisposed).toBe(true);
        expect(testItem.context).toBeUndefined();
        expect(testItem.error).toBeNull();
        expect(() => testItem.model).toThrow(/Model has not been resolved yet/);
    });
});
