import { ConditionType } from '../../src/Conditions/ConditionTypes';
import { RangeConditionConfig } from '../../src/Conditions/ConcreteConditions';
import { LookupKey } from '../../src/DataTypes/LookupKeys';
import { IJivsServices } from '../../src/Interfaces/JivsServices';
import { LoggingCategory, LoggingLevel } from '../../src/Interfaces/LoggingService';
import { WriterOptions } from '../../src/Interfaces/ReaderAndWriter';
import { ISubmission } from '../../src/Interfaces/Submitter';
import {
    IExternalIssuesConverter, IssueFound, ValidateOptions, ValidationRunOutcome, ValidationState
} from '../../src/Interfaces/Validation';
import { ValidatorConfig, ValidatorType } from '../../src/Interfaces/Validator';
import { ValueHostsManagerConfig } from '../../src/Interfaces/ValueHostsManager';
import { TestingLoggingService } from '../../src/Support/TestingLoggingService';
import { createJivsServicesForTesting } from '../../src/Support/createJivsServicesForTesting';
import { CodingError } from '../../src/Utilities/ErrorHandling';
import { ErrorIssuesConverter } from '../../src/Validation/ErrorIssuesConverter';
import { ValueHostsManager } from '../../src/Validation/ValueHostsManager';
import { SubmitterBase } from '../../src/Workflows/SubmitterBase';
import { finishPartialFieldValueHostConfig } from '../TestSupport/FieldValueHostTestFunctions';

/**
 * Supplies a completed manager validation result unless a test overrides its fields.
 */
function validationState(changes: Partial<ValidationState> = {}): ValidationState
{
    return {
        isValid: true, doNotSave: false, issuesFound: null, asyncProcessing: false,
        runOutcome: ValidationRunOutcome.Completed, ...changes
    };
}

/**
 * Records the manager requests while allowing validation and save state to be controlled.
 */
class RecordingValueHostsManager extends ValueHostsManager
{
    public validationOptions: Array<ValidateOptions | undefined> = [];
    public validateWorker: (call: number) => Promise<ValidationState> =
        async () => validationState();
    public externalCalls: Array<{
        issues: string | unknown[] | object | null,
        converterOrLocal: IExternalIssuesConverter | boolean,
        localOrOptions: boolean | ValidateOptions | undefined,
        options: ValidateOptions | undefined
    }> = [];
    public blocked = false;

    constructor(config: ValueHostsManagerConfig)
    {
        super(config);
    }

    public override validate(options?: ValidateOptions): Promise<ValidationState>
    {
        this.validationOptions.push(options);
        return this.validateWorker(this.validationOptions.length);
    }

    public override get doNotSave(): boolean
    {
        return this.blocked;
    }

    public override addExternalIssuesFound(
        issues: string | unknown[] | object,
        converter: IExternalIssuesConverter,
        determinedLocally: boolean,
        options?: ValidateOptions
    ): boolean;
    public override addExternalIssuesFound(
        issues: IssueFound[] | null,
        determinedLocally: boolean,
        options?: ValidateOptions
    ): boolean;
    public override addExternalIssuesFound(
        issues: string | unknown[] | object | null,
        converterOrLocal: IExternalIssuesConverter | boolean,
        localOrOptions?: boolean | ValidateOptions,
        options?: ValidateOptions
    ): boolean
    {
        this.externalCalls.push({ issues, converterOrLocal, localOrOptions, options });
        return true;
    }
}

/**
 * Implements the abstract hooks and exposes protected base behavior for isolated tests.
 */
class TestSubmitterBase extends SubmitterBase
{
    public businessCalls: Array<{ submission: ISubmission, model: object }> = [];
    public businessWorker: (submission: ISubmission, model: object) => Promise<unknown | null> =
        async () => null;
    public businessConverter: IExternalIssuesConverter | null = null;
    public businessConverterError: Error | null = null;
    public businessConverterCalls: ISubmission[] = [];
    public errorConverterCalls: ISubmission[] = [];
    public validateOptions: ValidateOptions | undefined;
    public writerOptions: WriterOptions | undefined;
    public modelError: Error | null = null;
    public createdModels: object[] = [];

    public get publicify_services(): IJivsServices
    {
        return this.services;
    }

    public publicify_validateValueHosts(submission: ISubmission): Promise<ValidationState>
    {
        return super.validateValueHosts(submission);
    }

    public publicify_resolveValidateOptions(submission: ISubmission): ValidateOptions
    {
        return super.resolveValidateOptions(submission);
    }

    public publicify_resolveWriterOptions(submission: ISubmission): WriterOptions
    {
        return super.resolveWriterOptions(submission);
    }

    public publicify_resolveModel(submission: ISubmission): object
    {
        return super.resolveModel(submission);
    }

    public publicify_validateBusinessModel(submission: ISubmission, model: object): Promise<void>
    {
        return super.validateBusinessModel(submission, model);
    }

    protected override resolveValidateOptions(submission: ISubmission): ValidateOptions
    {
        return this.validateOptions ?? super.resolveValidateOptions(submission);
    }

