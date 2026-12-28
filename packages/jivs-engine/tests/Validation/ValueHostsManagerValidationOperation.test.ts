import { ConditionFactory } from '../../src/Conditions/ConditionFactory';
import { ConditionType } from '../../src/Conditions/ConditionTypes';
import { LookupKey } from '../../src/DataTypes/LookupKeys';
import { AsyncValidatorConfig, AsyncValidatorEvaluationResult, RestartWhenPending } from '../../src/Interfaces/AsyncValidator';
import { CalcValueHostConfig } from '../../src/Interfaces/CalcValueHost';
import { ConditionCategory, ConditionEvaluateResult } from '../../src/Interfaces/Conditions';
import { FieldValueHostConfig, IFieldValueHost } from '../../src/Interfaces/FieldValueHost';
import { LoggingCategory, LoggingLevel } from '../../src/Interfaces/LoggingService';
import { IssueFound, IssueType, ValidateOptions, ValidationRunOutcome, ValidationSeverity, ValidationState, ValidationStatus } from '../../src/Interfaces/Validation';
import { IValidatableValueHost, ValueHostValidationState } from '../../src/Interfaces/ValidatableValueHostBase';
import { ValidatorConfig, ValidatorType, ValidatorValidateResult } from '../../src/Interfaces/Validator';
import { IValueHost, ValueHostConfig } from '../../src/Interfaces/ValueHost';
import { ValueHostType } from '../../src/Interfaces/ValueHostFactory';
import { IValueHostsManager, ValueHostsManagerConfig } from '../../src/Interfaces/ValueHostsManager';
import {
    AlwaysMatchesConditionType, IsUndeterminedConditionType, NeverMatchesConditionType,
    NeverMatchesConditionType2, UserSuppliedResultCondition, UserSuppliedResultConditionConfig,
    UserSuppliedResultConditionType
} from '../../src/Support/conditionsForTesting';
import { TestingLoggingService } from '../../src/Support/TestingLoggingService';
import { createJivsServicesForTesting } from '../../src/Support/createJivsServicesForTesting';
import { ValueHostsManager } from '../../src/Validation/ValueHostsManager';
import { ModelValidatorsValueHost, ModelValidatorsValueHostName } from '../../src/ValueHosts/ModelValidatorsValueHost';
import { finishPartialFieldValueHostConfig } from '../TestSupport/FieldValueHostTestFunctions';
import {
    TestValidatableValueHost, addTestValidatableValueHostGeneratorToServices,
    createValidatableValueHostBaseConfig
} from '../TestSupport/TestValidatableValueHost';
import { setupFieldValueHostConfig, setupValueHostsManager } from '../TestSupport/ValueHostsManagerTestFunctions';

/** Provides controlled handler settlement without relying on timers. */
function deferredResult() {
    let resolve!: (result: AsyncValidatorEvaluationResult) => void;
    let promise = new Promise<AsyncValidatorEvaluationResult>(finish => { resolve = finish; });
    return { promise, resolve };
}

/** Creates real fields and an unchained logger for manager orchestration tests. */
function setupManager(configs: ValueHostConfig[]) {
    let services = createJivsServicesForTesting();
    let logger = new TestingLoggingService(LoggingLevel.Debug);
    services.loggingService = logger;
    services.dataTypeCheckExtensionService.enabled = false;
    let valueHostConfigs = configs.map(config =>
        config.valueHostType === ValueHostType.Field && config.initialValue === undefined
            ? { ...config, initialValue: 'initial' }
            : config);
    let manager = new ValueHostsManager({ services, valueHostConfigs });
    logger.clearAll();
    return { manager, logger };
}

/** Creates a field with one named async validator and optional policy and group. */
function asyncField(name: string, handler: AsyncValidatorConfig['handler'],
    extra?: Partial<AsyncValidatorConfig>, group?: string): FieldValueHostConfig {
    return finishPartialFieldValueHostConfig({
        name, initialValue: 'initial', group,
        validatorConfigs: [{
            validatorType: ValidatorType.AsyncValidator,
            handlerIdentity: `${name}Check`, handler, ...extra
        }]
    });
}

class SnapshotFailureManager extends ValueHostsManager {
    protected override createValidationState(_options?: ValidateOptions): ValidationState {
        throw new Error('Snapshot failed');
    }
}

class FallbackSnapshotManager extends ValueHostsManager {
    protected override calculateIsValid(_options?: ValidateOptions): boolean {
        throw new Error('State calculation failed');
    }
}

class ControllableSnapshotFailureManager extends ValueHostsManager {
    public failCalculation = false;

    protected override calculateIsValid(options?: ValidateOptions): boolean {
        if (this.failCalculation)
            throw new Error('State calculation failed');
        return super.calculateIsValid(options);
    }
}

class ReentrantSnapshotManager extends ValueHostsManager {
    public onSnapshot?: () => void;

    protected override createValidationState(options?: ValidateOptions): ValidationState {
        let callback = this.onSnapshot;
        this.onSnapshot = undefined;
        callback?.();
        return super.createValidationState(options);
    }
}

/** Allows a test to make the change tracker's manager lookup fail. */
class FreshnessFailureManager extends ValueHostsManager {
    public failLookup = false;

    public override getValueHost(name: string): IValueHost | null {
        if (this.failLookup)
            throw new Error('Freshness lookup failed');
        return super.getValueHost(name);
    }
}

