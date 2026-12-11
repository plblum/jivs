import { LoggingLevel } from '../../src/Interfaces/LoggingService';
import { ISubmission } from '../../src/Interfaces/Submitter';
import { IExternalIssuesConverter, IssueFound, ValidateOptions, ValidationSeverity } from '../../src/Interfaces/Validation';
import { IValueHostsManager } from '../../src/Interfaces/ValueHostsManager';
import { createJivsServicesForTesting } from '../../src/Support/createJivsServicesForTesting';
import { TestingLoggingService } from '../../src/Support/TestingLoggingService';
import { ApiSubmitterBase } from '../../src/Workflows/ApiSubmitterBase';
import { Submission } from '../../src/Workflows/Submission';
import { finishPartialFieldValueHostConfig } from '../TestSupport/FieldValueHostTestFunctions';
import { MockValueHostsManager } from '../TestSupport/mocks';
import { setupValueHostsManager } from '../TestSupport/ValueHostsManagerTestFunctions';

class TestApiSubmitterBase extends ApiSubmitterBase
{
    public responseIssueConverter: IExternalIssuesConverter | null = null;
    public converterRequests = 0;
    public responseCalls: Array<{ submission: ISubmission, response: unknown }> = [];
    public responseWorker: (submission: ISubmission, response: unknown) => Promise<unknown | null> =
        async (_submission, response) => response;

    protected validateBusinessModelWorker(_submission: ISubmission, _model: object): Promise<unknown | null>
    {
        return Promise.resolve(null);
    }

    protected createBusinessIssueConverter(_submission: ISubmission): IExternalIssuesConverter | null
    {
        return null;
    }

    protected resolveResponse(submission: ISubmission, response: unknown): Promise<unknown | null>
    {
        this.responseCalls.push({ submission, response });
        return this.responseWorker(submission, response);
    }

    protected createResponseIssuesConverter(): IExternalIssuesConverter | null
    {
        this.converterRequests++;
        return this.responseIssueConverter;
    }
}

/** Records manager requests without changing validation state. */
class RecordingValueHostsManager extends MockValueHostsManager
{
    public issueCalls: Array<{
        errors: string | unknown[] | object | null,
        converterOrLocal: IExternalIssuesConverter | boolean,
        localOrOptions: boolean | ValidateOptions | undefined
    }> = [];
    public result = false;

    public override addExternalIssuesFound(
        errors: string | unknown[] | object,
        converter: IExternalIssuesConverter,
        determinedLocally: boolean,
        options?: ValidateOptions
    ): boolean;
    public override addExternalIssuesFound(
        errors: IssueFound[] | null,
        determinedLocally: boolean,
        options?: ValidateOptions
    ): boolean;
    public override addExternalIssuesFound(
        errors: string | unknown[] | object | null,
        converterOrLocal: IExternalIssuesConverter | boolean,
        localOrOptions?: boolean | ValidateOptions,
        _options?: ValidateOptions
    ): boolean
    {
        this.issueCalls.push({ errors, converterOrLocal, localOrOptions });
        return this.result;
    }
}

/** Records the exact data and manager passed to the response converter. */
class RecordingResponseIssueConverter implements IExternalIssuesConverter
{
    public calls: Array<{ errors: string | unknown[] | object, manager: IValueHostsManager }> = [];
    public issues: IssueFound[] = [];
    public error: Error | null = null;

    public convert(errors: string | unknown[] | object, manager: IValueHostsManager): IssueFound[]
    {
        this.calls.push({ errors, manager });
        if (this.error)
            throw this.error;
        return this.issues;
    }
}

/** Replaces response handling to exercise the protected extension point. */
class CustomIssuesApiSubmitter extends TestApiSubmitterBase
{
    public found = false;
    public calls: Array<{ submission: ISubmission, errorData: unknown }> = [];

    protected override handleIssuesFound(submission: ISubmission, errorData: unknown): boolean
    {
        this.calls.push({ submission, errorData });
        return this.found;
    }
}