    protected override resolveWriterOptions(submission: ISubmission): WriterOptions
    {
        return this.writerOptions ?? super.resolveWriterOptions(submission);
    }

    protected override emptyModel(): object
    {
        if (this.modelError)
            throw this.modelError;
        let model = super.emptyModel();
        this.createdModels.push(model);
        return model;
    }

    protected override validateBusinessModelWorker(submission: ISubmission, model: object): Promise<unknown | null>
    {
        this.businessCalls.push({ submission, model });
        return this.businessWorker(submission, model);
    }

    protected override createBusinessIssueConverter(submission: ISubmission): IExternalIssuesConverter | null
    {
        this.businessConverterCalls.push(submission);
        if (this.businessConverterError)
            throw this.businessConverterError;
        return this.businessConverter;
    }

    protected override createErrorIssueConverter(submission: ISubmission): IExternalIssuesConverter
    {
        this.errorConverterCalls.push(submission);
        return super.createErrorIssueConverter(submission);
    }

    public override applyResponse(_submission: ISubmission, _response: unknown): Promise<void>
    {
        return Promise.resolve();
    }
}

/**
 * Creates an attached submitter with controlled manager validation and an unchained logger.
 * @param withField Include a real field named Name with an initial value of Ada.
 */
function setupSubmitter(withField: boolean = false)
{
    let services = createJivsServicesForTesting();
    let logger = new TestingLoggingService(LoggingLevel.Debug);
    services.loggingService = logger;
    let manager = new RecordingValueHostsManager({ services, valueHostConfigs: [] });
    if (withField)
        manager.addValueHost(finishPartialFieldValueHostConfig({ name: 'Name', initialValue: 'Ada' }), null);
    let testItem = new TestSubmitterBase();
    manager.setSubmitter(testItem);
    logger.clearAll();
    return { testItem, manager, services, logger };
}

/**
 * Checks the diagnostic emitted by SubmitterBase, independently of other service logs.
 */
function expectSubmissionErrorLog(logger: TestingLoggingService, message: string): void
{
    expect(logger.captured.filter(entry => entry.feature === 'Submitter')).toEqual([{
        feature: 'Submitter',
        type: 'TestSubmitterBase',
        typeAsString: 'TestSubmitterBase',
        message,
        category: LoggingCategory.Exception,
        level: LoggingLevel.Error
    }]);
}

// Attachment gives the submitter one manager and its associated services.
describe('SubmitterBase.attachValueHostsManager and services', () => {
    test('starts unattached and exposes services after attachment', () => {
        let testItem = new TestSubmitterBase();
        expect(testItem.valueHostsManager).toBeNull();
        expect(() => testItem.publicify_services).toThrow(/ValueHostsManager not attached/);

        let { manager, services } = setupSubmitter();
        testItem.attachValueHostsManager(manager);
        expect(testItem.valueHostsManager).toBe(manager);
        expect(testItem.publicify_services).toBe(services);
    });

    test('rejects a second attachment without replacing the original manager', () => {
        let { testItem, manager } = setupSubmitter();
        let other = setupSubmitter().manager;

        expect(() => testItem.attachValueHostsManager(other)).toThrow(CodingError);
        expect(() => testItem.attachValueHostsManager(other)).toThrow(/Already attached/);
        expect(testItem.valueHostsManager).toBe(manager);
    });
});

// Attempts have independent state while only the first one owns the guard.
describe('SubmitterBase.startSubmission', () => {
    test('requires an attached manager before starting an attempt', () => {
        let testItem = new TestSubmitterBase();
        let submission: ISubmission | undefined;
        try {
            expect(() => { submission = testItem.startSubmission(); }).toThrow(CodingError);
        }
        finally {
            if (submission)
                testItem.finish(submission);
        }
    });

    test('passes context to a new attempt and blocks overlap without a synthetic error', () => {
        let { testItem, manager } = setupSubmitter();
        let context = { requestId: 'first' };
        let first = testItem.startSubmission<object, typeof context>(context);
        try {
            let second = testItem.startSubmission();
            try {
                expect(first.context).toBe(context);
                expect(first.canProceed).toBe(true);
                expect(second).not.toBe(first);
                expect(second.context).toBeUndefined();
                expect(second.canProceed).toBe(false);
                expect(second.error).toBeNull();
                expect(manager.externalCalls).toEqual([]);
            }
            finally {
                testItem.finish(second);
            }
        }
        finally {
            testItem.finish(first);
        }
    });

    test('keeps the guard while asynchronous preparation is pending and after it completes', async () => {
        let { testItem, manager } = setupSubmitter();
        let resolveValidation!: (state: ValidationState) => void;
        manager.validateWorker = () => new Promise<ValidationState>(resolve => { resolveValidation = resolve; });
        let owner = testItem.startSubmission();
        try {
            let preparation = testItem.tryResolveValidatedModel(owner);
            try {
                let overlap = testItem.startSubmission();
                try {
                    expect(overlap.canProceed).toBe(false);
                }
                finally {
                    testItem.finish(overlap);
                }
            }
            finally {
                resolveValidation(validationState());
                await preparation;
            }

            let overlapAfterPreparation = testItem.startSubmission();
            try {
                expect(owner.canProceed).toBe(true);
                expect(overlapAfterPreparation.canProceed).toBe(false);
            }
            finally {
                testItem.finish(overlapAfterPreparation);
            }
        }
        finally {
            testItem.finish(owner);
        }
    });
});

