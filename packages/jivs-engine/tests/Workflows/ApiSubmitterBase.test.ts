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

    protected validateBusinessModelWorker(_submission: ISubmission, _model: object): Promise<unknown | null>
    {
        return Promise.resolve(null);
    }

    protected createBusinessIssueConverter(_submission: ISubmission): IExternalIssuesConverter | null
    {
        return null;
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
    test.each([null, undefined])('leaves the attempt unchanged and skips conversion for %s data', errorData => {
        let { testItem, valueHostsManager, submission, logger } = setupApiSubmitter();
        let converter = new RecordingResponseIssueConverter();
        testItem.responseIssueConverter = converter;

        testItem.applyResponse(submission, errorData);

        expect(submission.canProceed).toBe(true);
        expect(testItem.converterRequests).toBe(0);
        expect(converter.calls).toEqual([]);
        expect(valueHostsManager.issueCalls).toEqual([]);
        expectSubmitterLog(logger, testItem, 'No issues found', LoggingLevel.Debug);
    });

    test('does not unblock an already blocked attempt when no issues are found', () => {
        let { testItem, submission, logger } = setupApiSubmitter();
        submission.canProceed = false;

        testItem.applyResponse(submission, null);

        expect(submission.canProceed).toBe(false);
        expectSubmitterLog(logger, testItem, 'No issues found', LoggingLevel.Debug);
    });

    test('does not apply an empty IssueFound array or block the attempt', () => {
        let { testItem, valueHostsManager, submission, logger } = setupApiSubmitter();

        testItem.applyResponse(submission, []);

        expect(testItem.converterRequests).toBe(1);
        expect(valueHostsManager.issueCalls).toEqual([]);
        expect(submission.canProceed).toBe(true);
        expectSubmitterLog(logger, testItem, 'No issues found', LoggingLevel.Debug);
    });

    test('does not apply or block when the converter produces no issues', () => {
        let { testItem, valueHostsManager, submission, logger } = setupApiSubmitter();
        let converter = new RecordingResponseIssueConverter();
        let errorData = { errors: [] };
        testItem.responseIssueConverter = converter;

        testItem.applyResponse(submission, errorData);

        expect(converter.calls).toEqual([{ errors: errorData, manager: valueHostsManager }]);
        expect(valueHostsManager.issueCalls).toEqual([]);
        expect(submission.canProceed).toBe(true);
        expectSubmitterLog(logger, testItem, 'No issues found', LoggingLevel.Debug);
    });

    test('preserves an existing block when conversion produces no issues', () => {
        let { testItem, valueHostsManager, submission, logger } = setupApiSubmitter();
        let converter = new RecordingResponseIssueConverter();
        testItem.responseIssueConverter = converter;
        submission.canProceed = false;

        testItem.applyResponse(submission, { errors: [] });

        expect(converter.calls).toHaveLength(1);
        expect(valueHostsManager.issueCalls).toEqual([]);
        expect(submission.canProceed).toBe(false);
        expectSubmitterLog(logger, testItem, 'No issues found', LoggingLevel.Debug);
    });

    test('applies a warning directly as an external issue and blocks even when manager state is unchanged', () => {
        let { testItem, valueHostsManager, submission, logger } = setupApiSubmitter();
        let warning: IssueFound = {
            valueHostName: 'Name',
            errorMessage: 'Please confirm this value.',
            severity: ValidationSeverity.Warning
        };
        let issues = [warning];

        testItem.applyResponse(submission, issues);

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
    ])('converts %s once and applies the resulting issues', (_description, errorData) => {
        let { testItem, valueHostsManager, submission, logger } = setupApiSubmitter();
        let converter = new RecordingResponseIssueConverter();
        converter.issues = [{ valueHostName: 'Name', errorMessage: 'Rejected' }];
        testItem.responseIssueConverter = converter;

        testItem.applyResponse(submission, errorData);

        expect(converter.calls).toEqual([{ errors: errorData, manager: valueHostsManager }]);
        expect(valueHostsManager.issueCalls).toEqual([{
            errors: converter.issues, converterOrLocal: false, localOrOptions: undefined
        }]);
        expect(valueHostsManager.issueCalls[0].errors).toBe(converter.issues);
        expect(submission.canProceed).toBe(false);
        expectSubmitterLog(logger, testItem, 'Issues found', LoggingLevel.Info);
    });

    test('propagates converter failures without applying issues or logging a successful outcome', () => {
        let { testItem, valueHostsManager, submission, logger } = setupApiSubmitter();
        let converter = new RecordingResponseIssueConverter();
        let error = new Error('Unrecognized server errors');
        converter.error = error;
        testItem.responseIssueConverter = converter;

        expect(() => testItem.applyResponse(submission, { errors: 'invalid' })).toThrow(error);
        expect(valueHostsManager.issueCalls).toEqual([]);
        expect(submission.canProceed).toBe(true);
        expect(logger.captured.filter(entry => entry.feature === 'Submitter')).toEqual([]);
    });

    test('uses the overridden hook result to decide whether to block', () => {
        let testItem = new CustomIssuesApiSubmitter();
        let { valueHostsManager, submission, logger } = setupApiSubmitter(testItem);
        let errorData = { payload: 'example' };

        testItem.applyResponse(submission, errorData);
        expect(testItem.calls).toEqual([{ submission, errorData }]);
        expect(submission.canProceed).toBe(true);
        expectSubmitterLog(logger, testItem, 'No issues found', LoggingLevel.Debug);

        logger.clearAll();
        testItem.found = true;
        testItem.applyResponse(submission, errorData);
        expect(testItem.calls).toEqual([{ submission, errorData }, { submission, errorData }]);
        expect(testItem.converterRequests).toBe(0);
        expect(valueHostsManager.issueCalls).toEqual([]);
        expect(submission.canProceed).toBe(false);
        expectSubmitterLog(logger, testItem, 'Issues found', LoggingLevel.Info);
    });
});

/** Verifies converted server issues are visible through a real manager and remain external. */
describe('ApiSubmitterBase.applyResponse with ValueHostsManager', () => {
    test('applies a converted warning to the field and keeps the attempt on the current page', () => {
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
        let errorData = { warning: 'Please confirm this value.' };
        logger.clearAll();

        testItem.applyResponse(submission, errorData);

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
