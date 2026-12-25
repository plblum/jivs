import { LookupKey } from "../../src/DataTypes/LookupKeys";
import { ConditionConfig } from "../../src/Interfaces/Conditions";
import { IDisposable } from "../../src/Interfaces/General_Purpose";
import type { IJivsServices } from "../../src/Interfaces/JivsServices";
import { logGatheringErrorHandler, logGatheringHandler, LoggingCategory, LoggingLevel } from "../../src/Interfaces/LoggingService";
import { StaticValueHostConfig } from "../../src/Interfaces/StaticValueHost";
import
    {
        type IValueHost,
        IValueHostCallbacks, SetValueOptions, toIValueHostCallbacks,
        ValueHostConfig,
        type ValueHostInstanceState
    } from "../../src/Interfaces/ValueHost";
import { IValueHostGenerator, ValueHostType } from "../../src/Interfaces/ValueHostFactory";
import { IValueHostsManager, StateContainer, ValueHostsManagerConfig, ValueHostsManagerInstanceState } from "../../src/Interfaces/ValueHostsManager";
import { DataTypeIdentifierService } from "../../src/Services/DataTypeIdentifierService";
import { ErrorMessagesService } from "../../src/Services/ErrorMessagesService";
import { TestingLoggingService } from "../../src/Support/TestingLoggingService";
import { AlwaysMatchesConditionType, IsUndeterminedConditionType, NeverMatchesConditionType, ThrowsExceptionConditionType } from "../../src/Support/conditionsForTesting";
import { createJivsServicesForTesting } from '../../src/Support/createJivsServicesForTesting';
import { ValueHostsManager } from "../../src/Validation/ValueHostsManager";
import { nullable, ValueHostBase } from "../../src/ValueHosts/ValueHostBase";
import { ValueHostFactory } from "../../src/ValueHosts/ValueHostFactory";
import { MockJivsServices, MockValueHostsManager } from "../TestSupport/mocks";
import { TestLogCallsLoggingService } from "../TestSupport/TestLogCallsLoggingService";
import { createCapturedStateAsString } from '../TestSupport/utilities';


interface IPublicifiedValueHostInstanceState extends ValueHostInstanceState
{
    counter: number;    // incremented each time the state is cleaned    
}
/**
 * Subclass of ValueHostBase to focus testing on ValueHostBase members
 * including exposing protected members
 */
class PublicifiedValueHostBase extends ValueHostBase<ValueHostConfig, IPublicifiedValueHostInstanceState>
{
    constructor(valueHostsManager: IValueHostsManager, config: ValueHostConfig, state: IPublicifiedValueHostInstanceState)
    {
        super(valueHostsManager, config, state);
    }
    public get exposeServices(): IJivsServices
    {
        return this.services;
    }

    public get exposeConfig(): ValueHostConfig
    {
        return this.config;
    }

    public get exposeState(): IPublicifiedValueHostInstanceState
    {
        return this.instanceState;
    }
    public publicify_log(level: LoggingLevel, gatherFn: logGatheringHandler): void
    {
        this.logger.log(level, gatherFn);
    }

    public publicify_logMessage(level: LoggingLevel, messageFn: () => string): void
    {
        this.logger.message(level, messageFn);

    }
    public publicify_logError(error: Error, gatherFn?: logGatheringErrorHandler): void
    {
        this.logger.error(error, gatherFn);
    }

    public get exposeBaseChangeCounter(): number
    {
        return this.instanceState.baseChangeCounter ?? 0;
    }

}
/**
 * This implementation of IValueHostGenerator is actually tested in ValueHostFactory.tests.ts
 */
class PublicifiedValueHostBaseGenerator implements IValueHostGenerator
{
    public canCreate(config: ValueHostConfig): boolean
    {
        return config.valueHostType === testValueHostType;
    }
    public create(valueHostsManager: IValueHostsManager, config: ValueHostConfig, state: IPublicifiedValueHostInstanceState): IValueHost
    {
        return new PublicifiedValueHostBase(valueHostsManager, config, state);
    }
    public cleanupInstanceState(state: IPublicifiedValueHostInstanceState, config: ValueHostConfig): void
    {
        state.counter = 0;
    }
    public createInstanceState(config: ValueHostConfig): IPublicifiedValueHostInstanceState
    {
        let state: IPublicifiedValueHostInstanceState = {
            name: config.name,
            value: config.initialValue,
            counter: 0
        };
        return state;
    }

}

const testValueHostType = 'PublicifyValueHostBase';

/**
 * Returns an ValueHost (PublicifiedValueHost subclass) ready for testing.
 * @param config - Provide just the properties that you want to test.
 * Any not supplied but are required will be assigned using these rules:
 * name: 'Field1',
 * Label: 'Label1',
 * Type: testValueHostType,
 * DataType: LookupKey.String,
 * InitialValue: 'DATA'
 * @returns An object with all of the parts that were setup including 
 * ValueHostsManager, Services, ValueHosts, the complete Config,
 * and the state.
 */
function setupValueHost(config?: Partial<ValueHostConfig>, initialValue?: any):
    {
        services: MockJivsServices,
        valueHostsManager: MockValueHostsManager,
        config: ValueHostConfig,
        state: ValueHostInstanceState,
        valueHost: PublicifiedValueHostBase;
    }
{
    let services = new MockJivsServices(false, false);
    let factory = new ValueHostFactory();
    factory.register(new PublicifiedValueHostBaseGenerator());
    services.valueHostFactory = factory;
    let vhm = new MockValueHostsManager(services);

    let defaultConfig: ValueHostConfig = {
        name: 'Field1',
        label: 'Label1',
        valueHostType: testValueHostType,
        dataType: LookupKey.String,
        initialValue: 'DATA'
    };
    let updatedConfig: ValueHostConfig = (!config) ?
        defaultConfig :
        { ...defaultConfig, ...config };
    let state: IPublicifiedValueHostInstanceState = {
        name: 'Field1',
        value: initialValue,
        counter: 0
    };
    let vh = new PublicifiedValueHostBase(vhm,
        updatedConfig, state);
    return {
        services: services,
        valueHostsManager: vhm,
        config: updatedConfig,
        state: state,
        valueHost: vh
    };
}