// Preparation stops on blockers or failures, and retries only stale work.
describe('SubmitterBase.tryResolveValidatedModel', () => {
    test('skips all preparation when the attempt is already blocked or has an error', async () => {
        let { testItem, manager } = setupSubmitter();
        let blocked = testItem.startSubmission();
        try {
            blocked.canProceed = false;
            await expect(testItem.tryResolveValidatedModel(blocked)).resolves.toBeUndefined();
        }
        finally {
            testItem.finish(blocked);
        }

        let errored = testItem.startSubmission();
        try {
            errored.error = new Error('Already failed');
            errored.canProceed = true;
            await expect(testItem.tryResolveValidatedModel(errored)).resolves.toBeUndefined();
            expect(manager.validationOptions).toEqual([]);
            expect(testItem.createdModels).toEqual([]);
            expect(testItem.businessCalls).toEqual([]);
        }
        finally {
            testItem.finish(errored);
        }
    });

    test('validates, writes a model and passes that model and attempt to business validation', async () => {
        let { testItem, manager } = setupSubmitter(true);
        let submission = testItem.startSubmission<{ Name: string }>();

        try
        {
            await expect(testItem.tryResolveValidatedModel(submission)).resolves.toBeUndefined();

            expect(manager.validationOptions).toEqual([{}]);
            expect(submission.model).toEqual({ Name: 'Ada' });
            expect(testItem.businessCalls).toHaveLength(1);
            expect(testItem.businessCalls[0].submission).toBe(submission);
            expect(testItem.businessCalls[0].model).toBe(submission.model);
            expect(submission.canProceed).toBe(true);
            expect(submission.error).toBeNull();
        }
        finally
        {
            testItem.finish(submission);
        }
    });

    test.each([
        [ValidationRunOutcome.Completed, true],
        [ValidationRunOutcome.Failed, false],
        [ValidationRunOutcome.FailedAndObsolete, false]
    ])('stops without creating a model for outcome %s and doNotSave %s', async (outcome, blocked) => {
        let { testItem, manager } = setupSubmitter();
        manager.validateWorker = async () => validationState({ runOutcome: outcome, doNotSave: blocked });
        let submission = testItem.startSubmission();

        try {
            await testItem.tryResolveValidatedModel(submission);
            expect(manager.validationOptions).toHaveLength(1);
            expect(submission.canProceed).toBe(false);
            expect(submission.error).toBeNull();
            expect(testItem.createdModels).toEqual([]);
            expect(testItem.businessCalls).toEqual([]);
            expect(manager.externalCalls).toEqual([]);
        }
        finally {
            testItem.finish(submission);
        }
    });

    test('retries an obsolete validation even when that result is blocked', async () => {
        let { testItem, manager } = setupSubmitter();
        manager.validateWorker = async call => call === 1
            ? validationState({ runOutcome: ValidationRunOutcome.Obsolete, doNotSave: true })
            : validationState();
        let submission = testItem.startSubmission();

        try {
            await testItem.tryResolveValidatedModel(submission);
            expect(manager.validationOptions).toHaveLength(2);
            expect(testItem.businessCalls).toHaveLength(1);
            expect(submission.canProceed).toBe(true);
        }
        finally {
            testItem.finish(submission);
        }
    });

    test('retries when a value changes during manager validation', async () => {
        let { testItem, manager } = setupSubmitter(true);
        let field = manager.getFieldValueHost('Name')!;
        manager.validateWorker = async call => {
            if (call === 1)
                field.setValue('Grace');
            return validationState();
        };
        let submission = testItem.startSubmission<{ Name: string }>();

        try {
            await testItem.tryResolveValidatedModel(submission);
            expect(manager.validationOptions).toHaveLength(2);
            expect(testItem.createdModels).toHaveLength(1);
            expect(submission.model).toEqual({ Name: 'Grace' });
        }
        finally {
            testItem.finish(submission);
        }
    });

    test('rebuilds the model when a value changes during business validation', async () => {
        let { testItem, manager } = setupSubmitter(true);
        let field = manager.getFieldValueHost('Name')!;
        testItem.businessWorker = async () => {
            if (testItem.businessCalls.length === 1)
                field.setValue('Grace');
            return null;
        };
        let submission = testItem.startSubmission<{ Name: string }>();

        try {
            await testItem.tryResolveValidatedModel(submission);
            expect(manager.validationOptions).toHaveLength(2);
            expect(testItem.createdModels).toHaveLength(2);
            expect(testItem.createdModels[0]).not.toBe(testItem.createdModels[1]);
            expect(testItem.businessCalls[0].model).toEqual({ Name: 'Ada' });
            expect(testItem.businessCalls[1].model).toBe(submission.model);
            expect(submission.model).toEqual({ Name: 'Grace' });
            expect(submission.canProceed).toBe(true);
        }
        finally {
            testItem.finish(submission);
        }
    });

    test('does not retain a stale business validation blocker after a successful retry', async () => {
        let { testItem, manager } = setupSubmitter(true);
        let field = manager.getFieldValueHost('Name')!;
        let issues: IssueFound[] = [{ errorMessage: 'Old value is invalid' }];
        manager.validateWorker = async call => {
            if (call === 2)
                manager.blocked = false;
            return validationState();
        };
        testItem.businessWorker = async () => {
            if (testItem.businessCalls.length === 1) {
                field.setValue('Grace');
                manager.blocked = true;
                return issues;
            }
            return null;
        };
        let submission = testItem.startSubmission<{ Name: string }>();

        try {
            await testItem.tryResolveValidatedModel(submission);
            expect(manager.validationOptions).toHaveLength(2);
            expect(submission.model).toEqual({ Name: 'Grace' });
            expect(submission.canProceed).toBe(true);
        }
        finally {
            testItem.finish(submission);
        }
    });

    test('retains the blocker when the retried business validation also finds a blocking issue', async () => {
        let { testItem, manager } = setupSubmitter(true);
        let field = manager.getFieldValueHost('Name')!;
        let oldIssues: IssueFound[] = [{ errorMessage: 'Old value is invalid' }];
        let currentIssues: IssueFound[] = [{ errorMessage: 'Current value is invalid' }];
        manager.blocked = true;
        testItem.businessWorker = async () => {
            if (testItem.businessCalls.length === 1) {
                field.setValue('Grace');
                return oldIssues;
            }
            return currentIssues;
        };
        let submission = testItem.startSubmission<{ Name: string }>();

        try {
            await testItem.tryResolveValidatedModel(submission);
            expect(manager.validationOptions).toHaveLength(2);
            expect(manager.externalCalls).toHaveLength(2);
            expect(manager.externalCalls[1].issues).toBe(currentIssues);
            expect(submission.model).toEqual({ Name: 'Grace' });
            expect(submission.canProceed).toBe(false);
            expect(submission.error).toBeNull();
        }
        finally {
            testItem.finish(submission);
        }
    });

    test('reports exhaustion when business validation changes input and no retries are allowed', async () => {
        let { testItem, manager, services, logger } = setupSubmitter(true);
        services.settings.submissionWorkflow.maxPreparationRetries = 0;
        let field = manager.getFieldValueHost('Name')!;
        testItem.businessWorker = async () => {
            field.setValue('Grace');
            return null;
        };
        let submission = testItem.startSubmission();

        try {
            await expect(testItem.tryResolveValidatedModel(submission)).resolves.toBeUndefined();
            expect(manager.validationOptions).toHaveLength(1);
            expect(testItem.businessCalls).toHaveLength(1);
            expect(submission.canProceed).toBe(false);
            expect(submission.error?.message).toBe('Maximum preparation attempts reached.');
            expect(manager.externalCalls).toHaveLength(1);
            expectSubmissionErrorLog(logger, 'Maximum preparation attempts reached.');
        }
        finally {
            testItem.finish(submission);
        }
    });

    test.each([0, 2])('exhausts after the initial pass plus %s configured retries', async retries => {
        let { testItem, manager, services, logger } = setupSubmitter();
        services.settings.submissionWorkflow.maxPreparationRetries = retries;
        manager.validateWorker = async () => validationState({ runOutcome: ValidationRunOutcome.Obsolete });
        let submission = testItem.startSubmission();

        try {
            await expect(testItem.tryResolveValidatedModel(submission)).resolves.toBeUndefined();
            expect(manager.validationOptions).toHaveLength(retries + 1);
            expect(submission.error?.message).toBe('Maximum preparation attempts reached.');
            expect(submission.canProceed).toBe(false);
            expect(manager.externalCalls).toHaveLength(1);
            expectSubmissionErrorLog(logger, 'Maximum preparation attempts reached.');
        }
        finally {
            testItem.finish(submission);
        }
    });

    test('can succeed on the last permitted retry', async () => {
        let { testItem, manager, services, logger } = setupSubmitter();
        services.settings.submissionWorkflow.maxPreparationRetries = 2;
        manager.validateWorker = async call => call < 3
            ? validationState({ runOutcome: ValidationRunOutcome.Obsolete })
            : validationState();
        let submission = testItem.startSubmission();

        try {
            await testItem.tryResolveValidatedModel(submission);
            expect(manager.validationOptions).toHaveLength(3);
            expect(testItem.businessCalls).toHaveLength(1);
            expect(submission.canProceed).toBe(true);
            expect(submission.error).toBeNull();
            expect(manager.externalCalls).toEqual([]);
            expect(logger.captured.filter(entry => entry.feature === 'Submitter')).toEqual([]);
        }
        finally {
            testItem.finish(submission);
        }
    });

    test('records an unexpected validation exception and reports it once', async () => {
        let { testItem, manager, logger } = setupSubmitter();
        let error = new Error('Validation failed unexpectedly');
        manager.validateWorker = async () => { throw error; };
        let submission = testItem.startSubmission();

        try {
            await expect(testItem.tryResolveValidatedModel(submission)).resolves.toBeUndefined();
            expect(submission.error).toBe(error);
            expect(submission.canProceed).toBe(false);
            expect(manager.validationOptions).toHaveLength(1);
            expect(manager.externalCalls).toHaveLength(1);
            expect(manager.externalCalls[0].issues).toBe(error);
            expectSubmissionErrorLog(logger, error.message);
        }
        finally {
            testItem.finish(submission);
        }
    });

    test('records a model creation error without running business validation', async () => {
        let { testItem, manager, logger } = setupSubmitter();
        let error = new Error('Model creation failed');
        testItem.modelError = error;
        let submission = testItem.startSubmission();

        try {
            await expect(testItem.tryResolveValidatedModel(submission)).resolves.toBeUndefined();
            expect(manager.validationOptions).toHaveLength(1);
            expect(testItem.businessCalls).toEqual([]);
            expect(submission.error).toBe(error);
            expect(submission.canProceed).toBe(false);
            expect(manager.externalCalls).toHaveLength(1);
            expect(manager.externalCalls[0].issues).toBe(error);
            expectSubmissionErrorLog(logger, error.message);
        }
        finally {
            testItem.finish(submission);
        }
    });

    test('an error during business validation takes precedence over changed input', async () => {
        let { testItem, manager, logger } = setupSubmitter(true);
        let field = manager.getFieldValueHost('Name')!;
        let error = new Error('Business validation failed');
        testItem.businessWorker = async () => {
            field.setValue('Grace');
            throw error;
        };
        let submission = testItem.startSubmission();

        try {
            await testItem.tryResolveValidatedModel(submission);
            expect(manager.validationOptions).toHaveLength(1);
            expect(submission.error).toBe(error);
            expect(submission.canProceed).toBe(false);
            expect(manager.externalCalls).toHaveLength(1);
            expectSubmissionErrorLog(logger, error.message);
        }
        finally {
            testItem.finish(submission);
        }
    });
});

