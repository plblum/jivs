import { LookupKey } from '../../src/DataTypes/LookupKeys';
import { CalcValueHostConfig } from '../../src/Interfaces/CalcValueHost';
import { ValueAdapterResolution, ValueAdapterRule } from '../../src/Interfaces/ValueAdapterService';
import { FieldValueHostConfig, IFieldValueHost } from '../../src/Interfaces/FieldValueHost';
import { IJivsServices } from '../../src/Interfaces/JivsServices';
import { LoggingLevel } from '../../src/Interfaces/LoggingService';

import { StaticValueHostConfig } from '../../src/Interfaces/StaticValueHost';
import { ValueHostType } from '../../src/Interfaces/ValueHostFactory';
import { IValueHostsManager, ValueHostsManagerConfig } from '../../src/Interfaces/ValueHostsManager';
import { ValueAdapterService } from '../../src/Services/ValueAdapterService';
import { TestingLoggingService } from '../../src/Support/TestingLoggingService';
import { finishPartialFieldValueHostConfig } from '../TestSupport/FieldValueHostTestFunctions';
import { MockJivsServices, MockValueHostsManager } from '../TestSupport/mocks';
import { ValueRulesWriterBase, WriterBase } from '../../src/ReaderWriter/WriterBase';
import { ModelWriter } from '../../src/ReaderWriter/Writer_classes';
import {  WriterOptions } from '../../src/Interfaces/ReaderAndWriter';
import { ValueHostsManager } from '../../src/Validation/ValueHostsManager';
import { ObjectFinderResolution } from '../../src/Interfaces/ObjectFinderService';

/**
 * This class is used to expose the protected members of ValueRulesWriterBase for testing purposes.
 */
class PublicifyValueRulesWriter extends ValueRulesWriterBase<object>
{
    constructor(valueHostsManager: IValueHostsManager, model: object, options?: WriterOptions)
    {
        super(valueHostsManager, model, options);
    }

