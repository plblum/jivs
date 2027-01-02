import { LookupKey } from '../../src/DataTypes/LookupKeys';
import { CalcValueHostConfig } from '../../src/Interfaces/CalcValueHost';
import { ValueAdapterResolution, ValueAdapterRule } from '../../src/Interfaces/ValueAdapterService';
import { FieldValueHostConfig, FieldValueHostSetValueOptions, IFieldValueHost } from '../../src/Interfaces/FieldValueHost';
import { IJivsServices, JivsEnvironment } from '../../src/Interfaces/JivsServices';
import { LoggingLevel } from '../../src/Interfaces/LoggingService';
import { StaticValueHostConfig } from '../../src/Interfaces/StaticValueHost';
import { ValueHostType } from '../../src/Interfaces/ValueHostFactory';
import { IValueHostsManager, ValueHostsManagerConfig } from '../../src/Interfaces/ValueHostsManager';
import { ValueAdapterService } from '../../src/Services/ValueAdapterService';
import { TestingLoggingService } from '../../src/Support/TestingLoggingService';
import { finishPartialFieldValueHostConfig } from '../TestSupport/FieldValueHostTestFunctions';
import { MockJivsServices, MockValueHostsManager } from '../TestSupport/mocks';
import { ReaderOptions } from '../../src/Interfaces/ReaderAndWriter';
import { ValueHostsManager } from '../../src/Validation/ValueHostsManager';
import { NumberParser } from '../../src/DataTypes/DataTypeParsers';
import { DataTypeParserBase, NumberCultureInfo, NumberParserBase } from '../../src/DataTypes/DataTypeParserBase';
import { ModelReader, FormReaderOptions, FormReader } from '../../src/ReaderWriter/Reader_classes';
import { NeverMatchesConditionType } from '../../src/Support/conditionsForTesting';
import { createJivsServicesForTesting } from '../../src/Support/createJivsServicesForTesting';
import { ConditionType } from '../../src/Conditions/ConditionTypes';
import { ConditionEvaluateResult } from '../../src/Interfaces/Conditions';
import { ValidationSeverity } from '../../src/Interfaces/Validation';
import { ErrorMessagesService } from '../../src/Services/ErrorMessagesService';
import { ErrorMessageAsFallbackPrefix } from '../../src/Interfaces/Validator';
import { restoreCapturedState } from '../TestSupport/utilities';

/**
 * This class is used to expose the protected members of ModelReader for testing purposes.
 */
class PublicifyModelReader extends ModelReader<object>
{
    constructor(valueHostsManager: IValueHostsManager, model: object, options?: ReaderOptions)
    {
        super(valueHostsManager, model, options);
    }

    public get publicify_valueHostsManager(): IValueHostsManager
    {
        return super.valueHostsManager;
    }

    public get publicify_externalData(): object
    {
        return super.externalData;
    }
    public get publicify_services(): IJivsServices
    {
        return super.services;
    }

    public get publicify_logger(): any
    {
        return super.logger;
    }

    // create 'publicify_name' versions of protected methods for testing
    public publicify_adjustValueByRule(
        modelPropertyValue: any, rule: ValueAdapterRule, valueHost: IFieldValueHost): ValueAdapterResolution
        
    {
        return this.adjustValueByRule(modelPropertyValue, rule, valueHost);
    }

    public publicify_tryGetFieldValue(modelPropertyName: string, valueHost: IFieldValueHost):
        {
            skip?: boolean,
            value?: any
        }
    {
        return super.tryGetFieldValue(modelPropertyName, valueHost);
    }

    public publicify_setValueIntoValueHost(valueHost: IFieldValueHost, value: any,
        setValueOptions: { skipValueChangedCallback?: boolean; }): void
    {
        this.setValueIntoValueHost(valueHost, value, setValueOptions);
    }

    public publicify_getRule(valueHost: IFieldValueHost): ValueAdapterRule | undefined
    {
        return this.getRule(valueHost);
    }

}

function setup(model: object, propertyName: string,
    whenRule: string, thenRule: string, options?: ReaderOptions):
    {
        services: IJivsServices, logger: TestingLoggingService,
        reader: PublicifyModelReader,
        valueHostsManager: IValueHostsManager,
        valueHost: IFieldValueHost
    }
{
    let services = new MockJivsServices(false, false);
    let logger = services.loggingService as TestingLoggingService;
    logger.minLevel = LoggingLevel.Debug;
    services.valueAdapterService = new ValueAdapterService(); // supplies the standard rules for when and then
    let valueHostsManager = new MockValueHostsManager(services);
    let valueHost = valueHostsManager.addValueHost(
        finishPartialFieldValueHostConfig({
            propertyName: propertyName,
            readerRule: { when: whenRule, then: thenRule },
        }, 1), null) as IFieldValueHost;
    let reader = new PublicifyModelReader(valueHostsManager, model, options);
    return { services, logger, reader, valueHostsManager, valueHost };
}

/**
 * Creates a FieldValueHost with a readerRule and adds it to the valueHostsManager.
 * @param valueHostsManager 
 * @param when 
 * @param then 
 * @param fieldIndex 
 * @returns 
 */
function createFieldValueHostWithRule(valueHostsManager: IValueHostsManager,
    when: string, then: string, fieldIndex: number = 1): IFieldValueHost
{
    let valueHost = valueHostsManager.addValueHost(
        finishPartialFieldValueHostConfig({
            readerRule: {
                when: when,
                then: then
            },
        }, fieldIndex), null);
    return valueHost as IFieldValueHost;
}