// Manager results must represent host processing, not merely handler settlement.
describe('ValueHostsManagerValidationOperation async integration', () => {
    test('Without asynchronous work the final callback runs before the returned Promise is observed', async () => {
        let { manager, logger } = setupManager([finishPartialFieldValueHostConfig({ name: 'Field1' })]);
        let notifications: ValidationState[] = [];
        manager.onValidationStateChanged = (_, state) => { notifications.push(state); };

        let promise = manager.validate();
        expect(promise).toBeInstanceOf(Promise);
        expect(notifications).toHaveLength(1);
        let result = await promise;
        expect(result).toBe(notifications[0]);
        expect(result.runOutcome).toBe(ValidationRunOutcome.Completed);
        expect(manager.currentValidationState()).not.toHaveProperty('runOutcome');
        expect(result).toEqual(expect.objectContaining({ isValid: true, doNotSave: false, asyncProcessing: false }));
        expect(logger.captured.filter(entry => entry.level >= LoggingLevel.Warn)).toEqual([]);
    });

    test('Waits for every host to publish its result before returning and notifying the final snapshot', async () => {
        let first = deferredResult();
        let second = deferredResult();
        let { manager, logger } = setupManager([
            asyncField('First', () => first.promise),
            asyncField('Second', () => second.promise)
        ]);
        let notifications: ValidationState[] = [];
        manager.onValidationStateChanged = (_, state) => { notifications.push(state); };
        let settled = false;
        let promise = manager.validate().then(result => { settled = true; return result; });

        first.resolve({
            conditionEvaluateResult: ConditionEvaluateResult.NoMatch,
            errorCode: 'Taken', errorMessage: 'Already taken'
        });
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(settled).toBe(false);
        expect(manager.getFieldValueHost('First')!.validationStatus).toBe(ValidationStatus.Invalid);
        expect(manager.asyncProcessing).toBe(true);

        second.resolve({ conditionEvaluateResult: ConditionEvaluateResult.Match });
        let result = await promise;
        expect(result).toEqual(expect.objectContaining({
            isValid: false, doNotSave: true, asyncProcessing: false,
            issuesFound: [expect.objectContaining({ errorCode: 'Taken', asyncIdentity: 'FirstCheck' })]
        }));
        expect(notifications[notifications.length - 1]).toBe(result);
        expect(logger.captured.filter(entry => entry.level >= LoggingLevel.Warn)).toEqual([]);
    });

    test('Waits for both async validators on one host and includes both issues in the final snapshot', async () => {
        let first = deferredResult();
        let second = deferredResult();
        let firstConfig: AsyncValidatorConfig = {
            validatorType: ValidatorType.AsyncValidator, handlerIdentity: 'FirstCheck', handler: () => first.promise
        };
        let secondConfig: AsyncValidatorConfig = {
            validatorType: ValidatorType.AsyncValidator, handlerIdentity: 'SecondCheck', handler: () => second.promise
        };
        let config = finishPartialFieldValueHostConfig({
            name: 'Field1', initialValue: 'initial',
            validatorConfigs: [firstConfig, secondConfig]
        });
        let { manager, logger } = setupManager([config]);
        let notifications: ValidationState[] = [];
        manager.onValidationStateChanged = (_, state) => { notifications.push(state); };
        let settled = false;
        let promise = manager.validate().then(result => { settled = true; return result; });

        first.resolve({ conditionEvaluateResult: ConditionEvaluateResult.NoMatch, errorCode: 'FirstError', errorMessage: 'First issue' });
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(settled).toBe(false);
        expect(manager.getFieldValueHost('Field1')!.asyncProcessing).toBe(true);

        second.resolve({ conditionEvaluateResult: ConditionEvaluateResult.NoMatch, errorCode: 'SecondError', errorMessage: 'Second issue' });
        let result = await promise;
        expect(result).toEqual(expect.objectContaining({
            isValid: false, doNotSave: true, asyncProcessing: false,
            issuesFound: [
                expect.objectContaining({ errorCode: 'FirstError', asyncIdentity: 'FirstCheck' }),
                expect.objectContaining({ errorCode: 'SecondError', asyncIdentity: 'SecondCheck' })
            ]
        }));
        expect(notifications[notifications.length - 1]).toBe(result);
        expect(logger.captured.filter(entry => entry.level >= LoggingLevel.Warn)).toEqual([]);
    });

    test('An intermediate manager notification exposes a completed issue while another host is pending', async () => {
        let first = deferredResult();
        let second = deferredResult();
        let { manager, logger } = setupManager([
            asyncField('First', () => first.promise),
            asyncField('Second', () => second.promise)
        ]);
        manager.notifyValidationStateChangedDelay = 0;
        let notifications: ValidationState[] = [];
        manager.onValidationStateChanged = (_, state) => { notifications.push(state); };
        let promise = manager.validate();
        first.resolve({
            conditionEvaluateResult: ConditionEvaluateResult.NoMatch,
            errorCode: 'Taken', errorMessage: 'Already taken'
        });
        await new Promise(resolve => setTimeout(resolve, 0));

        expect(notifications[notifications.length - 1]).toEqual(expect.objectContaining({
            asyncProcessing: true, doNotSave: true,
            issuesFound: [expect.objectContaining({ errorCode: 'Taken' })]
        }));
        second.resolve({ conditionEvaluateResult: ConditionEvaluateResult.Match });
        let result = await promise;
        expect(notifications[notifications.length - 1]).toBe(result);
        expect(result.asyncProcessing).toBe(false);
        expect(logger.captured.filter(entry => entry.level >= LoggingLevel.Warn)).toEqual([]);
    });

    test('The final notification replaces a queued intermediate notification after async completion', async () => {
        let work = deferredResult();
        let { manager, logger } = setupManager([asyncField('Field1', () => work.promise)]);
        manager.notifyValidationStateChangedDelay = 50;
        let notifications: ValidationState[] = [];
        manager.onValidationStateChanged = (_, state) => { notifications.push(state); };

        let promise = manager.validate();
        work.resolve({ conditionEvaluateResult: ConditionEvaluateResult.Match });
        let result = await promise;
        expect(notifications).toEqual([result]);
        expect(result).toEqual(expect.objectContaining({ isValid: true, doNotSave: false, asyncProcessing: false }));

        await new Promise(resolve => setTimeout(resolve, 100));
        expect(notifications).toEqual([result]);
        expect(logger.captured.filter(entry => entry.level >= LoggingLevel.Warn)).toEqual([]);
    });

    test('Preserves group selection and skips model-level handlers configured for server validation', async () => {
        let calls: string[] = [];
        let { manager, logger } = setupManager([
            asyncField('Included', async () => {
                calls.push('included');
                return { conditionEvaluateResult: ConditionEvaluateResult.Match };
            }, undefined, 'A'),
            asyncField('ServerOnly', async () => {
                calls.push('server');
                return { conditionEvaluateResult: ConditionEvaluateResult.Match };
            }, { skipOnModelLevelValidation: true }, 'A'),
            asyncField('OtherGroup', async () => {
                calls.push('other');
                return { conditionEvaluateResult: ConditionEvaluateResult.Match };
            }, undefined, 'B')
        ]);

        let notifications = 0;
        manager.onValidationStateChanged = () => { notifications++; };
        let result = await manager.validate({ group: 'A', skipCallback: true });
        expect(calls).toEqual(['included']);
        expect(notifications).toBe(0);
        expect(result).toEqual(expect.objectContaining({ group: 'A', doNotSave: false, asyncProcessing: false }));
        expect(logger.captured.filter(entry => entry.level >= LoggingLevel.Warn)).toEqual([]);
    });

    test('Model-level skip abandons field-level pending work without applying its late result', async () => {
        let work = deferredResult();
        let signal!: AbortSignal;
        let calls = 0;
        let { manager, logger } = setupManager([asyncField('Field1', (_host, _manager, abortSignal) => {
            calls++;
            signal = abortSignal;
            return work.promise;
        }, { skipOnModelLevelValidation: true })]);
        let field = manager.getFieldValueHost('Field1')!;
        let fieldResult = field.validate({ skipCallback: true });
        expect(field.asyncProcessing).toBe(true);
        expect(signal.aborted).toBe(false);

        let result = await manager.validate({ skipCallback: true });
        expect(calls).toBe(1);
        expect(signal.aborted).toBe(true);
        expect(result).toEqual(expect.objectContaining({
            isValid: true, doNotSave: false, asyncProcessing: false, issuesFound: null
        }));
        await Promise.all(fieldResult!.completions!);

        work.resolve({ conditionEvaluateResult: ConditionEvaluateResult.NoMatch, errorCode: 'LateError', errorMessage: 'Late issue' });
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(manager.currentValidationState()).toEqual(expect.objectContaining({
            isValid: true, doNotSave: false, asyncProcessing: false, issuesFound: null
        }));
        expect(logger.captured.filter(entry => entry.level >= LoggingLevel.Warn)).toEqual([]);
    });

    test('Selected-group validation finishes without waiting for already pending work in another group', async () => {
        let selected = deferredResult();
        let other = deferredResult();
        let { manager, logger } = setupManager([
            asyncField('Selected', () => selected.promise, undefined, 'A'),
            asyncField('Other', () => other.promise, undefined, 'B')
        ]);
        let otherField = manager.getFieldValueHost('Other')!;
        let otherResult = otherField.validate({ skipCallback: true });
        let promise = manager.validate({ group: 'A', skipCallback: true });
        selected.resolve({ conditionEvaluateResult: ConditionEvaluateResult.Match });

        let result = await promise;
        expect(result).toEqual(expect.objectContaining({
            group: 'A', isValid: true, doNotSave: false, asyncProcessing: false
        }));
        expect(otherField.asyncProcessing).toBe(true);
        expect(manager.asyncProcessing).toBe(true);

        other.resolve({ conditionEvaluateResult: ConditionEvaluateResult.Match });
        await Promise.all(otherResult!.completions!);
        expect(manager.asyncProcessing).toBe(false);
        expect(logger.captured.filter(entry => entry.level >= LoggingLevel.Warn)).toEqual([]);
    });

    test('A handler failure fulfills with its blocking issue after host processing', async () => {
        let { manager, logger } = setupManager([asyncField('Field1', async () => {
            throw new Error('Service unavailable');
        })]);
        let notifications: ValidationState[] = [];
        manager.onValidationStateChanged = (_, state) => { notifications.push(state); };

        let result = await manager.validate();
        expect(result).toEqual(expect.objectContaining({
            isValid: false, doNotSave: true, asyncProcessing: false, runOutcome: ValidationRunOutcome.Completed,
            issuesFound: [expect.objectContaining({ asyncIdentity: 'Field1Check' })]
        }));
        expect(notifications[notifications.length - 1]).toBe(result);
        expect(logger.findMessage('Service unavailable', LoggingLevel.Error, LoggingCategory.Exception,
            { feature: 'Validator', identity: 'Field1Check' })).toBeTruthy();
    });

    test('A timeout publishes its blocking issue in the final manager result and notification', async () => {
        let signal!: AbortSignal;
        let { manager, logger } = setupManager([asyncField('Field1', (_host, _manager, abortSignal) => {
            signal = abortSignal;
            return new Promise<AsyncValidatorEvaluationResult>(() => {});
        }, { timeout: 10 })]);
        let notifications: ValidationState[] = [];
        manager.onValidationStateChanged = (_, state) => { notifications.push(state); };

        let result = await manager.validate();
        expect(signal.aborted).toBe(true);
        expect(result).toEqual(expect.objectContaining({
            isValid: false, doNotSave: true, asyncProcessing: false,
            issuesFound: [expect.objectContaining({
                valueHostName: 'Field1', asyncIdentity: 'Field1Check', errorCode: 'AsyncValidationFailed',
                errorMessage: 'We couldn\'t complete this check right now. Please try again.',
                summaryMessage: 'We couldn\'t complete this check right now. Please try again.',
                doNotSave: true
            })]
        }));
        expect(notifications[notifications.length - 1]).toBe(result);
        expect(logger.findMessage('Async validation timed out', LoggingLevel.Error, LoggingCategory.Exception,
            { feature: 'Validator', identity: 'Field1Check' })).toBeTruthy();
    });

    test('Keeps the original group and callback options if the caller changes its options while waiting', async () => {
        let work = deferredResult();
        let { manager, logger } = setupManager([asyncField('Field1', () => work.promise, undefined, 'A')]);
        let notifications = 0;
        manager.onValidationStateChanged = () => { notifications++; };
        let options: ValidateOptions = { group: 'A', skipCallback: true };
        let promise = manager.validate(options);
        options.group = 'B';
        options.skipCallback = false;
        work.resolve({ conditionEvaluateResult: ConditionEvaluateResult.Match });

        let result = await promise;
        expect(result.group).toBe('A');
        expect(result.doNotSave).toBe(false);
        expect(notifications).toBe(0);
        expect(logger.captured.filter(entry => entry.level >= LoggingLevel.Warn)).toEqual([]);
    });

    test('Overlapping manager calls reuse pending work but the older call cannot authorize saving or send a final notification', async () => {
        let work = deferredResult();
        let calls = 0;
        let { manager, logger } = setupManager([asyncField('Field1', () => {
            calls++;
            return work.promise;
        })]);
        let notifications: ValidationState[] = [];
        manager.onValidationStateChanged = (_, state) => { notifications.push(state); };
        let first = manager.validate();
        let second = manager.validate();
        expect(calls).toBe(1);

        work.resolve({ conditionEvaluateResult: ConditionEvaluateResult.Match });
        let [oldResult, currentResult] = await Promise.all([first, second]);
        expect(oldResult.doNotSave).toBe(true);
        expect(oldResult.runOutcome).toBe(ValidationRunOutcome.Obsolete);
        expect(currentResult.doNotSave).toBe(false);
        expect(currentResult.runOutcome).toBe(ValidationRunOutcome.Completed);
        expect(notifications).toEqual([currentResult]);
        expect(logger.findMessage('Validation did not complete for the current inputs', LoggingLevel.Info,
            null, { feature: 'Manager' })).toBeTruthy();
    });

    test.each(['edit', 'reset', 'clear', 'replace', 'discard', 'dispose'] as const)(
        'A manager call invalidated by %s fulfills with a blocking result',
        async action => {
            let work = deferredResult();
            let config = asyncField('Field1', () => work.promise);
            let { manager, logger } = setupManager([config]);
            let promise = manager.validate({ skipCallback: true });
            let field = manager.getFieldValueHost('Field1')!;

            if (action === 'edit')
                field.setValue('changed', { validate: false });
            else if (action === 'reset')
                field.setValue('initial', { reset: true, validate: false });
            else if (action === 'clear')
                manager.clearValidation({ skipCallback: true });
            else if (action === 'replace')
                manager.addOrUpdateValueHost(config, null);
            else if (action === 'discard')
                manager.discardValueHost('Field1');
            else
                manager.dispose();
            work.resolve({ conditionEvaluateResult: ConditionEvaluateResult.Match });

            let result = await promise;
            expect(result.doNotSave).toBe(true);
            expect(result.isValid).toBe(false);
            expect(result.runOutcome).toBe(ValidationRunOutcome.Obsolete);
            expect(logger.findMessage('Validation did not complete for the current inputs', LoggingLevel.Info,
                null, { feature: 'Manager' })).toBeTruthy();
        }
    );

    test('A declared dependency outside the selected group invalidates a pending manager call when edited', async () => {
        let work = deferredResult();
        let { manager, logger } = setupManager([
            asyncField('Owner', () => work.promise, { dependencyValueHostNames: ['Dependency'] }, 'A'),
            finishPartialFieldValueHostConfig({ name: 'Dependency', initialValue: 'before', group: 'B' })
        ]);
        let promise = manager.validate({ group: 'A', skipCallback: true });
        manager.getFieldValueHost('Dependency')!.setValue('after', { validate: false });
        work.resolve({ conditionEvaluateResult: ConditionEvaluateResult.Match });

        let result = await promise;
        expect(result.doNotSave).toBe(true);
        expect(result.runOutcome).toBe(ValidationRunOutcome.Obsolete);
        expect(logger.findMessage('Validation did not complete for the current inputs', LoggingLevel.Info,
            null, { feature: 'Manager' })).toBeTruthy();
    });

    test('An unrelated group edit does not invalidate the selected group', async () => {
        let work = deferredResult();
        let { manager, logger } = setupManager([
            asyncField('Owner', () => work.promise, undefined, 'A'),
            finishPartialFieldValueHostConfig({ name: 'Other', initialValue: 'before', group: 'B' })
        ]);
        let promise = manager.validate({ group: 'A', skipCallback: true });
        manager.getFieldValueHost('Other')!.setValue('after', { validate: false });
        work.resolve({ conditionEvaluateResult: ConditionEvaluateResult.Match });

        expect((await promise).doNotSave).toBe(false);
        expect(logger.captured.filter(entry => entry.level >= LoggingLevel.Warn)).toEqual([]);
    });

    test('Clearing a different group invalidates a pending manager validation', async () => {
        let work = deferredResult();
        let { manager, logger } = setupManager([
            asyncField('Owner', () => work.promise, undefined, 'A'),
            finishPartialFieldValueHostConfig({ name: 'Other', group: 'B' })
        ]);
        let otherField = manager.getFieldValueHost('Other')!;
        otherField.validate({ skipCallback: true });
        let promise = manager.validate({ group: 'A', skipCallback: true });

        expect(manager.clearValidation({ group: 'B', skipCallback: true })).toBe(true);
        expect(otherField.validationStatus).toBe(ValidationStatus.NotAttempted);
        work.resolve({ conditionEvaluateResult: ConditionEvaluateResult.Match });
        let result = await promise;
        expect(result).toEqual(expect.objectContaining({
            group: 'A', isValid: false, doNotSave: true, runOutcome: ValidationRunOutcome.Obsolete
        }));
        expect(logger.findMessage('Validation did not complete for the current inputs', LoggingLevel.Info,
            null, { feature: 'Manager' })).toBeTruthy();
    });

    test('Tracks an already calculated dependency without changing its value version', async () => {
        let work = deferredResult();
        let calculated: CalcValueHostConfig = {
            name: 'Calculated', valueHostType: ValueHostType.Calc,
            calcFn: (_host, resolver) => resolver.getValueHost('Dependency')!.getValue()
        };
        let { manager, logger } = setupManager([
            asyncField('Owner', (_host, resolver) => {
                expect(resolver.getValueHost('Calculated')!.getValue()).toBe('before');
                return work.promise;
            }, { dependencyValueHostNames: ['Calculated', 'Dependency'] }),
            finishPartialFieldValueHostConfig({ name: 'Dependency', initialValue: 'before' }),
            calculated
        ]);
        expect(manager.getValueHost('Calculated')!.getValue()).toBe('before');
        let promise = manager.validate({ skipCallback: true });
        work.resolve({ conditionEvaluateResult: ConditionEvaluateResult.Match });
        expect((await promise).doNotSave).toBe(false);
        expect(logger.captured.filter(entry => entry.level >= LoggingLevel.Warn)).toEqual([]);
    });

    test('A first calculation read that changes its counter blocks the call until validation is retried', async () => {
        let calculated: CalcValueHostConfig = {
            name: 'Calculated', valueHostType: ValueHostType.Calc,
            calcFn: (_host, resolver) => resolver.getValueHost('Dependency')!.getValue()
        };
        let { manager, logger } = setupManager([
            asyncField('Owner', async (_host, resolver) => {
                expect(resolver.getValueHost('Calculated')!.getValue()).toBe('before');
                return { conditionEvaluateResult: ConditionEvaluateResult.Match };
            }, { dependencyValueHostNames: ['Calculated', 'Dependency'] }),
            finishPartialFieldValueHostConfig({ name: 'Dependency', initialValue: 'before' }),
            calculated
        ]);
        let first = await manager.validate({ skipCallback: true });
        expect(first.doNotSave).toBe(true);
        expect(first.runOutcome).toBe(ValidationRunOutcome.Obsolete);
        expect(logger.findMessage('Validation did not complete for the current inputs', LoggingLevel.Info,
            null, { feature: 'Manager' })).toBeTruthy();

        let retry = await manager.validate({ skipCallback: true });
        expect(retry.doNotSave).toBe(false);
        expect(retry.runOutcome).toBe(ValidationRunOutcome.Completed);
        expect(logger.captured.filter(entry => entry.level >= LoggingLevel.Warn)).toEqual([]);
    });

    test('A later host callback revalidating an earlier host invalidates the manager run', async () => {
        let work = deferredResult();
        let { manager, logger } = setupManager([
            asyncField('First', () => work.promise),
            asyncField('Second', async () => ({ conditionEvaluateResult: ConditionEvaluateResult.Match }))
        ]);
        let restarted = false;
        manager.onValueHostValidationStateChanged = host => {
            if (host.getName() === 'Second' && !restarted) {
                restarted = true;
                manager.getFieldValueHost('First')!.validate();
            }
        };
        let promise = manager.validate({ skipCallback: false });
        work.resolve({ conditionEvaluateResult: ConditionEvaluateResult.Match });
        let result = await promise;
        expect(restarted).toBe(true);
        expect(result.doNotSave).toBe(true);
        expect(result.runOutcome).toBe(ValidationRunOutcome.Obsolete);
        expect(logger.findMessage('Validation did not complete for the current inputs', LoggingLevel.Info,
            null, { feature: 'Manager' })).toBeTruthy();
    });

    test('Reentrant validation of the current host makes the manager run obsolete', async () => {
        let work = deferredResult();
        let { manager, logger } = setupManager([asyncField('Field1', () => work.promise)]);
        let reentered = false;
        manager.onValueHostValidationStateChanged = host => {
            if (!reentered) {
                reentered = true;
                manager.getFieldValueHost(host.getName())!.validate();
            }
        };
        let promise = manager.validate();
        work.resolve({ conditionEvaluateResult: ConditionEvaluateResult.Match });

        let result = await promise;
        expect(result.doNotSave).toBe(true);
        expect(result.runOutcome).toBe(ValidationRunOutcome.Obsolete);
        expect(reentered).toBe(true);
        expect(logger.findMessage('Validation did not complete for the current inputs', LoggingLevel.Info,
            null, { feature: 'Manager' })).toBeTruthy();
    });

    test('An unexpected host startup error is logged and fulfills with a blocking result', async () => {
        let { manager, logger } = setupManager([asyncField('Field1',
            async () => ({ conditionEvaluateResult: ConditionEvaluateResult.Match }),
            { dependencyValueHostNames: ['Missing'] }
        )]);
        let notifications: ValidationState[] = [];
        manager.onValidationStateChanged = (_, state) => { notifications.push(state); };
        let result = await manager.validate();
        expect(result.isValid).toBe(false);
        expect(result.doNotSave).toBe(true);
        expect(result.runOutcome).toBe(ValidationRunOutcome.Failed);
        expect(notifications[notifications.length - 1]).toBe(result);
        expect(logger.findMessage('"Missing" not found', LoggingLevel.Error,
            LoggingCategory.Exception, { feature: 'Manager' })).toBeTruthy();
    });

    test('Waits for work already started on another host when a later host fails to start', async () => {
        let work = deferredResult();
        let { manager, logger } = setupManager([
            asyncField('First', () => work.promise),
            asyncField('Second', async () => ({ conditionEvaluateResult: ConditionEvaluateResult.Match }),
                { dependencyValueHostNames: ['Missing'] })
        ]);
        let settled = false;
        let promise = manager.validate({ skipCallback: true }).then(result => { settled = true; return result; });
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(settled).toBe(false);
        work.resolve({ conditionEvaluateResult: ConditionEvaluateResult.Match });

        let result = await promise;
        expect(result.doNotSave).toBe(true);
        expect(result.asyncProcessing).toBe(false);
        expect(result.runOutcome).toBe(ValidationRunOutcome.Failed);
        expect(logger.findMessage('"Missing" not found', LoggingLevel.Error,
            LoggingCategory.Exception, { feature: 'Manager' })).toBeTruthy();
    });

    test('A startup failure followed by invalidation while earlier work is pending reports both outcomes', async () => {
        let work = deferredResult();
        let { manager, logger } = setupManager([
            asyncField('First', () => work.promise),
            asyncField('Second', async () => ({ conditionEvaluateResult: ConditionEvaluateResult.Match }),
                { dependencyValueHostNames: ['Missing'] })
        ]);
        let promise = manager.validate({ skipCallback: true });
        manager.clearValidation({ skipCallback: true });
        work.resolve({ conditionEvaluateResult: ConditionEvaluateResult.Match });

        let result = await promise;
        expect(result).toEqual(expect.objectContaining({
            isValid: false, doNotSave: true, runOutcome: ValidationRunOutcome.FailedAndObsolete
        }));
        expect(logger.findMessage('"Missing" not found', LoggingLevel.Error,
            LoggingCategory.Exception, { feature: 'Manager' })).toBeTruthy();
        expect(logger.findMessage('Validation did not complete for the current inputs', LoggingLevel.Info,
            null, { feature: 'Manager' })).toBeTruthy();
    });

    test('A custom Promise validator rejection is observed and returned as a blocking manager result', async () => {
        let reject!: (error: Error) => void;
        let custom: ValidatorConfig = {
            validatorType: ValidatorType.Validator, errorCode: 'Custom', conditionConfig: null,
            conditionCreator: () => ({
                conditionType: 'CustomCondition', category: ConditionCategory.Contents,
                evaluate: () => ConditionEvaluateResult.Match
            })
        };
        let config = finishPartialFieldValueHostConfig({
            name: 'Field1', validatorConfigs: [custom]
        });
        let { manager, logger } = setupManager([config]);
        let validator = manager.getFieldValueHost('Field1')!.getValidator('Custom')!;
        validator.validate = () => new Promise<ValidatorValidateResult>((_, fail) => { reject = fail; });
        let promise = manager.validate({ skipCallback: true });
        reject(new Error('Custom validator failed'));

        let result = await promise;
        expect(result.doNotSave).toBe(true);
        expect(result.asyncProcessing).toBe(false);
        expect(result.runOutcome).toBe(ValidationRunOutcome.Failed);
        expect(logger.findMessage('Error: Custom validator failed', LoggingLevel.Error, LoggingCategory.Exception,
            { feature: 'ValueHost', identity: 'Field1' })).toBeTruthy();
        expect(logger.findMessage('Custom validator failed', LoggingLevel.Error, LoggingCategory.Exception,
            { feature: 'Manager' })).toBeTruthy();
    });

    test('A rejected completion does not stop the manager from waiting for another pending host', async () => {
        let reject!: (error: Error) => void;
        let work = deferredResult();
        let custom: ValidatorConfig = {
            validatorType: ValidatorType.Validator, errorCode: 'Custom', conditionConfig: null,
            conditionCreator: () => ({
                conditionType: 'CustomCondition', category: ConditionCategory.Contents,
                evaluate: () => ConditionEvaluateResult.Match
            })
        };
        let { manager, logger } = setupManager([
            finishPartialFieldValueHostConfig({ name: 'First', validatorConfigs: [custom] }),
            asyncField('Second', () => work.promise)
        ]);
        manager.getFieldValueHost('First')!.getValidator('Custom')!.validate =
            () => new Promise<ValidatorValidateResult>((_, fail) => { reject = fail; });
        let settled = false;
        let promise = manager.validate({ skipCallback: true }).then(result => { settled = true; return result; });

        reject(new Error('Custom validator failed'));
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(settled).toBe(false);
        expect(manager.getFieldValueHost('Second')!.asyncProcessing).toBe(true);
        work.resolve({ conditionEvaluateResult: ConditionEvaluateResult.Match });

        let result = await promise;
        expect(result).toEqual(expect.objectContaining({
            isValid: false, doNotSave: true, asyncProcessing: false, runOutcome: ValidationRunOutcome.Failed
        }));
        expect(logger.findMessage('Error: Custom validator failed', LoggingLevel.Error, LoggingCategory.Exception,
            { feature: 'ValueHost', identity: 'First' })).toBeTruthy();
        expect(logger.findMessage('Custom validator failed', LoggingLevel.Error, LoggingCategory.Exception,
            { feature: 'Manager' })).toBeTruthy();
    });

    test('Rejected custom host completions are logged and produce a failed result after all work settles', async () => {
        let services = createJivsServicesForTesting();
        let logger = new TestingLoggingService(LoggingLevel.Debug);
        services.loggingService = logger;
        addTestValidatableValueHostGeneratorToServices(services);
        let manager = new ValueHostsManager({ services, valueHostConfigs: [createValidatableValueHostBaseConfig()] });
        let host = manager.getValueHost('Field1') as TestValidatableValueHost;
        let rejectError!: (reason: Error) => void;
        let rejectString!: (reason: string) => void;
        let finish!: () => void;
        let first = new Promise<void>((_resolve, reject) => { rejectError = reject; });
        let second = new Promise<void>((_resolve, reject) => { rejectString = reject; });
        let third = new Promise<void>(resolve => { finish = resolve; });
        host.validateWillReturn = { status: ValidationStatus.Valid, issuesFound: null, completions: [first, second, third] };
        let notifications: ValidationState[] = [];
        manager.onValidationStateChanged = (_, state) => { notifications.push(state); };
        let settled = false;
        let promise = manager.validate().then(result => { settled = true; return result; });

        rejectError(new Error('First completion failed'));
        rejectString('Second completion failed');
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(settled).toBe(false);
        finish();
        let result = await promise;

        expect(result).toEqual(expect.objectContaining({
            isValid: false, doNotSave: true, runOutcome: ValidationRunOutcome.Failed
        }));
        expect(notifications).toEqual([result]);
        expect(logger.findMessage('First completion failed', LoggingLevel.Error, LoggingCategory.Exception,
            { feature: 'Manager', type: ValueHostsManager, hasData: false })).toBeTruthy();
        expect(logger.findMessage('Second completion failed', LoggingLevel.Error, LoggingCategory.Exception,
            { feature: 'Manager', type: ValueHostsManager, hasData: false })).toBeTruthy();
    });

    test('Waits for the completion returned by a custom validatable host', async () => {
        let services = createJivsServicesForTesting();
        let logger = new TestingLoggingService(LoggingLevel.Debug);
        services.loggingService = logger;
        addTestValidatableValueHostGeneratorToServices(services);
        let manager = new ValueHostsManager({ services, valueHostConfigs: [createValidatableValueHostBaseConfig()] });
        let host = manager.getValueHost('Field1') as TestValidatableValueHost;
        let finish!: () => void;
        let completion = new Promise<void>(resolve => { finish = resolve; }).then(() => {
            host.setValidationStatus(ValidationStatus.Valid);
        });
        host.validateWillReturn = { status: ValidationStatus.Undetermined, issuesFound: null, completions: [completion] };
        let settled = false;
        let promise = manager.validate({ skipCallback: true }).then(result => { settled = true; return result; });
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(settled).toBe(false);

        finish();
        let result = await promise;
        expect(host.validationStatus).toBe(ValidationStatus.Valid);
        expect(result.doNotSave).toBe(false);
        expect(logger.captured.filter(entry => entry.level >= LoggingLevel.Warn)).toEqual([]);
    });

    test.each([ValidationStatus.Undetermined, ValidationStatus.NotAttempted])(
        'Clearing the manager invalidates a pending custom host run even when its status is %s',
        async status => {
            let services = createJivsServicesForTesting();
            let logger = new TestingLoggingService(LoggingLevel.Debug);
            services.loggingService = logger;
            addTestValidatableValueHostGeneratorToServices(services);
            let manager = new ValueHostsManager({ services, valueHostConfigs: [createValidatableValueHostBaseConfig()] });
            let host = manager.getValueHost('Field1') as TestValidatableValueHost;
            let finish!: () => void;
            let completion = new Promise<void>(resolve => { finish = resolve; });
            host.validateWillReturn = { status, issuesFound: null, completions: [completion] };
            let notifications: ValidationState[] = [];
            manager.onValidationStateChanged = (_, state) => { notifications.push(state); };
            logger.clearAll();

            let promise = manager.validate();
            expect(manager.clearValidation({ skipCallback: true })).toBe(status !== ValidationStatus.NotAttempted);
            finish();

            let result = await promise;
            expect(result).toEqual(expect.objectContaining({
                isValid: false, doNotSave: true, runOutcome: ValidationRunOutcome.Obsolete
            }));
            expect(notifications).toEqual([]);
            expect(logger.findMessage('Validation did not complete for the current inputs', LoggingLevel.Info,
                null, { feature: 'Manager' })).toBeTruthy();
        }
    );

    test('A throwing final manager callback is logged and the Promise fulfills with a blocking state', async () => {
        let { manager, logger } = setupManager([]);
        manager.onValidationStateChanged = () => { throw new Error('Observer failed'); };

        let result = await manager.validate();
        expect(result.isValid).toBe(false);
        expect(result.doNotSave).toBe(true);
        expect(result.runOutcome).toBe(ValidationRunOutcome.Failed);
        expect(manager.currentValidationState()).not.toHaveProperty('runOutcome');
        expect(logger.findMessage('Observer failed', LoggingLevel.Error, LoggingCategory.Exception,
            { feature: 'Manager' })).toBeTruthy();
    });

    test('A final callback that invalidates the run and throws reports both outcomes', async () => {
        let { manager, logger } = setupManager([]);
        let notifiedOutcome: ValidationRunOutcome | undefined;
        manager.onValidationStateChanged = (_, state) => {
            notifiedOutcome = state.runOutcome;
            manager.clearValidation({ skipCallback: true });
            throw new Error('Observer failed after clearing');
        };

        let result = await manager.validate();
        expect(notifiedOutcome).toBe(ValidationRunOutcome.Completed);
        expect(result).toEqual(expect.objectContaining({
            isValid: false, doNotSave: true, runOutcome: ValidationRunOutcome.FailedAndObsolete
        }));
        expect(logger.findMessage('Observer failed after clearing', LoggingLevel.Error, LoggingCategory.Exception,
            { feature: 'Manager' })).toBeTruthy();
    });

    test('A final callback that edits an input and throws reports both outcomes', async () => {
        let { manager, logger } = setupManager([finishPartialFieldValueHostConfig({
            name: 'Field1', initialValue: 'before'
        })]);
        let notifiedOutcome: ValidationRunOutcome | undefined;
        manager.onValidationStateChanged = (_, state) => {
            notifiedOutcome = state.runOutcome;
            manager.onValidationStateChanged = null;
            manager.getFieldValueHost('Field1')!.setValue('after', { validate: false });
            throw new Error('Observer failed after edit');
        };

        let result = await manager.validate();
        expect(notifiedOutcome).toBe(ValidationRunOutcome.Completed);
        expect(result).toEqual(expect.objectContaining({
            isValid: false, doNotSave: true, runOutcome: ValidationRunOutcome.FailedAndObsolete
        }));
        expect(logger.findMessage('Observer failed after edit', LoggingLevel.Error, LoggingCategory.Exception,
            { feature: 'Manager' })).toBeTruthy();
    });

    test('A freshness check that throws after notification is logged and returns a blocking failure', async () => {
        let services = createJivsServicesForTesting();
        let logger = new TestingLoggingService(LoggingLevel.Debug);
        services.loggingService = logger;
        let manager = new FreshnessFailureManager({
            services, valueHostConfigs: [finishPartialFieldValueHostConfig({ name: 'Field1' })]
        });
        let notifications: ValidationState[] = [];
        manager.onValidationStateChanged = (_, state) => {
            notifications.push(state);
            manager.failLookup = true;
        };
        logger.clearAll();

        let result = await manager.validate();

        expect(notifications).toHaveLength(1);
        expect(notifications[0].runOutcome).toBe(ValidationRunOutcome.Completed);
        expect(result).toEqual(expect.objectContaining({
            isValid: false, doNotSave: true, runOutcome: ValidationRunOutcome.Failed
        }));
        expect(logger.findMessage('Freshness lookup failed', LoggingLevel.Error, LoggingCategory.Exception,
            { feature: 'Manager' })).toBeTruthy();
    });

    test('A freshness check that throws while handling a callback error logs both errors and returns a blocking failure', async () => {
        let services = createJivsServicesForTesting();
        let logger = new TestingLoggingService(LoggingLevel.Debug);
        services.loggingService = logger;
        let manager = new FreshnessFailureManager({
            services, valueHostConfigs: [finishPartialFieldValueHostConfig({ name: 'Field1' })]
        });
        manager.onValidationStateChanged = () => {
            manager.failLookup = true;
            throw new Error('Observer failed before freshness check');
        };
        logger.clearAll();

        let result = await manager.validate();

        expect(result).toEqual(expect.objectContaining({
            isValid: false, doNotSave: true, runOutcome: ValidationRunOutcome.Failed
        }));
        expect(logger.findMessage('Observer failed before freshness check', LoggingLevel.Error, LoggingCategory.Exception,
            { feature: 'Manager' })).toBeTruthy();
        expect(logger.findMessage('Freshness lookup failed', LoggingLevel.Error, LoggingCategory.Exception,
            { feature: 'Manager' })).toBeTruthy();
    });

    test('A snapshot error is logged and the final callback receives a blocking fallback state', async () => {
        let services = createJivsServicesForTesting();
        let logger = new TestingLoggingService(LoggingLevel.Debug);
        services.loggingService = logger;
        let manager = new SnapshotFailureManager({ services, valueHostConfigs: [] });
        let notifications: ValidationState[] = [];
        manager.onValidationStateChanged = (_, state) => { notifications.push(state); };

        let result = await manager.validate();
        expect(result).toEqual(expect.objectContaining({
            isValid: false, doNotSave: true, runOutcome: ValidationRunOutcome.Failed
        }));
        expect(notifications).toEqual([result]);
        expect(logger.findMessage('Snapshot failed', LoggingLevel.Error, LoggingCategory.Exception,
            { feature: 'Manager' })).toBeTruthy();
    });

    test('A state calculation error still fulfills with a last-resort blocking snapshot', async () => {
        let services = createJivsServicesForTesting();
        let logger = new TestingLoggingService(LoggingLevel.Debug);
        services.loggingService = logger;
        let manager = new FallbackSnapshotManager({ services, valueHostConfigs: [] });
        let notifications: ValidationState[] = [];
        manager.onValidationStateChanged = (_, state) => { notifications.push(state); };

        let result = await manager.validate({ group: 'A' });
        expect(result).toEqual({
            isValid: false, doNotSave: true,
            issuesFound: null,
            asyncProcessing: false,
            group: 'A',
            runOutcome: ValidationRunOutcome.Failed
        });
        expect(notifications).toEqual([result]);
        expect(logger.findMessage('State calculation failed', LoggingLevel.Error, LoggingCategory.Exception,
            { feature: 'Manager' })).toBeTruthy();
    });

    test('Reentrant validation while creating the snapshot does not publish or cache the obsolete result', async () => {
        let services = createJivsServicesForTesting();
        let logger = new TestingLoggingService(LoggingLevel.Debug);
        services.loggingService = logger;
        let manager = new ReentrantSnapshotManager({ services, valueHostConfigs: [] });
        let notifications: ValidationState[] = [];
        manager.onValidationStateChanged = (_, state) => { notifications.push(state); };
        let newer!: Promise<ValidationState>;
        manager.onSnapshot = () => { newer = manager.validate({ group: 'B' }); };

        let older = await manager.validate({ group: 'A' });
        let current = await newer;
        expect(older.doNotSave).toBe(true);
        expect(older.runOutcome).toBe(ValidationRunOutcome.Obsolete);
        expect(current.doNotSave).toBe(false);
        expect(current.runOutcome).toBe(ValidationRunOutcome.Completed);
        expect(notifications).toEqual([current]);
        expect(manager.currentValidationState().group).toBeUndefined();
        expect(logger.findMessage('Validation became obsolete while creating its snapshot', LoggingLevel.Info,
            null, { feature: 'Manager' })).toBeTruthy();
    });

    test('A snapshot error that also invalidates the run reports both outcomes', async () => {
        let services = createJivsServicesForTesting();
        let logger = new TestingLoggingService(LoggingLevel.Debug);
        services.loggingService = logger;
        let manager = new ReentrantSnapshotManager({ services, valueHostConfigs: [] });
        manager.onSnapshot = () => {
            manager.clearValidation({ skipCallback: true });
            throw new Error('Snapshot failed after clearing');
        };

        let result = await manager.validate({ skipCallback: true });
        expect(result).toEqual(expect.objectContaining({
            isValid: false, doNotSave: true, runOutcome: ValidationRunOutcome.FailedAndObsolete
        }));
        expect(logger.findMessage('Snapshot failed after clearing', LoggingLevel.Error, LoggingCategory.Exception,
            { feature: 'Manager' })).toBeTruthy();
    });

    test('A blocking snapshot failure on an obsolete run reports both outcomes', async () => {
        let services = createJivsServicesForTesting();
        let logger = new TestingLoggingService(LoggingLevel.Debug);
        services.loggingService = logger;
        addTestValidatableValueHostGeneratorToServices(services);
        let manager = new ControllableSnapshotFailureManager({ services, valueHostConfigs: [createValidatableValueHostBaseConfig()] });
        let host = manager.getValueHost('Field1') as TestValidatableValueHost;
        let finish!: () => void;
        let completion = new Promise<void>(resolve => { finish = resolve; });
        host.validateWillReturn = { status: ValidationStatus.Valid, issuesFound: null, completions: [completion] };

        let promise = manager.validate({ skipCallback: true });
        manager.clearValidation({ skipCallback: true });
        manager.failCalculation = true;
        finish();
        let result = await promise;

        expect(result).toEqual(expect.objectContaining({
            isValid: false, doNotSave: true, runOutcome: ValidationRunOutcome.FailedAndObsolete
        }));
        expect(logger.findMessage('State calculation failed', LoggingLevel.Error, LoggingCategory.Exception,
            { feature: 'Manager' })).toBeTruthy();
        expect(logger.findMessage('Validation did not complete for the current inputs', LoggingLevel.Info,
            null, { feature: 'Manager' })).toBeTruthy();
    });

    test('A rejected host completion after the run becomes obsolete reports both outcomes', async () => {
        let services = createJivsServicesForTesting();
        let logger = new TestingLoggingService(LoggingLevel.Debug);
        services.loggingService = logger;
        addTestValidatableValueHostGeneratorToServices(services);
        let manager = new ValueHostsManager({ services, valueHostConfigs: [createValidatableValueHostBaseConfig()] });
        let host = manager.getValueHost('Field1') as TestValidatableValueHost;
        let reject!: (error: Error) => void;
        let completion = new Promise<void>((_resolve, fail) => { reject = fail; });
        host.validateWillReturn = { status: ValidationStatus.Valid, issuesFound: null, completions: [completion] };

        let promise = manager.validate({ skipCallback: true });
        manager.clearValidation({ skipCallback: true });
        reject(new Error('Host completion failed'));
        let result = await promise;

        expect(result).toEqual(expect.objectContaining({
            isValid: false, doNotSave: true, runOutcome: ValidationRunOutcome.FailedAndObsolete
        }));
        expect(logger.findMessage('Validation did not complete for the current inputs', LoggingLevel.Info,
            null, { feature: 'Manager' })).toBeTruthy();
        expect(logger.findMessage('Host completion failed', LoggingLevel.Error, LoggingCategory.Exception,
            { feature: 'Manager', type: ValueHostsManager, hasData: false })).toBeTruthy();
    });

    test('Reentrant validation in the final callback causes the older call to return a blocking result', async () => {
        let { manager, logger } = setupManager([finishPartialFieldValueHostConfig({ name: 'Field1' })]);
        let newer!: Promise<ValidationState>;
        manager.onValidationStateChanged = () => {
            newer = manager.validate({ group: 'B', skipCallback: true });
        };

        let older = await manager.validate({ group: 'A' });
        expect(older.doNotSave).toBe(true);
        expect(older.runOutcome).toBe(ValidationRunOutcome.Obsolete);
        expect((await newer).doNotSave).toBe(false);
        expect(logger.findMessage('Validation became obsolete during notification', LoggingLevel.Info,
            null, { feature: 'Manager' })).toBeTruthy();
    });

    test('Validation after disposal fulfills with a logged blocking result', async () => {
        let { manager, logger } = setupManager([]);
        manager.dispose();

        let result = await manager.validate();
        expect(result).toEqual(expect.objectContaining({ isValid: false, doNotSave: true }));
        expect(result.runOutcome).toBe(ValidationRunOutcome.Failed);
        expect(logger.findMessage('ValueHostsManager has been disposed', LoggingLevel.Error, LoggingCategory.Exception,
            { feature: 'Manager' })).toBeTruthy();
    });

    test('Disposal during a pending validation makes the run obsolete', async () => {
        let services = createJivsServicesForTesting();
        let logger = new TestingLoggingService(LoggingLevel.Debug);
        services.loggingService = logger;
        addTestValidatableValueHostGeneratorToServices(services);
        let manager = new ValueHostsManager({ services, valueHostConfigs: [createValidatableValueHostBaseConfig()] });
        let host = manager.getValueHost('Field1') as TestValidatableValueHost;
        let finish!: () => void;
        let completion = new Promise<void>(resolve => { finish = resolve; });
        host.validateWillReturn = { status: ValidationStatus.Valid, issuesFound: null, completions: [completion] };

        let promise = manager.validate({ skipCallback: true });
        manager.dispose();
        finish();
        expect((await promise).runOutcome).toBe(ValidationRunOutcome.Obsolete);
        expect(logger.findMessage('Validation did not complete for the current inputs', LoggingLevel.Info,
            null, { feature: 'Manager' })).toBeTruthy();
    });

    test('A newer manager call can restart the pending validator', async () => {
        let first = deferredResult();
        let second = deferredResult();
        let calls = 0;
        let { manager } = setupManager([asyncField('Field1', () => {
            calls++;
            return calls === 1 ? first.promise : second.promise;
        }, { restartWhenPending: RestartWhenPending.Always })]);

        let oldRun = manager.validate({ skipCallback: true });
        let newRun = manager.validate({ skipCallback: true });
        expect(calls).toBe(2);
        second.resolve({ conditionEvaluateResult: ConditionEvaluateResult.Match });
        expect((await newRun).doNotSave).toBe(false);
        expect((await oldRun).doNotSave).toBe(true);
        first.resolve({ conditionEvaluateResult: ConditionEvaluateResult.Match });
    });
});