    public get publicify_options(): WriterOptions
    {
        return this.options;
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

    public publicify_getRule(valueHost: IFieldValueHost): ValueAdapterRule | undefined
    {
        return this.getRule(valueHost);
    }

    public publicify_findDestination(fieldName: string): ObjectFinderResolution
    {
        return this.findDestination(fieldName);
    }

    public publicify_canCreateMissingProperty(target: object | Array<any>, propertyName: string): boolean
    {
        return this.canCreateMissingProperty(target, propertyName);
    }

    public publicify_setValueIntoExternalData(fieldName: string, value: any, valueHost: IFieldValueHost): boolean
    {
        return this.setValueIntoExternalData(fieldName, value, valueHost);
    }
}

interface TestModelWithOptionalAddress
{
    address?: { city?: string };
}

class PublicifyDestinationCreatingWriter extends PublicifyValueRulesWriter
{
    protected override findDestination(fieldName: string): ObjectFinderResolution
    {
        let destination = super.findDestination(fieldName);
        if (destination.object === undefined && fieldName === 'address.city')
        {
            (this.publicify_externalData as TestModelWithOptionalAddress).address = {};
            destination = super.findDestination(fieldName);
        }
        return destination;
    }
}

class PublicifyDynamicPropertyWriter extends PublicifyValueRulesWriter
{
    protected override canCreateMissingProperty(target: object | Array<any>, propertyName: string): boolean
    {
        return true;
    }
}

function setup(model: object, propertyName: string,
    whenRule: string, thenRule: string):
    {
        services: IJivsServices, logger: TestingLoggingService,
        writer: PublicifyValueRulesWriter,
        valueHostsManager: IValueHostsManager,
        valueHost: IFieldValueHost;
    }
{
    let services = new MockJivsServices(false, false);
    let logger = services.loggingService as TestingLoggingService;
    logger.minLevel = LoggingLevel.Debug;
    services.valueAdapterService = new ValueAdapterService(); // supplies the standard rules for when and then
    services.valueAdapterService.services = services;

    let valueHostsManager = new MockValueHostsManager(services);
    let valueHost = valueHostsManager.addValueHost(
        finishPartialFieldValueHostConfig({
            propertyName: propertyName,
            writerRule: { when: whenRule, then: thenRule },
        }, 1), null) as IFieldValueHost;
    let writer = new PublicifyValueRulesWriter(valueHostsManager, model);
    return { services, logger, writer, valueHostsManager, valueHost };
}

/**
 * Creates a FieldValueHost with a writerRule and adds it to the valueHostsManager.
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
            writerRule: {
                when: when,
                then: then
            },
        }, fieldIndex), null);
    return valueHost as IFieldValueHost;
}

describe('ValueRulesWriterBase', () =>
{
    // mostly a concrete tester of ValueRulesWriterBase
    // Tests are setup similarly to FieldValueHost.test.ts and consume functions
    // from TestSupport/FieldValueHostTestFunctions.ts.
    // They can use the MockJivsServices and MockValueHostsManager

    describe('constructor', () =>
    {
        test('Create with valid parameters. Confirm properties are set correctly', () =>
        {
            let model = { prop1: 'value1', prop2: 42 };
            let services = new MockJivsServices(false, false);
            let valueHostsManager = new MockValueHostsManager(services);

            let writer = new PublicifyValueRulesWriter(valueHostsManager, model);
            expect(writer.publicify_valueHostsManager).toBe(valueHostsManager);
            expect(writer.publicify_externalData).toBe(model);
            expect(writer.publicify_services).toBe(services);
            expect(writer.publicify_logger).toBeDefined();
            expect(writer.publicify_options).toEqual({});
        });

        test('Create with options assigned', () =>
        {
            let model = { prop1: 'value1', prop2: 42 };
            let services = new MockJivsServices(false, false);
            let valueHostsManager = new MockValueHostsManager(services);
            let options: WriterOptions = {
                filter: (valueHost: IFieldValueHost) => true
            };

            let writer = new PublicifyValueRulesWriter(valueHostsManager, model, options);
            expect(writer.publicify_options).toBe(options);
            expect(writer.publicify_options.filter).toBe(options.filter);
        });

        test('Create with null valueHostsManager. Expect error', () =>
        {
            let model = { prop1: 'value1', prop2: 42 };
            let valueHostsManager = null as unknown as IValueHostsManager;
            expect(() => new PublicifyValueRulesWriter(valueHostsManager, model)).toThrow(/valueHostsManager/);

        });
        test('Create with null model. Expect error', () =>
        {
            let model = null as unknown as object;
            let services = new MockJivsServices(false, false);
            let valueHostsManager = new MockValueHostsManager(services);
            expect(() => new PublicifyValueRulesWriter(valueHostsManager, model)).toThrow(/externalData/);
        });
        test('confirm logger is created and has correct feature name', () =>
        {
            let model = { prop1: 'value1', prop2: 42 };
            let services = new MockJivsServices(false, false);
            let valueHostsManager = new MockValueHostsManager(services);
            let writer = new PublicifyValueRulesWriter(valueHostsManager, model);
            expect(writer.publicify_logger).toBeDefined();
            expect(writer.publicify_logger.feature).toBe('PublicifyValueRulesWriter');
        });
        test('confirm 2 calls to logger return the same instance', () =>
        {
            let model = { prop1: 'value1', prop2: 42 };
            let services = new MockJivsServices(false, false);
            let valueHostsManager = new MockValueHostsManager(services);
            let writer = new PublicifyValueRulesWriter(valueHostsManager, model);
            let logger1 = writer.publicify_logger;
            let logger2 = writer.publicify_logger;
            expect(logger1).toBe(logger2);
        });
    });

    describe('adjustValueByRule via publicify_', () =>
    {
        // most of the work is in ValueAdapterService with full tests.
        // This just performs a few tests to confirm the ModelWriter is using the service correctly.
        // No logging is reviewed here.

        test('when lookup in factory fails:  when=unknown,then=known. Expect skip true and logged error', () =>
        {
            let model = { prop1: 'value1', prop2: 42 };
            let { valueHost, writer } = setup(model, 'prop1',
                'unknown', 'unassigned');

            let writerRule = valueHost.getWriterRule();
            expect(writerRule).toBeDefined();
            let result = writer.publicify_adjustValueByRule('value1', writerRule!, valueHost);
            expect(result.skip).toBe(true);
            expect(result.value).toBeUndefined();
        });
        test('then lookup in factory fails: when=known, then=unknown. Expect skip true', () =>
        {
            let model = { prop1: null, prop2: 42 };
            let { valueHost, writer } = setup(model, 'prop1', 'nullorundefined', 'unknown');
            let writerRule = valueHost.getWriterRule();
            expect(writerRule).toBeDefined();
            let result = writer.publicify_adjustValueByRule(model.prop1, writerRule!, valueHost);
            expect(result.skip).toBe(true);
            expect(result.value).toBeUndefined();
        });
        // when function returns false, indicating the value is valid and does not need to be replaced. Expect skip true and no value.
        test('when function returns false, indicating the value is valid and does not need to be replaced. Expect skip false and value=originalValue.', () =>
        {
            let model = { prop1: 'value1', prop2: 42 };
            let { valueHost, writer } = setup(model, 'prop1', 'undefined', 'unassigned');
            let writerRule = valueHost.getWriterRule();
            expect(writerRule).toBeDefined();
            let result = writer.publicify_adjustValueByRule(model.prop1, writerRule!, valueHost);
            expect(result.skip).toBe(false);
            expect(result.value).toBe(model.prop1);
        });
        // the rest are for then rule
        test('when tests for null and finds null, then=null. Expect skip=false, value=null.', () =>
        {
            let model = { prop1: null, prop2: 42 };
            let { valueHost, writer } = setup(model, 'prop1', 'nullorundefined', 'null');
            let writerRule = valueHost.getWriterRule();
            expect(writerRule).toBeDefined();
            let result = writer.publicify_adjustValueByRule(model.prop1, writerRule!, valueHost);
            expect(result.skip).toBe(false);
            expect(result.value).toBe(null);
        });
        test('when tests for null and finds null, then=unassigned. Expect skip=false, value=undefined.', () =>
        {
            let model = { prop1: null, prop2: 42 };
            let { valueHost, writer } = setup(model, 'prop1', 'nullorundefined', 'unassigned');
            let writerRule = valueHost.getWriterRule();
            expect(writerRule).toBeDefined();
            let result = writer.publicify_adjustValueByRule(model.prop1, writerRule!, valueHost);
            expect(result.skip).toBe(false);
            expect(result.value).toBeUndefined();
        });
        test('when tests for null and finds null, then=keep. Expect skip=false, value=null.', () =>
        {
            let model = { prop1: null, prop2: 42 };
            let { valueHost, writer } = setup(model, 'prop1', 'nullorundefined', 'keep');
            let writerRule = valueHost.getWriterRule();
            expect(writerRule).toBeDefined();
            let result = writer.publicify_adjustValueByRule(model.prop1, writerRule!, valueHost);
            expect(result.skip).toBe(false);
            expect(result.value).toBeNull();
        });
        test('when the value is always considered invalid, then=skip. Expect skip=true.', () =>
        {
            let model = { prop1: 'value1', prop2: 42 };
            let { valueHost, writer } = setup(model, 'prop1', 'always', 'skip');
            let writerRule = valueHost.getWriterRule();
            expect(writerRule).toBeDefined();
            let result = writer.publicify_adjustValueByRule(model.prop1, writerRule!, valueHost);
            expect(result.skip).toBe(true);
            // when null
            result = writer.publicify_adjustValueByRule(null, writerRule!, valueHost);
            expect(result.skip).toBe(true);
            // when undefined
            result = writer.publicify_adjustValueByRule(undefined, writerRule!, valueHost);
            expect(result.skip).toBe(true);
            // when number
            result = writer.publicify_adjustValueByRule(100, writerRule!, valueHost);
            expect(result.skip).toBe(true);
        });
    });

    describe('getRule via publicify_', () =>
    {
        test('returns the rule for the given valueHost', () =>
        {
            let model = { prop1: 'value1', prop2: 42 };
            let { valueHostsManager, logger, valueHost, writer } = setup(model, 'prop1', 'undefined', 'unassigned');
            let rule = writer.publicify_getRule(valueHost);
            expect(rule).toBe(valueHost.getWriterRule());
        });
        test('returns undefined for a valueHost with no rule', () =>
        {
            let model = { prop1: 'value1', prop2: 42 };
            let services = new MockJivsServices(false, false);
            services.valueAdapterService = new ValueAdapterService(); // supplies the standard rules for when and then
            let valueHostsManager = new MockValueHostsManager(services);
            // not writerRule is set on this valueHost
            let valueHostNoRule = valueHostsManager.addValueHost(finishPartialFieldValueHostConfig({}), null) as IFieldValueHost;
            let writer = new PublicifyValueRulesWriter(valueHostsManager, model);

            let rule = writer.publicify_getRule(valueHostNoRule);
            expect(rule).toBeUndefined();
        });
    });

    describe('destination hooks via publicify_', () =>
    {
        test('findDestination returns the containing object and final property for a valid path', () =>
        {
            let model = { prop1: { childProp: 'childValue' } };
            let { writer } = setup(model, 'prop1.childProp', 'undefined', 'unassigned');

            expect(writer.publicify_findDestination('prop1.childProp')).toEqual({
                object: model.prop1,
                propertyName: 'childProp'
            });
        });

        test('findDestination returns undefined object and property for a missing path', () =>
        {
            let model = { prop1: 'value1' };
            let { writer } = setup(model, 'missing.childProp', 'undefined', 'unassigned');

            expect(writer.publicify_findDestination('missing.childProp')).toEqual({
                object: undefined,
                propertyName: undefined
            });
        });

        test('canCreateMissingProperty allows plain objects and rejects class instances by default', () =>
        {
            class Model
            {
                existingProp: string = 'existingValue';
            }
            let model = { existingProp: 'existingValue' };
            let classModel = new Model();
            let { writer } = setup(model, 'existingProp', 'undefined', 'unassigned');

            expect(writer.publicify_canCreateMissingProperty(model, 'newProp')).toBe(true);
            expect(writer.publicify_canCreateMissingProperty(classModel, 'newProp')).toBe(false);
        });

        test('findDestination override creates a missing parent before writing its child property', () =>
        {
            let model: TestModelWithOptionalAddress = {};
            let services = new MockJivsServices(false, false);
            let valueHostsManager = new MockValueHostsManager(services);
            let valueHost = valueHostsManager.addValueHost(
                finishPartialFieldValueHostConfig({ propertyName: 'address.city' }, 1), null) as IFieldValueHost;
            let writer = new PublicifyDestinationCreatingWriter(valueHostsManager, model);
            valueHost.setValue('Boston');

            expect(writer.writeField(valueHost)).toBe(true);
            expect(model.address).toEqual({ city: 'Boston' });
        });

        test('canCreateMissingProperty override permits writing a missing property on a class instance', () =>
        {
            class Model
            {
                existingProp: string = 'existingValue';
            }
            let model = new Model();
            let services = new MockJivsServices(false, false);
            let valueHostsManager = new MockValueHostsManager(services);
            let valueHost = valueHostsManager.addValueHost(
                finishPartialFieldValueHostConfig({ propertyName: 'newProp' }, 1), null) as IFieldValueHost;
            let writer = new PublicifyDynamicPropertyWriter(valueHostsManager, model);
            valueHost.setValue('newValue');

            expect(writer.writeField(valueHost)).toBe(true);
            expect((model as Model & { newProp?: string }).newProp).toBe('newValue');
        });
    });

    describe('setValueIntoExternalData via publicify_', () =>
    {
        test('sets the value into the model as a top-level property', () => 
        {
            let model = { prop1: 'value1', prop2: 42 };
            let { valueHostsManager, logger, valueHost, writer } = setup(model, 'prop1', 'undefined', 'unassigned');
            let value = 'newValue';
            let options = { disableFormatter: false, skipValueChangedCallback: false, validate: false, reset: true };
            expect(writer.publicify_setValueIntoExternalData('prop1', value, valueHost)).toBe(true);
            expect(model.prop1).toBe(value);
        });
        // as a child property
        test('sets the value into the model as a child property', () =>
        {
            let model = { prop1: { childProp: 'childValue' }, prop2: 42 };
            let { valueHostsManager, logger, valueHost, writer } = setup(model, 'prop1.childProp', 'undefined', 'unassigned');
            let value = 'newChildValue';
            expect(writer.publicify_setValueIntoExternalData('prop1.childProp', value, valueHost)).toBe(true);
            expect(model.prop1.childProp).toBe(value);
        });
        // an an array at the top level
        test('sets the value into the model as an array element where each array element has an object with a property of "ChildName"', () =>
        {
            let model = { prop1: [{ ChildName: 'childValue1' }, { ChildName: 'childValue2' }], prop2: 42 };
            let { valueHostsManager, logger, valueHost, writer } = setup(model, 'prop1[1].ChildName', 'undefined', 'unassigned');
            let value = 'newChildValue2';
            expect(writer.publicify_setValueIntoExternalData('prop1[1].ChildName', value, valueHost)).toBe(true);
            expect(model.prop1[1].ChildName).toBe(value);
        });

        // plain object will add a property that does not exist
        test('sets the value into the model as a new property on a plain object', () =>
        {
            let model = { prop1: { existingProp: 'existingValue' }, prop2: 42 };
            let { valueHostsManager, logger, valueHost, writer } = setup(model, 'prop1.newProp', 'undefined', 'unassigned');
            let value = 'newValue';
            expect(writer.publicify_setValueIntoExternalData('prop1.newProp', value, valueHost)).toBe(true);
            expect((model.prop1 as any)['newProp']).toBe(value);
            logger.findMessage(`Specified field 'newProp' does not exist in the external data. It will be created.`, LoggingLevel.Info);
        });

        // class instance will not add a property that does not exist and logs an error
        test('sets the value into the model as a new property on a class instance. Expect error logged and property not added.', () =>
        {
            class MyClass
            {
                existingProp: string = 'existingValue';
            }
            let model = new MyClass();
            let { valueHostsManager, logger, valueHost, writer } = setup(model, 'newProp', 'undefined', 'unassigned');
            let value = 'newValue';
            expect(writer.publicify_setValueIntoExternalData('newProp', value, valueHost)).toBe(false);
            expect((model as any)['newProp']).toBeUndefined();
            logger.toConsole();
            expect(logger.findMessage(`Specified field 'newProp' does not exist in the external data. It will not be set.`, LoggingLevel.Error)).toBeTruthy();
        });
    });

    describe('write with limited tests around the functions already tested above', () =>
    {
        test('writerRule adjusts the value. Expect the adjusted value to be set into the model', () =>
        {
            let model = { prop1: 0, prop2: 42 };
            let { logger, valueHost, writer } = setup(model, 'prop1', 'zero', 'null');
            valueHost.setValue(0);
            writer.write();
            expect(model.prop1).toBeNull();
            expect(logger.findMessage(`Preparing to move value from ValueHost '${ valueHost.getName() }' to field 'prop1'.`, LoggingLevel.Debug)).toBeTruthy();
            expect(logger.findMessage(`Field 'prop1' value was assigned from ValueHost '${ valueHost.getName() }'.`, LoggingLevel.Info)).toBeTruthy();
            expect(logger.findMessage(`ValueAdapterService Then rule 'null' has adjusted the source value.`, LoggingLevel.Debug)).toBeTruthy();

        });

        // same but specifically calling writeField with the ValueHost for prop1
        test('writerRule adjusts the value. Expect the adjusted value to be set into the model using writeField', () =>
        {
            let model = { prop1: 0, prop2: 42 };
            let { logger, valueHost, writer } = setup(model, 'prop1', 'zero', 'null');
            valueHost.setValue(0);
            writer.writeField(valueHost);
            expect(model.prop1).toBeNull();
            expect(logger.findMessage(`Preparing to move value from ValueHost '${ valueHost.getName() }' to field 'prop1'.`, LoggingLevel.Debug)).toBeTruthy();
            expect(logger.findMessage(`Field 'prop1' value was assigned from ValueHost '${ valueHost.getName() }'.`, LoggingLevel.Info)).toBeTruthy();
            expect(logger.findMessage(`ValueAdapterService Then rule 'null' has adjusted the source value.`, LoggingLevel.Debug)).toBeTruthy();
        });
        // same but passes the model property name explicitly to writeField
        test('writerRule adjusts the value. Expect the adjusted value to be set into the model using writeField with explicit model property name', () =>
        {
            let model = { prop1: 0, prop2: 42 };
            let { logger, valueHost, writer } = setup(model, 'prop1', 'zero', 'null');
            valueHost.setValue(0);
            writer.writeField(valueHost, 'prop1');
            expect(model.prop1).toBeNull();
            expect(logger.findMessage(`Preparing to move value from ValueHost '${ valueHost.getName() }' to field 'prop1'.`, LoggingLevel.Debug)).toBeTruthy();
            expect(logger.findMessage(`Field 'prop1' value was assigned from ValueHost '${ valueHost.getName() }'.`, LoggingLevel.Info)).toBeTruthy();
            expect(logger.findMessage(`ValueAdapterService Then rule 'null' has adjusted the source value.`, LoggingLevel.Debug)).toBeTruthy();
        });

        test('writerRule does not adjust the value. Expect the original value to be set into the model', () =>
        {
            let model = { prop1: 5, prop2: 42 };
            let { logger, valueHost, writer } = setup(model, 'prop1', 'zero', 'null');
            valueHost.setValue(5);
            writer.write();
            expect(model.prop1).toBe(5);
            expect(logger.findMessage(`Preparing to move value from ValueHost '${ valueHost.getName() }' to field 'prop1'.`, LoggingLevel.Debug)).toBeTruthy();
            expect(logger.findMessage(`Field 'prop1' value was assigned from ValueHost '${ valueHost.getName() }'.`, LoggingLevel.Info)).toBeTruthy();
            expect(logger.findMessage(`ValueAdapterService When rule 'zero' has indicated the original value will be retained.`, LoggingLevel.Debug)).toBeTruthy();
        });

        test('writerRule that has a rule that adjusts the value to unassigned. Expect the model property  to be set to undefined.', () =>
        {
            let model = { prop1: 0, prop2: 42 };
            let { logger, valueHost, writer } = setup(model, 'prop1', 'zero', 'unassigned');
            valueHost.setValue(0);
            writer.write();
            expect(model.prop1).toBeUndefined();
            expect(logger.findMessage(`Preparing to move value from ValueHost '${ valueHost.getName() }' to field 'prop1'.`, LoggingLevel.Debug)).toBeTruthy();
            expect(logger.findMessage(`Field 'prop1' value was assigned from ValueHost '${ valueHost.getName() }'.`, LoggingLevel.Info)).toBeTruthy();
            expect(logger.findMessage(`ValueAdapterService Then rule 'unassigned' has adjusted the source value.`, LoggingLevel.Debug)).toBeTruthy();
        });
        test('writerRule that has a rule that adjusts the value to keep. Expect the model property to be set to null.', () =>
        {
            let model = { prop1: 1, prop2: 42 };
            let { logger, valueHost, writer } = setup(model, 'prop1', 'nullorundefined', 'keep');
            valueHost.setValue(null);
            writer.write();
            expect(model.prop1).toBeNull();
            logger.toConsole();
            expect(logger.findMessage(`Preparing to move value from ValueHost '${ valueHost.getName() }' to field 'prop1'.`, LoggingLevel.Debug)).toBeTruthy();
            expect(logger.findMessage(`Field 'prop1' value was assigned from ValueHost '${ valueHost.getName() }'.`, LoggingLevel.Info)).toBeTruthy();
        });
        // property not included on plain object model but comes from ValueHost gets added to the model
        test('ValueHost.propertyName specifies a property not found on a plain object model. Expect the external data to be set anyway.', () =>
        {
            let model = { prop2: 42 };
            let { valueHostsManager, logger, valueHost, writer } = setup(model, 'prop1', 'zero', 'null');
            valueHost.setValue(0);
            writer.write();
            expect((model as any).prop1).toBeNull();
            expect(logger.findMessage(`Preparing to move value from ValueHost '${ valueHost.getName() }' to field 'prop1'.`, LoggingLevel.Debug)).toBeTruthy();
            expect(logger.findMessage(`Field 'prop1' value was assigned from ValueHost '${ valueHost.getName() }'.`, LoggingLevel.Info)).toBeTruthy();
            expect(logger.findMessage(`ValueAdapterService Then rule 'null' has adjusted the source value.`, LoggingLevel.Debug)).toBeTruthy();
        });

        test('ValueHost.propertyName specifies a property not found on a class model. Expect writeField to return false and omit the success log.', () =>
        {
            class MyClass
            {
                existingProp: string = 'existingValue';
            }
            let model = new MyClass();
            let { logger, valueHost, writer } = setup(model, 'newProp', 'zero', 'null');
            valueHost.setValue(0);

            expect(writer.writeField(valueHost)).toBe(false);
            expect((model as any).newProp).toBeUndefined();
            expect(logger.findMessage(`Specified field 'newProp' does not exist in the external data. It will not be set.`, LoggingLevel.Error)).toBeTruthy();
            expect(logger.findMessage(`Field 'newProp' value was assigned from ValueHost '${ valueHost.getName() }'.`, LoggingLevel.Info)).toBeFalsy();
        });

        // ValueHosts for all properties on the model and no adjustments (best happy path test)
        // Will require creating all the valueHosts for the model properties and adding them to the valueHostsManager.
        test('write with valueHosts for all properties on the model and no adjustments. Expect the model properties to be set to the model values.', () =>
        {
            // using matching name and propertyname, Field1, Field2, etc.
            let services = new MockJivsServices(false, false);
            services.valueAdapterService = new ValueAdapterService(); // supplies the standard rules for when and then
            services.valueAdapterService.services = services;
            let logger = services.loggingService as TestingLoggingService;
            logger.minLevel = LoggingLevel.Debug;
            let valueHostsManager = new MockValueHostsManager(services);
            let valueHost1 = createFieldValueHostWithRule(valueHostsManager, 'undefined', 'unassigned', 1);
            let valueHost2 = createFieldValueHostWithRule(valueHostsManager, 'undefined', 'unassigned', 2);
            let valueHost3 = createFieldValueHostWithRule(valueHostsManager, 'undefined', 'unassigned', 3);
            let propName1 = valueHost1.getPropertyName();
            let propName2 = valueHost2.getPropertyName();
            let propName3 = valueHost3.getPropertyName();
            valueHost1.setValue('value1-changed');
            valueHost2.setValue(2);
            valueHost3.setValue(false);
            let model = {};
            (model as any)[propName1] = 'value1';
            (model as any)[propName2] = 42;
            (model as any)[propName3] = true;
            let writer = new PublicifyValueRulesWriter(valueHostsManager, model);
            writer.write();
            expect((model as any)[propName1]).toBe('value1-changed');
            expect((model as any)[propName2]).toBe(2);
            expect((model as any)[propName3]).toBe(false);
        });
        // tests with multiple valuehosts where one source value is replaced by null
        test('write with multiple valueHosts where first has rule that applies and adjusts', () =>
        {
            let valueHostsManager = new MockValueHostsManager(new MockJivsServices(false, false));
            let valueHost1 = createFieldValueHostWithRule(valueHostsManager, 'zero', 'null', 1);
            let valueHost2 = createFieldValueHostWithRule(valueHostsManager, 'zero', 'null', 2);
            let valueHost3 = createFieldValueHostWithRule(valueHostsManager, 'zero', 'null', 3);
            let propName1 = valueHost1.getPropertyName();
            let propName2 = valueHost2.getPropertyName();
            let propName3 = valueHost3.getPropertyName();
            valueHost1.setValue(0); // this will be adjusted to null
            valueHost2.setValue(4);
            valueHost3.setValue('hello-changed');
            let model = {};
            (model as any)[propName1] = 0; // this will be adjusted to null
            (model as any)[propName2] = 42;
            (model as any)[propName3] = 'hello';
            let writer = new PublicifyValueRulesWriter(valueHostsManager, model);
            writer.write();
            expect((model as any)[propName1]).toBeNull();
            expect((model as any)[propName2]).toBe(4);
            expect((model as any)[propName3]).toBe('hello-changed');
        });
        // same but last of the 3 valuehosts has a rule that applies and adjusts
        test('write with multiple valueHosts where last has rule that applies and adjusts', () =>
        {
            let valueHostsManager = new MockValueHostsManager(new MockJivsServices(false, false));
            let valueHost1 = createFieldValueHostWithRule(valueHostsManager, 'zero', 'null', 1);
            let valueHost2 = createFieldValueHostWithRule(valueHostsManager, 'zero', 'null', 2);
            let valueHost3 = createFieldValueHostWithRule(valueHostsManager, 'zero', 'null', 3);
            let propName1 = valueHost1.getPropertyName();
            let propName2 = valueHost2.getPropertyName();
            let propName3 = valueHost3.getPropertyName();
            valueHost1.setValue('value1-changed');
            valueHost2.setValue(4);
            valueHost3.setValue(0);  // this will be adjusted to null
            let model = {};
            (model as any)[propName1] = 'value1';
            (model as any)[propName2] = 42;
            (model as any)[propName3] = 0;  // this will be adjusted to null
            let writer = new PublicifyValueRulesWriter(valueHostsManager, model);
            writer.write();
            expect((model as any)[propName1]).toBe('value1-changed');
            expect((model as any)[propName2]).toBe(4);
            expect((model as any)[propName3]).toBeNull();
        });
        test('write with multiple valueHosts where one has a model property that does not exist. Since the model is a plain object, it will be assigned the missing property with the correct value', () =>
        {
            let valueHostsManager = new MockValueHostsManager(new MockJivsServices(false, false));
            let valueHost1 = createFieldValueHostWithRule(valueHostsManager, 'zero', 'null', 1);
            let valueHost2 = createFieldValueHostWithRule(valueHostsManager, 'zero', 'null', 2);
            let valueHost3 = createFieldValueHostWithRule(valueHostsManager, 'zero', 'null', 3);
            let logger = valueHostsManager.services.loggingService as TestingLoggingService;
            logger.minLevel = LoggingLevel.Debug;
            let propName1 = valueHost1.getPropertyName();
            let propName2 = valueHost2.getPropertyName();
            let propName3 = valueHost3.getPropertyName();
            valueHost1.setValue('value1-changed');
            valueHost2.setValue(4);
            valueHost3.setValue('hello-changed');
            let model = {};
            (model as any)[propName1] = 'value1';
            (model as any)[propName2] = 42;
            // valueHost3 does not have a corresponding property in the model
            let writer = new PublicifyValueRulesWriter(valueHostsManager, model);
            writer.write();
            expect((model as any)[propName1]).toBe('value1-changed');
            expect((model as any)[propName2]).toBe(4);
            expect((model as any)[propName3]).toBe('hello-changed');
            // see logs indicating the final result of all 3
            expect(logger.findMessage(`Field '${ propName1 }' value was assigned from ValueHost`, LoggingLevel.Info)).toBeTruthy();
            expect(logger.findMessage(`Field '${ propName2 }' value was assigned from ValueHost`, LoggingLevel.Info)).toBeTruthy();
            expect(logger.findMessage(`Specified field '${ propName3 }' does not exist in the external data. It will be created.`, LoggingLevel.Info)).toBeTruthy();
        });
        // special case: Mixed ValueHost types. Only FieldValueHosts are supposed to be used with ModelWriter, but  we'll test that the ModelWriter ignores non-FieldValueHosts and does not throw an error.
        test('write with mixed ValueHost types including StaticValueHost. Expect the ModelWriter to ignore non-FieldValueHosts and not throw an error.', () =>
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
            // our model will have properties for all 3 valueHosts, but the ModelWriter should ignore the static valueHost and not throw an error.
            let propName1 = valueHost1.getPropertyName();
            let propName2 = valueHost2.getPropertyName();
            let propName3 = valueHost3.getName(); // valueHost3 does not have getPropertyName
            valueHost1.setValue(10);
            valueHost2.setValue(20);
            let model = {};
            (model as any)[propName1] = 0;
            (model as any)[propName2] = 42;
            (model as any)[propName3] = 100;
            let writer = new PublicifyValueRulesWriter(valueHostsManager, model);
            writer.write();
            expect((model as any)[propName1]).toBe(10);
            expect((model as any)[propName2]).toBe(20);
            expect((model as any)[propName3]).toBe(100);    // not changed to 10 like the static valueHost would have done if it was processed by ModelWriter
            
            // static valueHost should not be changed by ModelWriter
            // make sure there is no log message indicating that the static valueHost was processed
            let logger = valueHostsManager.services.loggingService as TestingLoggingService;
            expect(logger.findMessage(`Preparing to move value from ValueHost '${ valueHost3.getName() }' to field '${ propName3 }'.`, LoggingLevel.Debug)).toBeFalsy();
        });
        // same using CalcValueHost
        test('write with mixed ValueHost types including CalcValueHost. Expect the ModelWriter to ignore non-FieldValueHosts and not throw an error.', () =>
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
            let propName1 = valueHost1.getPropertyName();
            let propName2 = valueHost2.getPropertyName();
            let propName3 = valueHost3.getName(); // valueHost3 does not have getPropertyName
            valueHost1.setValue(10);
            valueHost2.setValue(20);

            // our model will have properties for all 3 valueHosts, but the ModelWriter should ignore the calc valueHost and not throw an error.
            let model = {};
            (model as any)[propName1] = 0;
            (model as any)[propName2] = 42;
            (model as any)[propName3] = 100;
            let writer = new PublicifyValueRulesWriter(valueHostsManager, model);
            writer.write();
            expect((model as any)[propName1]).toBe(10);
            expect((model as any)[propName2]).toBe(20);
            expect((model as any)[propName3]).toBe(100);    // not changed to 20 like the calc valueHost would have done if it was processed by ModelWriter
            let logger = valueHostsManager.services.loggingService as TestingLoggingService;
            expect(logger.findMessage(`Preparing to move value from ValueHost '${ valueHost3.getName() }' to field '${ propName3 }'.`, LoggingLevel.Debug)).toBeFalsy();

        });
    });
    describe('filter', () =>
    {
        // Each ValueHost holds 10 and 20. The model starts with 1 and 2, so a changed model value proves the field was written.
        function setupTwoFields(options?: WriterOptions):
            { valueHostsManager: IValueHostsManager, writer: PublicifyValueRulesWriter, model: { prop1: number, prop2: number; }; }
        {
            let services = new MockJivsServices(false, false);
            services.valueAdapterService = new ValueAdapterService();
            let config: ValueHostsManagerConfig = {
                services: services,
                valueHostConfigs: [
                    <FieldValueHostConfig> { valueHostType: 'Field', name: 'prop1', dataType: LookupKey.Number },
                    <FieldValueHostConfig> { valueHostType: 'Field', name: 'prop2', dataType: LookupKey.Number }
                ],
            };
            let valueHostsManager = new ValueHostsManager(config);
            (valueHostsManager.getFieldValueHost('prop1') as IFieldValueHost).setValue(10);
            (valueHostsManager.getFieldValueHost('prop2') as IFieldValueHost).setValue(20);
            let model = { prop1: 1, prop2: 2 };
            let writer = new PublicifyValueRulesWriter(valueHostsManager, model, options);
            return { valueHostsManager, writer, model };
        }

        test('Without a filter, write() writes every field', () =>
        {
            let { writer, model } = setupTwoFields();
            writer.write();
            expect(model).toEqual({ prop1: 10, prop2: 20 });
        });

        test('A filter returning false skips that field, and the filter receives each field ValueHost', () =>
        {
            let received: string[] = [];
            let { writer, model, valueHostsManager } = setupTwoFields({
                filter: (valueHost) =>
                {
                    received.push(valueHost.getName());
                    return valueHost.getName() === 'prop2';
                }
            });
            writer.write();
            expect(received).toEqual(['prop1', 'prop2']);
            expect(model).toEqual({ prop1: 1, prop2: 20 });
            expect((valueHostsManager.services.loggingService as TestingLoggingService).entryCount).toBe(0);
        });

        test('A filter returning false for every field leaves the model unchanged', () =>
        {
            let { writer, model } = setupTwoFields({ filter: () => false });
            writer.write();
            expect(model).toEqual({ prop1: 1, prop2: 2 });
        });

        test('writeField ignores the filter because the caller named the field', () =>
        {
            let { writer, model, valueHostsManager } = setupTwoFields({ filter: () => false });
            let result = writer.writeField(valueHostsManager.getFieldValueHost('prop1') as IFieldValueHost, 'prop1');
            expect(result).toBe(true);
            expect(model).toEqual({ prop1: 10, prop2: 2 });
        });
    });

    describe('WriterBase through a direct subclass', () =>
    {
        class RecordingWriter extends WriterBase<object>
        {
            public written: string[] = [];
            protected override writeOne(source: IFieldValueHost): boolean
            {
                this.written.push(source.getName());
                return false;   // write() ignores the result, so a failed write does not stop later fields
            }
        }

        function setupRecorder(options?: WriterOptions): RecordingWriter
        {
            let services = new MockJivsServices(false, false);
            let config: ValueHostsManagerConfig = {
                services: services,
                valueHostConfigs: [
                    <FieldValueHostConfig> { valueHostType: 'Field', name: 'prop1', dataType: LookupKey.Number },
                    <FieldValueHostConfig> { valueHostType: 'Field', name: 'prop2', dataType: LookupKey.Number },
                    <StaticValueHostConfig> { valueHostType: 'Static', name: 'static1', dataType: LookupKey.Number }
                ],
            };
            return new RecordingWriter(new ValueHostsManager(config), {}, options);
        }

        test('write() calls writeOne for each FieldValueHost only, and keeps going when it returns false', () =>
        {
            let writer = setupRecorder();
            writer.write();
            expect(writer.written).toEqual(['prop1', 'prop2']);
        });

        test('write() calls writeOne only for the fields the filter includes', () =>
        {
            let writer = setupRecorder({ filter: (valueHost) => valueHost.getName() === 'prop1' });
            writer.write();
            expect(writer.written).toEqual(['prop1']);
        });
    });
});

class PublicifyModelWriter extends ModelWriter<object>
{
    constructor(valueHostsManager: IValueHostsManager, model: object, options?: WriterOptions)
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
}
describe('ModelWriter', () =>
{
    // As of this coding, ModelWriter is a pure subclass of ValueRulesWriterBase
    // which means it does not introduce code of its own.
    // As a result, the testing is limited to ensure the constructor executes.

    test('constructor with valid parameters', () =>
    {
        let model = { prop1: 'value1', prop2: 42 };
        let services = new MockJivsServices(false, false);
        let valueHostsManager = new MockValueHostsManager(services);

        let writer = new PublicifyModelWriter(valueHostsManager, model);
        expect(writer.publicify_valueHostsManager).toBe(valueHostsManager);
        expect(writer.publicify_externalData).toBe(model);
        expect(writer.publicify_services).toBe(services);
        expect(writer.publicify_logger).toBeDefined();            
    });
});