/** Creates an attached submitter with a recording manager and an unchained logger. */
function setupApiSubmitter(testItem: TestApiSubmitterBase = new TestApiSubmitterBase())
{
    let services = createJivsServicesForTesting();
    let logger = new TestingLoggingService(LoggingLevel.Debug);
    services.loggingService = logger;
    let valueHostsManager = new RecordingValueHostsManager(services);
    valueHostsManager.setSubmitter(testItem);
    logger.clearAll();
    let submission = new Submission(testItem);
    return { testItem, valueHostsManager, submission, logger, services };
}

/** Verifies the complete Submitter log entry, independent of collaborator logging. */
function expectSubmitterLog(
    logger: TestingLoggingService,
    testItem: TestApiSubmitterBase,
    message: string,
    level: LoggingLevel
): void
{
    let entries = logger.captured.filter(entry => entry.feature === 'Submitter');
    expect(entries).toHaveLength(1);
    expect(entries[0]).toEqual(expect.objectContaining({
        message,
        feature: 'Submitter',
        type: testItem.constructor.name,
        typeAsString: testItem.constructor.name,
        level
    }));
    expect(entries[0].category).toBeUndefined();
    expect(entries[0].data).toBeUndefined();
    expect(entries[0].identity).toBeUndefined();
}

/** Verifies that only issues reported by the response hook block the current attempt. */
describe('ApiSubmitterBase.applyResponse', () => {
    test.each([null, undefined])('leaves the attempt unchanged and skips conversion for %s data', async errorData => {
        let { testItem, valueHostsManager, submission, logger } = setupApiSubmitter();
        let converter = new RecordingResponseIssueConverter();
        testItem.responseIssueConverter = converter;

        await testItem.applyResponse(submission, errorData);

        expect(submission.canProceed).toBe(true);
        expect(testItem.converterRequests).toBe(0);
        expect(converter.calls).toEqual([]);
        expect(valueHostsManager.issueCalls).toEqual([]);
        expectSubmitterLog(logger, testItem, 'No issues found', LoggingLevel.Debug);
    });

    test('does not unblock an already blocked attempt when no issues are found', async () => {
        let { testItem, submission, logger } = setupApiSubmitter();
        submission.canProceed = false;

        await testItem.applyResponse(submission, null);

        expect(submission.canProceed).toBe(false);
        expectSubmitterLog(logger, testItem, 'No issues found', LoggingLevel.Debug);
    });

    test('skips conversion when a raw response resolves to no issues', async () => {
        let { testItem, valueHostsManager, submission, logger } = setupApiSubmitter();
        let response = { status: 200 };
        testItem.responseWorker = async () => null;

        await testItem.applyResponse(submission, response);

        expect(testItem.responseCalls).toEqual([{ submission, response }]);
        expect(testItem.converterRequests).toBe(0);
        expect(valueHostsManager.issueCalls).toEqual([]);
        expect(submission.canProceed).toBe(true);
        expectSubmitterLog(logger, testItem, 'No issues found', LoggingLevel.Debug);
    });

    test('does not apply an empty IssueFound array or block the attempt', async () => {
        let { testItem, valueHostsManager, submission, logger } = setupApiSubmitter();

        await testItem.applyResponse(submission, []);

        expect(testItem.converterRequests).toBe(1);
        expect(valueHostsManager.issueCalls).toEqual([]);
        expect(submission.canProceed).toBe(true);
        expectSubmitterLog(logger, testItem, 'No issues found', LoggingLevel.Debug);
    });

    test('does not apply or block when the converter produces no issues', async () => {
        let { testItem, valueHostsManager, submission, logger } = setupApiSubmitter();
        let converter = new RecordingResponseIssueConverter();
        let errorData = { errors: [] };
        testItem.responseIssueConverter = converter;

        await testItem.applyResponse(submission, errorData);

        expect(converter.calls).toEqual([{ errors: errorData, manager: valueHostsManager }]);
        expect(valueHostsManager.issueCalls).toEqual([]);
        expect(submission.canProceed).toBe(true);
        expectSubmitterLog(logger, testItem, 'No issues found', LoggingLevel.Debug);
    });

    test('preserves an existing block when conversion produces no issues', async () => {
        let { testItem, valueHostsManager, submission, logger } = setupApiSubmitter();
        let converter = new RecordingResponseIssueConverter();
        testItem.responseIssueConverter = converter;
        submission.canProceed = false;

        await testItem.applyResponse(submission, { errors: [] });

        expect(converter.calls).toHaveLength(1);
        expect(valueHostsManager.issueCalls).toEqual([]);
        expect(submission.canProceed).toBe(false);
        expectSubmitterLog(logger, testItem, 'No issues found', LoggingLevel.Debug);
    });

    test('applies a warning directly as an external issue and blocks even when manager state is unchanged', async () => {
        let { testItem, valueHostsManager, submission, logger } = setupApiSubmitter();
        let warning: IssueFound = {
            valueHostName: 'Name',
            errorMessage: 'Please confirm this value.',
            severity: ValidationSeverity.Warning
        };
        let issues = [warning];

        await testItem.applyResponse(submission, issues);

        expect(valueHostsManager.issueCalls).toEqual([{
            errors: issues, converterOrLocal: false, localOrOptions: undefined
        }]);
        expect(valueHostsManager.issueCalls[0].errors).toBe(issues);
        expect(submission.canProceed).toBe(false);
        expectSubmitterLog(logger, testItem, 'Issues found', LoggingLevel.Info);
    });

    test.each([
        ['serialized errors', '{"errors":["Rejected"]}'],
        ['an error array', [{ message: 'Rejected' }]],
        ['an error object', { errors: ['Rejected'] }]
    ])('converts %s once and applies the resulting issues', async (_description, errorData) => {
        let { testItem, valueHostsManager, submission, logger } = setupApiSubmitter();
        let converter = new RecordingResponseIssueConverter();
        converter.issues = [{ valueHostName: 'Name', errorMessage: 'Rejected' }];
        testItem.responseIssueConverter = converter;

        await testItem.applyResponse(submission, errorData);

        expect(converter.calls).toEqual([{ errors: errorData, manager: valueHostsManager }]);
        expect(valueHostsManager.issueCalls).toEqual([{
            errors: converter.issues, converterOrLocal: false, localOrOptions: undefined
        }]);
        expect(valueHostsManager.issueCalls[0].errors).toBe(converter.issues);
        expect(submission.canProceed).toBe(false);
        expectSubmitterLog(logger, testItem, 'Issues found', LoggingLevel.Info);
    });

    test('propagates converter failures without applying issues or logging a successful outcome', async () => {
        let { testItem, valueHostsManager, submission, logger } = setupApiSubmitter();
        let converter = new RecordingResponseIssueConverter();
        let error = new Error('Unrecognized server errors');
        converter.error = error;
        testItem.responseIssueConverter = converter;

        await expect(testItem.applyResponse(submission, { errors: 'invalid' })).rejects.toBe(error);
        expect(valueHostsManager.issueCalls).toEqual([]);
        expect(submission.canProceed).toBe(true);
        expect(logger.captured.filter(entry => entry.feature === 'Submitter')).toEqual([]);
    });

    test('uses the overridden hook result to decide whether to block', async () => {
        let testItem = new CustomIssuesApiSubmitter();
        let { valueHostsManager, submission, logger } = setupApiSubmitter(testItem);
        let errorData = { payload: 'example' };

        await testItem.applyResponse(submission, errorData);
        expect(testItem.calls).toEqual([{ submission, errorData }]);
        expect(submission.canProceed).toBe(true);
        expectSubmitterLog(logger, testItem, 'No issues found', LoggingLevel.Debug);

        logger.clearAll();
        testItem.found = true;
        await testItem.applyResponse(submission, errorData);
        expect(testItem.calls).toEqual([{ submission, errorData }, { submission, errorData }]);
        expect(testItem.converterRequests).toBe(0);
        expect(valueHostsManager.issueCalls).toEqual([]);
        expect(submission.canProceed).toBe(false);
        expectSubmitterLog(logger, testItem, 'Issues found', LoggingLevel.Info);
    });

    test('waits for the response hook and converts its result rather than the original response', async () => {
        let { testItem, valueHostsManager, submission, logger } = setupApiSubmitter();
        let response = { status: 200 };
        let errorData = { errors: ['Rejected'] };
        let converter = new RecordingResponseIssueConverter();
        converter.issues = [{ valueHostName: 'Name', errorMessage: 'Rejected' }];
        testItem.responseIssueConverter = converter;
        let resolveResponse!: (result: unknown) => void;
        testItem.responseWorker = () => new Promise(resolve => { resolveResponse = resolve; });

        let result = testItem.applyResponse(submission, response);

        expect(testItem.responseCalls).toEqual([{ submission, response }]);
        expect(testItem.responseCalls[0].submission).toBe(submission);
        expect(testItem.responseCalls[0].response).toBe(response);
        expect(converter.calls).toEqual([]);
        expect(valueHostsManager.issueCalls).toEqual([]);
        expect(submission.canProceed).toBe(true);

        resolveResponse(errorData);
        await expect(result).resolves.toBeUndefined();
        expect(converter.calls).toEqual([{ errors: errorData, manager: valueHostsManager }]);
        expect(converter.calls[0].errors).toBe(errorData);
        expect(valueHostsManager.issueCalls).toEqual([{
            errors: converter.issues, converterOrLocal: false, localOrOptions: undefined
        }]);
        expect(submission.canProceed).toBe(false);
        expectSubmitterLog(logger, testItem, 'Issues found', LoggingLevel.Info);
    });

    test('propagates a response hook rejection without converting or logging an outcome', async () => {
        let { testItem, valueHostsManager, submission, logger } = setupApiSubmitter();
        let error = new Error('Response could not be read');
        testItem.responseWorker = async () => { throw error; };

        await expect(testItem.applyResponse(submission, { status: 500 })).rejects.toBe(error);

        expect(testItem.converterRequests).toBe(0);
        expect(valueHostsManager.issueCalls).toEqual([]);
        expect(submission.canProceed).toBe(true);
        expect(logger.captured.filter(entry => entry.feature === 'Submitter')).toEqual([]);
    });
});