// The manager and writer hooks supply their options to the underlying operations.
describe('SubmitterBase protected validation and model hooks', () => {
    test('uses empty default validation and writer options', () => {
        let { testItem } = setupSubmitter();
        let submission = testItem.startSubmission();
        try {
            expect(testItem.publicify_resolveValidateOptions(submission)).toEqual({});
            expect(testItem.publicify_resolveWriterOptions(submission)).toEqual({});
        }
        finally {
            testItem.finish(submission);
        }
    });

    test('passes overridden validation options to the manager', async () => {
        let { testItem, manager } = setupSubmitter();
        let options: ValidateOptions = { group: 'Billing' };
        testItem.validateOptions = options;
        let submission = testItem.startSubmission();

        try {
            await expect(testItem.publicify_validateValueHosts(submission)).resolves.toEqual(validationState());
            expect(manager.validationOptions).toHaveLength(1);
            expect(manager.validationOptions[0]).toBe(options);
        }
        finally {
            testItem.finish(submission);
        }
    });

    test('uses an empty model and the overridden writer filter', () => {
        let { testItem } = setupSubmitter(true);
        testItem.writerOptions = { filter: () => false };
        let submission = testItem.startSubmission();

        try {
            let model = testItem.publicify_resolveModel(submission);
            expect(model).toEqual({});
            expect(model).toBe(testItem.createdModels[0]);
        }
        finally {
            testItem.finish(submission);
        }
    });
});

