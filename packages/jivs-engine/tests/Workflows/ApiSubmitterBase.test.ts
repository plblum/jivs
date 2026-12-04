import { LoggingLevel } from '../../src/Interfaces/LoggingService';
import { ISubmission } from '../../src/Interfaces/Submitter';
import { IExternalIssuesConverter, IssueFound, ValidationSeverity } from '../../src/Interfaces/Validation';
import { IValueHostsManager } from '../../src/Interfaces/ValueHostsManager';
import { TestingLoggingService } from '../../src/Support/TestingLoggingService';
import { Submission } from '../../src/Workflows/Submission';
import { ApiSubmitterBase } from '../../src/Workflows/ApiSubmitterBase';
import { finishPartialFieldValueHostConfig } from '../TestSupport/FieldValueHostTestFunctions';
import { setupValueHostsManager } from '../TestSupport/ValueHostsManagerTestFunctions';

/**
 * Supplies configurable response hooks while exposing protected status helpers for focused tests.
 */
class TestApiSubmitterBase extends ApiSubmitterBase
{
    public failureDetected = false;
    public failureCalls: Array<{ submission: ISubmission, response: unknown }> = [];
    public extractedIssues: unknown[] | null = null;
    public extractionCalls: unknown[] = [];
    public responseIssueConverter: IExternalIssuesConverter | null = null;

    public publicify_acceptedHttpStatusCodes(): number[]
    {
        return super.acceptedHttpStatusCodes();
    }

    public publicify_httpResponseAccepted(status: number): boolean
    {
        return super.httpResponseAccepted(status);
    }

    public publicify_isHttpStatusError(submission: ISubmission, response: unknown): boolean
    {
        return super.isHttpStatusError(submission, response);
    }

    public publicify_tryGetHttpStatus(response: unknown): number | null
    {
        return super.tryGetHttpStatus(response);
    }

    protected validateBusinessModelWorker(_submission: ISubmission, _model: object): Promise<unknown | null>
    {
        return Promise.resolve(null);
    }

    protected createBusinessIssueConverter(_submission: ISubmission): IExternalIssuesConverter | null
    {
        return null;
    }

    protected override handleResponseFailure(submission: ISubmission, response: unknown): boolean
    {
        this.failureCalls.push({ submission, response });
        return this.failureDetected;
    }

    protected override extractIssuesFromResponse(response: unknown): unknown[] | null
    {
        this.extractionCalls.push(response);
        return this.extractedIssues;
    }

    protected override createResponseIssuesConverter(): IExternalIssuesConverter | null
    {
        return this.responseIssueConverter;
    }
}

/**
 * Accepts HTTP 204 to verify that subclasses can customize the status policy.
 */
class AcceptNoContentApiSubmitter extends TestApiSubmitterBase
{
    protected override acceptedHttpStatusCodes(): number[]
    {
        return [204];
    }
}

/**
 * Uses an application-specific response flag instead of the default HTTP-like status shape.
 */
class CustomResponseApiSubmitter extends TestApiSubmitterBase
{
    protected override isHttpStatusError(_submission: ISubmission, response: unknown): boolean
    {
        if (typeof response === 'object' &&
            response !== null &&
            'isHttpError' in response &&
            typeof response.isHttpError === 'boolean')
        {
            return response.isHttpError;
        }
        return super.isHttpStatusError(_submission, response);
    }
}

/**
 * Converts one raw server response to a configured IssueFound list and records the input.
 */
class RecordingResponseIssueConverter implements IExternalIssuesConverter
{
    public inputs: Array<string | unknown[] | object> = [];
    public issues: IssueFound[] = [];

    public convert(externalErrors: string | unknown[] | object, _valueHostsManager: IValueHostsManager): IssueFound[]
    {
        this.inputs.push(externalErrors);
        return this.issues;
    }
}

/**
 * Creates an HTTP-like response object with the properties required by the default status check.
 * The response body is intentionally omitted because ApiSubmitterBase does not read it.
 */
function createHttpResponse(status: number): { status: number, statusText: string, url: string }
{
    return {
        status,
        statusText: 'Test status',
        url: 'https://example.test/submit'
    };
}

/**
 * Creates an attached API submitter, a real manager with a field for server issues, and a logger.
 * @param testItem The submitter to attach; defaults to the standard configurable test subclass.
 */
function setupApiSubmitter(testItem: TestApiSubmitterBase = new TestApiSubmitterBase())
{
    let { services, valueHostsManager } = setupValueHostsManager([
        finishPartialFieldValueHostConfig({ name: 'Name', initialValue: 'Ada' })
    ]);
    let logger = new TestingLoggingService(LoggingLevel.Debug);
    services.loggingService = logger;
    valueHostsManager.setSubmitter(testItem);
    logger.clearAll();
    let submission = new Submission(testItem);
    return { testItem, valueHostsManager, submission, logger };
}

/**
 * Verifies the exact diagnostic emitted by an ApiSubmitterBase response-blocking path.
 */