// constructor(valueHostsManager: IValueHostsManager, config: TConfig, state: TState)
describe('constructor and resulting property values', () =>
{

    test('constructor with valid parameters created and sets up Services, Config, and State', () =>
    {
        let services = new MockJivsServices(true, true);
        let vhm = new MockValueHostsManager(services);
        let vhConfig: ValueHostConfig = {
            name: 'Field1',
            valueHostType: 'TestValidatableValueHost',
        };
        let testItem: PublicifiedValueHostBase | null = null;
        expect(() => testItem = new PublicifiedValueHostBase(vhm, vhConfig,
            {
                name: 'Field1',
                counter: 0,
                value: undefined
            })).not.toThrow();

        expect(testItem!.valueHostsManager).toBe(vhm);

        expect(testItem!.getName()).toBe('Field1');
        expect(testItem!.getLabel()).toBe('');
        expect(testItem!.getDataType()).toBeNull();
        expect(testItem!.getValue()).toBeUndefined();
        expect(testItem!.isChanged).toBe(false);
        expect(testItem!.isEnabled()).toBe(true);

        expect(testItem!.exposeServices).toBe(services);
        expect(testItem!.exposeConfig).toBe(vhConfig);
        expect(testItem!.exposeState.name).toBe('Field1');
        expect(testItem!.exposeState.enabled).toBeUndefined();
        expect(testItem!.valueHostsManager).toBe(vhm);
        expect(testItem!.changeCounter).toBe(0);
        expect(testItem!.exposeBaseChangeCounter).toBe(0);
        expect(testItem!.exposeState.baseChangeCounter).toBeUndefined();
        expect(testItem!.exposeState.changeCounter).toBeUndefined();
    });

    test('constructor with Config.dataType undefined results in getDataType = null', () =>
    {
        let setup = setupValueHost({
            dataType: undefined
        });
        let testItem = setup.valueHost;
        expect(testItem.getDataType()).toBeNull();
    });
    test('constructor with Config.labell10n setup. GetLabel results in localized lookup', () =>
    {
        let setup = setupValueHost({
            labell10n: 'Label1-key'
        });
        let tls = setup.services.errorMessagesService as ErrorMessagesService;
        tls.register('Label1-key', {
            '*': '*-Label1'
        });
        let testItem = setup.valueHost;

        expect(testItem.getLabel()).toBe('*-Label1');
    });
    test('constructor with Config.labell10n setup but not in the ErrorMessagesService and no value in config.label. GetLabel results in empty string', () =>
    {
        let setup = setupValueHost({
            labell10n: 'Label1-key',
            label: undefined
        });
        let tls = setup.services.errorMessagesService as ErrorMessagesService;
        tls.register('Different-key', {
            '*': '*-Label1'
        });
        let testItem = setup.valueHost;

        expect(testItem.getLabel()).toBe('');
    });
    test('constructor with null in each parameter throws', () =>
    {

        let services = new MockJivsServices(false, false);
        let vhm = new MockValueHostsManager(services);
        let config: ValueHostConfig = {
            name: 'Field1',
            label: 'Label1',
            valueHostType: testValueHostType,
            dataType: LookupKey.String,
            initialValue: 'DATA'
        };
        let state: IPublicifiedValueHostInstanceState = {
            name: 'Field1',
            value: undefined,
            counter: 0
        };
        let testItem: PublicifiedValueHostBase | null = null;
        expect(() => testItem = new PublicifiedValueHostBase(null!,
            config, state)).toThrow(/valueHostsManager/);
        expect(() => testItem = new PublicifiedValueHostBase(vhm,
            null!, state)).toThrow(/config/);
        expect(() => testItem = new PublicifiedValueHostBase(vhm,
            config, null!)).toThrow(/state/);
    });
});

// Verify nullable configuration is normalized consistently for every ValueHost.
describe('ValueHostBase nullable configuration', () =>
{
    test('A trailing question mark is removed from a custom data type and enables nullability', () =>
    {
        let setup = setupValueHost({
            dataType: 'CustomLookupKey?'
        });

        expect(setup.valueHost.exposeConfig.dataType).toBe('CustomLookupKey');
        expect(setup.valueHost.exposeConfig.nullable).toBe(true);
        expect(setup.valueHost.isNullable).toBe(true);
    });

    test('A trailing question mark is removed from a built-in data type and enables nullability', () =>
    {
        let setup = setupValueHost({
            dataType: `${LookupKey.String}?`
        });

        expect(setup.valueHost.exposeConfig.dataType).toBe(LookupKey.String);
        expect(setup.valueHost.exposeConfig.nullable).toBe(true);
        expect(setup.valueHost.isNullable).toBe(true);
    });

    test('A nullable helper result can be combined with nullable true', () =>
    {
        let setup = setupValueHost({
            dataType: nullable(LookupKey.String),
            nullable: true
        });

        expect(setup.valueHost.exposeConfig.dataType).toBe(LookupKey.String);
        expect(setup.valueHost.exposeConfig.nullable).toBe(true);
        expect(setup.valueHost.isNullable).toBe(true);
    });

    test('A trailing question mark conflicts with nullable false without changing the config', () =>
    {
        let config: ValueHostConfig = {
            name: 'Field1',
            valueHostType: testValueHostType,
            dataType: 'CustomLookupKey?',
            nullable: false
        };
        let services = new MockJivsServices(false, false);
        let valueHostsManager = new MockValueHostsManager(services);
        let state: IPublicifiedValueHostInstanceState = {
            name: 'Field1',
            value: undefined,
            counter: 0
        };

        expect(() => new PublicifiedValueHostBase(valueHostsManager, config, state))
            .toThrow(/Nullable type conflict/);
        expect(config.dataType).toBe('CustomLookupKey?');
        expect(config.nullable).toBe(false);
    });

    test('isNullable defaults to false and reflects the configured nullable value', () =>
    {
        expect(setupValueHost().valueHost.isNullable).toBe(false);
        expect(setupValueHost({ nullable: true }).valueHost.isNullable).toBe(true);
        expect(setupValueHost({ nullable: false }).valueHost.isNullable).toBe(false);
        expect(setupValueHost({ dataType: undefined, nullable: true }).valueHost.isNullable).toBe(true);
    });
});

// Verify nullable() marks built-in and custom data types without adding duplicate suffixes.
describe('nullable function', () =>
{
    test('Adds a trailing question mark to unsuffixed data types and preserves an existing suffix', () =>
    {
        expect(nullable(LookupKey.String)).toBe(`${LookupKey.String}?`);
        expect(nullable('CustomLookupKey')).toBe('CustomLookupKey?');
        expect(nullable('CustomLookupKey?')).toBe('CustomLookupKey?');
    });

    test('Throws when dataType is null', () =>
    {
        expect(() => nullable(null!)).toThrow(/dataType/);
    });
});

// Verify that labels follow the manager's current culture rather than the services default.
describe('ValueHostBase.getLabel culture', () =>
{
    test('Localized label follows active culture changes and falls back to the configured label', () =>
    {
        let setup = setupValueHost({ label: 'Fallback label', labell10n: 'Label1-key' });
        let messages = setup.services.errorMessagesService as ErrorMessagesService;
        messages.register('Label1-key', {
            'en': 'English label',
            'fr': 'French label'
        });
        let testItem = setup.valueHost;

        expect(setup.services.cultureService.defaultCultureId).toBe('en');
        expect(testItem.getLabel()).toBe('English label');
        setup.valueHostsManager.behaviors.activeCultureId = 'fr';
        expect(testItem.getLabel()).toBe('French label');
        setup.valueHostsManager.behaviors.activeCultureId = 'de';
        expect(testItem.getLabel()).toBe('Fallback label');
        setup.valueHostsManager.behaviors.activeCultureId = 'en';
        expect(testItem.getLabel()).toBe('English label');
    });
});

describe('ValidatableValueHostBase.getValue', () =>
{
    test('Set instanceState.Value to undefined; getValue is undefined', () =>
    {
        let setup = setupValueHost(undefined, undefined);
        let value: any = null;
        expect(() => value = setup.valueHost.getValue()).not.toThrow();
        expect(value).toBeUndefined();
    });
    test('Set instanceState.Value to null; getValue is null', () =>
    {
        let setup = setupValueHost(undefined, null);
        let value: any = null;
        expect(() => value = setup.valueHost.getValue()).not.toThrow();
        expect(value).toBeNull();
    });
    test('Set instanceState.Value to 10; getValue is 10', () =>
    {
        let setup = setupValueHost(undefined, 10);
        let value: any = null;
        expect(() => value = setup.valueHost.getValue()).not.toThrow();
        expect(value).toBe(10);
    });

});

function restoreValueHostState(setup: { valueHostsManager: any; valueHost: any }): StateContainer
{
    let stateContainer: StateContainer = {
        jivs_state: 'internal',
        vhm: setup.valueHostsManager.publicify_InstanceState,
        vh: []
    };
    setup.valueHost._captureState(stateContainer);
    return stateContainer;
}