// Business issues are passed to the manager in their supplied format and use its save decision.
describe('SubmitterBase.validateBusinessModel', () => {
    test('does not report issues when the business worker returns null', async () => {
        let { testItem, manager } = setupSubmitter();
        let submission = testItem.startSubmission();
        try {
            let model = { Name: 'Ada' };
            await testItem.publicify_validateBusinessModel(submission, model);
            expect(testItem.businessCalls[0].submission).toBe(submission);
            expect(testItem.businessCalls[0].model).toBe(model);
            expect(testItem.businessConverterCalls).toEqual([]);
            expect(manager.externalCalls).toEqual([]);
            expect(submission.canProceed).toBe(true);
        }
        finally {
            testItem.finish(submission);
        }
    });

    test.each([true, false])('passes IssueFound arrays directly and uses manager doNotSave %s', async blocked => {
        let { testItem, manager } = setupSubmitter();
        let issues: IssueFound[] = [{ errorMessage: 'Business issue' }];
        manager.blocked = blocked;
        testItem.businessWorker = async () => issues;
        let submission = testItem.startSubmission();

        try {
            await testItem.publicify_validateBusinessModel(submission, {});
            expect(testItem.businessConverterCalls[0]).toBe(submission);
            expect(manager.externalCalls).toHaveLength(1);
            expect(manager.externalCalls[0].issues).toBe(issues);
            expect(manager.externalCalls[0].converterOrLocal).toBe(true);
            expect(submission.canProceed).toBe(!blocked);
        }
        finally {
            testItem.finish(submission);
        }
    });

    test('passes an empty IssueFound array to the manager', async () => {
        let { testItem, manager } = setupSubmitter();
        let issues: IssueFound[] = [];
        testItem.businessWorker = async () => issues;
        let submission = testItem.startSubmission();

        try {
            await testItem.publicify_validateBusinessModel(submission, {});
            expect(manager.externalCalls).toHaveLength(1);
            expect(manager.externalCalls[0].issues).toBe(issues);
            expect(manager.externalCalls[0].converterOrLocal).toBe(true);
        }
        finally {
            testItem.finish(submission);
        }
    });

    test('passes application issues to its converter as locally determined', async () => {
        let { testItem, manager } = setupSubmitter();
        let issues = { code: 'BusinessRule' };
        let converter: IExternalIssuesConverter = { convert: () => [] };
        testItem.businessConverter = converter;
        testItem.businessWorker = async () => issues;
        let submission = testItem.startSubmission();

        try {
            await testItem.publicify_validateBusinessModel(submission, {});
            expect(manager.externalCalls).toHaveLength(1);
            expect(manager.externalCalls[0].issues).toBe(issues);
            expect(manager.externalCalls[0].converterOrLocal).toBe(converter);
            expect(manager.externalCalls[0].localOrOptions).toBe(true);
            expect(testItem.businessConverterCalls[0]).toBe(submission);
        }
        finally {
            testItem.finish(submission);
        }
    });

    test('records and reports exceptions from business validation', async () => {
        let { testItem, manager, logger } = setupSubmitter();
        let error = new Error('Business worker failed');
        testItem.businessWorker = async () => { throw error; };
        let submission = testItem.startSubmission();

        try {
            await expect(testItem.publicify_validateBusinessModel(submission, {})).resolves.toBeUndefined();
            expect(submission.error).toBe(error);
            expect(submission.canProceed).toBe(false);
            expect(manager.externalCalls[0].issues).toBe(error);
            expectSubmissionErrorLog(logger, error.message);
        }
        finally {
            testItem.finish(submission);
        }
    });

    test('records and reports an error creating the business issue converter', async () => {
        let { testItem, manager, logger } = setupSubmitter();
        let error = new Error('Business converter creation failed');
        testItem.businessWorker = async () => ({ code: 'BusinessRule' });
        testItem.businessConverterError = error;
        let submission = testItem.startSubmission();

        try {
            await expect(testItem.publicify_validateBusinessModel(submission, {})).resolves.toBeUndefined();
            expect(testItem.businessConverterCalls).toEqual([submission]);
            expect(submission.error).toBe(error);
            expect(submission.canProceed).toBe(false);
            expect(manager.externalCalls).toHaveLength(1);
            expect(manager.externalCalls[0].issues).toBe(error);
            expect(manager.externalCalls[0].converterOrLocal).toBeInstanceOf(ErrorIssuesConverter);
            expectSubmissionErrorLog(logger, error.message);
        }
        finally {
            testItem.finish(submission);
        }
    });
});