function expectInfoLog(
    logger: TestingLoggingService,
    testItem: TestApiSubmitterBase,
    message: string
): void
{
    let entries = logger.captured.filter(entry => entry.feature === 'Submitter');
    expect(entries).toHaveLength(1);
    expect(entries[0]).toEqual(expect.objectContaining({
        message,
        feature: 'Submitter',
        type: testItem.constructor.name,
        typeAsString: testItem.constructor.name,
        level: LoggingLevel.Info
    }));
    expect(entries[0].category).toBeUndefined();
    expect(entries[0].data).toBeUndefined();
}

/**
 * Verifies that synchronous response processing stops on failures and issues, and permits success only
 * when the response hooks find neither.
 */
describe('ApiSubmitterBase.applyResponse', () => {
    test('leaves an accepted response with no extracted issues saveable and does not log', () => {
        let { testItem, valueHostsManager, submission, logger } = setupApiSubmitter();
        let response = createHttpResponse(200);

        testItem.applyResponse(submission, response);

        expect(submission.canProceed).toBe(true);
        expect(testItem.failureCalls).toEqual([{ submission, response }]);
        expect(testItem.extractionCalls).toEqual([response]);
        expect(valueHostsManager.getIssuesForField('Name')).toBeNull();
        expect(logger.captured.filter(entry => entry.feature === 'Submitter')).toEqual([]);
    });

    test('blocks and logs when the application response-failure hook returns true', () => {
        let { testItem, valueHostsManager, submission, logger } = setupApiSubmitter();
        let response = createHttpResponse(200);
        testItem.failureDetected = true;

        testItem.applyResponse(submission, response);

        expect(submission.canProceed).toBe(false);
        expect(testItem.failureCalls).toEqual([{ submission, response }]);
        expect(testItem.extractionCalls).toEqual([]);
        expect(valueHostsManager.getIssuesForField('Name')).toBeNull();
        expectInfoLog(logger, testItem, 'Response failure detected');
    });

    test('blocks and logs when non-null warning issues are applied', () => {
        let { testItem, valueHostsManager, submission, logger } = setupApiSubmitter();
        let response = createHttpResponse(200);
        let warning: IssueFound = {
            valueHostName: 'Name',
            errorMessage: 'Please confirm this value.',
            severity: ValidationSeverity.Warning
        };
        testItem.extractedIssues = [warning];

        testItem.applyResponse(submission, response);

        expect(submission.canProceed).toBe(false);
        expect(valueHostsManager.getIssuesForField('Name')).toEqual([
            expect.objectContaining(warning)
        ]);
        expectInfoLog(logger, testItem, 'Issues found');
    });

    test('blocks and logs when the extracted issue array is empty', () => {
        let { testItem, submission, logger } = setupApiSubmitter();
        testItem.extractedIssues = [];

        testItem.applyResponse(submission, createHttpResponse(200));

        expect(submission.canProceed).toBe(false);
        expectInfoLog(logger, testItem, 'Issues found');
    });

    test('applies IssueFound values directly when no response converter is supplied', () => {
        let { testItem, valueHostsManager, submission } = setupApiSubmitter();
        let issue: IssueFound = {
            valueHostName: 'Name',
            errorMessage: 'The value was rejected.',
            doNotSave: true
        };
        testItem.extractedIssues = [issue];

        testItem.applyResponse(submission, createHttpResponse(200));

        expect(valueHostsManager.getIssuesForField('Name')).toEqual([
            expect.objectContaining(issue)
        ]);
        expect(submission.canProceed).toBe(false);
    });

    test('converts external server errors with the supplied response converter', () => {
        let { testItem, valueHostsManager, submission } = setupApiSubmitter();
        let externalErrors = [{ message: 'Rejected' }];
        let issue: IssueFound = {
            valueHostName: 'Name',
            errorMessage: 'The value was rejected.',
            doNotSave: true
        };
        let converter = new RecordingResponseIssueConverter();
        converter.issues = [issue];
        testItem.extractedIssues = externalErrors;
        testItem.responseIssueConverter = converter;

        testItem.applyResponse(submission, createHttpResponse(200));

        expect(converter.inputs).toEqual([externalErrors]);
        expect(valueHostsManager.getIssuesForField('Name')).toEqual([
            expect.objectContaining(issue)
        ]);
        expect(submission.canProceed).toBe(false);
    });

    test('does not replace a pre-existing block when no issues are extracted', () => {
        let { testItem, submission } = setupApiSubmitter();
        submission.canProceed = false;

        testItem.applyResponse(submission, createHttpResponse(200));

        expect(submission.canProceed).toBe(false);
    });

    test('rejects an unrecognized response without calling later hooks or logging', () => {
        let { testItem, submission, logger } = setupApiSubmitter();
        let response = { status: 200 };

        expect(() => testItem.applyResponse(submission, response))
            .toThrow('Override isHttpStatusError to handle your response type.');

        expect(submission.canProceed).toBe(true);
        expect(testItem.failureCalls).toEqual([]);
        expect(testItem.extractionCalls).toEqual([]);
        expect(logger.captured.filter(entry => entry.feature === 'Submitter')).toEqual([]);
    });

    test('processes a successful no-issue response without a manager or logger', () => {
        let testItem = new TestApiSubmitterBase();
        let submission = new Submission(testItem);
        let response = createHttpResponse(200);

        expect(() => testItem.applyResponse(submission, response)).not.toThrow();

        expect(submission.canProceed).toBe(true);
        expect(testItem.failureCalls).toEqual([{ submission, response }]);
        expect(testItem.extractionCalls).toEqual([response]);
    });

    test('uses the subclass accepted-status list when applying a response', () => {
        let testItem = new AcceptNoContentApiSubmitter();
        let { submission, logger } = setupApiSubmitter(testItem);
        let response = createHttpResponse(204);

        testItem.applyResponse(submission, response);

        expect(submission.canProceed).toBe(true);
        expect(testItem.failureCalls).toEqual([{ submission, response }]);
        expect(testItem.extractionCalls).toEqual([response]);
        expect(logger.captured.filter(entry => entry.feature === 'Submitter')).toEqual([]);
    });

    test('uses an overridden status check for an application-specific response shape', () => {
        let testItem = new CustomResponseApiSubmitter();
        let { submission, logger } = setupApiSubmitter(testItem);
        let response = { isHttpError: false, outcome: 'success' };

        testItem.applyResponse(submission, response);

        expect(submission.canProceed).toBe(true);
        expect(testItem.failureCalls).toEqual([{ submission, response }]);
        expect(testItem.extractionCalls).toEqual([response]);
        expect(logger.captured.filter(entry => entry.feature === 'Submitter')).toEqual([]);
    });

    test('rejects a response status before failure and issue hooks, logs, and issues', () => {
        let { testItem, valueHostsManager, submission, logger } = setupApiSubmitter();
        let response = createHttpResponse(500);
        testItem.failureDetected = true;
        testItem.extractedIssues = [{
            valueHostName: 'Name',
            errorMessage: 'A warning from the response.',
            severity: ValidationSeverity.Warning
        }];

        testItem.applyResponse(submission, response);

        expect(submission.canProceed).toBe(false);
        expect(testItem.failureCalls).toEqual([]);
        expect(testItem.extractionCalls).toEqual([]);
        expect(valueHostsManager.getIssuesForField('Name')).toBeNull();
        expectInfoLog(logger, testItem, 'Http status rejected');
    });
});