describe('_captureState', () =>
{
    test('Retrieve the current state from the ValueHostsManager', () =>
    {
        let setup = setupValueHost({}, 100);
        let stateContainer = restoreValueHostState(setup);
        expect(stateContainer.jivs_state).toBe('internal');
        expect(stateContainer.vhm).toBeDefined();
        expect(stateContainer.vhm?.stateChangeCounter).toBe(0);
        expect(stateContainer.vh).toBeDefined();
        expect(stateContainer.vh?.length).toBe(1);
        expect(stateContainer.vh?.[0].name).toBe('Field1');
        expect(stateContainer.vh?.[0].value).toBe(100);
    });
});
describe('updateState', () =>
{

    test('Update value with +1 results in new instance of State and report to ValueHostsManager',
        () =>
        {
            let initialValue = 100;
            let setup = setupValueHost({}, initialValue);
            let testItem = setup.valueHost;
            expect(testItem.getValue()).toBe(initialValue);
            let fn = (stateToUpdate: IPublicifiedValueHostInstanceState): IPublicifiedValueHostInstanceState =>
            {
                stateToUpdate.value = stateToUpdate.value + 1;
                return stateToUpdate;
            };
            // try several times
            for (let i = 1; i <= 3; i++)
            {
                let originalState = testItem.exposeState;
                expect(() => testItem.updateInstanceState(fn, testItem)).not.toThrow();
                expect(testItem.getValue()).toBe(initialValue + i);
                expect(testItem.exposeState).not.toBe(originalState);   // different instances
            }
            let stateContainer = restoreValueHostState(setup);
            expect(stateContainer.vh?.length).toBe(1);
            expect(stateContainer.vh?.[0].value).toBe(initialValue + 3);
            expect(stateContainer.vh?.[0].name).toBe('Field1');
        });
    test('Update value with +0 results in no change to the state instance or notification to ValueHostsManager',
        () =>
        {
            let initialValue = 100;
            let setup = setupValueHost({}, initialValue);
            let testItem = setup.valueHost;
            expect(testItem.getValue()).toBe(initialValue);
            let fn = (stateToUpdate: IPublicifiedValueHostInstanceState): IPublicifiedValueHostInstanceState =>
            {
                stateToUpdate.value = stateToUpdate.value + 0;  // not actually changing anything
                return stateToUpdate;
            };
            // try several times
            for (let i = 1; i <= 3; i++)
            {
                let originalState = testItem.exposeState;
                expect(() => testItem.updateInstanceState(fn, testItem)).not.toThrow();
                expect(testItem.getValue()).toBe(initialValue);
                expect(testItem.exposeState).toBe(originalState);   // same instance
            }

        });
    test('Updater function is null throws',
        () =>
        {
            let setup = setupValueHost({});
            let testItem = setup.valueHost;
            expect(() => testItem.updateInstanceState(null!, testItem)).toThrow(/updater/);
        });
});

describe('setValue', () =>
{
    test('Value was changed. State changes.', () =>
    {
        const initialValue = 100;
        const finalValue = 200;
        let setup = setupValueHost({}, initialValue);
        let testItem = setup.valueHost;
        expect(() => testItem.setValue(finalValue)).not.toThrow();
        expect(testItem.getValue()).toBe(finalValue);
        expect(testItem.isChanged).toBe(true);
        expect(testItem.changeCounter).toBe(1);
        expect(testItem.exposeBaseChangeCounter).toBe(0);
        let restoredState = restoreValueHostState(setup);
        expect(restoredState.vh?.length).toBe(1);
        expect(restoredState.vh?.[0].changeCounter).toBe(1);
        expect(restoredState.vh?.[0].baseChangeCounter).toBeUndefined();
    });
    test('Value was not changed. State did not change', () =>
    {
        const initialValue = 100;
        const finalValue = initialValue;
        let setup = setupValueHost({}, initialValue);
        let testItem = setup.valueHost;
        expect(() => testItem.setValue(finalValue)).not.toThrow();
        expect(testItem.getValue()).toBe(finalValue);
        expect(testItem.isChanged).toBe(false);
        expect(testItem.changeCounter).toBe(0);
        expect(testItem.exposeBaseChangeCounter).toBe(0);
        let restoredState = restoreValueHostState(setup);
        expect(restoredState.vh?.length).toBe(1);
        expect(restoredState.vh?.[0].changeCounter).toBeUndefined();
        expect(restoredState.vh?.[0].baseChangeCounter).toBeUndefined();
    });
    test('Value was changed with option.Reset = true. State changes, but IsChanged is false.', () =>
    {
        const initialValue = 100;
        const finalValue = 200;
        let setup = setupValueHost({}, initialValue);
        let testItem = setup.valueHost;
        expect(() => testItem.setValue(finalValue, { reset: true })).not.toThrow();
        expect(testItem.getValue()).toBe(finalValue);
        expect(testItem.isChanged).toBe(false);

        let restoredState = restoreValueHostState(setup);
        expect(restoredState.vh?.length).toBe(1);
        expect(restoredState.vh?.[0].value).toBe(finalValue);
        // changeCounter and baseChangeCounter should reflect the update
        expect(restoredState.vh?.[0].baseChangeCounter).toBe(1);
        expect(restoredState.vh?.[0].changeCounter).toBe(1);
        expect(restoredState.vh?.[0].name).toBe('Field1');
    });
    test('reset used after 3 sets reflected in isChanged=false and change counters', () =>
    {
        const initialValue = 100;
        const secondValue = 150;
        const thirdValue = 200;
        const finalValue = 250;

        let setup = setupValueHost({}, initialValue);
        let testItem = setup.valueHost;

        testItem.setValue(secondValue);
        expect(testItem.isChanged).toBe(true);
        expect(testItem.changeCounter).toBe(1);
        expect(testItem.exposeBaseChangeCounter).toBe(0);
        testItem.setValue(thirdValue);
        expect(testItem.isChanged).toBe(true);
        expect(testItem.changeCounter).toBe(2);
        expect(testItem.exposeBaseChangeCounter).toBe(0);
        testItem.setValue(finalValue, { reset: true });
        expect(testItem.isChanged).toBe(false);
        expect(testItem.changeCounter).toBe(3);
        expect(testItem.exposeBaseChangeCounter).toBe(3);
    }); 
    test('Value was changed. OnValueChanged called.', () =>
    {
        const initialValue = 100;
        const secondValue = 150;
        const finalValue = 200;

        let setup = setupValueHost({}, initialValue);
        let changedValues: Array<{ newValue: any, oldValue: any; }> = [];
        setup.valueHostsManager.onValueChanged = (valueHost, oldValue) =>
        {
            changedValues.push({
                newValue: valueHost.getValue(),
                oldValue: oldValue
            });
        };

        let testItem = setup.valueHost;
        expect(() => testItem.setValue(secondValue)).not.toThrow();
        expect(() => testItem.setValue(finalValue)).not.toThrow();

        expect(changedValues.length).toBe(2);
        expect(changedValues[0].newValue).toBe(secondValue);
        expect(changedValues[0].oldValue).toBe(initialValue);
        expect(changedValues[1].newValue).toBe(finalValue);
        expect(changedValues[1].oldValue).toBe(secondValue);
    });
    test('Value was not changed. OnValueChanged is not called.', () =>
    {
        const initialValue = 100;

        let setup = setupValueHost({}, initialValue);
        let changedValues: Array<{ newValue: any, oldValue: any; }> = [];
        setup.valueHostsManager.onValueChanged = (valueHost, oldValue) =>
        {
            changedValues.push({
                newValue: valueHost.getValue(),
                oldValue: oldValue
            });
        };

        let testItem = setup.valueHost;
        expect(() => testItem.setValue(initialValue)).not.toThrow();
        expect(() => testItem.setValue(initialValue)).not.toThrow();

        expect(changedValues.length).toBe(0);

    });
    test('Value was changed. OnValueChanged setup but not called because SkipValueChangedCallback is true.', () =>
    {
        const initialValue = 100;
        const secondValue = 150;
        const finalValue = 200;

        let setup = setupValueHost({}, initialValue);
        let changedValues: Array<{ newValue: any, oldValue: any; }> = [];
        setup.valueHostsManager.onValueChanged = (valueHost, oldValue) =>
        {
            changedValues.push({
                newValue: valueHost.getValue(),
                oldValue: oldValue
            });
        };

        let testItem = setup.valueHost;
        expect(() => testItem.setValue(secondValue, { skipValueChangedCallback: true })).not.toThrow();
        expect(() => testItem.setValue(finalValue, { skipValueChangedCallback: true })).not.toThrow();

        expect(changedValues.length).toBe(0);
    });
    test('Value was changed. OnValueChanged setup and not called because SkipValueChangedCallback is false', () =>
    {
        const initialValue = 100;
        const secondValue = 150;
        const finalValue = 200;

        let setup = setupValueHost({}, initialValue);
        let changedValues: Array<{ newValue: any, oldValue: any; }> = [];
        setup.valueHostsManager.onValueChanged = (valueHost, oldValue) =>
        {
            changedValues.push({
                newValue: valueHost.getValue(),
                oldValue: oldValue
            });
        };

        let testItem = setup.valueHost;
        expect(() => testItem.setValue(secondValue, { skipValueChangedCallback: false })).not.toThrow();
        expect(() => testItem.setValue(finalValue, { skipValueChangedCallback: false })).not.toThrow();

        expect(changedValues.length).toBe(2);
        expect(changedValues[0].newValue).toBe(secondValue);
        expect(changedValues[0].oldValue).toBe(initialValue);
        expect(changedValues[1].newValue).toBe(finalValue);
        expect(changedValues[1].oldValue).toBe(secondValue);
    });

    test('Log call when Level=Debug.', () =>
    {
        const initialValue = 100;
        const finalValue = 200;
        let setup = setupValueHost({}, initialValue);
        setup.services.loggingService.minLevel = LoggingLevel.Debug;
        let testItem = setup.valueHost;
        testItem.setValue(finalValue);
        let logger = setup.services.loggingService as TestingLoggingService;
        expect(logger.findMessage('setValue\\(200\\)', LoggingLevel.Debug, null)).toBeTruthy();
    });
    test('isEnabled=false will not change the value.', () =>
    {
        const initialValue = 100;
        const finalValue = 200;
        let setup = setupValueHost({}, initialValue);
        setup.services.loggingService.minLevel = LoggingLevel.Debug;
        let testItem = setup.valueHost;
        testItem.setEnabled(false);
        testItem.setValue(finalValue);
        expect(testItem.getValue()).toBe(initialValue);
        let logger = setup.services.loggingService as TestingLoggingService;
        expect(logger.findMessage('ValueHost "Field1" disabled.', LoggingLevel.Warn, null)).toBeTruthy();
        expect(logger.findMessage('overrideDisabled', LoggingLevel.Info, null)).toBeNull();
    });
    test('isEnabled=false will change the value when option.overrideDisabled=true.', () =>
    {
        const initialValue = 100;
        const finalValue = 200;
        let setup = setupValueHost({}, initialValue);
        setup.services.loggingService.minLevel = LoggingLevel.Debug;
        let testItem = setup.valueHost;
        testItem.setEnabled(false);
        testItem.setValue(finalValue, { overrideDisabled: true });
        expect(testItem.getValue()).toBe(finalValue);
        let logger = setup.services.loggingService as TestingLoggingService;
        expect(logger.findMessage('overrideDisabled', LoggingLevel.Info, null)).toBeTruthy();
        expect(logger.findMessage('ValueHost "Field1" disabled.', LoggingLevel.Warn, null)).toBeNull();
    });
});
/**
 * ValueHostBase.readOnly is always false. This subclass represents any ValueHost
 * (like CalcValueHost) that reports itself as read-only.
 */