// Operational errors are logged and sent to the manager using the error converter.
describe('SubmitterBase.applyError', () => {
    test('ignores a null error even without an attached manager or logger', () => {
        let testItem = new TestSubmitterBase();
        let { testItem: attached } = setupSubmitter();
        let submission = attached.startSubmission();

        try {
            expect(() => testItem.applyError(submission, null)).not.toThrow();
            expect(submission.error).toBeNull();
        }
        finally {
            attached.finish(submission);
        }
    });

    test('ignores null and undefined without logging or reporting', () => {
        let { testItem, manager, logger } = setupSubmitter();
        let submission = testItem.startSubmission();
        try {
            testItem.applyError(submission, null);
            testItem.applyError(submission, undefined);
            expect(submission.error).toBeNull();
            expect(submission.canProceed).toBe(true);
            expect(testItem.errorConverterCalls).toEqual([]);
            expect(manager.externalCalls).toEqual([]);
            expect(logger.captured).toEqual([]);
        }
        finally {
            testItem.finish(submission);
        }
    });

    test('records and logs the error and reports the original through the default converter', () => {
        let { testItem, manager, logger } = setupSubmitter();
        let error = new Error('Network failed');
        let submission = testItem.startSubmission();

        try {
            expect(testItem.applyError(submission, error)).toBeUndefined();
            expect(submission.error).toBe(error);
            expect(submission.canProceed).toBe(false);
            expect(testItem.errorConverterCalls[0]).toBe(submission);
            expect(manager.externalCalls).toHaveLength(1);
            expect(manager.externalCalls[0].issues).toBe(error);
            expect(manager.externalCalls[0].converterOrLocal).toBeInstanceOf(ErrorIssuesConverter);
            expect(manager.externalCalls[0].localOrOptions).toBe(true);
            expectSubmissionErrorLog(logger, 'Network failed');
        }
        finally {
            testItem.finish(submission);
        }
    });

    test('normalizes a thrown string while passing the original value to the converter', () => {
        let { testItem, manager, logger } = setupSubmitter();
        let submission = testItem.startSubmission();

        try {
            testItem.applyError(submission, 'Network failed');
            expect(submission.error).toBeInstanceOf(CodingError);
            expect(submission.error?.message).toBe('Network failed');
            expect(submission.canProceed).toBe(false);
            expect(manager.externalCalls[0].issues).toBe('Network failed');
            expectSubmissionErrorLog(logger, 'Network failed');
        }
        finally {
            testItem.finish(submission);
        }
    });
});