describe('ModelReader', () =>
{
    // mostly a concrete tester of ReaderBase, but also tests the ModelReader class itself
    // Tests are setup similarly to FieldValueHost.test.ts and consume functions
    // from TestSupport/FieldValueHostTestFunctions.ts.
    // They can use the MockJivsServices and MockValueHostsManager

    describe('constructor', () =>
    {
        test('Confirm properties are set correctly', () =>
        {
            let model = { prop1: 'value1', prop2: 42 };
            let services = new MockJivsServices(false, false);
            let valueHostsManager = new MockValueHostsManager(services);

            let reader = new PublicifyModelReader(valueHostsManager, model);
            expect(reader.publicify_valueHostsManager).toBe(valueHostsManager);
            expect(reader.publicify_externalData).toBe(model);
            expect(reader.publicify_services).toBe(services);
            expect(reader.publicify_logger).toBeDefined();
        });

        test('Create with null valueHostsManager. Expect error', () =>
        {
            let model = { prop1: 'value1', prop2: 42 };
            let valueHostsManager = null as unknown as IValueHostsManager;
            expect(() => new PublicifyModelReader(valueHostsManager, model)).toThrow(/valueHostsManager/);

        });
        test('Create with null model. Expect error', () =>
        {
            let model = null as unknown as object;
            let services = new MockJivsServices(false, false);
            let valueHostsManager = new MockValueHostsManager(services);
            expect(() => new PublicifyModelReader(valueHostsManager, model)).toThrow(/externalData/);
        });
        test('confirm logger is created and has correct feature name', () =>
        {
            let model = { prop1: 'value1', prop2: 42 };
            let services = new MockJivsServices(false, false);
            let valueHostsManager = new MockValueHostsManager(services);
            let reader = new PublicifyModelReader(valueHostsManager, model);
            expect(reader.publicify_logger).toBeDefined();
            expect(reader.publicify_logger.feature).toBe('PublicifyModelReader');
        });
        test('confirm 2 calls to logger return the same instance', () =>
        {
            let model = { prop1: 'value1', prop2: 42 };
            let services = new MockJivsServices(false, false);
            let valueHostsManager = new MockValueHostsManager(services);
            let reader = new PublicifyModelReader(valueHostsManager, model);
            let logger1 = reader.publicify_logger;
            let logger2 = reader.publicify_logger;
            expect(logger1).toBe(logger2);
        });
    });

    describe('adjustValueByRule via publicify_', () =>
    {
        // most of the work is in ValueAdapterService with full tests.
        // This just performs a few tests to confirm the ModelReader is using the service correctly.
        // No logging is reviewed here.

        test('when lookup in factory fails:  when=unknown,then=known. Expect skip true and logged error', () =>
        {
            let model = { prop1: 'value1', prop2: 42 };
            let { valueHost, reader } = setup(model, 'prop1',
                'unknown', 'unassigned');
            
            let readerRule = valueHost.getReaderRule();
            expect(readerRule).toBeDefined();
            let result = reader.publicify_adjustValueByRule('value1', readerRule!, valueHost);
            expect(result.skip).toBe(true);
            expect(result.value).toBeUndefined();
        });
        test('then lookup in factory fails: when=known, then=unknown. Expect skip true', () =>
        {
            let model = { prop1: null, prop2: 42 };
            let { valueHost, reader } = setup(model, 'prop1', 'nullorundefined', 'unknown');
            let readerRule = valueHost.getReaderRule();
            expect(readerRule).toBeDefined();
            let result = reader.publicify_adjustValueByRule(model.prop1, readerRule!, valueHost);
            expect(result.skip).toBe(true);
            expect(result.value).toBeUndefined();
        });
        // when function returns false, indicating the value is valid and does not need to be replaced. Expect skip true and no value.
        test('when function returns false, indicating the value is valid and does not need to be replaced. Expect skip false and value=originalValue.', () =>
        {
            let model = { prop1: 'value1', prop2: 42 };
            let { valueHost, reader } = setup(model, 'prop1', 'undefined', 'unassigned');
            let readerRule = valueHost.getReaderRule();
            expect(readerRule).toBeDefined();
            let result = reader.publicify_adjustValueByRule(model.prop1, readerRule!, valueHost);
            expect(result.skip).toBe(false);
            expect(result.value).toBe(model.prop1);
        });
        // the rest are for then rule
        test('when tests for null and finds null, then=null. Expect skip=false, value=null.', () =>
        {
            let model = { prop1: null, prop2: 42 };
            let { valueHost, reader } = setup(model, 'prop1', 'nullorundefined', 'null');
            let readerRule = valueHost.getReaderRule();
            expect(readerRule).toBeDefined();
            let result = reader.publicify_adjustValueByRule(model.prop1, readerRule!, valueHost);
            expect(result.skip).toBe(false);
            expect(result.value).toBe(null);
        });
        test('when tests for null and finds null, then=unassigned. Expect skip=false, value=undefined.', () =>
        {
            let model = { prop1: null, prop2: 42 };
            let { valueHost, reader } = setup(model, 'prop1', 'nullorundefined', 'unassigned');
            let readerRule = valueHost.getReaderRule();
            expect(readerRule).toBeDefined();
            let result = reader.publicify_adjustValueByRule(model.prop1, readerRule!, valueHost);
            expect(result.skip).toBe(false);
            expect(result.value).toBeUndefined();
        });
        test('when tests for null and finds null, then=keep. Expect skip=false, value=null.', () =>
        {
            let model = { prop1: null, prop2: 42 };
            let { valueHost, reader } = setup(model, 'prop1', 'nullorundefined', 'keep');
            let readerRule = valueHost.getReaderRule();
            expect(readerRule).toBeDefined();
            let result = reader.publicify_adjustValueByRule(model.prop1, readerRule!, valueHost);
            expect(result.skip).toBe(false);
            expect(result.value).toBeNull();
        });
        test('when the value is always considered invalid, then=skip. Expect skip=true.', () =>
        {
            let model = { prop1: 'value1', prop2: 42 };
            let { valueHost, reader } = setup(model, 'prop1', 'always', 'skip');
            let readerRule = valueHost.getReaderRule();
            expect(readerRule).toBeDefined();
            let result = reader.publicify_adjustValueByRule(model.prop1, readerRule!, valueHost);
            expect(result.skip).toBe(true);
            // when null
            result = reader.publicify_adjustValueByRule(null, readerRule!, valueHost);
            expect(result.skip).toBe(true);
            // when undefined
            result = reader.publicify_adjustValueByRule(undefined, readerRule!, valueHost);
            expect(result.skip).toBe(true);
            // when number
            result = reader.publicify_adjustValueByRule(100, readerRule!, valueHost);
            expect(result.skip).toBe(true);
        });
    });
    describe('publicify_tryGetValueFromModel via publicify_', () =>
    {
        test('returns the value from the model for the given property name', () =>
        {
            let model = { prop1: 'value1', prop2: 42 };
            let { valueHost, reader } = setup(model, 'prop1', 'undefined', 'unassigned');
            let result = reader.publicify_tryGetFieldValue('prop1', valueHost);
            expect(result.value).toBe('value1');
            expect(result.skip).toBe(false);
        });
        test('returns undefined for a property name that does not exist in the model. Log shows warning', () =>
        {
            let model = { prop1: 'value1', prop2: 42 };
            let { valueHostsManager, logger, valueHost, reader } = setup(model, 'prop1', 'undefined', 'unassigned');
            let result = reader.publicify_tryGetFieldValue('nonexistentProp', valueHost);
            expect(result.value).toBeUndefined();
            expect(result.skip).toBe(true);
            expect(logger.findMessage(`field 'nonexistentProp' does not exist`, LoggingLevel.Warn)).toBeTruthy();
        });
        test('When model is a real class instance, returns the value from the model for the given property name', () =>
        {
            class MyModel
            {
                public prop1: string = 'value1';
                public prop2: number = 42;
            }
            let model = new MyModel();
            let { valueHostsManager, logger, valueHost, reader } = setup(model, 'prop1', 'undefined', 'unassigned');
            let result = reader.publicify_tryGetFieldValue('prop1', valueHost);
            expect(result.value).toBe('value1');
            expect(result.skip).toBe(false);
        });
        test('When model is a real class instance, returns undefined for a property name that does not exist in the model. Log shows warning', () =>
        {
            class MyModel
            {
                public prop1: string = 'value1';
                public prop2: number = 42;
            }
            let model = new MyModel();
            let { valueHostsManager, logger, valueHost, reader } = setup(model, 'prop1', 'undefined', 'unassigned');
            let result = reader.publicify_tryGetFieldValue('nonexistentProp', valueHost);
            expect(result.value).toBeUndefined();
            expect(result.skip).toBe(true);
            expect(logger.findMessage(`field 'nonexistentProp' does not exist`, LoggingLevel.Warn)).toBeTruthy();
        });
        // test a few happy path cases using ObjectFinder's syntax for nested properties and arrays
        test('When model has nested properties, returns the value from the model for the given property name using dot notation', () =>
        {
            let model = { prop1: { nestedProp: 'nestedValue' }, prop2: 42 };
            let { valueHostsManager, logger, valueHost, reader } = setup(model, 'prop1.nestedProp', 'undefined', 'unassigned');
            let result = reader.publicify_tryGetFieldValue('prop1.nestedProp', valueHost);
            expect(result.value).toBe('nestedValue');
            expect(result.skip).toBe(false);
        });
        test('When model has nested properties, returns the value from the model for the given property name using bracket notation', () =>
        {
            let model = { prop1: [{ nestedProp: 'nestedValue', prop2: 42}] };
            let { valueHost, reader } = setup(model, 'prop1[0].nestedProp', 'undefined', 'unassigned');
            let result = reader.publicify_tryGetFieldValue('prop1[0].nestedProp', valueHost);
            expect(result.value).toBe('nestedValue');
            expect(result.skip).toBe(false);
        });
        
    });
    describe('getRule via publicify_', () =>
    {
        test('returns the rule for the given valueHost', () =>
        {
            let model = { prop1: 'value1', prop2: 42 };
            let { valueHostsManager, logger, valueHost, reader } = setup(model, 'prop1', 'undefined', 'unassigned');
            let rule = reader.publicify_getRule(valueHost);
            expect(rule).toBe(valueHost.getReaderRule());
        });
        test('returns undefined for a valueHost with no rule', () =>
        {
            let model = { prop1: 'value1', prop2: 42 };
            let services = new MockJivsServices(false, false);
            services.valueAdapterService = new ValueAdapterService(); // supplies the standard rules for when and then
            let valueHostsManager = new MockValueHostsManager(services);
            // not readerRule is set on this valueHost
            let valueHostNoRule = valueHostsManager.addValueHost(finishPartialFieldValueHostConfig({}), null) as IFieldValueHost;
            let reader = new PublicifyModelReader(valueHostsManager, model);

            let rule = reader.publicify_getRule(valueHostNoRule);
            expect(rule).toBeUndefined();
        });
    });
    describe('setValueIntoValueHost via publicify_', () =>
    {
        test('sets the value into the valueHost', () => 
        {
            let model = { prop1: 'value1', prop2: 42 };
            let { valueHostsManager, logger, valueHost, reader } = setup(model, 'prop1', 'undefined', 'unassigned');
            let value = 'newValue';
            let options = { disableFormatter: false, skipValueChangedCallback: false, validate: false, reset: true };
            reader.publicify_setValueIntoValueHost(valueHost, value, options);
            expect(valueHost.getValue()).toBe(value);
        });
    });

    describe('options tests', () =>
    {
        /**
         * Always hooks up onTextValueChanged and onValueChanged.
         * Decisions are based on the provided options and the initial model values.
         * @param model 
         * @param options 
         * @param expectedValue 
         * @param expectedTextValue 
         * @param expectedOnTextValueChangedCounter 
         * @param expectedOnValueChangedCounter 
         */
        function execute(model: any, options: ReaderOptions,
            expectedValue: any, expectedTextValue: any,
            expectedOnTextValueChangedCounter: number, expectedOnValueChangedCounter: number,
            expectedEnabledState?: boolean
        )
        {
            let onTextValueChangedCounter = 0;
            let onValueChangedCounter = 0;
            let services = new MockJivsServices(false, true);
            services.valueAdapterService = new ValueAdapterService();
            let logger = services.loggingService as TestingLoggingService;
            logger.minLevel = LoggingLevel.Debug;
            let config: ValueHostsManagerConfig = {
                services: services,
                valueHostConfigs: [
                    <FieldValueHostConfig>{
                        valueHostType: 'Field',
                        name: 'prop1',
                        dataType: LookupKey.Number,
                        readerRule: { when: 'null', then: 'skip'}
                    }
                ],
            };

            let valueHostsManager = new ValueHostsManager(config);
            valueHostsManager.onTextValueChanged = (valueHost, newValue) => { onTextValueChangedCounter++; };
            valueHostsManager.onValueChanged = (valueHost, newValue) => { onValueChangedCounter++; };

            let valueHost = valueHostsManager.getFieldValueHost('prop1')!;

            let reader = new PublicifyModelReader(valueHostsManager, model, options);
            reader.read();
 //           logger.toConsole();
            expect(valueHost.getValue()).toBe(expectedValue);
            expect(valueHost.getTextValue()).toBe(expectedTextValue);
            expect(onTextValueChangedCounter).toBe(expectedOnTextValueChangedCounter);
            expect(onValueChangedCounter).toBe(expectedOnValueChangedCounter);
            if (expectedEnabledState !== undefined)
            {
                expect(valueHost.isEnabled()).toBe(expectedEnabledState);
                expect(logger.findMessage('setEnabled\\('+ expectedEnabledState + '\\)')).toBeTruthy();
            }
        }
        test('pass a number and see it update the text value too, also firing the value changed callback', () =>
        {
            execute({ 'prop1': 25 }, {}, 25, '25', 1, 1);
        });
        test('with disableFormatter, expect no text value nor onTextValueChanged called', () =>
        {
            execute({ 'prop1': 25 }, { disableFormatter: true }, 25, undefined, 0, 1);
        });
        test('With skipValueChangedCallback, expect onValueChanged nor onTextValueChanged to not be called', () =>
        {
            execute({ 'prop1': 25 }, { skipValueChangedCallback: true }, 25, '25', 0, 0);
        });
        test('with alignEnabled, expect the valueHost to be enabled after reading from the model', () =>
        {
            execute({ 'prop1': 25 }, { alignEnabled: true }, 25, '25', 1, 1, true);
        });
        // property not found with alignEnabled=true, expect the valueHost to be disabled
        test('property not found with alignEnabled=true, expect the valueHost to be disabled', () =>
        {
            execute({ }, { alignEnabled: true }, undefined, undefined, 0, 0, false);
        });
        // property is value of null, which our readerRule will skip, so the valueHost should be disabled
        test('property is value of null, which our readerRule will skip, so the valueHost should be disabled', () =>
        {
            execute({ 'prop1': null }, { alignEnabled: true }, undefined, undefined, 0, 0, false);
        });
    });

    // Alignment changes instance state only for fields without an explicit initialEnabled setting.
    describe('alignEnabled and initialEnabled', () =>
    {
        function setupAlignment(model: object, config: Partial<FieldValueHostConfig>,
            currentEnabled: boolean, options: ReaderOptions = { alignEnabled: true })
        {
            let services = new MockJivsServices(true, false);
            services.valueAdapterService = new ValueAdapterService();
            let logger = services.loggingService as TestingLoggingService;
            logger.minLevel = LoggingLevel.Debug;
            let valueHostConfig = {
                valueHostType: ValueHostType.Field,
                name: 'Amount',
                dataType: LookupKey.Number,
                initialValue: 1,
                ...config
            };
            let manager = new ValueHostsManager({
                services,
                valueHostConfigs: [valueHostConfig]
            });
            let valueHost = manager.getFieldValueHost('Amount')!;
            valueHost.setEnabled(currentEnabled);
            logger.clearAll();
            let reader = new ModelReader(manager, model, options);
            return { manager, valueHost, reader, logger };
        }

        test.each([true, false])(
            'initialEnabled=%s preserves an independently disabled state when a value is present',
            (initialEnabled) =>
            {
                let { valueHost, reader, logger } = setupAlignment({ Amount: 5 }, { initialEnabled }, false);

                expect(reader.readField(valueHost)).toBe(false);
                expect(valueHost.isEnabled()).toBe(false);
                expect(valueHost.getValue()).toBeUndefined();
                expect(logger.findMessage('setEnabled\\(true\\)', LoggingLevel.Debug)).toBeNull();
                expect(logger.findMessage("ValueHost 'Amount' is disabled and cannot be assigned a value.", LoggingLevel.Warn)).toBeTruthy();
                valueHost.setEnabled(true);
                expect(valueHost.getValue()).toBe(1);
            });

        test.each([true, false])(
            'initialEnabled=%s preserves an independently enabled state when a value is present',
            (initialEnabled) =>
            {
                let { valueHost, reader, logger } = setupAlignment({ Amount: 5 }, { initialEnabled }, true);

                expect(reader.readField(valueHost)).toBe(true);
                expect(valueHost.isEnabled()).toBe(true);
                expect(valueHost.getValue()).toBe(5);
                expect(logger.findMessage('setEnabled\\(true\\)', LoggingLevel.Debug)).toBeNull();
                expect(logger.findMessage("Field 'Amount' value assigned to ValueHost 'Amount'.", LoggingLevel.Info)).toBeTruthy();
            });

        test('without initialEnabled, alignment enables a disabled field before assigning its value', () =>
        {
            let { valueHost, reader, logger } = setupAlignment({ Amount: 5 }, {}, false);

            expect(reader.readField(valueHost)).toBe(true);
            expect(valueHost.isEnabled()).toBe(true);
            expect(valueHost.getValue()).toBe(5);
            expect(logger.findMessage('setEnabled\\(true\\)', LoggingLevel.Debug)).toBeTruthy();
            expect(logger.findMessage("Field 'Amount' value assigned to ValueHost 'Amount'.", LoggingLevel.Info)).toBeTruthy();
        });

        // Missing fields, skipped rules, and undefined values use separate alignment paths.
        describe.each([
            { name: 'missing source field', model: {}, config: {}, warning: "does not exist in the source data" },
            { name: 'skipped reader rule', model: { Amount: null }, config: { readerRule: { when: 'null', then: 'skip' } }, warning: undefined },
            { name: 'undefined value without a rule', model: { Amount: undefined }, config: {}, warning: 'value is undefined and no rule' }
        ])('$name', ({ model, config, warning }) =>
        {
            test.each([true, false, undefined])(
                'initialEnabled=%s determines whether the current enabled state is preserved',
                (initialEnabled) =>
                {
                    let { valueHost, reader, logger } = setupAlignment(model, { ...config, initialEnabled }, true);

                    expect(reader.readField(valueHost)).toBe(false);
                    expect(valueHost.isEnabled()).toBe(initialEnabled !== undefined);
                    expect(valueHost.getValue()).toBe(initialEnabled === undefined ? undefined : 1);
                    expect(!!logger.findMessage('setEnabled\\(false\\)', LoggingLevel.Debug)).toBe(initialEnabled === undefined);
                    expect(logger.findMessage("Reading field 'Amount' for ValueHost 'Amount'.", LoggingLevel.Debug)).toBeTruthy();
                    if (warning)
                        expect(logger.findMessage(warning, LoggingLevel.Warn)).toBeTruthy();
                    if (initialEnabled === undefined)
                    {
                        valueHost.setEnabled(true);
                        expect(valueHost.getValue()).toBe(1);
                    }
                });
        });

        test('alignEnabled=false leaves an enabled field unchanged when its source is missing', () =>
        {
            let { valueHost, reader, logger } = setupAlignment({}, {}, true, { alignEnabled: false });

            expect(reader.readField(valueHost)).toBe(false);
            expect(valueHost.isEnabled()).toBe(true);
            expect(logger.findMessage('setEnabled\\(false\\)', LoggingLevel.Debug)).toBeNull();
            expect(logger.findMessage('does not exist in the source data', LoggingLevel.Warn)).toBeTruthy();
        });

        test('alignEnabled=false assigns a value without explicitly enabling an already enabled field', () =>
        {
            let { valueHost, reader, logger } = setupAlignment({ Amount: 5 }, {}, true, { alignEnabled: false });

            expect(reader.readField(valueHost)).toBe(true);
            expect(valueHost.isEnabled()).toBe(true);
            expect(valueHost.getValue()).toBe(5);
            expect(logger.findMessage('setEnabled\\(true\\)', LoggingLevel.Debug)).toBeNull();
            expect(logger.findMessage("Field 'Amount' value assigned to ValueHost 'Amount'.", LoggingLevel.Info)).toBeTruthy();
        });

        test('an enabler can block assignment even after alignment enables instance state', () =>
        {
            let { manager, valueHost, reader, logger } = setupAlignment(
                { Amount: 5 }, { enablerConfig: { conditionType: NeverMatchesConditionType } }, false);

            expect(reader.readField(valueHost)).toBe(false);
            expect(valueHost.isEnabled()).toBe(false);
            expect(valueHost.getValue()).toBeUndefined();
            expect(restoreCapturedState(manager).vh?.find(state => state.name === 'Amount')?.value).toBe(1);
            expect(logger.findMessage('setEnabled\\(true\\)', LoggingLevel.Debug)).toBeTruthy();
            expect(logger.findMessage("ValueHost 'Amount' is disabled and cannot be assigned a value.", LoggingLevel.Warn)).toBeTruthy();
            expect(logger.findMessage("Field 'Amount' value assigned to ValueHost 'Amount'.", LoggingLevel.Info)).toBeNull();
        });

        test('an enabler can block assignment when initialEnabled prevents alignment', () =>
        {
            let { manager, valueHost, reader, logger } = setupAlignment(
                { Amount: 5 }, { initialEnabled: true, enablerConfig: { conditionType: NeverMatchesConditionType } }, true);

            expect(reader.readField(valueHost)).toBe(false);
            expect(valueHost.isEnabled()).toBe(false);
            expect(valueHost.getValue()).toBeUndefined();
            expect(restoreCapturedState(manager).vh?.find(state => state.name === 'Amount')?.value).toBe(1);
            expect(logger.findMessage('setEnabled\\(true\\)', LoggingLevel.Debug)).toBeNull();
            expect(logger.findMessage("ValueHost 'Amount' is disabled and cannot be assigned a value.", LoggingLevel.Warn)).toBeTruthy();
            expect(logger.findMessage("Field 'Amount' value assigned to ValueHost 'Amount'.", LoggingLevel.Info)).toBeNull();
        });

        test('overrideDisabled assigns a value without enabling a field protected from alignment', () =>
        {
            class ReaderWithOverrideDisabled extends ModelReader<object>
            {
                protected override getSetValueOptions(): FieldValueHostSetValueOptions
                {
                    return { ...super.getSetValueOptions(), overrideDisabled: true };
                }
            }
            let { manager, valueHost, logger } = setupAlignment({ Amount: 5 }, { initialEnabled: false }, false);
            let reader = new ReaderWithOverrideDisabled(manager, { Amount: 5 }, { alignEnabled: true });

            expect(reader.readField(valueHost)).toBe(true);
            expect(valueHost.isEnabled()).toBe(false);
            expect(valueHost.getValue()).toBeUndefined();
            expect(logger.findMessage('setEnabled\\(true\\)', LoggingLevel.Debug)).toBeNull();
            expect(logger.findMessage("Field 'Amount' value assigned to ValueHost 'Amount'.", LoggingLevel.Info)).toBeTruthy();
            valueHost.setEnabled(true);
            expect(valueHost.getValue()).toBe(5);
        });

        test('a subclass can prevent alignment through canChangeEnabled', () =>
        {
            class ReaderWithoutAlignment extends ModelReader<object>
            {
                protected override canChangeEnabled(valueHost: IFieldValueHost): boolean
                {
                    return false;
                }
            }
            let { manager, valueHost, logger } = setupAlignment({}, {}, true);
            let reader = new ReaderWithoutAlignment(manager, {}, { alignEnabled: true });

            expect(reader.readField(valueHost)).toBe(false);
            expect(valueHost.isEnabled()).toBe(true);
            expect(logger.findMessage('setEnabled\\(false\\)', LoggingLevel.Debug)).toBeNull();
            expect(logger.findMessage('does not exist in the source data', LoggingLevel.Warn)).toBeTruthy();
        });
    });

    // A field may be disabled before reading because no editor was installed for it.
    describe('reading model values into previously disabled fields', () =>
    {
        class ModelReaderWithSetValueOptions extends ModelReader<object>
        {
            constructor(manager: IValueHostsManager, model: object, options?: ReaderOptions,
                private readonly setValueOptions: FieldValueHostSetValueOptions = {})
            {
                super(manager, model, options);
            }

            protected override getSetValueOptions(): FieldValueHostSetValueOptions
            {
                return { ...super.getSetValueOptions(), ...this.setValueOptions };
            }
        }

        function setupDisabledFields(options?: ReaderOptions, setValueOptions?: FieldValueHostSetValueOptions)
        {
            let services = new MockJivsServices(false, false);
            services.valueAdapterService = new ValueAdapterService();
            let logger = services.loggingService as TestingLoggingService;
            logger.minLevel = LoggingLevel.Debug;
            let manager = new ValueHostsManager({
                services: services,
                valueHostConfigs: [
                    <FieldValueHostConfig>{
                        valueHostType: ValueHostType.Field, name: 'DiscountFromCode',
                        propertyName: 'discountFromCode', dataType: LookupKey.Number, initialValue: 0
                    },
                    <FieldValueHostConfig>{
                        valueHostType: ValueHostType.Field, name: 'Amount',
                        propertyName: 'amount', dataType: LookupKey.Number, initialValue: 0
                    }
                ]
            });
            for (let valueHost of manager.enumerateValueHosts())
                valueHost.setEnabled(false);
            let reader = new ModelReaderWithSetValueOptions(manager, { discountFromCode: 5, amount: 20 },
                options, setValueOptions);
            logger.clearAll();
            return { manager, reader, logger };
        }

        test('Without alignEnabled, disabled fields retain their values and log that assignment was blocked', () =>
        {
            let { manager, reader, logger } = setupDisabledFields();
            reader.read();

            for (let name of ['DiscountFromCode', 'Amount'])
            {
                let field = manager.getFieldValueHost(name)!;
                expect(field.isEnabled()).toBe(false);
                expect(field.getValue()).toBeUndefined();
                expect(logger.findMessage(`ValueHost '${ name }' is disabled and cannot`, LoggingLevel.Warn)).toBeTruthy();
                field.setEnabled(true);
                expect(field.getValue()).toBe(0);
            }
        });

        test('With alignEnabled, previously disabled fields receive their model values when enabled', () =>
        {
            let { manager, reader, logger } = setupDisabledFields({ alignEnabled: true });
            reader.read();

            expect(manager.getFieldValueHost('DiscountFromCode')!.isEnabled()).toBe(true);
            expect(manager.getFieldValueHost('Amount')!.isEnabled()).toBe(true);
            expect(manager.getFieldValueHost('DiscountFromCode')!.getValue()).toBe(5);
            expect(manager.getFieldValueHost('Amount')!.getValue()).toBe(20);
            expect(logger.findMessage('disabled. Value not changed', LoggingLevel.Warn)).toBeNull();
        });

        test('A subclass can use ensureEnabled to enable disabled fields before assigning model values', () =>
        {
            let { manager, reader, logger } = setupDisabledFields(undefined, { ensureEnabled: true });
            reader.read();

            for (let [name, value] of [['DiscountFromCode', 5], ['Amount', 20]] as const)
            {
                let field = manager.getFieldValueHost(name)!;
                expect(field.isEnabled()).toBe(true);
                expect(field.getValue()).toBe(value);
                expect(logger.findMessage(`ValueHost '${ name }' is disabled and cannot`, LoggingLevel.Warn)).toBeNull();
                expect(logger.findMessage(`value assigned to ValueHost '${ name }'`, LoggingLevel.Info)).toBeTruthy();
            }
        });

        test('A subclass can use overrideDisabled to assign model values while fields remain disabled', () =>
        {
            let { manager, reader, logger } = setupDisabledFields(undefined, { overrideDisabled: true });
            reader.read();

            for (let [name, value] of [['DiscountFromCode', 5], ['Amount', 20]] as const)
            {
                let field = manager.getFieldValueHost(name)!;
                expect(field.isEnabled()).toBe(false);
                expect(field.getValue()).toBeUndefined();
                expect(logger.findMessage(`ValueHost '${ name }' is disabled and cannot`, LoggingLevel.Warn)).toBeNull();
                expect(logger.findMessage(`value assigned to ValueHost '${ name }'`, LoggingLevel.Info)).toBeTruthy();
                field.setEnabled(true);
                expect(field.getValue()).toBe(value);
            }
        });
    });

    // ReaderOptions.filter lets read() skip ValueHosts. It does not apply to readField().
    describe('filter', () =>
    {
        function setupTwoFields(options?: ReaderOptions): { valueHostsManager: IValueHostsManager, reader: PublicifyModelReader }
        {
            let services = new MockJivsServices(false, false);
            services.valueAdapterService = new ValueAdapterService();
            let config: ValueHostsManagerConfig = {
                services: services,
                valueHostConfigs: [
                    <FieldValueHostConfig>{ valueHostType: 'Field', name: 'prop1', dataType: LookupKey.Number },
                    <FieldValueHostConfig>{ valueHostType: 'Field', name: 'prop2', dataType: LookupKey.Number }
                ],
            };
            let valueHostsManager = new ValueHostsManager(config);
            let reader = new PublicifyModelReader(valueHostsManager, { prop1: 1, prop2: 2 }, options);
            return { valueHostsManager, reader };
        }

        test('Without a filter, read() reads every field', () =>
        {
            let { valueHostsManager, reader } = setupTwoFields();
            reader.read();
            expect(valueHostsManager.getFieldValueHost('prop1')!.getValue()).toBe(1);
            expect(valueHostsManager.getFieldValueHost('prop2')!.getValue()).toBe(2);
        });

        test('A filter returning false skips that field, and the filter receives each field ValueHost', () =>
        {
            let received: string[] = [];
            let { valueHostsManager, reader } = setupTwoFields({
                filter: (valueHost) =>
                {
                    received.push(valueHost.getName());
                    return valueHost.getName() === 'prop2';
                }
            });
            reader.read();
            expect(received).toEqual(['prop1', 'prop2']);
            expect(valueHostsManager.getFieldValueHost('prop1')!.getValue()).toBeUndefined();
            expect(valueHostsManager.getFieldValueHost('prop2')!.getValue()).toBe(2);
        });

        test('A filter returning false for every field leaves every value alone', () =>
        {
            let { valueHostsManager, reader } = setupTwoFields({ filter: () => false });
            reader.read();
            expect(valueHostsManager.getFieldValueHost('prop1')!.getValue()).toBeUndefined();
            expect(valueHostsManager.getFieldValueHost('prop2')!.getValue()).toBeUndefined();
        });

        test('A skipped field keeps its enabled state even with alignEnabled', () =>
        {
            let { valueHostsManager, reader } = setupTwoFields({
                alignEnabled: true,
                filter: (valueHost) => valueHost.getName() === 'prop2'
            });
            valueHostsManager.getFieldValueHost('prop1')!.setEnabled(false);
            reader.read();
            expect(valueHostsManager.getFieldValueHost('prop1')!.isEnabled()).toBe(false);
            expect(valueHostsManager.getFieldValueHost('prop2')!.isEnabled()).toBe(true);
        });

        test('readField ignores the filter', () =>
        {
            let { valueHostsManager, reader } = setupTwoFields({ filter: () => false });
            reader.readField(valueHostsManager.getFieldValueHost('prop1')!);
            expect(valueHostsManager.getFieldValueHost('prop1')!.getValue()).toBe(1);
        });
    });

    describe('read with limited tests around the functions already tested above', () =>
    {
        test('read with a valueHost that has a rule that adjusts the value. Expect the adjusted value to be set into the valueHost', () =>
        {
            let model = { prop1: 0, prop2: 42 };
            let { valueHostsManager, logger, valueHost, reader } = setup(model, 'prop1', 'zero', 'null');
            reader.read();
            expect(valueHost.getValue()).toBeNull();
            expect(logger.findMessage(`Reading field 'prop1' for ValueHost '${ valueHost.getName() }'.`, LoggingLevel.Debug)).toBeTruthy();
            expect(logger.findMessage(`Field 'prop1' value assigned to`, LoggingLevel.Info)).toBeTruthy();
        });
        // same using readField(valueHost) on prop1
        test('readField with a valueHost that has a rule that adjusts the value. Expect the adjusted value to be set into the valueHost', () =>
        {
            let model = { prop1: 0, prop2: 42 };
            let { valueHostsManager, logger, valueHost, reader } = setup(model, 'prop1', 'zero', 'null');
            reader.readField(valueHost);
            expect(valueHost.getValue()).toBeNull();
            expect(logger.findMessage(`Reading field 'prop1' for ValueHost '${ valueHost.getName() }'.`, LoggingLevel.Debug)).toBeTruthy();
            expect(logger.findMessage(`Field 'prop1' value assigned to`, LoggingLevel.Info)).toBeTruthy();
        });
        // same using readField('prop1', valueHost)
        test('readField with a model property name and valueHost that has a rule that adjusts the value. Expect the adjusted value to be set into the valueHost', () =>
        {
            let model = { prop1: 0, prop2: 42 };
            let { valueHostsManager, logger, valueHost, reader } = setup(model, 'prop1', 'zero', 'null');
            reader.readField('prop1', valueHost);
            expect(valueHost.getValue()).toBeNull();
            expect(logger.findMessage(`Reading field 'prop1' for ValueHost '${ valueHost.getName() }'.`, LoggingLevel.Debug)).toBeTruthy();
            expect(logger.findMessage(`Field 'prop1' value assigned to`, LoggingLevel.Info)).toBeTruthy();
        });

        test('read with a valueHost that has a rule that does not adjust the value. Expect the original value to be set into the valueHost', () =>
        {
            let model = { prop1: 5, prop2: 42 };
            let { valueHostsManager, logger, valueHost, reader } = setup(model, 'prop1', 'zero', 'null');
            reader.read();
            expect(valueHost.getValue()).toBe(5);
            expect(logger.findMessage(`Reading field 'prop1' for ValueHost '${ valueHost.getName() }'.`, LoggingLevel.Debug)).toBeTruthy();
            expect(logger.findMessage(`Field 'prop1' value assigned to`, LoggingLevel.Info)).toBeTruthy();
        });

        test('read with a valueHost that has a rule that adjusts the value to unassigned. Expect the valueHost to be set to undefined.', () =>
        {
            let model = { prop1: 0, prop2: 42 };
            let { valueHostsManager, logger, valueHost, reader } = setup(model, 'prop1', 'zero', 'unassigned');
            reader.read();
            expect(valueHost.getValue()).toBeUndefined();
            expect(logger.findMessage(`Reading field 'prop1' for ValueHost '${ valueHost.getName() }'.`, LoggingLevel.Debug)).toBeTruthy();
            expect(logger.findMessage(`Field 'prop1' value of undefined`, LoggingLevel.Info)).toBeTruthy();
        });
        test('read with a valueHost that has a rule that adjusts the value to keep. Expect the valueHost to be set to null.', () =>
        {
            let model = { prop1: null, prop2: 42 };
            let { valueHostsManager, logger, valueHost, reader } = setup(model, 'prop1', 'nullorundefined', 'keep');
            reader.read();
            expect(valueHost.getValue()).toBeNull();
            expect(logger.findMessage(`Reading field 'prop1' for ValueHost '${ valueHost.getName() }'.`, LoggingLevel.Debug)).toBeTruthy();
            expect(logger.findMessage(`Field 'prop1' value assigned to`, LoggingLevel.Info)).toBeTruthy();

        });
        // property not included on model
        test('read with a valueHost that has a model property that does not exist. Expect the valueHost to be set to undefined and a warning logged.', () =>
        {
            let model = { prop2: 42 };
            let { valueHostsManager, logger, valueHost, reader } = setup(model, 'prop1', 'zero', 'null');
            reader.read();
            expect(valueHost.getValue()).toBeUndefined();
            expect(logger.findMessage(`Reading field 'prop1' for ValueHost '${ valueHost.getName() }'.`, LoggingLevel.Debug)).toBeTruthy();
            expect(logger.findMessage(`Field 'prop1' does not exist in the source data.`, LoggingLevel.Warn)).toBeTruthy();
        });
        // valuehostname = FieldValueHostConfig.propertyName
        test('read with a valueHost that has a propertyName that does not exist on the model. Expect the valueHost to be set to undefined and a warning logged.', () =>
        {
            let services = new MockJivsServices(false, false);
            services.valueAdapterService = new ValueAdapterService();
            let valueHostsManager = new MockValueHostsManager(services);
            let valueHost = createFieldValueHostWithRule(valueHostsManager, 'zero', 'null', 1);
            let model = {}; // propertyName is field1, same as generated name for valueHost
            (model as any)[valueHost.getName()] = 'someValue'; // add a property with the same name as the valueHost, but not the propertyName

            let reader = new PublicifyModelReader(valueHostsManager, model);
            reader.read();
            expect(valueHost.getValue()).toBe('someValue'); // the valueHost name matches a property on the model, so it will be set to that value
        });
        // ValueHosts for all properties on the model and no adjustments (best happy path test)
        // Will require creating all the valueHosts for the model properties and adding them to the valueHostsManager.
        test('read with valueHosts for all properties on the model and no adjustments. Expect the valueHosts to be set to the model values.', () =>
        {
            // using matching name and propertyname, Field1, Field2, etc.
            let services = new MockJivsServices(false, false);
            services.valueAdapterService = new ValueAdapterService(); // supplies the standard rules for when and then
            let logger = services.loggingService as TestingLoggingService;
            logger.minLevel = LoggingLevel.Debug;
            let valueHostsManager = new MockValueHostsManager(services);
            let valueHost1 = createFieldValueHostWithRule(valueHostsManager, 'undefined', 'unassigned', 1);
            let valueHost2 = createFieldValueHostWithRule(valueHostsManager, 'undefined', 'unassigned', 2);
            let valueHost3 = createFieldValueHostWithRule(valueHostsManager, 'undefined', 'unassigned', 3);
            let model = {};
            (model as any)[valueHost1.getName()] = 'value1';
            (model as any)[valueHost2.getName()] = 42;
            (model as any)[valueHost3.getName()] = true;
            let reader = new PublicifyModelReader(valueHostsManager, model);
            reader.read();
            logger.toConsole();
            expect(valueHost1.getValue()).toBe('value1');
            expect(valueHost2.getValue()).toBe(42);
            expect(valueHost3.getValue()).toBe(true);
        });
        // tests with multiple valuehosts where one source value is replaced by null
        test('read with multiple valueHosts where first has rule that applies and adjusts', () =>
        {
            let valueHostsManager = new MockValueHostsManager(new MockJivsServices(false, false));
            let valueHost1 = createFieldValueHostWithRule(valueHostsManager, 'zero', 'null', 1);
            let valueHost2 = createFieldValueHostWithRule(valueHostsManager, 'zero', 'null', 2);
            let valueHost3 = createFieldValueHostWithRule(valueHostsManager, 'zero', 'null', 3);
            let model = {};
            (model as any)[valueHost1.getName()] = 0;
            (model as any)[valueHost2.getName()] = 42;
            (model as any)[valueHost3.getName()] = 'hello';            
            let reader = new PublicifyModelReader(valueHostsManager, model);
            reader.read();
            expect(valueHost1.getValue()).toBeNull();
            expect(valueHost2.getValue()).toBe(42);
            expect(valueHost3.getValue()).toBe('hello');
        });
        // same but last of the 3 valuehosts has a rule that applies and adjusts
        test('read with multiple valueHosts where last has rule that applies and adjusts', () =>
        {
            let valueHostsManager = new MockValueHostsManager(new MockJivsServices(false, false));
            let valueHost1 = createFieldValueHostWithRule(valueHostsManager, 'zero', 'null', 1);
            let valueHost2 = createFieldValueHostWithRule(valueHostsManager, 'zero', 'null', 2);
            let valueHost3 = createFieldValueHostWithRule(valueHostsManager, 'zero', 'null', 3);
            let model = {};
            (model as any)[valueHost1.getName()] = 'value1';
            (model as any)[valueHost2.getName()] = 42;
            (model as any)[valueHost3.getName()] = 0;
            let reader = new PublicifyModelReader(valueHostsManager, model);
            reader.read();
            expect(valueHost1.getValue()).toBe('value1');
            expect(valueHost2.getValue()).toBe(42);
            expect(valueHost3.getValue()).toBeNull();   
        });
        // multiple where model does not have a property for one of the valueHosts. Expect that valueHost to be set to undefined and a warning logged.
        test('read with multiple valueHosts where one has a model property that does not exist. Expect that valueHost to be set to undefined and a warning logged.', () =>
        {
            let valueHostsManager = new MockValueHostsManager(new MockJivsServices(false, false));
            let valueHost1 = createFieldValueHostWithRule(valueHostsManager, 'zero', 'null', 1);
            let valueHost2 = createFieldValueHostWithRule(valueHostsManager, 'zero', 'null', 2);
            let valueHost3 = createFieldValueHostWithRule(valueHostsManager, 'zero', 'null', 3);
            let logger = valueHostsManager.services.loggingService as TestingLoggingService;
            logger.minLevel = LoggingLevel.Debug;
            let model = {};
            (model as any)[valueHost1.getName()] = 'value1';
            (model as any)[valueHost2.getName()] = 42;
            // valueHost3 does not have a corresponding property in the model
            let reader = new PublicifyModelReader(valueHostsManager, model);
            reader.read();
            expect(valueHost1.getValue()).toBe('value1');
            expect(valueHost2.getValue()).toBe(42);
            expect(valueHost3.getValue()).toBeUndefined();
            // see logs indicating the final result of all 3
            expect(logger.findMessage(`Field '${ valueHost1.getName() }' value assigned to`, LoggingLevel.Info)).toBeTruthy();
            expect(logger.findMessage(`Field '${ valueHost2.getName() }' value assigned to`, LoggingLevel.Info)).toBeTruthy();
            expect(logger.findMessage(`Field '${ valueHost3.getName() }' does not exist in the source data.`, LoggingLevel.Warn)).toBeTruthy();
        });
        // special case: Mixed ValueHost types. Only FieldValueHosts are supposed to be used with ModelReader, but  we'll test that the ModelReader ignores non-FieldValueHosts and does not throw an error.
        test('read with mixed ValueHost types. Expect the ModelReader to ignore non-FieldValueHosts and not throw an error.', () =>
        {
            let valueHostsManager = new MockValueHostsManager(new MockJivsServices(false, false));
            let valueHost1 = createFieldValueHostWithRule(valueHostsManager, 'zero', 'null', 1);
            let valueHost2 = createFieldValueHostWithRule(valueHostsManager, 'zero', 'null', 2);
            let valueHost3 = valueHostsManager.addValueHost(<StaticValueHostConfig> {
                valueHostType: ValueHostType.Static,
                name: 'Field3',
                initialValue: 10,
                dataType: LookupKey.Number
            }, null);
            // our model will have properties for all 3 valueHosts, but the ModelReader should ignore the static valueHost and not throw an error.
            let model = {};
            (model as any)[valueHost1.getName()] = 0;
            (model as any)[valueHost2.getName()] = 42;
            (model as any)[valueHost3.getName()] = 100;
            let reader = new PublicifyModelReader(valueHostsManager, model);
            reader.read();
            expect(valueHost1.getValue()).toBeNull();
            expect(valueHost2.getValue()).toBe(42);
            expect(valueHost3.getValue()).toBe(10); // static valueHost should not be changed by ModelReader
            // make sure there is no log message indicating that the static valueHost was processed
            let logger = valueHostsManager.services.loggingService as TestingLoggingService;
            expect(logger.findMessage(`Reading field '${ valueHost3.getName() }' for ValueHost '${ valueHost3.getName() }'.`, LoggingLevel.Debug)).toBeFalsy();
        });
        // same using CalcValueHost
        test('read with mixed ValueHost types including CalcValueHost. Expect the ModelReader to ignore non-FieldValueHosts and not throw an error.', () =>
        {
            let valueHostsManager = new MockValueHostsManager(new MockJivsServices(false, false));
            let valueHost1 = createFieldValueHostWithRule(valueHostsManager, 'zero', 'null', 1);
            let valueHost2 = createFieldValueHostWithRule(valueHostsManager, 'zero', 'null', 2);
            let valueHost3 = valueHostsManager.addValueHost(<CalcValueHostConfig> {
                valueHostType: ValueHostType.Calc,
                name: 'Field3',
                initialValue: 10,
                dataType: LookupKey.Number,
                calcFn: (valueHost) => 20
            }, null);
            // our model will have properties for all 3 valueHosts, but the ModelReader should ignore the calc valueHost and not throw an error.
            let model = {};
            (model as any)[valueHost1.getName()] = 0;
            (model as any)[valueHost2.getName()] = 42;
            (model as any)[valueHost3.getName()] = 100;
            let reader = new PublicifyModelReader(valueHostsManager, model);
            reader.read();
            expect(valueHost1.getValue()).toBeNull();
            expect(valueHost2.getValue()).toBe(42);
            expect(valueHost3.getValue()).toBe(20);
            // make sure there is no log message indicating that the calc valueHost was processed
            let logger = valueHostsManager.services.loggingService as TestingLoggingService;
            expect(logger.findMessage(`Reading field '${ valueHost3.getName() }' for ValueHost '${ valueHost3.getName() }'.`, LoggingLevel.Debug)).toBeFalsy();
        });
    });
});
describe('FormReader', () =>
{
    /**
     * Always hooks up onTextValueChanged and onValueChanged.
     * Decisions are based on the provided options and the initial model values.
     * @param model 
     * @param options 
     * @param expectedValue 
     * @param expectedTextValue 
     * @param expectedOnTextValueChangedCounter 
     * @param expectedOnValueChangedCounter 
     */
    function execute(model: any, options: FormReaderOptions,
        expectedTextValue: any, expectedValue: any, 
        expectedOnTextValueChangedCounter: number, expectedOnValueChangedCounter: number
    )
    {
        let onTextValueChangedCounter = 0;
        let onValueChangedCounter = 0;
        let services = new MockJivsServices(false, true);
        services.valueAdapterService = new ValueAdapterService();

        services.dataTypeParserService.register(new NumberParser(['en', 'en-US'],
            <NumberCultureInfo>{
                decimalSeparator: '.',
                negativeSymbol: '-',
                thousandsSeparator: ',',
                currencySymbol: '$',
                percentSymbol: '%'
            }
        ));
        let config: ValueHostsManagerConfig = {
            services: services,
            valueHostConfigs: [
                {
                    valueHostType: 'Field',
                    name: 'prop1',
                    dataType: LookupKey.Number
                }
            ],
        };

        let valueHostsManager = new ValueHostsManager(config);
        valueHostsManager.onTextValueChanged = (valueHost, newValue) => { onTextValueChangedCounter++; };
        valueHostsManager.onValueChanged = (valueHost, newValue) => { onValueChangedCounter++; };
        let valueHost = valueHostsManager.getFieldValueHost('prop1')!;

        let reader = new FormReader(valueHostsManager, model, options);
        reader.read();
        expect(valueHost.getTextValue()).toBe(expectedTextValue);
        expect(valueHost.getValue()).toBe(expectedValue);
        expect(onTextValueChangedCounter).toBe(expectedOnTextValueChangedCounter);
        expect(onValueChangedCounter).toBe(expectedOnValueChangedCounter);
    }
    test('Pass a string that converts to a number, it gets assigned to Text Value, parsed and assigned to native value, and both callbacks execute', () =>
    {
        execute({ prop1: '42' }, {}, '42', 42, 1, 1);
        execute({ prop1: '42.00' }, {}, '42.00', 42, 1, 1);
    });
    test('With reformatTextValue, the text value gets reformatted after parsing. Two callbacks to onTextValueChanged execute', () =>
    {
        execute({ prop1: '42.00' }, { reformatTextValue: true }, '42', 42, 2, 1);
    });
    // skipValueChangedCallback
    test('With skipValueChangedCallback, onValueChanged and onTextValueChanged callbacks do not execute', () =>
    {
        execute({ prop1: '42' }, { skipValueChangedCallback: true }, '42', 42, 0, 0);
        execute({ prop1: '42.00' }, { skipValueChangedCallback: true }, '42.00', 42, 0, 0);
    });
    // disableFormatter = true is ignored as if its disableFormatter = false
    test('With disableFormatter = true, the text value still gets reformatted', () =>
    {
        execute({ prop1: '42.00' }, { reformatTextValue: false, disableFormatter: true }, '42.00', 42, 1, 1);
        execute({ prop1: '42.00' }, { reformatTextValue: true, disableFormatter: true }, '42', 42, 2, 1);
    });

});

