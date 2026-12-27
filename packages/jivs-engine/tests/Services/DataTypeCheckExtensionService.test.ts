import { IntegerCondition, PositiveCondition, RegExpCondition, RegExpConditionConfig } from "../../src/Conditions/ConcreteConditions";
import { ConditionFactory } from "../../src/Conditions/ConditionFactory";
import { ConditionType } from "../../src/Conditions/ConditionTypes";
import { ListOfConditionsDataTypeCheckExtension, RegExpDataTypeCheckExtension } from '../../src/DataTypes/DataTypeCheckExtensions';
import { LookupKey } from "../../src/DataTypes/LookupKeys";
import { ConditionConfig, ICondition, IConditionFactory } from "../../src/Interfaces/Conditions";
import { IDataTypeCheckExtension } from "../../src/Interfaces/DataTypeCheckExtension";
import { IFieldValueHost } from "../../src/Interfaces/FieldValueHost";
import { LoggingCategory, LoggingLevel } from "../../src/Interfaces/LoggingService";
import { DataTypeCheckExtensionService } from "../../src/Services/DataTypeCheckExtensionService";
import { TestingLoggingService } from "../../src/Support/TestingLoggingService";
import type { TestingJivsServices } from "../../src/Support/createJivsServicesForTesting";
import { createJivsServicesForTesting } from "../../src/Support/createJivsServicesForTesting";
import { finishPartialFieldValueHostConfig } from '../TestSupport/FieldValueHostTestFunctions';
import { MockValueHostsManager } from "../TestSupport/mocks";

class TestCheckGenerator implements IDataTypeCheckExtension {
    constructor(dataTypeLookupKey: string, returns: Array<ICondition>) {
        this.dataTypeLookupKey = dataTypeLookupKey;
        this.returns = returns;
    }
    dataTypeLookupKey: string;
    returns: Array<ICondition>;
    supportsValue(dataTypeLookupKey: string): boolean {
        return this.dataTypeLookupKey === dataTypeLookupKey;
    }
    createConditions(valueHost: IFieldValueHost, dataTypeLookupKey: string,
        conditionfactory: IConditionFactory): Array<ICondition> {
        return this.returns;
    }
}

function setupTestItem(dataTypeLookupKey: string):
    {
        vhm: MockValueHostsManager,
        vh: IFieldValueHost,
        testItem: DataTypeCheckExtensionService,
        logger: TestingLoggingService,
        services: TestingJivsServices,
    }
{
    let services = createJivsServicesForTesting({
        registerConditions: 'all',
        loggerLevel: LoggingLevel.Debug
    });

    let testItem = new DataTypeCheckExtensionService();
    services.dataTypeCheckExtensionService = testItem;

    let vhm = new MockValueHostsManager(services);
    let vh = vhm.addValueHost(
        finishPartialFieldValueHostConfig({
            name: 'Field1',
            dataType: dataTypeLookupKey
        }, 1), null) as IFieldValueHost;

    return {
        vhm,
        vh,
        testItem,
        logger: services.loggingService,
        services: services
    };
}