// Only the guard-owning attempt may release the guard; every finished attempt is disposed.
describe('SubmitterBase.finish', () => {
    test('finishing an overlap does not release the active attempt guard', () => {
        let { testItem } = setupSubmitter();
        let owner = testItem.startSubmission();
        try {
            let overlap = testItem.startSubmission();
            try {
                testItem.finish(overlap);
                expect(overlap.isDisposed).toBe(true);
                expect(owner.isDisposed).toBe(false);
            }
            finally {
                testItem.finish(overlap);
            }

            let anotherOverlap = testItem.startSubmission();
            try {
                expect(anotherOverlap.canProceed).toBe(false);
            }
            finally {
                testItem.finish(anotherOverlap);
            }
        }
        finally {
            testItem.finish(owner);
        }
        expect(owner.isDisposed).toBe(true);
        let next = testItem.startSubmission();
        try {
            expect(next.canProceed).toBe(true);
        }
        finally {
            testItem.finish(next);
        }
    });

    test('finishing a previously finished attempt does not release a newer owner', () => {
        let { testItem } = setupSubmitter();
        let first = testItem.startSubmission();
        try {
            expect(first.canProceed).toBe(true);
        }
        finally {
            testItem.finish(first);
        }
        let second = testItem.startSubmission();
        try {
            testItem.finish(first);
            let overlap = testItem.startSubmission();
            try {
                expect(second.canProceed).toBe(true);
                expect(second.isDisposed).toBe(false);
                expect(overlap.canProceed).toBe(false);
            }
            finally {
                testItem.finish(overlap);
            }
        }
        finally {
            testItem.finish(second);
        }
    });
});

// A real manager applies business issues and supplies the resulting save decision.
describe('SubmitterBase business validation integration', () => {
    test('reports a business issue through a real manager and blocks saving', async () => {
        let services = createJivsServicesForTesting();
        let logger = new TestingLoggingService(LoggingLevel.Debug);
        services.loggingService = logger;
        let manager = new ValueHostsManager({ services, valueHostConfigs: [] });
        let testItem = new TestSubmitterBase();
        testItem.businessWorker = async () => [{ errorCode: 'BusinessRule', errorMessage: 'Business issue' }];
        manager.setSubmitter(testItem);
        logger.clearAll();
        let submission = manager.startSubmission<object>();

        try {
            await submission.tryResolveValidatedModel();
            expect(submission.canProceed).toBe(false);
            expect(submission.error).toBeNull();
            expect(manager.getIssuesFound()).toEqual([
                expect.objectContaining({ errorCode: 'BusinessRule', errorMessage: 'Business issue' })
            ]);
            expect(logger.captured.filter(entry => entry.feature === 'Submitter')).toEqual([]);
        }
        finally {
            submission.finish();
        }
    });

    test('clears stale business issues and permits saving after a real manager validates the new value', async () => {
        let services = createJivsServicesForTesting();
        let logger = new TestingLoggingService(LoggingLevel.Debug);
        services.loggingService = logger;
        services.dataTypeCheckGeneratorService.enabled = false;
        let manager = new ValueHostsManager({
            services,
            valueHostConfigs: [finishPartialFieldValueHostConfig({ name: 'Name', initialValue: 'Ada' })]
        });
        let field = manager.getFieldValueHost('Name')!;
        let testItem = new TestSubmitterBase();
        testItem.businessWorker = async () => {
            if (testItem.businessCalls.length === 1) {
                field.setValue('Grace');
                return [{ errorCode: 'StaleBusinessRule', errorMessage: 'Old value is invalid' }];
            }
            return null;
        };
        manager.setSubmitter(testItem);
        logger.clearAll();
        let submission = manager.startSubmission<{ Name: string }>();

        try {
            await submission.tryResolveValidatedModel();
            expect(testItem.businessCalls).toHaveLength(2);
            expect(testItem.businessCalls[0].model).toEqual({ Name: 'Ada' });
            expect(submission.model).toEqual({ Name: 'Grace' });
            expect(manager.getIssuesFound()).toBeNull();
            expect(submission.canProceed).toBe(true);
            expect(submission.error).toBeNull();
            expect(logger.captured.filter(entry => entry.feature === 'Submitter')).toEqual([]);
        }
        finally {
            submission.finish();
        }
    });
});