/**
 * Verifies the structural HTTP-status contract without requiring the global Fetch Response class.
 */
describe('ApiSubmitterBase HTTP status helpers', () => {
    test('uses the default accepted status list and accepts only its members', () => {
        let testItem = new TestApiSubmitterBase();

        expect(testItem.publicify_acceptedHttpStatusCodes()).toEqual([200, 201, 422]);
        expect(testItem.publicify_httpResponseAccepted(200)).toBe(true);
        expect(testItem.publicify_httpResponseAccepted(201)).toBe(true);
        expect(testItem.publicify_httpResponseAccepted(422)).toBe(true);
        expect(testItem.publicify_httpResponseAccepted(500)).toBe(false);
    });

    test('extracts numeric status from an object with all required HTTP-like members', () => {
        let testItem = new TestApiSubmitterBase();

        expect(testItem.publicify_tryGetHttpStatus(createHttpResponse(204))).toBe(204);
    });

    test('extracts status from HTTP-like members inherited through the response prototype', () => {
        let testItem = new TestApiSubmitterBase();
        let response = Object.create({
            status: 201,
            statusText: 'Created',
            url: 'https://example.test/submit'
        });

        expect(testItem.publicify_tryGetHttpStatus(response)).toBe(201);
    });

    test('returns null when the response is null, primitive, incomplete, or has a non-numeric status', () => {
        let testItem = new TestApiSubmitterBase();
        let responses: unknown[] = [
            null,
            undefined,
            200,
            '200',
            {},
            { status: 200 },
            { status: 200, statusText: 'OK' },
            { status: 200, url: 'https://example.test' },
            { status: '200', statusText: 'OK', url: 'https://example.test' }
        ];

        for (let response of responses)
            expect(testItem.publicify_tryGetHttpStatus(response)).toBeNull();
    });

    test('classifies accepted and rejected status objects using the configured list', () => {
        let testItem = new TestApiSubmitterBase();
        let submission = new Submission(testItem);

        expect(testItem.publicify_isHttpStatusError(submission, createHttpResponse(422))).toBe(false);
        expect(testItem.publicify_isHttpStatusError(submission, createHttpResponse(500))).toBe(true);
    });

    test('requires an override when the application response has no recognized HTTP status shape', () => {
        let testItem = new TestApiSubmitterBase();
        let submission = new Submission(testItem);

        expect(() => testItem.publicify_isHttpStatusError(submission, { status: 200 }))
            .toThrow('Override isHttpStatusError to handle your response type.');
    });
});