class ReadOnlyValueHostBase extends PublicifiedValueHostBase
{
    public override get readOnly(): boolean
    {
        return true;
    }
}
function setupReadOnlyValueHost(initialValue: any):
    { valueHost: ReadOnlyValueHostBase, valueHostsManager: MockValueHostsManager, logger: TestingLoggingService }
{
    let setup = setupValueHost({}, initialValue);
    let logger = setup.services.loggingService as TestingLoggingService;
    logger.minLevel = LoggingLevel.Info;
    let valueHost = new ReadOnlyValueHostBase(setup.valueHostsManager, setup.config,
        setup.state as IPublicifiedValueHostInstanceState);
    return { valueHost, valueHostsManager: setup.valueHostsManager, logger };
}

// Verifies the readOnly property and the overrideReadOnly option, which together
// let a ValueHost block value changes while allowing an informed caller to bypass the block.
describe('readOnly and SetValueOptions.overrideReadOnly', () =>
{
    test('readOnly is false in the base class', () =>
    {
        let setup = setupValueHost({}, 100);
        expect(setup.valueHost.readOnly).toBe(false);
    });
    test('When readOnly is false, overrideReadOnly has no effect and the value changes without a read-only log', () =>
    {
        let setup = setupValueHost({}, 100);
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Info;
        setup.valueHost.setValue(200, { overrideReadOnly: true });
        expect(setup.valueHost.getValue()).toBe(200);
        expect(logger.findMessage('read-only', LoggingLevel.Info, null)).toBeNull();
    });
    test('When readOnly is true, setValue takes no action except to log at Info level', () =>
    {
        let setup = setupReadOnlyValueHost(100);
        let callbackCount = 0;
        setup.valueHostsManager.onValueChanged = () => { callbackCount++; };
        setup.valueHost.setValue(200);
        expect(setup.valueHost.getValue()).toBe(100);
        expect(setup.valueHost.isChanged).toBe(false);
        expect(callbackCount).toBe(0);
        expect(setup.logger.findMessage('ValueHost "Field1" read-only.', LoggingLevel.Info, null)).toBeTruthy();
    });
    test('When readOnly is true, setValueToUndefined is also rejected because it delegates to setValue', () =>
    {
        let setup = setupReadOnlyValueHost(100);
        setup.valueHost.setValueToUndefined();
        expect(setup.valueHost.getValue()).toBe(100);
        expect(setup.logger.findMessage('read-only', LoggingLevel.Info, null)).toBeTruthy();
    });
    test('When readOnly is true and overrideReadOnly=true, setValue changes the value, tracks the change, invokes the callback, and does not log read-only', () =>
    {
        let setup = setupReadOnlyValueHost(100);
        let callbackOldValue: any = null;
        setup.valueHostsManager.onValueChanged = (vh, oldValue) => { callbackOldValue = oldValue; };
        setup.valueHost.setValue(200, { overrideReadOnly: true });
        expect(setup.valueHost.getValue()).toBe(200);
        expect(setup.valueHost.isChanged).toBe(true);
        expect(callbackOldValue).toBe(100);
        expect(setup.logger.findMessage('read-only', LoggingLevel.Info, null)).toBeNull();
    });
    test('When readOnly is true and overrideReadOnly=false, setValue is rejected', () =>
    {
        let setup = setupReadOnlyValueHost(100);
        setup.valueHost.setValue(200, { overrideReadOnly: false });
        expect(setup.valueHost.getValue()).toBe(100);
        expect(setup.logger.findMessage('read-only', LoggingLevel.Info, null)).toBeTruthy();
    });
    test('overrideReadOnly does not bypass the disabled check', () =>
    {
        let setup = setupReadOnlyValueHost(100);
        setup.valueHost.setEnabled(false);
        setup.valueHost.setValue(200, { overrideReadOnly: true });
        expect(setup.valueHost.getValue()).toBe(100);
        expect(setup.logger.findMessage('disabled', LoggingLevel.Warn, null)).toBeTruthy();
        expect(setup.logger.findMessage('read-only', LoggingLevel.Info, null)).toBeNull();
    });
    test('overrideReadOnly combined with overrideDisabled changes a read-only, disabled ValueHost', () =>
    {
        let setup = setupReadOnlyValueHost(100);
        setup.valueHost.setEnabled(false);
        setup.valueHost.setValue(200, { overrideReadOnly: true, overrideDisabled: true });
        expect(setup.valueHost.getValue()).toBe(200);
    });
});