// Synchronous integration verifies how the operation produces and reports host results.
describe('ValueHostsManagerValidationOperation synchronous integration', () => {

    test('With 1 fieldValueHost with 2 validators, one Match the other NoMatch, returns {isValid:false, doNotSave: true, issuesFound: [1 found] }', async () => {
        let config = setupFieldValueHostConfig(0, [AlwaysMatchesConditionType, NeverMatchesConditionType]);
        let setup = setupValueHostsManager([config]);

        let expectedIssueFound: IssueFound = {
            errorCode: NeverMatchesConditionType,
            valueHostName: 'Field1',
            errorMessage: 'Error 1: ' + NeverMatchesConditionType,
            summaryMessage: 'Summary 1: ' + NeverMatchesConditionType,
            severity: ValidationSeverity.Error,
            doNotSave: true
        };

        let validationState: ValidationState | null = null;
        validationState = await setup.valueHostsManager.validate();
        let expectedValidationState: ValidationState = {
            isValid: false,
            doNotSave: true,
            issuesFound: [expectedIssueFound],
            rankedIssueType: IssueType.Validation,
            asyncProcessing: false,
            runOutcome: ValidationRunOutcome.Completed
        };
        expect(validationState).toEqual(expectedValidationState);
        expect(setup.valueHostsManager.currentValidationState()).toEqual({ ...expectedValidationState, runOutcome: undefined });

        expect(setup.valueHostsManager.isValid).toBe(false);
        expect(setup.valueHostsManager.doNotSave).toBe(true);

        expect(setup.valueHostsManager.getIssuesForField(config.name)).toEqual([expectedIssueFound]);
        expect(setup.valueHostsManager.getIssuesFound()).toEqual([expectedIssueFound]);
    });

    test('With 2 fieldValueHost that are both valid, returns {isValid:true, doNotSave: false, issuesFound: null}', async () => {

        let config1 = setupFieldValueHostConfig(0, [AlwaysMatchesConditionType]);
        let config2 = setupFieldValueHostConfig(1, [AlwaysMatchesConditionType]);

        let setup = setupValueHostsManager([config1, config2]);

        let validationState: ValidationState | null = null;
        validationState = await setup.valueHostsManager.validate();
        let expectedValidationState: ValidationState = {
            isValid: true,
            doNotSave: false,
            issuesFound: null,
            asyncProcessing: false,
            runOutcome: ValidationRunOutcome.Completed
        };
        expect(validationState).toEqual(expectedValidationState);
        expect(setup.valueHostsManager.currentValidationState()).toEqual({ ...expectedValidationState, runOutcome: undefined });

        expect(setup.valueHostsManager.isValid).toBe(true);
        expect(setup.valueHostsManager.doNotSave).toBe(false);

        expect(setup.valueHostsManager.getIssuesForField(config1.name)).toBeNull();
        expect(setup.valueHostsManager.getIssuesForField(config2.name)).toBeNull();
        expect(setup.valueHostsManager.getIssuesFound()).toBeNull();
    });

    test('With 2 fieldValueHost that are both undetermined, returns {isValid:true, doNotSave: false, issuesFound: null}', async () => {

        let config1 = setupFieldValueHostConfig(0, [IsUndeterminedConditionType]);
        let config2 = setupFieldValueHostConfig(1, [IsUndeterminedConditionType]);

        let setup = setupValueHostsManager([config1, config2]);

        let validationState: ValidationState | null = null;
        validationState = await setup.valueHostsManager.validate();
        let expectedValidationState: ValidationState = {
            isValid: true,
            doNotSave: false,
            issuesFound: null,
            asyncProcessing: false,
            runOutcome: ValidationRunOutcome.Completed
        };
        expect(validationState).toEqual(expectedValidationState);
        expect(setup.valueHostsManager.currentValidationState()).toEqual({ ...expectedValidationState, runOutcome: undefined });

        expect(setup.valueHostsManager.isValid).toBe(true);
        expect(setup.valueHostsManager.doNotSave).toBe(false);
        expect(setup.valueHostsManager.getIssuesForField(config1.name)).toBeNull();
        expect(setup.valueHostsManager.getIssuesForField(config2.name)).toBeNull();
        expect(setup.valueHostsManager.getIssuesFound()).toBeNull();
    });
    test('With 2 fieldValueHost that are both Invalid, returns {isValid:false, doNotSave: true, issuesFound: [2 entries]}', async () => {

        let config1 = setupFieldValueHostConfig(0, [NeverMatchesConditionType]);
        let config2 = setupFieldValueHostConfig(1, [NeverMatchesConditionType]);

        let setup = setupValueHostsManager([config1, config2]);
        let expectedIssueFound: IssueFound = {
            errorCode: NeverMatchesConditionType,
            valueHostName: 'Field1',
            errorMessage: 'Error 1: ' + NeverMatchesConditionType,
            summaryMessage: 'Summary 1: ' + NeverMatchesConditionType,
            severity: ValidationSeverity.Error,
            doNotSave: true
        };
        let expectedIssueFound2: IssueFound = {
            errorCode: NeverMatchesConditionType,
            valueHostName: 'Field2',
            errorMessage: 'Error 2: ' + NeverMatchesConditionType,
            summaryMessage: 'Summary 2: ' + NeverMatchesConditionType,
            severity: ValidationSeverity.Error,
            doNotSave: true
        };

        let validationState: ValidationState | null = null;
        validationState = await setup.valueHostsManager.validate();
        let expectedValidationState: ValidationState = {
            isValid: false,
            doNotSave: true,
            issuesFound: [expectedIssueFound, expectedIssueFound2],
            rankedIssueType: IssueType.Validation,
            asyncProcessing: false,
            runOutcome: ValidationRunOutcome.Completed
        };
        expect(validationState).toEqual(expectedValidationState);
        expect(setup.valueHostsManager.currentValidationState()).toEqual({ ...expectedValidationState, runOutcome: undefined });

        expect(setup.valueHostsManager.isValid).toBe(false);
        expect(setup.valueHostsManager.doNotSave).toBe(true);

        expect(setup.valueHostsManager.getIssuesForField(config1.name)).toEqual([expectedIssueFound]);
        expect(setup.valueHostsManager.getIssuesForField(config2.name)).toEqual([expectedIssueFound2]);

        expect(setup.valueHostsManager.getIssuesFound()).toEqual([expectedIssueFound, expectedIssueFound2]);
    });
    test('Validation clears a model-level external issue while retaining a field validator issue', async () => {

        let config = setupFieldValueHostConfig(0, [NeverMatchesConditionType]);
        let vc = config.validatorConfigs![0] as ValidatorConfig;
        vc.errorMessage = 'CONDITION ERROR';
        vc.summaryMessage = 'SUMMARY CONDITION ERROR';
        let setup = setupValueHostsManager([config]);
        let result = setup.valueHostsManager.addExternalIssuesFound([
            {
                errorMessage: 'BL_ERROR',
            }
        ], true);
        expect(result).toBe(true);
        await setup.valueHostsManager.validate();
        expect(setup.valueHostsManager.isValid).toBe(false);
        expect(setup.valueHostsManager.doNotSave).toBe(true);
        expect(setup.valueHostsManager.getIssuesFound()).toEqual([
            <IssueFound>{
                errorMessage: 'CONDITION ERROR',
                severity: ValidationSeverity.Error,
                valueHostName: config.name,
                errorCode: NeverMatchesConditionType,
                summaryMessage: 'SUMMARY CONDITION ERROR',
                doNotSave: true
            }]);
        expect(setup.valueHostsManager.getIssuesForField(config.name)).toEqual([<IssueFound>{
            errorMessage: 'CONDITION ERROR',
            severity: ValidationSeverity.Error,
            valueHostName: config.name,
            errorCode: NeverMatchesConditionType,
            summaryMessage: 'SUMMARY CONDITION ERROR',
            doNotSave: true
        }]);

        expect(setup.valueHostsManager.getValueHost(ModelValidatorsValueHostName)).toBeInstanceOf(ModelValidatorsValueHost);
        expect(setup.valueHostsManager.getIssuesForField(ModelValidatorsValueHostName)).toBeNull();
    });
    test('With 1 fieldValueHost and a Require condition that will evaluate as NoMatch, use option Preliminary=true, expect ValidationStatus.Undetermined because the Require issue is discarded', async () => {
        const conditionType = 'TEST';
        let config = setupFieldValueHostConfig(0, [conditionType]);
        let setup = setupValueHostsManager([config]);
        (setup.services.conditionFactory as ConditionFactory).register<UserSuppliedResultConditionConfig>(
            conditionType, (config) => new UserSuppliedResultCondition({
                conditionType: conditionType,
                category: ConditionCategory.Require,
                result: ConditionEvaluateResult.NoMatch
            }));

        (setup.valueHostsManager.getValueHost('Field1')! as IFieldValueHost).setTextValue('');

        let validationState: ValidationState | null = null;
        validationState = await setup.valueHostsManager.validate({ preliminary: true });
        expect(validationState).toEqual(<ValidationState>{
            isValid: true,
            doNotSave: false,
            issuesFound: null,
            asyncProcessing: false,
            runOutcome: ValidationRunOutcome.Completed
        });

        expect(setup.valueHostsManager.isValid).toBe(true);
        expect(setup.valueHostsManager.doNotSave).toBe(false);
        expect(setup.valueHostsManager.getIssuesForField(config.name)).toBeNull();
        expect(setup.valueHostsManager.getIssuesFound()).toBeNull();
    });
    test('With 1 fieldValueHost and a condition that will evaluate as NoMatch, use option Preliminary=false, expect ValidationStatus.Invalid because Preliminary is off', async () => {
        const conditionType = 'TEST';
        let config = setupFieldValueHostConfig(0, [conditionType]);
        let setup = setupValueHostsManager([config]);
        (setup.services.conditionFactory as ConditionFactory).register<UserSuppliedResultConditionConfig>(
            conditionType, (config) => new UserSuppliedResultCondition({
                conditionType: conditionType,
                category: ConditionCategory.Require,
                result: ConditionEvaluateResult.NoMatch
            }));
        let expectedIssueFound: IssueFound = {
            errorCode: conditionType,
            valueHostName: 'Field1',
            errorMessage: 'Error 1: ' + conditionType,
            summaryMessage: 'Summary 1: ' + conditionType,
            severity: ValidationSeverity.Severe, // only because Require conditions default to Severe
            doNotSave: true
        };

        (setup.valueHostsManager.getValueHost('Field1')! as IFieldValueHost).setValue('');
        let validationState: ValidationState | null = null;
        validationState = await setup.valueHostsManager.validate({ preliminary: false });
        expect(validationState).toEqual(<ValidationState>{
            isValid: false,
            doNotSave: true,
            issuesFound: [expectedIssueFound],
            rankedIssueType: IssueType.Validation,
            asyncProcessing: false,
            runOutcome: ValidationRunOutcome.Completed
        });

        expect(setup.valueHostsManager.isValid).toBe(false);
        expect(setup.valueHostsManager.doNotSave).toBe(true);

        expect(setup.valueHostsManager.getIssuesForField(config.name)).toEqual([expectedIssueFound]);

        expect(setup.valueHostsManager.getIssuesFound()).toEqual([expectedIssueFound]);
    });
    test('Preliminary=true validates a fieldValueHost that is NotAttempted', async () => {
        let config = setupFieldValueHostConfig(0, [NeverMatchesConditionType]);
        let setup = setupValueHostsManager([config]);
        let fvh = setup.valueHostsManager.getValueHost('Field1')! as IFieldValueHost;
        expect(fvh.validationStatus).toBe(ValidationStatus.NotAttempted);

        let validationState = await setup.valueHostsManager.validate({ preliminary: true });

        expect(fvh.validationStatus).toBe(ValidationStatus.Invalid);
        expect(validationState.isValid).toBe(false);
        expect(validationState.issuesFound!.length).toBe(1);
    });
    test('Preliminary=true validates a fieldValueHost that is NeedsValidation, as left by setValue with validate false', async () => {
        let config = setupFieldValueHostConfig(0, [NeverMatchesConditionType]);
        let setup = setupValueHostsManager([config]);
        let fvh = setup.valueHostsManager.getValueHost('Field1')! as IFieldValueHost;
        fvh.setValue('abc', { validate: false });
        expect(fvh.validationStatus).toBe(ValidationStatus.NeedsValidation);

        let validationState = await setup.valueHostsManager.validate({ preliminary: true });

        expect(fvh.validationStatus).toBe(ValidationStatus.Invalid);
        expect(validationState.isValid).toBe(false);
    });
    test('Preliminary=true skips fieldValueHosts that were already validated, keeping their results', async () => {
        let configValid = setupFieldValueHostConfig(0, [AlwaysMatchesConditionType]);
        let configInvalid = setupFieldValueHostConfig(1, [NeverMatchesConditionType]);
        let setup = setupValueHostsManager([configValid, configInvalid]);
        let fvhValid = setup.valueHostsManager.getValueHost('Field1')! as IFieldValueHost;
        let fvhInvalid = setup.valueHostsManager.getValueHost('Field2')! as IFieldValueHost;
        await setup.valueHostsManager.validate();
        expect(fvhValid.validationStatus).toBe(ValidationStatus.Valid);
        expect(fvhInvalid.validationStatus).toBe(ValidationStatus.Invalid);
        let validated: string[] = [];
        for (let fvh of [fvhValid, fvhInvalid])
        {
            let original = fvh.validate.bind(fvh);
            fvh.validate = (options) => { validated.push(fvh.getName()); return original(options); };
        }

        let validationState = await setup.valueHostsManager.validate({ preliminary: true });

        expect(validated).toEqual([]);
        expect(fvhValid.validationStatus).toBe(ValidationStatus.Valid);
        expect(fvhInvalid.validationStatus).toBe(ValidationStatus.Invalid);
        expect(validationState.isValid).toBe(false);
        expect(validationState.issuesFound!.length).toBe(1);
    });
    test('Preliminary=true validates only the fieldValueHosts that are NotAttempted or NeedsValidation in a mix', async () => {
        let configDone = setupFieldValueHostConfig(0, [NeverMatchesConditionType]);
        let configPending = setupFieldValueHostConfig(1, [NeverMatchesConditionType]);
        let setup = setupValueHostsManager([configDone, configPending]);
        let fvhDone = setup.valueHostsManager.getValueHost('Field1')! as IFieldValueHost;
        let fvhPending = setup.valueHostsManager.getValueHost('Field2')! as IFieldValueHost;
        fvhDone.validate();
        fvhPending.setValue('abc', { validate: false });

        await setup.valueHostsManager.validate({ preliminary: true });

        expect(fvhDone.validationStatus).toBe(ValidationStatus.Invalid);
        expect(fvhPending.validationStatus).toBe(ValidationStatus.Invalid);
        expect(setup.valueHostsManager.getIssuesFound()!.length).toBe(2);
    });
    test('With 1 fieldValueHost and a condition that will evaluate as NoMatch during Edit, use option DuringEdit=true, expect Invalid', async () => {
        let config = setupFieldValueHostConfig(0, [NeverMatchesConditionType]);
        let setup = setupValueHostsManager([config]);
        let expectedIssueFound: IssueFound = {
            errorCode: NeverMatchesConditionType,
            valueHostName: 'Field1',
            errorMessage: 'Error 1: ' + NeverMatchesConditionType,
            summaryMessage: 'Summary 1: ' + NeverMatchesConditionType,
            severity: ValidationSeverity.Error,
            doNotSave: true
        };

        (setup.valueHostsManager.getValueHost('Field1')! as IFieldValueHost).setTextValue('');
        let validationState: ValidationState | null = null;
        validationState = await setup.valueHostsManager.validate({ duringEdit: true });
        expect(validationState).toEqual(<ValidationState>{
            isValid: false,
            doNotSave: true,
            issuesFound: [expectedIssueFound],
            rankedIssueType: IssueType.Validation,
            asyncProcessing: false,
            runOutcome: ValidationRunOutcome.Completed
        });

    });
    test('With 1 fieldValueHost and a condition that will evaluate as NoMatch during edit, use option DuringEdit=true, expect Invalid', async () => {
        let config = setupFieldValueHostConfig(0, [NeverMatchesConditionType]);
        let setup = setupValueHostsManager([config]);
        let expectedIssueFound: IssueFound = {
            errorCode: NeverMatchesConditionType,
            valueHostName: 'Field1',
            errorMessage: 'Error 1: ' + NeverMatchesConditionType,
            summaryMessage: 'Summary 1: ' + NeverMatchesConditionType,
            severity: ValidationSeverity.Error,
            doNotSave: true
        };

        setup.valueHostsManager.getFieldValueHost('Field1')?.setTextValue(''); // requires text for duringEdit
        let validationState: ValidationState | null = null;
        validationState = await setup.valueHostsManager.validate({ duringEdit: true });
        expect(validationState).toEqual(<ValidationState>{
            isValid: false,
            doNotSave: true,
            issuesFound: [expectedIssueFound],
            rankedIssueType: IssueType.Validation,
            asyncProcessing: false,
            runOutcome: ValidationRunOutcome.Completed
        });
    });
    test('With 1 fieldValueHost that has a string value and a condition that will evaluate as Match during edit, use option DuringEdit=true, expect Valid', async () => {
        let config = setupFieldValueHostConfig(0, [AlwaysMatchesConditionType]);
        let setup = setupValueHostsManager([config]);
        setup.valueHostsManager.getFieldValueHost(config.name)?.setTextValue('Text');
        let validationState: ValidationState | null = null;
        validationState = await setup.valueHostsManager.validate({ duringEdit: true });
        expect(validationState).toEqual(<ValidationState>{
            isValid: true,
            doNotSave: false,
            issuesFound: null,
            asyncProcessing: false,
            runOutcome: ValidationRunOutcome.Completed
        });
    });
    test('With 1 fieldValueHost that has an undefined value and a condition that will evaluate as Match during edit, use option DuringEdit=true, expect Undetermined because DuringEdit requires a string value', async () => {
        let config = setupFieldValueHostConfig(0, [AlwaysMatchesConditionType]);
        let setup = setupValueHostsManager([config]);

        setup.valueHostsManager.getFieldValueHost(config.name)?.setTextValue(undefined);
        let validationState: ValidationState | null = null;
        validationState = await setup.valueHostsManager.validate({ duringEdit: true });
        expect(validationState).toEqual(<ValidationState>{
            isValid: true,
            doNotSave: false,
            issuesFound: null,
            asyncProcessing: false,
            runOutcome: ValidationRunOutcome.Completed
        });

    });
    test('With 1 fieldValueHost and a condition that will evaluate as NoMatch, use option DuringEdit=false, expect normal Invalid as DuringEdit has no impact on Category=Require validators', async () => {
        let config = setupFieldValueHostConfig(0, [NeverMatchesConditionType]);
        let setup = setupValueHostsManager([config]);
        let expectedIssueFound: IssueFound = {
            errorCode: NeverMatchesConditionType,
            valueHostName: 'Field1',
            errorMessage: 'Error 1: ' + NeverMatchesConditionType,
            summaryMessage: 'Summary 1: ' + NeverMatchesConditionType,
            severity: ValidationSeverity.Error,
            doNotSave: true
        };

        (setup.valueHostsManager.getValueHost('Field1')! as IFieldValueHost).setValue('');

        let validationState: ValidationState | null = null;
        validationState = await setup.valueHostsManager.validate({ duringEdit: false });
        expect(validationState).toEqual(<ValidationState>{
            isValid: false,
            doNotSave: true,
            issuesFound: [expectedIssueFound],
            rankedIssueType: IssueType.Validation,
            asyncProcessing: false,
            runOutcome: ValidationRunOutcome.Completed
        });

    });
    test('With 1 fieldValueHost and a condition that does not implement IEvaluateConditionDuringEdits, use option DuringEdit=true, expect condition to be skipped and array of ValidateResults = []', async () => {
        let config = setupFieldValueHostConfig(0, [UserSuppliedResultConditionType]);
        let vc = config.validatorConfigs![0] as ValidatorConfig;
        (vc.conditionConfig as UserSuppliedResultConditionConfig).result = ConditionEvaluateResult.Match;
        let setup = setupValueHostsManager([config]);

        let vh = (setup.valueHostsManager.getValueHost('Field1')! as IFieldValueHost);
        vh.setTextValue('');

        let validationState: ValidationState | null = null;
        validationState = await setup.valueHostsManager.validate({ duringEdit: true });
        expect(validationState).toEqual(<ValidationState>{
            isValid: true,
            doNotSave: false,
            issuesFound: null,
            asyncProcessing: false,
            runOutcome: ValidationRunOutcome.Completed
        });

    });
    test('With 1 fieldValueHost and a NeverMatch condition that will evaluate as NoMatch, use option DuringEdit=false, expect normal Invalid as DuringEdit=false has no impact on including validators', async () => {
        let config = setupFieldValueHostConfig(0, [NeverMatchesConditionType]);
        let setup = setupValueHostsManager([config]);
        let expectedIssueFound: IssueFound = {
            errorCode: NeverMatchesConditionType,
            valueHostName: 'Field1',
            errorMessage: 'Error 1: ' + NeverMatchesConditionType,
            summaryMessage: 'Summary 1: ' + NeverMatchesConditionType,
            severity: ValidationSeverity.Error,
            doNotSave: true
        };

        (setup.valueHostsManager.getValueHost('Field1')! as IFieldValueHost).setValue('');

        let validationState: ValidationState | null = null;
        validationState = await setup.valueHostsManager.validate({ duringEdit: false });
        expect(validationState).toEqual(<ValidationState>{
            isValid: false,
            doNotSave: true,
            issuesFound: [expectedIssueFound],
            rankedIssueType: IssueType.Validation,
            asyncProcessing: false,
            runOutcome: ValidationRunOutcome.Completed
        });
    });
    test('OnValidated callback test', async () => {
        let callbackValue: ValidationState | null = null;
        let callback = (vhm: IValueHostsManager, validationState: ValidationState) => {
            callbackValue = validationState
        };
        let config = setupFieldValueHostConfig(0, [AlwaysMatchesConditionType]);
        let setup = setupValueHostsManager([config], null, {
            onValidationStateChanged: callback
        });

        let validationState = await setup.valueHostsManager.validate();

        expect(callbackValue).toEqual(<ValidationState>{
            isValid: true,
            doNotSave: false,
            issuesFound: null,
            asyncProcessing: false,
            runOutcome: ValidationRunOutcome.Completed
        });
    });
    test('OnValidated callback test with skipCallback does not callback', async () => {
        let callbackValue: ValidationState | null = null;
        let callback = (vhm: IValueHostsManager, validationState: ValidationState) => {
            callbackValue = validationState
        };
        let config = setupFieldValueHostConfig(0, [AlwaysMatchesConditionType]);
        let setup = setupValueHostsManager([config], null, {
            onValidationStateChanged: callback
        });

        let validationState = await setup.valueHostsManager.validate({ skipCallback: true });

        expect(callbackValue).toBeNull();
    });
    test('When ValueHost.isEnabled=false, even though validator is valid, result is as if the validator did not get used because its own ValidationStatus=Disabled', async () => {
        let config = setupFieldValueHostConfig(0, [AlwaysMatchesConditionType]);
        let setup = setupValueHostsManager([config]);
        let vh = setup.valueHostsManager.getFieldValueHost(config.name)!;
        vh.setEnabled(false);
        await setup.valueHostsManager.validate();
        expect(vh.validationStatus).toBe(ValidationStatus.Disabled);
        expect(setup.valueHostsManager.isValid).toBe(true);
        expect(setup.valueHostsManager.doNotSave).toBe(false);
        expect(setup.valueHostsManager.getIssuesForField(config.name)).toBeNull();
        expect(setup.valueHostsManager.getIssuesFound()).toBeNull();
    });
    test('When ValueHost.isEnabled=false, even though validator is invalid, result is as if the validator did not get used because its own ValidationStatus=Disabled', async () => {
        let config = setupFieldValueHostConfig(0, [NeverMatchesConditionType]);
        let setup = setupValueHostsManager([config]);
        let vh = setup.valueHostsManager.getFieldValueHost(config.name)!;
        vh.setEnabled(false);
        await setup.valueHostsManager.validate();
        expect(vh.validationStatus).toBe(ValidationStatus.Disabled);
        expect(setup.valueHostsManager.isValid).toBe(true);
        expect(setup.valueHostsManager.doNotSave).toBe(false);
        expect(setup.valueHostsManager.getIssuesForField(config.name)).toBeNull();
        expect(setup.valueHostsManager.getIssuesFound()).toBeNull();
    });

    test('validate({ group }) filters issuesFound to that group', async () => {
        let services = createJivsServicesForTesting();
        let vmConfig = <ValueHostsManagerConfig>{ services: services, valueHostConfigs: [] };
        vmConfig.valueHostConfigs.push(<FieldValueHostConfig>{
            valueHostType: ValueHostType.Field,
            name: 'Field1',
            dataType: LookupKey.String,
            group: 'A',
            validatorConfigs: [<ValidatorConfig>{
                errorMessage: 'required A',
                conditionConfig: {
                    conditionType: ConditionType.RequireText
                }
            }]
        });
        vmConfig.valueHostConfigs.push(<FieldValueHostConfig>{
            valueHostType: ValueHostType.Field,
            name: 'Field2',
            dataType: LookupKey.String,
            group: 'B',
            validatorConfigs: [<ValidatorConfig>{
                errorMessage: 'required B',
                conditionConfig: {
                    conditionType: ConditionType.RequireText
                }
            }]
        });

        let testItem = new ValueHostsManager(vmConfig);
        testItem.getFieldValueHost('Field1')!.setValues('', '');
        testItem.getFieldValueHost('Field2')!.setValues('', '');

        let validationState = await testItem.validate({ group: 'A' });

        expect(validationState.issuesFound).not.toBeNull();
        expect(validationState.issuesFound?.some((x) => x.valueHostName === 'Field1' && x.errorMessage === 'required A')).toBe(true);
        expect(validationState.issuesFound?.some((x) => x.valueHostName === 'Field2' && x.errorMessage === 'required B')).toBe(false);
        expect(validationState.group).toBe('A');
        expect(testItem.currentValidationState().group).toBe('A');
    });

    test('validate({ group }) reflects group specific isValid, doNotSave and asyncProcessing', async () => {
        let services = createJivsServicesForTesting();
        let vmConfig = <ValueHostsManagerConfig>{ services: services, valueHostConfigs: [] };
        vmConfig.valueHostConfigs.push(<FieldValueHostConfig>{
            valueHostType: ValueHostType.Field,
            name: 'Field1',
            dataType: LookupKey.String,
            group: 'A',
            validatorConfigs: [<ValidatorConfig> {
                validatorType: ValidatorType.Validator,
                errorMessage: 'required A',
                conditionConfig: {
                    conditionType: ConditionType.RequireText
                }
            }]
        });
        vmConfig.valueHostConfigs.push(<FieldValueHostConfig>{
            valueHostType: ValueHostType.Field,
            name: 'Field2',
            dataType: LookupKey.String,
            group: 'B',
            validatorConfigs: [<ValidatorConfig> {
                validatorType: ValidatorType.Validator,
                errorMessage: 'required B',
                conditionConfig: {
                    conditionType: ConditionType.RequireText
                }
            }]
        });


        let testItem = new ValueHostsManager(vmConfig);
        testItem.getFieldValueHost('Field1')!.setValues('ok', 'ok');
        testItem.getFieldValueHost('Field2')!.setValues('', '');

        let validationStateA = await testItem.validate({ group: 'A' });
        let currentValidationStateA = testItem.currentValidationState({ group: 'A' });
        let validationStateB = await testItem.validate({ group: 'B' });
        let currentValidationStateB = testItem.currentValidationState({ group: 'B' });

        expect(validationStateA).toEqual({ ...currentValidationStateA, runOutcome: ValidationRunOutcome.Completed });
        expect(validationStateB).toEqual({ ...currentValidationStateB, runOutcome: ValidationRunOutcome.Completed });
        expect(currentValidationStateA.group).toBe('A');
        expect(currentValidationStateB.group).toBe('B');
        expect(testItem.currentValidationState({ group: 'B' })).toBe(currentValidationStateB);
    });            
    test('validate() excludes disabled hosts from validation and aggregate state', async () => {
        let services = createJivsServicesForTesting();
        let vmConfig = <ValueHostsManagerConfig>{ services: services, valueHostConfigs: [] };
        vmConfig.valueHostConfigs.push(<FieldValueHostConfig>{
            valueHostType: ValueHostType.Field,
            name: 'Field1',
            dataType: LookupKey.String,
            validatorConfigs: [<ValidatorConfig>{
                validatorType: ValidatorType.Validator,
                errorMessage: 'required 1',
                conditionConfig: {
                    conditionType: ConditionType.RequireText
                }
            }]
        });
        vmConfig.valueHostConfigs.push(<FieldValueHostConfig>{
            valueHostType: ValueHostType.Field,
            name: 'Field2',
            dataType: LookupKey.String,
            validatorConfigs: [<ValidatorConfig>{
                validatorType: ValidatorType.Validator,
                errorMessage: 'required 2',
                conditionConfig: {
                    conditionType: ConditionType.RequireText
                }
            }]
        });
        let valConfig = vmConfig;

        let testItem = new ValueHostsManager(valConfig);
        testItem.getFieldValueHost('Field1')!.setValues('', '');
        testItem.getFieldValueHost('Field2')!.setValues('', '');
        testItem.getFieldValueHost('Field2')!.setEnabled(false);

        let validationState = await testItem.validate();

        expect(validationState.issuesFound).not.toBeNull();
        expect(validationState.issuesFound?.some((x) => x.valueHostName === 'Field1' && x.errorMessage === 'required 1')).toBe(true);
        expect(validationState.issuesFound?.some((x) => x.valueHostName === 'Field2' && x.errorMessage === 'required 2')).toBe(false);
    });

    test('validate() returns isValid=true and doNotSave=false when a host needs validation but is skipped by a non-matching group', async () => {
        let config = setupFieldValueHostConfig(0, [NeverMatchesConditionType]);
        let setup = setupValueHostsManager([config]);
        let vh = setup.valueHostsManager.getValueHost(config.name) as IValidatableValueHost;
        vh.setValue('test', { validate: false });    // should set validation status to NeedsValidation
        expect(vh.currentValidationState.status).toBe(ValidationStatus.NeedsValidation);
        // validate() returns ValidationState for VM. Do avoid changing vh's state
        // we must call it with a group that does not match.

        let validationState = await setup.valueHostsManager.validate({ group: 'nonMatchingGroup' });
        let expectedValidationState: ValidationState = {
            isValid: true,
            doNotSave: false,
            issuesFound: null,
            asyncProcessing: false,
            group: 'nonMatchingGroup',
            runOutcome: ValidationRunOutcome.Completed
        };
        expect(validationState).toEqual(expectedValidationState);
        expect(setup.valueHostsManager.currentValidationState()).toEqual({ ...expectedValidationState, runOutcome: undefined });

    });

    test('validate(group:B) returns the correct results for group b only which isValid=true, doNotSave=false', async () => {
        let configA = setupFieldValueHostConfig(0, [NeverMatchesConditionType]);
        configA.group = 'A';
        let configB = setupFieldValueHostConfig(1, [AlwaysMatchesConditionType]);
        configB.group = 'B';
        let setup = setupValueHostsManager([configA, configB]);
        let vhA = setup.valueHostsManager.getValueHost(configA.name) as IValidatableValueHost;
        vhA.setValue('testA', { validate: false });    // should set validation status to NeedsValidation
        let vhB = setup.valueHostsManager.getValueHost(configB.name) as IValidatableValueHost;
        vhB.setValue('testB', { validate: false });    // should set validation status to NeedsValidation

        let validationState = await setup.valueHostsManager.validate({ group: 'B' });
        expect(vhA.currentValidationState.status).toBe(ValidationStatus.NeedsValidation);
        let expectedValidationStateB: ValidationState = {
            isValid: true,
            doNotSave: false,
            issuesFound: null,
            asyncProcessing: false,
            group: 'B',
            runOutcome: ValidationRunOutcome.Completed
        };

        expect(validationState).toEqual(expectedValidationStateB);
        expect(setup.valueHostsManager.currentValidationState()).toEqual({ ...expectedValidationStateB, runOutcome: undefined });

    });

    test('validate(group:B) returns the correct results for group b only which isValid=false, doNotSave=true', async () => {
        let configA = setupFieldValueHostConfig(0, [NeverMatchesConditionType]);
        configA.group = 'A';
        let configB = setupFieldValueHostConfig(1, [NeverMatchesConditionType2]);
        configB.group = 'B';
        let setup = setupValueHostsManager([configA, configB]);
        let vhA = setup.valueHostsManager.getValueHost(configA.name) as IValidatableValueHost;
        vhA.setValue('testA', { validate: false });    // should set validation status to NeedsValidation
        let vhB = setup.valueHostsManager.getValueHost(configB.name) as IValidatableValueHost;
        vhB.setValue('testB', { validate: false });    // should set validation status to NeedsValidation

        let validationState = await setup.valueHostsManager.validate({ group: 'B' });
        expect(vhA.currentValidationState.status).toBe(ValidationStatus.NeedsValidation);

        let expectedValidationStateB = <ValidationState>{
            isValid: false,
            doNotSave: true,
            rankedIssueType: IssueType.Validation,
            issuesFound: [
                {
                    'valueHostName': vhB.getName(),
                    'doNotSave': true,
                    'errorCode': NeverMatchesConditionType2,
                    'errorMessage': 'Error 2: ' + NeverMatchesConditionType2,
                    'severity': ValidationSeverity.Error,
                    'summaryMessage': 'Summary 2: ' + NeverMatchesConditionType2,
                }
            ],
            asyncProcessing: false,
            group: 'B',
            runOutcome: ValidationRunOutcome.Completed
        };

        expect(validationState).toEqual(expectedValidationStateB);
        expect(setup.valueHostsManager.currentValidationState(null)).toEqual({ ...expectedValidationStateB, runOutcome: undefined });
    });
    test('Two ValueHosts that have warning validators results with 2 issues but ValidationState.doNotSave=false', async () => {
        let configA = setupFieldValueHostConfig(0, [NeverMatchesConditionType]);
        configA.validatorConfigs![0].severity = ValidationSeverity.Warning;
        let configB = setupFieldValueHostConfig(1, [NeverMatchesConditionType2]);
        configB.validatorConfigs![0].severity = ValidationSeverity.Warning;
        let setup = setupValueHostsManager([configA, configB]);
        let vhA = setup.valueHostsManager.getValueHost(configA.name) as IValidatableValueHost;
        vhA.setValue('testA', { validate: false });    // should set validation status to NeedsValidation
        let vhB = setup.valueHostsManager.getValueHost(configB.name) as IValidatableValueHost;
        vhB.setValue('testB', { validate: false });    // should set validation status to NeedsValidation

        let validationState = await setup.valueHostsManager.validate();
        expect(vhA.currentValidationState.status).toBe(ValidationStatus.Valid);
        expect(vhA.currentValidationState.doNotSave).toBe(false);
        expect(vhB.currentValidationState.status).toBe(ValidationStatus.Valid);
        expect(vhB.currentValidationState.doNotSave).toBe(false);

        expect(validationState).toEqual(<ValidationState>{
            isValid: true,
            doNotSave: false,
            rankedIssueType: IssueType.Validation,
            issuesFound: [
                {
                    'valueHostName': vhA.getName(),
                    'doNotSave': false,
                    'errorCode': NeverMatchesConditionType,
                    'errorMessage': 'Error 1: ' + NeverMatchesConditionType,
                    'severity': ValidationSeverity.Warning,
                    'summaryMessage': 'Summary 1: ' + NeverMatchesConditionType,
                },
                {
                    'valueHostName': vhB.getName(),
                    'doNotSave': false,
                    'errorCode': NeverMatchesConditionType2,
                    'errorMessage': 'Error 2: ' + NeverMatchesConditionType2,
                    'severity': ValidationSeverity.Warning,
                    'summaryMessage': 'Summary 2: ' + NeverMatchesConditionType2,
                }
            ],
            asyncProcessing: false,
            runOutcome: ValidationRunOutcome.Completed
        });
    });
});