// Registration validates inputs, retains custom extensions, and creates only supplementary conditions.
describe('register', () => {
    test('Invalid parameters', () => {
        let testItem = new DataTypeCheckExtensionService();
        expect(() => testItem.register(null!)).toThrow(/item/);
    });
    test('Register successful', () => {
        const knownLookupKey = 'ABC';
        let testItem = new DataTypeCheckExtensionService();
        expect(() => testItem.register(new TestCheckGenerator(knownLookupKey, []))).not.toThrow();
        expect(testItem.find(knownLookupKey)).not.toBeNull();
        expect(testItem.find('unknown')).toBeNull();
    });
});
// Verify registration supports the documented data type rules and reports invalid inputs.
describe('registerDataType', () =>
{
    test('Invalid lookup key', () => {
        let testItem = new DataTypeCheckExtensionService();
        expect(() => testItem.registerDataType(null!, /^ABC$/)).toThrow(/dataType/);
    });
    // data parameter is invalid
    test('Invalid data parameter', () => {
        let testItem = new DataTypeCheckExtensionService();
        const knownLookupKey = 'TEST';
        expect(() => testItem.registerDataType(knownLookupKey, 123 as any)).toThrow(/Unsupported data type/);
        // several cases
        expect(() => testItem.registerDataType(knownLookupKey, null as any)).toThrow(/rule/);
        expect(() => testItem.registerDataType(knownLookupKey, undefined as any)).toThrow(/rule/);
        expect(() => testItem.registerDataType(knownLookupKey, [])).toThrow(/Unsupported data type/);
    });
    test('Using a regexp', () => {
        let testItem = new DataTypeCheckExtensionService();
        const knownLookupKey = 'TEST';
        testItem.registerDataType(knownLookupKey, /^ABC$/);
        let result = testItem.find(knownLookupKey);
        expect(result).not.toBeNull();
        expect(result).toBeInstanceOf(RegExpDataTypeCheckExtension);
        expect(result?.supportsValue('TEST')).toBe(true);
    });
    test('Using a string pattern', () => {
        let testItem = new DataTypeCheckExtensionService();
        const knownLookupKey = 'TEST';
        testItem.registerDataType(knownLookupKey, ['ABC', 'DEF']);
        let result = testItem.find(knownLookupKey);
        expect(result).not.toBeNull();
        expect(result).toBeInstanceOf(RegExpDataTypeCheckExtension);
        expect(result?.supportsValue('TEST')).toBe(true);
    });
    test('Using 1 ConditionConfig', () => {
        let testItem = new DataTypeCheckExtensionService();
        const knownLookupKey = 'TEST';
        const conditionConfig: ConditionConfig = {
            conditionType: ConditionType.RegExp,
            valueHostName: 'Field1',
            expressionAsString: 'ABC'
        } as RegExpConditionConfig;
        testItem.registerDataType(knownLookupKey, [conditionConfig]);
        let result = testItem.find(knownLookupKey);
        expect(result).not.toBeNull();
        expect(result).toBeInstanceOf(ListOfConditionsDataTypeCheckExtension);
    });
});
// The service returns only extension-provided conditions; FieldValueHost owns the native-type guard.
describe('createConditions', ()=> {
    test('The first matching extension receives the exact field, Lookup Key, and condition factory', () => {
        class RecordingExtension extends TestCheckGenerator {
            public calls: Array<{ valueHost: IFieldValueHost, dataType: string, factory: IConditionFactory }> = [];
            public override createConditions(valueHost: IFieldValueHost, dataType: string,
                factory: IConditionFactory): Array<ICondition> {
                this.calls.push({ valueHost, dataType, factory });
                return this.returns;
            }
        }
        let { vh, testItem, logger, services } = setupTestItem(LookupKey.String);
        let condition = new IntegerCondition({ conditionType: ConditionType.Integer, valueHostName: vh.getName() });
        let first = new RecordingExtension('ABC', [condition]);
        let second = new RecordingExtension('ABC', []);
        let unrelated = new RecordingExtension('OTHER', []);
        testItem.register(unrelated);
        testItem.register(first);
        testItem.register(second);
        logger.clearAll();

        expect(testItem.find('ABC')).toBe(first);
        let result = testItem.createConditions(vh, 'ABC');

        expect(result).toHaveLength(1);
        expect(result[0]).toBe(condition);
        expect(first.calls).toHaveLength(1);
        expect(first.calls[0].valueHost).toBe(vh);
        expect(first.calls[0].dataType).toBe('ABC');
        expect(first.calls[0].factory).toBe(services.conditionFactory);
        expect(second.calls).toEqual([]);
        expect(unrelated.calls).toEqual([]);
        let debugLog = logger.findMessage('Using RecordingExtension', LoggingLevel.Debug, null,
            { feature: 'service', type: 'DataTypeCheckExtensionService', hasData: false });
        expect(debugLog).toMatchObject({
            message: 'Using RecordingExtension',
            level: LoggingLevel.Debug,
            feature: 'service',
            type: 'DataTypeCheckExtensionService'
        });
        expect(debugLog?.category).toBeUndefined();
        expect(debugLog?.identity).toBeUndefined();
        expect(debugLog?.data).toBeUndefined();
        let resultLog = logger.findMessage('Auto generated: Integer', LoggingLevel.Info, LoggingCategory.Result,
            { feature: 'service', type: 'DataTypeCheckExtensionService', hasData: false });
        expect(resultLog).toMatchObject({
            message: 'Auto generated: Integer',
            level: LoggingLevel.Info,
            category: LoggingCategory.Result,
            feature: 'service',
            type: 'DataTypeCheckExtensionService'
        });
        expect(resultLog?.identity).toBeUndefined();
        expect(resultLog?.data).toBeUndefined();
    });

    test('Null and undefined required arguments throw and still report that no conditions were generated', () => {
        let { vh, testItem, logger } = setupTestItem(LookupKey.String);
        let attempts: Array<{ action: () => void, message: RegExp }> = [
            { action: () => { testItem.createConditions(null!, 'ABC'); }, message: /valueHost required/ },
            { action: () => { testItem.createConditions(undefined!, 'ABC'); }, message: /valueHost required/ },
            { action: () => { testItem.createConditions(vh, null!); }, message: /dataType required/ },
            { action: () => { testItem.createConditions(vh, undefined!); }, message: /dataType required/ }
        ];
        for (let attempt of attempts) {
            logger.clearAll();
            expect(attempt.action).toThrow(attempt.message);
            let resultLog = logger.findMessage('Nothing to auto generate', LoggingLevel.Info, LoggingCategory.Result,
                { feature: 'service', type: 'DataTypeCheckExtensionService', hasData: false });
            expect(resultLog).toMatchObject({
                message: 'Nothing to auto generate',
                level: LoggingLevel.Info,
                category: LoggingCategory.Result,
                feature: 'service',
                type: 'DataTypeCheckExtensionService'
            });
            expect(resultLog?.identity).toBeUndefined();
            expect(resultLog?.data).toBeUndefined();
        }
    });

    test('An extension error propagates and the service logs that no conditions were generated', () => {
        class ThrowingExtension extends TestCheckGenerator {
            public override createConditions(): Array<ICondition> {
                throw new Error('Extension failed');
            }
        }
        let { vh, testItem, logger } = setupTestItem(LookupKey.String);
        testItem.register(new ThrowingExtension('ABC', []));
        logger.clearAll();

        expect(() => testItem.createConditions(vh, 'ABC')).toThrow('Extension failed');
        let resultLog = logger.findMessage('Nothing to auto generate', LoggingLevel.Info, LoggingCategory.Result,
            { feature: 'service', type: 'DataTypeCheckExtensionService', hasData: false });
        expect(resultLog).toMatchObject({
            message: 'Nothing to auto generate',
            level: LoggingLevel.Info,
            category: LoggingCategory.Result,
            feature: 'service',
            type: 'DataTypeCheckExtensionService'
        });
        expect(resultLog?.identity).toBeUndefined();
        expect(resultLog?.data).toBeUndefined();
    });

    test('With no services attached, an unmatched Lookup Key returns no conditions without logging', () => {
        let { vh } = setupTestItem(LookupKey.String);
        let testItem = new DataTypeCheckExtensionService();

        expect(testItem.createConditions(vh, 'UNREGISTERED')).toEqual([]);
    });

    test('Unregistered data type returns no extension conditions', () => {
        let { vhm, vh, testItem, logger, services } = setupTestItem(LookupKey.String);
  
        let conditions: Array<ICondition> = [];

        expect(() => conditions = testItem.createConditions(vh, 'ANYTHING')).not.toThrow();
        expect(conditions).toEqual([]);
        expect(logger.findMessage('Nothing to auto generate', LoggingLevel.Info)).toBeTruthy();
    });
    test('Registered with a class that returns a condition. Returns an instance of that condition for the same ValueHostName', () => {
        let { vhm, vh, testItem, logger, services } = setupTestItem(LookupKey.String);

        (services.conditionFactory as ConditionFactory).register<RegExpConditionConfig>(
            ConditionType.RegExp, (config) => new RegExpCondition(config));        

        let condition: ICondition | null = new RegExpCondition({
            conditionType: ConditionType.RegExp,
            expressionAsString: 'test',
            valueHostName: vh.getName()
        });
        testItem.register(new TestCheckGenerator('ABC', [condition]));
        let result: Array<ICondition> = [];

        expect(() => result = testItem.createConditions(vh, 'ABC')).not.toThrow();
        expect(result.length).toBe(1);
        expect(result[0]).toBeInstanceOf(RegExpCondition);
        expect(logger.findMessage('Using TestCheckGenerator', LoggingLevel.Debug)).toBeTruthy();
        expect(logger.findMessage('RegExp', LoggingLevel.Info)).toBeTruthy();
    });    
    test('Registered with a class that returns []. Returns []', () =>
    {
        let { vhm, vh, testItem, logger, services } = setupTestItem(LookupKey.String);
        testItem.register(new TestCheckGenerator('ABC', []));

        let result: Array<ICondition> = [];
        expect(() => result = testItem.createConditions(vh, 'ABC')).not.toThrow();
        expect(result).toEqual([]);

        expect(logger.findMessage('Using TestCheckGenerator', LoggingLevel.Debug)).toBeTruthy();
        expect(logger.findMessage('Nothing to auto generate', LoggingLevel.Info)).toBeTruthy();
    });     
    test('Registered class returns its supplemental Positive and Integer conditions.', () => {
        let { vhm, vh, testItem, logger, services } = setupTestItem(LookupKey.String);

        testItem.register(new TestCheckGenerator('ABC', [
            new PositiveCondition({ conditionType: ConditionType.Positive, valueHostName: vh.getName() }),
            new IntegerCondition({ conditionType: ConditionType.Integer, valueHostName: vh.getName()}),        
        ]));
        let result: Array<ICondition> = [];
    
        expect(() => result = testItem.createConditions(vh, 'ABC')).not.toThrow();
        expect(result).toHaveLength(2);
        expect(result[0]).toBeInstanceOf(PositiveCondition);
        expect(result[1]).toBeInstanceOf(IntegerCondition);
        expect(logger.findMessage('Using TestCheckGenerator', LoggingLevel.Debug)).toBeTruthy();
        expect(logger.findMessage('Positive', LoggingLevel.Info)).toBeTruthy();
        expect(logger.findMessage('Integer', LoggingLevel.Info)).toBeTruthy();
    });        
});
// Find triggers one-time lazy registration only when no extension is already available.
describe('lazyLoad', () => {
    class NormalCheckGenerator implements IDataTypeCheckExtension
    {
        supportsValue(dataTypeLookupKey: string): boolean {
            return dataTypeLookupKey === 'Normal'
        }
        createConditions(valueHost: IFieldValueHost, dataTypeLookupKey: string, conditionFactory: IConditionFactory): ICondition[] {
            throw new Error("Method not implemented.");
        }
    }
    class LazyLoadCheckGenerator implements IDataTypeCheckExtension
    {
        supportsValue(dataTypeLookupKey: string): boolean {
            return dataTypeLookupKey === 'LazyLoad'
        }
        createConditions(valueHost: IFieldValueHost, dataTypeLookupKey: string, conditionFactory: IConditionFactory): ICondition[] {
            throw new Error("Method not implemented.");
        }
    }
    test('Call to register does not lazy load', () => {
        let testItem = new DataTypeCheckExtensionService();
        let loaded = false;
        testItem.lazyLoad = (service) => {
            service.register(new LazyLoadCheckGenerator());
            loaded = true;
        };
        testItem.register(new NormalCheckGenerator());
        expect(loaded).toBe(false);
    });
    test('Call to find for already registered does not lazy load', () => {
        let testItem = new DataTypeCheckExtensionService();
        let loaded = false;
        testItem.lazyLoad = (service) => {
            service.register(new LazyLoadCheckGenerator());
            loaded = true;
        };
        testItem.register(new NormalCheckGenerator());
        expect(loaded).toBe(false);
        expect(testItem.find('Normal')).toBeInstanceOf(NormalCheckGenerator);  // looks for NumberCheckGenerator
        expect(loaded).toBe(false);
 
    });
    test('Call to find for unregistered does load but later find does not load for unregistered', () => {
        let testItem = new DataTypeCheckExtensionService();
        let loaded = false;
        testItem.lazyLoad = (service) => {
            service.register(new LazyLoadCheckGenerator());
            loaded = true;
        };

        expect(loaded).toBe(false);
        expect(testItem.find('LazyLoad')).toBeInstanceOf(LazyLoadCheckGenerator);
        expect(loaded).toBe(true);
        // at this point, lazyLoad should be discarded. So another request should not load
        loaded = false;
        expect(testItem.find('Normal')).toBeNull();      // Number support not registered
        expect(loaded).toBe(false);
    });
    test('Call to find for unregistered does load but fails to load what it needs but has loaded one we use later', () => {
        let testItem = new DataTypeCheckExtensionService();
        let loaded = false;
        testItem.lazyLoad = (service) => {
            service.register(new LazyLoadCheckGenerator());
            loaded = true;
        };

        expect(loaded).toBe(false);
        expect(testItem.find('Normal')).toBeNull();      // Number support not registered
        expect(loaded).toBe(true);
        // at this point, lazyLoad should be discarded. So another request should not load
        loaded = false;
        expect(testItem.find('LazyLoad')).toBeInstanceOf(LazyLoadCheckGenerator);
        expect(loaded).toBe(false);
    });    
});