describe('setValueToUndefined', () =>
{
    test('Value was changed. State changes.', () =>
    {
        const initialValue = 100;
        const finalValue = undefined;
        let setup = setupValueHost({}, initialValue);
        let testItem = setup.valueHost;
        expect(() => testItem.setValueToUndefined()).not.toThrow();
        expect(testItem.getValue()).toBe(finalValue);
        expect(testItem.isChanged).toBe(true);
        let restoredState = restoreValueHostState(setup);
        expect(restoredState.vh?.length).toBe(1);
        expect(restoredState.vh?.[0].value).toBe(finalValue);
        expect(restoredState.vh?.[0].changeCounter).toBe(1);    
        expect(restoredState.vh?.[0].name).toBe('Field1');

    });
    test('Value was not changed. State did not change', () =>
    {
        const initialValue = undefined;
        const finalValue = initialValue;
        let setup = setupValueHost({}, initialValue);
        let testItem = setup.valueHost;
        expect(() => testItem.setValueToUndefined()).not.toThrow();
        expect(testItem.getValue()).toBe(finalValue);
        expect(testItem.isChanged).toBe(false);

        let restoredState = restoreValueHostState(setup);
        expect(restoredState.vh?.length).toBe(1);
        expect(restoredState.vh?.[0].value).toBe(finalValue);
        expect(restoredState.vh?.[0].changeCounter).toBeUndefined();
        expect(restoredState.vh?.[0].name).toBe('Field1');


    });
});

describe('ValueHostBase.saveIntoStore and getFromStore', () =>
{
    test('Save 10 and get it back.', () =>
    {

        let setup = setupValueHost({});
        let testItem = setup.valueHost;
        expect(() => testItem.saveIntoInstanceState('KEY', 10)).not.toThrow();

        let restoredState = restoreValueHostState(setup);
        expect(restoredState.vh?.length).toBe(1);
        expect(restoredState.vh?.[0].name).toBe('Field1');
        expect(restoredState.vh?.[0].items).not.toBeNull();
        expect(restoredState.vh?.[0].items!['KEY']).toBe(10);
        expect(testItem.getFromInstanceState('KEY')).toBe(10);
    });
    test('Get without prior Store returns undefined.', () =>
    {

        let setup = setupValueHost({});
        let testItem = setup.valueHost;

        expect(testItem.getFromInstanceState('KEY')).toBeUndefined();
    });
    test('Save 10 and save undefined to remove it.', () =>
    {

        let setup = setupValueHost({});
        let testItem = setup.valueHost;
        expect(() => testItem.saveIntoInstanceState('KEY', 10)).not.toThrow();
        expect(() => testItem.saveIntoInstanceState('KEY', undefined)).not.toThrow();

        let restoredState = restoreValueHostState(setup);
        expect(restoredState.vh?.length).toBe(1);

        expect(restoredState.vh?.[0].name).toBe('Field1');
        expect(restoredState.vh?.[0].items).not.toBeNull();
        expect(restoredState.vh?.[0].items!['KEY']).toBeUndefined();
        expect(testItem.getFromInstanceState('KEY')).toBeUndefined();
    });
    test('Save two different keys and retrieve both.', () =>
    {

        let setup = setupValueHost({});
        let testItem = setup.valueHost;
        expect(() => testItem.saveIntoInstanceState('KEY1', 10)).not.toThrow();
        expect(() => testItem.saveIntoInstanceState('KEY2', 20)).not.toThrow();

        let restoredState = restoreValueHostState(setup);
        expect(restoredState.vh?.length).toBe(1);

        expect(restoredState.vh?.[0].name).toBe('Field1');
        expect(restoredState.vh?.[0].items).not.toBeNull();
        expect(restoredState.vh?.[0].items!['KEY1']).toBe(10);
        expect(restoredState.vh?.[0].items!['KEY2']).toBe(20);
        expect(testItem.getFromInstanceState('KEY1')).toBe(10);
        expect(testItem.getFromInstanceState('KEY2')).toBe(20);
    });
    test('Save two different keys, delete the second, and retrieve both.', () =>
    {

        let setup = setupValueHost({});
        let testItem = setup.valueHost;
        expect(() => testItem.saveIntoInstanceState('KEY1', 10)).not.toThrow();
        expect(() => testItem.saveIntoInstanceState('KEY2', 20)).not.toThrow();
        expect(() => testItem.saveIntoInstanceState('KEY2', undefined)).not.toThrow();

        let restoredState = restoreValueHostState(setup);
        expect(restoredState.vh?.length).toBe(1);
        expect(restoredState.vh?.[0].name).toBe('Field1');
        expect(restoredState.vh?.[0].items).not.toBeNull();
        expect(restoredState.vh?.[0].items!['KEY1']).toBe(10);
        expect(restoredState.vh?.[0].items!['KEY2']).toBeUndefined();
    });
});

describe('toIValueHostCallbacks function', () =>
{
    test('Matches interface returns strongly typed object.', () =>
    {
        let testItem: IValueHostCallbacks = {
            onValueChanged: null
        };
        expect(toIValueHostCallbacks(testItem)).toBe(testItem);
    });
    test('Non-matching interface returns null.', () =>
    {
        let testItem: IValueHostCallbacks = {

        };
        expect(toIValueHostCallbacks(testItem)).toBeNull();
    });
    test('null returns null.', () =>
    {
        expect(toIValueHostCallbacks(null)).toBeNull();
    });
    test('Non-object returns null.', () =>
    {
        expect(toIValueHostCallbacks(100)).toBeNull();
    });
});
describe('getDataTypeLabel', () =>
{
    // Planned data type is "Integer". If it does not have datatype assigned, a datatypeIdentifierService will
    // resolve a number to "Number". 
    function testGetDataTypeLabel(hasDataType: boolean, hasValue: boolean, hasLocalization: boolean, expectedDataTypeLabel: string): void
    {
        let services = createJivsServicesForTesting({ defaultCultureId: 'en' });
        let factory = new ValueHostFactory();
        factory.register(new PublicifiedValueHostBaseGenerator());
        services.valueHostFactory = factory;

        let tls = new ErrorMessagesService();
        services.errorMessagesService = tls; // ensures its inited as empty
        if (hasLocalization)
        {
            tls.registerDataTypeLabel(LookupKey.Number, {
                'en': 'Localized Number'
            });
            tls.registerDataTypeLabel(LookupKey.Integer, {
                'en': 'Localized Integer'
            });
        }
        // note: dataTypeIdentifierService is used when value!=undefined. It is preconfigured to detect typeof value == 'number'
        services.dataTypeIdentifierService = new DataTypeIdentifierService();
        let vhConfig: ValueHostConfig = {
            name: 'Field1',
            valueHostType: testValueHostType
        };
        if (hasDataType)
            vhConfig.dataType = LookupKey.Integer;
        if (hasValue)
            vhConfig.initialValue = 10;
        let vhm = new ValueHostsManager({
            services: services,
            valueHostConfigs: [vhConfig]
        });
        let vh = vhm.getValueHost('Field1') as PublicifiedValueHostBase;
        expect(vh.getDataTypeLabel()).toBe(expectedDataTypeLabel);

    }
    test('Without localization, no datatype assigned nor value to identify returns empty string', () =>
    {
        testGetDataTypeLabel(false, false, false, '');
    });
    test('With localization setup, no datatype assigned nor value to identify returns empty string', () =>
    {
        testGetDataTypeLabel(false, false, true, '');
    });
    test('Without localization, no datatype assigned but has number to identify returns "Number" from the lookup key', () =>
    {
        testGetDataTypeLabel(false, true, false, LookupKey.Number);
    });
    test('With matching localization, no datatype assigned but has number to identify returns the localized name for number.', () =>
    {
        testGetDataTypeLabel(false, true, true, 'Localized Number');
    });
    test('Without localization, datatype assigned returns "Integer" from the lookup key', () =>
    {
        testGetDataTypeLabel(true, false, false, LookupKey.Integer);
        testGetDataTypeLabel(true, true, false, LookupKey.Integer); // value does not matter
    });
    test('With matching localization, datatype assigned returns the localized name for integer.', () =>
    {
        testGetDataTypeLabel(true, false, true, 'Localized Integer');
        testGetDataTypeLabel(true, true, true, 'Localized Integer'); // value does not matter
    });
    test('Assigned datatype label follows active culture changes rather than the services default', () =>
    {
        let setup = setupValueHost({ dataType: LookupKey.Integer });
        let messages = setup.services.errorMessagesService as ErrorMessagesService;
        messages.registerDataTypeLabel(LookupKey.Integer, {
            'en': 'English integer',
            'fr': 'French integer'
        });
        let testItem = setup.valueHost;

        expect(setup.services.cultureService.defaultCultureId).toBe('en');
        expect(testItem.getDataTypeLabel()).toBe('English integer');
        setup.valueHostsManager.behaviors.activeCultureId = 'fr';
        expect(testItem.getDataTypeLabel()).toBe('French integer');
        setup.valueHostsManager.behaviors.activeCultureId = 'de';
        expect(testItem.getDataTypeLabel()).toBe(LookupKey.Integer);
        setup.valueHostsManager.behaviors.activeCultureId = 'en';
        expect(testItem.getDataTypeLabel()).toBe('English integer');
    });
    test('Datatype identified from the value is localized using the active culture', () =>
    {
        let setup = setupValueHost({ dataType: undefined }, 10);
        let messages = setup.services.errorMessagesService as ErrorMessagesService;
        messages.registerDataTypeLabel(LookupKey.Number, {
            'en': 'English number',
            'fr': 'French number'
        });
        setup.valueHostsManager.behaviors.activeCultureId = 'fr';

        expect(setup.valueHost.getDataTypeLabel()).toBe('French number');
    });
});