// Validation should clear previous external issues unless it is preliminary.
describe('ValueHostsManagerValidationOperation external issues integration', () => {
    test.each([
        { preliminary: undefined, retains: false },
        { preliminary: false, retains: false },
        { preliminary: true, retains: true }
    ])('preliminary=$preliminary retains external issues: $retains', async ({ preliminary, retains }) => {
        let config = setupFieldValueHostConfig(0, [AlwaysMatchesConditionType]);
        let testItem = setupValueHostsManager([config]).valueHostsManager;
        testItem.addExternalIssueFound(
            { valueHostName: config.name, errorCode: 'SERVER', errorMessage: 'Server issue' },
            false, { skipCallback: true });

        let result = await testItem.validate({ preliminary, skipCallback: true });

        if (retains) {
            expect(testItem.getIssuesForField(config.name)).toEqual([
                expect.objectContaining({ errorCode: 'SERVER', errorMessage: 'Server issue' })
            ]);
            expect(result.issuesFound).toEqual([
                expect.objectContaining({ errorCode: 'SERVER', errorMessage: 'Server issue' })
            ]);
        }
        else {
            expect(testItem.getIssuesForField(config.name)).toBeNull();
            expect(result.issuesFound).toBeNull();
        }
    });

    test('Validation clears external issues only on hosts in the requested group', async () => {
        let configA = setupFieldValueHostConfig(0, [AlwaysMatchesConditionType]);
        let configB = setupFieldValueHostConfig(1, [AlwaysMatchesConditionType]);
        configA.group = 'A';
        configB.group = 'B';
        let testItem = setupValueHostsManager([configA, configB]).valueHostsManager;
        testItem.addExternalIssuesFound([
            { valueHostName: configA.name, errorCode: 'SERVER_A', errorMessage: 'Server issue A' },
            { valueHostName: configB.name, errorCode: 'SERVER_B', errorMessage: 'Server issue B' }
        ], false, { skipCallback: true });

        await testItem.validate({ group: 'A', skipCallback: true });

        expect(testItem.getIssuesForField(configA.name)).toBeNull();
        expect(testItem.getIssuesForField(configB.name)).toEqual([
            expect.objectContaining({ errorCode: 'SERVER_B', errorMessage: 'Server issue B' })
        ]);
    });

    test('skipCallback suppresses notifications when validation clears an external issue', async () => {
        let config = setupFieldValueHostConfig(0, [AlwaysMatchesConditionType]);
        let testItem = setupValueHostsManager([config]).valueHostsManager;
        await testItem.validate({ skipCallback: true });
        testItem.addExternalIssueFound(
            { valueHostName: config.name, errorCode: 'SERVER', errorMessage: 'Server issue' },
            false, { skipCallback: true });
        let fieldNotifications: ValueHostValidationState[] = [];
        let managerNotifications: ValidationState[] = [];
        testItem.onValueHostValidationStateChanged = (_host, state) => { fieldNotifications.push(state); };
        testItem.onValidationStateChanged = (_manager, state) => { managerNotifications.push(state); };

        await testItem.validate({ skipCallback: true });

        expect(testItem.getIssuesForField(config.name)).toBeNull();
        expect(fieldNotifications).toEqual([]);
        expect(managerNotifications).toEqual([]);
    });

    test('A newer validation started by a clearing notification stops the older run', async () => {
        let configA = setupFieldValueHostConfig(0, [AlwaysMatchesConditionType]);
        let configB = setupFieldValueHostConfig(1, [AlwaysMatchesConditionType]);
        let setup = setupValueHostsManager([configA, configB]);
        let testItem = setup.valueHostsManager;
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;
        testItem.addExternalIssuesFound([
            { valueHostName: configA.name, errorCode: 'OLD_A', errorMessage: 'Old A' },
            { valueHostName: configB.name, errorCode: 'OLD_B', errorMessage: 'Old B' }
        ], false, { skipCallback: true });
        let notifiedNames: string[] = [];
        let newer: Promise<ValidationState> | undefined;
        testItem.onValueHostValidationStateChanged = host => {
            notifiedNames.push(host.getName());
            if (host.getName() === configA.name) {
                newer = testItem.validate({ skipCallback: true });
                testItem.addExternalIssueFound(
                    { valueHostName: configB.name, errorCode: 'NEW_B', errorMessage: 'New B' },
                    false, { skipCallback: true });
            }
        };
        logger.clearAll();

        let older = await testItem.validate();

        expect(older.runOutcome).toBe(ValidationRunOutcome.Obsolete);
        expect((await newer)?.runOutcome).toBe(ValidationRunOutcome.Completed);
        expect(logger.findMessage('Validation did not complete for the current inputs', LoggingLevel.Info,
            null, { feature: 'Manager' })).toBeTruthy();
        expect(notifiedNames).toEqual([configA.name]);
        expect(testItem.getIssuesForField(configB.name)).toEqual([
            expect.objectContaining({ errorCode: 'NEW_B', errorMessage: 'New B' })
        ]);
    });
});