/** Verifies a Submission routes response issues through a real manager as external issues. */
describe('ApiSubmitterBase.applyResponse with ValueHostsManager', () => {
    test('applies a converted warning to the field and keeps the attempt on the current page', async () => {
        let { services, valueHostsManager } = setupValueHostsManager([
            finishPartialFieldValueHostConfig({ name: 'Name', initialValue: 'Ada' })
        ]);
        let logger = new TestingLoggingService(LoggingLevel.Debug);
        services.loggingService = logger;
        let testItem = new TestApiSubmitterBase();
        let converter = new RecordingResponseIssueConverter();
        converter.issues = [{
            valueHostName: 'Name',
            errorMessage: 'Please confirm this value.',
            severity: ValidationSeverity.Warning
        }];
        testItem.responseIssueConverter = converter;
        valueHostsManager.setSubmitter(testItem);
        let submission = new Submission(testItem);
        let response = { status: 200 };
        let errorData = { warning: 'Please confirm this value.' };
        testItem.responseWorker = async () => errorData;
        logger.clearAll();

        await submission.applyResponse(response);

        expect(testItem.responseCalls).toEqual([{ submission, response }]);
        expect(converter.calls).toEqual([{ errors: errorData, manager: valueHostsManager }]);
        expect(valueHostsManager.getIssuesForField('Name')).toEqual([
            expect.objectContaining({
                valueHostName: 'Name',
                errorMessage: 'Please confirm this value.',
                severity: ValidationSeverity.Warning,
                doNotSave: false
            })
        ]);
        expect(submission.canProceed).toBe(false);
        expectSubmitterLog(logger, testItem, 'Issues found', LoggingLevel.Info);
    });
});