describe('dispose', () =>
{
    test('dispose kills many references including state and config', () =>
    {
        let setup = setupValueHost({
            name: 'Field1',
            dataType: LookupKey.Number
        });
        setup.valueHost.dispose();
        expect(setup.valueHost.exposeConfig).toBeUndefined();
        expect(setup.valueHost.exposeState).toBeUndefined();
        expect(() => setup.valueHost.getValue()).toThrow(TypeError);  // value is from config which is undefined
        expect(() => setup.valueHost.exposeServices).toThrow(TypeError);

    });

    test('dispose with ValueHostConfig having its own dispose kills what the config.dispose expects', () =>
    {
        interface X extends ValueHostConfig, IDisposable
        {
            x: {};
        }

        let setup = setupValueHost({
            name: 'Field1',
            dataType: LookupKey.Number
        });

        let valConfig = setup.config as X;
        valConfig.x = {};
        valConfig.dispose = () => { (valConfig.x as any) = undefined; };
        setup.valueHost.dispose();

        expect(valConfig.x).toBeUndefined();

    });

});
describe('isEnabled and related enabled', () =>
{
    function setupTestItem(initialEnabled: boolean | undefined, stateEnabled: boolean | undefined,
        enablerConfig?: ConditionConfig
    ):
            {
                vh: PublicifiedValueHostBase,
                logger: TestingLoggingService;
            }
    {
        let services = new MockJivsServices(true, false);
        services.loggingService.minLevel = LoggingLevel.Debug;
        let vhm = new MockValueHostsManager(services);
        let vhConfig: ValueHostConfig = {
            name: 'Field1',
            valueHostType: 'TestValidatableValueHost'
        };
        if (initialEnabled !== undefined)
            vhConfig.initialEnabled = initialEnabled;
        if (enablerConfig !== undefined)
            vhConfig.enablerConfig = enablerConfig;

        let state: IPublicifiedValueHostInstanceState = {
            name: 'Field1',
            counter: 0,
            value: undefined
        };
        if (stateEnabled !== undefined)
            state.enabled = stateEnabled;

        return {
            vh: new PublicifiedValueHostBase(vhm, vhConfig, state),
            logger: services.loggingService as TestingLoggingService
        };
    }
    function setupTestItemWithBuilder(
        enablerConfig?: ConditionConfig,
        stateEnabled?: boolean
    ):
            {
                vh: PublicifiedValueHostBase,
                logger: TestingLoggingService,
                vhm: ValueHostsManager<ValueHostsManagerInstanceState>;
            }
    {
        let services = new MockJivsServices(true, false);
        services.loggingService.minLevel = LoggingLevel.Debug;

        let vmConfig = <ValueHostsManagerConfig> { services: services, valueHostConfigs: [] };
        vmConfig.valueHostConfigs.push(<StaticValueHostConfig> {
            valueHostType: ValueHostType.Static,
            name: 'Field1',
            dataType: LookupKey.String
        });
        if (enablerConfig !== undefined)
            vmConfig.valueHostConfigs[0].enablerConfig = enablerConfig;
        let state: IPublicifiedValueHostInstanceState = {
            name: 'Field1',
            counter: 0,
            value: undefined
        };
        if (stateEnabled !== undefined)
            state.enabled = stateEnabled;

        vmConfig.capturedState = createCapturedStateAsString([state]);

        // let builder = new ValueHostsManagerConfigBuilder(services);
        // if (stateChangeCallback)
        //     builder.onValueHostInstanceStateChanged = stateChangeCallback;
        // builder.static('Field1');


        // if (enablerConfig !== undefined)
        //     builder.whenToEnable('Field1', (childBuilder)=> childBuilder.conditionConfig(enablerConfig));

        // let state: IPublicifiedValueHostInstanceState = {
        //     name: 'Field1',
        //     counter: 0,
        //     value: undefined
        // };
        // if (stateEnabled !== undefined)
        //     state.enabled = stateEnabled;
        // builder.savedValueHostInstanceStates = [];
        // builder.savedValueHostInstanceStates.push(state);

        let vhm = new ValueHostsManager(vmConfig);

        return {
            vhm: vhm,
            vh: vhm.getValueHost('Field1') as PublicifiedValueHostBase,
            logger: services.loggingService as TestingLoggingService
        };
    }

    describe('constructor', () =>
    {
        function testConstructor(initialEnabled: boolean | undefined, stateEnabled: boolean | undefined,
            expectedIsEnabled: boolean, expectedStateEnabled: boolean | undefined): void
        {
            let setup = setupTestItem(initialEnabled, stateEnabled);

            expect(setup.vh.isEnabled()).toBe(expectedIsEnabled);
            expect(setup.vh.exposeState.enabled).toBe(expectedStateEnabled);
        }
        test('constructor with config.initialEnabled=true, state.enabled=undefined, results in isEnabled=true, state.enabled=undefined', () =>
        {
            testConstructor(true, undefined, true, undefined);
        });
        test('constructor with config.initialEnabled=false, state.enabled=undefined, results in isEnabled=false, state.enabled=undefined', () =>
        {
            testConstructor(false, undefined, false, undefined);
        });
        test('constructor with config.initialEnabled=true, state.enabled=false, results in isEnabled=false, state.enabled=false', () =>
        {
            testConstructor(true, false, false, false);
        });
        test('constructor with config.initialEnabled=true, state.enabled=true, results in isEnabled=true, state.enabled=true', () =>
        {
            testConstructor(true, true, true, true);
        });
        test('constructor with config.initialEnabled=false, state.enabled=true, results in isEnabled=true, state.enabled=true', () =>
        {
            testConstructor(false, true, true, true);
        });
        test('constructor with config.initialEnabled=undefined, state.enabled=true, results in isEnabled=true, state.enabled=true', () =>
        {
            testConstructor(undefined, true, true, true);
        });
        test('constructor with config.initialEnabled=undefined, state.enabled=false, results in isEnabled=false, state.enabled=false', () =>
        {
            testConstructor(undefined, false, false, false);
        });
        test('constructor with config.initialEnabled=undefined, state.enabled=undefined, results in isEnabled=true, state.enabled=undefined', () =>
        {
            testConstructor(undefined, undefined, true, undefined);
        });

        // option.ensureEnabled tests
        test('setValue with config.initialEnabled=false, option.ensureEnabled=true, results in isEnabled=true,  option.reset gets set to true', () =>
        {
            let setup = setupTestItem(false, undefined);
            setup.logger.minLevel = LoggingLevel.Debug;
            let options: SetValueOptions = { ensureEnabled: true }; 
            setup.vh.setValue('someValue', options);
            expect(setup.vh.isEnabled()).toBe(true);
            expect(setup.vh.exposeState.enabled).toBe(true);
            expect(options.reset).toBe(true);
            expect(setup.vh.getValue()).toBe('someValue');
            setup.logger.toConsole();
            expect(setup.logger.findMessage('setEnabled\\(true\\)', LoggingLevel.Debug, null)).toBeTruthy();
        });
        // same but ensureEnabled = false having no change to enabled
        test('setValue with config.initialEnabled=false, option.ensureEnabled=false, results in isEnabled=false, option.reset remains undefined', () =>
        {
            let setup = setupTestItem(false, undefined);
            setup.logger.minLevel = LoggingLevel.Debug;
            let options: SetValueOptions = { ensureEnabled: false }; 
            setup.vh.setValue('someValue', options);
            expect(setup.vh.isEnabled()).toBe(false);
            expect(options.reset).toBeUndefined();
            expect(setup.vh.getValue()).not.toBe('someValue');
            setup.logger.toConsole();
            expect(setup.logger.findMessage('Value not changed')).toBeTruthy();
        });
    });
    // initialEnabled exposes configuration, not the current enabled state.
    describe('initialEnabled', () =>
    {
        test.each([true, false, undefined])(
            'returns configured value %s after the instance enabled state changes',
            (initialEnabled) =>
            {
                let setup = setupTestItem(initialEnabled, false);
                expect(setup.vh.initialEnabled).toBe(initialEnabled);

                setup.vh.setEnabled(true);
                expect(setup.vh.initialEnabled).toBe(initialEnabled);
                expect(setup.logger.findMessage('setEnabled\\(true\\)', LoggingLevel.Debug, null)).toBeTruthy();

                setup.vh.setEnabled(false);
                expect(setup.vh.initialEnabled).toBe(initialEnabled);
                expect(setup.logger.findMessage('setEnabled\\(false\\)', LoggingLevel.Debug, null)).toBeTruthy();
            });

        test('returns the configured value even when an enabler disables the ValueHost', () =>
        {
            let setup = setupTestItem(true, undefined, { conditionType: NeverMatchesConditionType });

            expect(setup.vh.isEnabled()).toBe(false);
            expect(setup.vh.initialEnabled).toBe(true);
        });

        test('does not evaluate the enabler when the configured value is undefined', () =>
        {
            let setup = setupTestItem(undefined, undefined, { conditionType: ThrowsExceptionConditionType });
            setup.logger.clearAll();

            expect(setup.vh.initialEnabled).toBeUndefined();
            expect(setup.logger.entryCount).toBe(0);
        });
    });

    describe('setEnabled and isEnabled', () =>
    {
        function testSetEnabled(initialEnabled: boolean | undefined, stateEnabled: boolean | undefined,
            newEnabled: boolean, expectedIsEnabled: boolean, expectedStateEnabled: boolean | undefined,
            expectStateChange: boolean): void
        {
            let setup = setupTestItem(initialEnabled, stateEnabled);

            setup.vh.setEnabled(newEnabled);
            expect(setup.vh.isEnabled()).toBe(expectedIsEnabled);
            expect(setup.vh.exposeState.enabled).toBe(expectedStateEnabled);
            expect(setup.logger.findMessage('setEnabled', LoggingLevel.Debug, null)).toBeTruthy();
        }
        test('setEnabled(true) results in isEnabled=true, state.enabled=true', () =>
        {
            testSetEnabled(undefined, undefined, true, true, true, true);
        });
        test('setEnabled(false) results in isEnabled=false, state.enabled=false,', () =>
        {
            testSetEnabled(undefined, undefined, false, false, false, true);
        });
        test('With initialEnabled=false, setEnabled(true) results in isEnabled=true, state.enabled=true', () =>
        {
            testSetEnabled(false, undefined, true, true, true, true);
        });
        test('With initialEnabled=false, setEnabled(false) results in isEnabled=false, state.enabled=false', () =>
        {
            testSetEnabled(false, undefined, false, false, false, true);
        });
        test('With initial state.enabled=false, setEnabled(true) results in isEnabled=true, state.enabled=true', () =>
        {
            testSetEnabled(undefined, false, true, true, true, true);
        });
        test('With initial state.enabled=false, setEnabled(false) results in isEnabled=false, state.enabled=false and no state change', () =>
        {
            testSetEnabled(undefined, false, false, false, false, false);
        });
    });

    describe('config.enablerConfig', () =>
    {
        function testIsEnabled(enablerConfig: ConditionConfig,
            stateEnabled: boolean | undefined,
            setEnabledValueBefore: boolean | undefined,
            expectedIsEnabled: boolean): void
        {
            let setup = setupTestItem(undefined, stateEnabled, enablerConfig);
            if (setEnabledValueBefore !== undefined)
                setup.vh.setEnabled(setEnabledValueBefore);

            expect(setup.vh.isEnabled()).toBe(expectedIsEnabled);
        }

        test('enablerConfig set to return Match, isEnabled=true', () =>
        {
            testIsEnabled({ conditionType: AlwaysMatchesConditionType }, undefined, undefined, true);
        });
        test('enablerConfig set to return NoMatch, isEnabled=false', () =>
        {
            testIsEnabled({ conditionType: NeverMatchesConditionType }, undefined, undefined, false);
        });
        test('enablerConfig set to return Undetermined, isEnabled=true because it is a fallback', () =>
        {
            testIsEnabled({ conditionType: IsUndeterminedConditionType }, undefined, undefined, true);
        });
        test('enablerConfig set to return Match but setEnabled(false), isEnabled=false', () =>
        {
            testIsEnabled({ conditionType: AlwaysMatchesConditionType }, undefined, false, false);
        });
        test('enablerConfig set to return NoMatch but setEnabled(false), isEnabled=false', () =>
        {
            testIsEnabled({ conditionType: NeverMatchesConditionType }, undefined, false, false);
        });
        test('enablerConfig set to return Undetermined but setEnabled(false), isEnabled=false', () =>
        {
            testIsEnabled({ conditionType: IsUndeterminedConditionType }, undefined, false, false);
        });
        test('enablerConfig set to return Match and setEnabled(true), isEnabled=true', () =>
        {
            testIsEnabled({ conditionType: AlwaysMatchesConditionType }, undefined, true, true);
        });
        test('enablerConfig set to return NoMatch and setEnabled(true), isEnabled=false', () =>
        {
            testIsEnabled({ conditionType: NeverMatchesConditionType }, undefined, true, false);
        });
        test('enablerConfig set to return Undetermined and setEnabled(true), isEnabled=true', () =>
        {
            testIsEnabled({ conditionType: IsUndeterminedConditionType }, undefined, true, true);
        });
        test('enablerConfig set to throw an error logs and throws', () =>
        {
            let setup = setupTestItem(undefined, undefined, { conditionType: ThrowsExceptionConditionType });

            expect(() => setup.vh.isEnabled()).toThrow(/Always Throws/);
            let logger = setup.logger as TestingLoggingService;
            expect(logger.findMessage('Always Throws', LoggingLevel.Error, null)).toBeTruthy();

        });
        test('invalid enablerConfig throws and logs', () =>
        {
            let setup = setupTestItem(undefined, undefined, { conditionType: 'UNKNOWN' });

            expect(() => setup.vh.isEnabled()).toThrow(/not registered/);
            let logger = setup.logger as TestingLoggingService;
            expect(logger.findMessage('not registered', LoggingLevel.Error, null)).toBeTruthy();

        });
    });
    describe('builder API enabler to steup', () =>
    {
        function testIsEnabled(enablerConfig: ConditionConfig,
            stateEnabled: boolean | undefined,
            setEnabledValueBefore: boolean | undefined,
            expectedIsEnabled: boolean): void
        {
            let setup = setupTestItemWithBuilder(enablerConfig, stateEnabled);
            if (setEnabledValueBefore !== undefined)
                setup.vh.setEnabled(setEnabledValueBefore);

            expect(setup.vh.isEnabled()).toBe(expectedIsEnabled);
        }

        test('enablerConfig set to return Match, isEnabled=true', () =>
        {
            testIsEnabled({ conditionType: AlwaysMatchesConditionType }, undefined, undefined, true);
        });
        test('enablerConfig set to return NoMatch, isEnabled=false', () =>
        {
            testIsEnabled({ conditionType: NeverMatchesConditionType }, undefined, undefined, false);
        });
        test('enablerConfig set to return Undetermined, isEnabled=true because it is a fallback', () =>
        {
            testIsEnabled({ conditionType: IsUndeterminedConditionType }, undefined, undefined, true);
        });
        test('enablerConfig set to return Match but setEnabled(false), isEnabled=false', () =>
        {
            testIsEnabled({ conditionType: AlwaysMatchesConditionType }, undefined, false, false);
        });
        test('enablerConfig set to return NoMatch but setEnabled(false), isEnabled=false', () =>
        {
            testIsEnabled({ conditionType: NeverMatchesConditionType }, undefined, false, false);
        });
        test('enablerConfig set to return Undetermined but setEnabled(false), isEnabled=false', () =>
        {
            testIsEnabled({ conditionType: IsUndeterminedConditionType }, undefined, false, false);
        });
        test('enablerConfig set to return Match and setEnabled(true), isEnabled=true', () =>
        {
            testIsEnabled({ conditionType: AlwaysMatchesConditionType }, undefined, true, true);
        });
        test('enablerConfig set to return NoMatch and setEnabled(true), isEnabled=false', () =>
        {
            testIsEnabled({ conditionType: NeverMatchesConditionType }, undefined, true, false);
        });
        test('enablerConfig set to return Undetermined and setEnabled(true), isEnabled=true', () =>
        {
            testIsEnabled({ conditionType: IsUndeterminedConditionType }, undefined, true, true);
        });
        test('enablerConfig set to throw an error logs and throws', () =>
        {
            let setup = setupTestItem(undefined, undefined, { conditionType: ThrowsExceptionConditionType });

            expect(() => setup.vh.isEnabled()).toThrow(/Always Throws/);
            let logger = setup.logger as TestingLoggingService;
            expect(logger.findMessage('Always Throws', LoggingLevel.Error, null)).toBeTruthy();

        });
        test('invalid enablerConfig throws and logs', () =>
        {
            let setup = setupTestItem(undefined, undefined, { conditionType: 'UNKNOWN' });

            expect(() => setup.vh.isEnabled()).toThrow(/not registered/);
            let logger = setup.logger as TestingLoggingService;
            expect(logger.findMessage('not registered', LoggingLevel.Error, null)).toBeTruthy();

        });
    });

});
describe('logging functions', () =>
{
    function setupForLogging(): { valueHost: PublicifiedValueHostBase, services: MockJivsServices, logger: TestLogCallsLoggingService; }
    {
        let originalSetup = setupValueHost();
        let services = originalSetup.services;
        let logger = new TestLogCallsLoggingService(LoggingLevel.Debug);
        services.loggingService = logger;
        return { valueHost: originalSetup.valueHost, services: services, logger: logger };
    }
    describe('logError', () =>
    {
        test('No services, does nothing even with an error thrown', () =>
        {
            let setup = setupForLogging();
            let testItem = setup.valueHost;
            const error = new Error('Test error');
            expect(() => testItem.publicify_logError(error)).not.toThrow();
        });
        test('With services, logs the error correctly', () =>
        {
            let setup = setupForLogging();
            let testItem = setup.valueHost;

            const error = new Error('Test error');
            testItem.publicify_logError(error);
            expect(setup.logger.lastLogDetails).toEqual({
                message: 'Test error',
                category: LoggingCategory.Exception,
                feature: 'ValueHost',
                type: 'PublicifiedValueHostBase',
                identity: 'Field1'
            });
        });
        test('Gather function is called and additional data is logged', () =>
        {
            let setup = setupForLogging();
            let testItem = setup.valueHost;

            const error = new Error('Test error with additional data');
            let gatherCalled = false;
            const gatherFn: logGatheringErrorHandler = (options) =>
            {
                gatherCalled = true;
                return { data: { additionalData: 'Extra info' } };
            };
            testItem.publicify_logError(error, gatherFn);
            expect(gatherCalled).toBe(true);
            expect(setup.logger.lastLogDetails).toEqual({
                message: 'Test error with additional data',
                category: LoggingCategory.Exception,
                data: { additionalData: 'Extra info' },
                feature: 'ValueHost',
                type: 'PublicifiedValueHostBase',
                identity: 'Field1'
            });
        });
        test('Error logged without gather function still captures basic error information', () =>
        {
            let setup = setupForLogging();
            let testItem = setup.valueHost;

            const error = new Error('Basic error information');
            testItem.publicify_logError(error);
            expect(setup.logger.lastLogDetails).toEqual({
                message: 'Basic error information',
                category: LoggingCategory.Exception,
                feature: 'ValueHost',
                type: 'PublicifiedValueHostBase',
                identity: 'Field1'
            });
        });
    });

    describe('log()', () =>
    {

        test('log function correctly logs a message with services set', () =>
        {
            let setup = setupForLogging();
            let testItem = setup.valueHost;

            testItem.publicify_log(LoggingLevel.Info, () =>
            {
                return { message: 'Test message with no services' };
            });
            expect(setup.logger.lastLogDetails).toEqual({
                message: 'Test message with no services',
                feature: 'ValueHost',
                type: 'PublicifiedValueHostBase',
                identity: 'Field1'
            });
        });


        test('log function gathers and logs detailed information when provided a gather function', () =>
        {
            let setup = setupForLogging();
            let testItem = setup.valueHost;

            let gatherCalled = false;
            const gatherFn: logGatheringHandler = (options) =>
            {
                gatherCalled = true;
                return { message: 'TestMessage', category: LoggingCategory.Result, data: { key: 'value' } };
            };
            testItem.publicify_log(LoggingLevel.Info, gatherFn);
            expect(gatherCalled).toBe(true);
            expect(setup.logger.lastLogDetails).toEqual({
                message: 'TestMessage',
                category: LoggingCategory.Result,
                data: { key: 'value' },
                feature: 'ValueHost',
                type: 'PublicifiedValueHostBase',
                identity: 'Field1'
            });
        });
    });
    describe('logQuick()', () =>
    {

        test('logQuick function logs simple messages without needing a gather function', () =>
        {
            let setup = setupForLogging();
            let testItem = setup.valueHost;

            testItem.publicify_logMessage(LoggingLevel.Info, () => 'Quick log message');
            expect(setup.logger.lastLogDetails).toEqual({
                message: 'Quick log message',
                feature: 'ValueHost',
                type: 'PublicifiedValueHostBase',
                identity: 'Field1'
            });
        });

    });
});