// A multi-field model must pass field rules before business validation and be rebuilt after corrections.
describe('SubmitterBase multi-field submission integration', () => {
    test('blocks invalid fields, then a cross-field business rule, and prepares the corrected model', async () => {
        interface MemberModel {
            name: string;
            age: number;
            active: boolean;
            joined: Date;
        }

        let services = createJivsServicesForTesting({ registerConditions: 'all' });
        let logger = new TestingLoggingService(LoggingLevel.Debug);
        services.loggingService = logger;
        services.dataTypeCheckGeneratorService.enabled = false;
        let ageRange: RangeConditionConfig = {
            valueHostName: null,
            conditionType: ConditionType.Range, minimum: 0, maximum: 120
        };
        let manager = new ValueHostsManager({
            services,
            valueHostConfigs: [
                finishPartialFieldValueHostConfig({
                    name: 'name', dataType: LookupKey.String,
                    validatorConfigs: [<ValidatorConfig>{
                        validatorType: ValidatorType.Validator,
                        conditionConfig: { conditionType: ConditionType.RequireText },
                        errorCode: 'NameRequired', errorMessage: 'Name is required'
                    }]
                }),
                finishPartialFieldValueHostConfig({
                    name: 'age', dataType: LookupKey.Number,
                    validatorConfigs: [<ValidatorConfig>{
                        validatorType: ValidatorType.Validator, conditionConfig: ageRange,
                        errorCode: 'AgeRange', errorMessage: 'Age must be between 0 and 120'
                    }]
                }),
                finishPartialFieldValueHostConfig({ name: 'active', dataType: LookupKey.Boolean }),
                finishPartialFieldValueHostConfig({ name: 'joined', dataType: LookupKey.Date })
            ]
        });
        let name = manager.getFieldValueHost('name')!;
        let age = manager.getFieldValueHost('age')!;
        let joined = new Date('2024-01-15T00:00:00Z');
        name.setValues('', '');
        age.setValue(-1);
        manager.getFieldValueHost('active')!.setValue(true);
        manager.getFieldValueHost('joined')!.setValue(joined);

        let testItem = new TestSubmitterBase();
        testItem.businessWorker = async (_submission, model) => {
            if ('age' in model && typeof model.age === 'number' && model.age < 18 &&
                'active' in model && model.active === true) {
                return [{ valueHostName: 'age', errorCode: 'AdultMembership',
                    errorMessage: 'Active members must be adults' }];
            }
            return null;
        };
        manager.setSubmitter(testItem);
        logger.clearAll();

        let invalidFields = manager.startSubmission<MemberModel>();
        try {
            await invalidFields.tryResolveValidatedModel();
            expect(invalidFields.canProceed).toBe(false);
            expect(invalidFields.error).toBeNull();
            expect(() => invalidFields.model).toThrow(/Model has not been resolved yet/);
            expect(testItem.businessCalls).toHaveLength(0);
            expect(manager.getIssuesFound()).toEqual(expect.arrayContaining([
                expect.objectContaining({ valueHostName: 'name', errorCode: 'NameRequired' }),
                expect.objectContaining({ valueHostName: 'age', errorCode: 'AgeRange' })
            ]));
            expect(manager.getIssuesFound()).toHaveLength(2);
        }
        finally {
            invalidFields.finish();
        }

        name.setValues('Ada', 'Ada');
        age.setValue(16);
        let invalidBusiness = manager.startSubmission<MemberModel>();
        try {
            await invalidBusiness.tryResolveValidatedModel();
            expect(invalidBusiness.canProceed).toBe(false);
            expect(invalidBusiness.error).toBeNull();
            expect(invalidBusiness.model).toEqual({ name: 'Ada', age: 16, active: true, joined });
            expect(testItem.businessCalls).toHaveLength(1);
            expect(testItem.businessCalls[0].model).toBe(invalidBusiness.model);
            expect(manager.getIssuesFound()).toEqual([
                expect.objectContaining({ valueHostName: 'age', errorCode: 'AdultMembership',
                    errorMessage: 'Active members must be adults' })
            ]);
        }
        finally {
            invalidBusiness.finish();
        }

        age.setValue(25);
        let valid = manager.startSubmission<MemberModel>();
        try {
            await valid.tryResolveValidatedModel();
            expect(valid.canProceed).toBe(true);
            expect(valid.error).toBeNull();
            expect(valid.model).toEqual({ name: 'Ada', age: 25, active: true, joined });
            expect(testItem.businessCalls).toHaveLength(2);
            expect(testItem.businessCalls[1].model).toBe(valid.model);
            expect(manager.getIssuesFound()).toBeNull();
            expect(logger.captured.filter(entry => entry.feature === 'Submitter')).toEqual([]);
        }
        finally {
            valid.finish();
        }
    });
});