describe('Reader integration with native-type validation', () =>
{
    function setupManager()
    {
        let services = createJivsServicesForTesting({
            loggerLevel: LoggingLevel.Debug,
            environment: JivsEnvironment.Server,
            registerDataTypeParsers: true
        });
        let messages = new ErrorMessagesService();
        messages.registerErrorMessage(ConditionType.DataTypeCheck, LookupKey.Number, { en: 'Expected a number' });
        services.errorMessagesService = messages;
        let manager = new ValueHostsManager({
            services,
            valueHostConfigs: [{ valueHostType: ValueHostType.Field, name: 'amount', dataType: LookupKey.Number }]
        });
        return { manager, field: manager.getFieldValueHost('amount')!, logger: services.loggingService };
    }

    test('ModelReader retains an incompatible native value and validation blocks saving', async () =>
    {
        let { manager, field, logger } = setupManager();
        // A server model can contain a value that does not match the configured field type.
        new ModelReader(manager, { amount: 'not a number' }, { initializingValues: false }).read();
        expect(field.getValue()).toBe('not a number');

        let invalid = await manager.validate();
        expect(invalid.isValid).toBe(false);
        expect(invalid.doNotSave).toBe(true);
        expect(manager.doNotSave).toBe(true);
        expect(invalid.issuesFound).toHaveLength(1);
        expect(invalid.issuesFound![0]).toEqual(expect.objectContaining({
            valueHostName: 'amount',
            errorCode: ConditionType.DataTypeCheck,
            severity: ValidationSeverity.Severe,
            doNotSave: true,
            errorMessage: 'Expected a number'
        }));

        new ModelReader(manager, { amount: 42 }, { initializingValues: false }).read();
        expect(field.getValue()).toBe(42);
        let valid = await manager.validate();
        expect(valid.isValid).toBe(true);
        expect(valid.doNotSave).toBe(false);
        expect(valid.issuesFound).toBeNull();
        expect(logger.containsLog(null, LoggingLevel.Error)).toBe(false);
    });

    test('FormReader parser error produces one issue and no duplicate native-type issue', async () =>
    {
        let { manager, field, logger } = setupManager();
        new FormReader(manager, { amount: 'not a number' }, { initializingValues: false }).read();
        expect(field.getTextValue()).toBe('not a number');
        expect(field.getValue()).toBeUndefined();
        expect(field.getInjectedError()).toEqual(expect.objectContaining({
            errorCode: DataTypeParserBase.ParserErrorCode,
            errorMessage: ErrorMessageAsFallbackPrefix + NumberParserBase.badNumberMessage
        }));

        let invalid = await manager.validate();
        expect(invalid.isValid).toBe(false);
        expect(invalid.doNotSave).toBe(true);
        expect(manager.doNotSave).toBe(true);
        expect(invalid.issuesFound).toHaveLength(1);
        expect(invalid.issuesFound![0]).toEqual(expect.objectContaining({
            valueHostName: 'amount',
            errorCode: DataTypeParserBase.ParserErrorCode,
            severity: ValidationSeverity.Severe,
            doNotSave: true,
            errorMessage: NumberParserBase.badNumberMessage
        }));
        // The injected error is Severe and can stop validation before the native guard runs.
        let guard = field.getValidator(ConditionType.DataTypeCheck);
        expect(guard).not.toBeNull();
        expect(guard!.condition.evaluate(field, manager)).toBe(ConditionEvaluateResult.Undetermined);
        expect(logger.containsLog('Parser reported error and assigned the native value to undefined: ParserError', LoggingLevel.Debug)).toBe(true);

        new FormReader(manager, { amount: '42' }, { initializingValues: false }).read();
        expect(field.getValue()).toBe(42);
        expect(field.getInjectedError()).toBeNull();
        let valid = await manager.validate();
        expect(valid.isValid).toBe(true);
        expect(valid.doNotSave).toBe(false);
        expect(valid.issuesFound).toBeNull();
        expect(logger.containsLog(null, LoggingLevel.Error)).toBe(false);
    });
});