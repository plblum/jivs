import { DataTypeCheckCondition, RangeConditionConfig, RegExpCondition, RegExpConditionConfig, RequiredConditionConfig } from "../../src/Conditions/ConcreteConditions";
import { ConditionFactory } from "../../src/Conditions/ConditionFactory";
import { ConditionType } from "../../src/Conditions/ConditionTypes";
import { WhenConditionConfig } from "../../src/Conditions/WhenCondition";
import { LookupKey } from "../../src/DataTypes/LookupKeys";
import
    {
        ConditionCategory, ConditionEvaluateResult,
        ICondition, IConditionFactory
    } from "../../src/Interfaces/Conditions";
import { IDataTypeCheckExtension } from "../../src/Interfaces/DataTypeCheckExtension";
import { IDataTypeFormatter } from '../../src/Interfaces/DataTypeFormatters';
import { IDataTypeParser } from "../../src/Interfaces/DataTypeParsers";
import { DataTypeResolution } from "../../src/Interfaces/DataTypes";
import
    {
        FieldCalculationConfig,
        FieldValueHostConfig, FieldValueHostInstanceState, FieldValueHostSetValueOptions,
        IFieldValueHost, IFieldValueHostCallbacks, toIFieldValueHostCallbacks
    } from "../../src/Interfaces/FieldValueHost";
import { IJivsServices } from "../../src/Interfaces/JivsServices";
import { LoggingCategory, LoggingLevel } from "../../src/Interfaces/LoggingService";
import { ValueAdapterRule } from '../../src/Interfaces/ValueAdapterService';
import { IValidatableValueHost, ValueHostValidationState } from "../../src/Interfaces/ValidatableValueHostBase";
import
    {
        IssueFound,
        IssueType,
        ValidateOptions,
        ValidationRunOutcome,
        ValidationSeverity,
        ValidationStatus,
        ValueHostValidateResult
    } from "../../src/Interfaces/Validation";
import { IValidator, ValidatorConfig, ValidatorType } from "../../src/Interfaces/Validator";
import { InjectedError, InjectedErrorValidatorErrorCode } from '../../src/Interfaces/ValidatorsValueHostBase';
import
    {
        IValueHost, SetValueOptions, ValidTypesForInstanceStateStorage,
        ValueHostConfig, ValueHostInstanceState
    } from "../../src/Interfaces/ValueHost";
import { ValueHostType } from "../../src/Interfaces/ValueHostFactory";
import { IValueHostResolver } from "../../src/Interfaces/ValueHostResolver";
import { IValueHostsManager, StateContainer, ValueHostsManagerConfig } from "../../src/Interfaces/ValueHostsManager";
import { DataTypeCheckExtensionService } from "../../src/Services/DataTypeCheckExtensionService";
import { ConsoleLoggingService } from "../../src/Services/ConsoleLoggingService";
import { DataTypeFormatterService } from '../../src/Services/DataTypeFormatterService';
import { ErrorMessagesService } from "../../src/Services/ErrorMessagesService";
import { TestingLoggingService } from "../../src/Support/TestingLoggingService";
import { AlwaysMatchesConditionType, NeverMatchesConditionType, UserSuppliedResultConditionType } from "../../src/Support/conditionsForTesting";
import { createJivsServicesForTesting, registerDataTypeParsers } from "../../src/Support/createJivsServicesForTesting";
import { CodingError } from "../../src/Utilities/ErrorHandling";
import { ValueHostsManager } from "../../src/Validation/ValueHostsManager";
import { CalcValueHost } from "../../src/ValueHosts/CalcValueHost";
import { FieldValueHost, FieldValueHostGenerator, toIFieldValueHost } from "../../src/ValueHosts/FieldValueHost";
import { StaticValueHost } from '../../src/ValueHosts/StaticValueHost';
import { createFieldValueHostInstanceState, finishPartialFieldValueHostConfig, finishPartialFieldValueHostInstanceState, finishPartialValidatorConfigs, supportTestValueHostInServices, TestFieldValueHost, TestFieldValueHostType } from '../TestSupport/FieldValueHostTestFunctions';
import { MockJivsServices, MockValueHostsManager } from "../TestSupport/mocks";
import { restoreCapturedState } from '../TestSupport/utilities';
import { IntegerDataTypeCheckExtension, RegExpDataTypeCheckExtension } from '../../src/DataTypes/DataTypeCheckExtensions';
import { CleanUpStringParser } from '../../src/DataTypes/DataTypeParsers';
import { ValueHostName } from '../../src/DataTypes/BasicTypes';


interface ITestSetupConfig {
    services: MockJivsServices,
    valueHostsManager: MockValueHostsManager,
    config: FieldValueHostConfig,
    state: FieldValueHostInstanceState,
    valueHost: FieldValueHost,
    logger: TestingLoggingService
};


/**
 * Returns an ValueHost (PublicifiedValueHost subclass) ready for testing.
 * @param partialIVHConfig - Provide just the properties that you want to test.
 * Any not supplied but are required will be assigned using these rules:
 * name: 'Field1',
 * label: 'Label1',
 * valueHostType: 'Field',
 * DataType: LookupKey.String,
 * InitialValue: 'DATA'
 * validatorConfigs: []
 * @param partialState - Use the default state by passing null. Otherwise pass
 * a state. Your state will override default values. To avoid overriding,
 * pass the property with a value of undefined.
 * These are the default values
 * name: 'Field1'
 * Value: undefined
 * TextValue: undefined
 * IssuesFound: null,
 * ValidationStatus: NotAttempted
 * @returns An object with all of the parts that were setup including 
 * ValueHostsManager, Services, ValueHosts, the complete Config,
 * and the state.
 */
function setupFieldValueHost(
    partialIVHConfig?: Partial<FieldValueHostConfig> | null,
    partialState?: Partial<FieldValueHostInstanceState> | null): ITestSetupConfig {
    let services = new MockJivsServices(true, true);
    (services.loggingService as TestingLoggingService).chainedLogger = new ConsoleLoggingService(services.loggingService.minLevel);
    (services.loggingService as TestingLoggingService).overrideMinLevelWhen({ hasData: true });
    let vhm = new MockValueHostsManager(services);
    let updatedConfig = finishPartialFieldValueHostConfig(partialIVHConfig ?? null);
    let updatedState = finishPartialFieldValueHostInstanceState(partialState ?? null);

    let vh = vhm.addFieldValueHostWithConfig(updatedConfig, updatedState);
    //new FieldValueHost(vhm, updatedConfig, updatedState);
    return {
        services: services,
        valueHostsManager: vhm,
        config: updatedConfig,
        state: updatedState,
        valueHost: vh as FieldValueHost,
        logger: services.loggingService as TestingLoggingService
    };
}

/**
 * Creates a configuration where you can call validate() and test various results.
 * @param partialValidatorConfigs - Always provide a list of the validatorConfigs in the desired order.
 * If null, no validators are made available to validate
 * @param partialFieldValueState - Use to supply initial TextValue and Value properties. Any property
 * not supplied will be provided.
 * @returns Configuration that has been setup. Use valueHost to invoke validation functions.
 */
function setupFieldValueHostForValidate(
    partialValidatorConfigs: Array<Partial<ValidatorConfig>> | null,
    partialFieldValueState: Partial<FieldValueHostInstanceState> | null,
    vhGroup?: string | null): ITestSetupConfig {

    let fieldValueConfig: Partial<FieldValueHostConfig> = {
        validatorConfigs: partialValidatorConfigs ?
            finishPartialValidatorConfigs(partialValidatorConfigs) :
            undefined
    };
    if (vhGroup !== undefined)
        fieldValueConfig.group = vhGroup;

    let updatedState = finishPartialFieldValueHostInstanceState(
        { ...{ textValue: '' }, ...partialFieldValueState });

    return setupFieldValueHost(fieldValueConfig, updatedState);
}

// Undefined calculation text should resolve using the manager's culture, or the default culture.
describe('FieldValueHost.textForUndefinedCalculationValue', () =>
{
    test('Returns an empty string when no calculation is configured', () =>
    {
        let absent = setupFieldValueHost();
        let explicitNull = setupFieldValueHost({ calculation: null });

        expect(absent.valueHost.textForUndefinedCalculationValue()).toBe('');
        expect(explicitNull.valueHost.textForUndefinedCalculationValue()).toBe('');
    });

    test('Returns an empty string when a calculation has no display text or localization key', () =>
    {
        let setup = setupFieldValueHost({ calculation: { sourceValueHostName: 'Calc' } });

        expect(setup.valueHost.textForUndefinedCalculationValue()).toBe('');
    });

    test('Returns the configured fallback text when no localization key is supplied', () =>
    {
        let setup = setupFieldValueHost({
            calculation: { sourceValueHostName: 'Calc', textForUndefined: 'Waiting for values' }
        });

        expect(setup.valueHost.textForUndefinedCalculationValue()).toBe('Waiting for values');
    });

    test('Uses the configured fallback when the localization key is not found', () =>
    {
        let setup = setupFieldValueHost({
            calculation: {
                sourceValueHostName: 'Calc',
                textForUndefined: 'Waiting for values',
                textForUndefinedl10n: 'calculation.missing'
            }
        });

        expect(setup.valueHost.textForUndefinedCalculationValue()).toBe('Waiting for values');
    });

    test('Returns an empty string when an unmatched key has no fallback text', () =>
    {
        let setup = setupFieldValueHost({
            calculation: { sourceValueHostName: 'Calc', textForUndefinedl10n: 'calculation.missing' }
        });

        expect(setup.valueHost.textForUndefinedCalculationValue()).toBe('');
    });

    test('Uses the manager active culture rather than the service default and resolves again after a culture change', () =>
    {
        let setup = setupFieldValueHost({
            calculation: {
                sourceValueHostName: 'Calc',
                textForUndefined: 'Fallback',
                textForUndefinedl10n: 'calculation.pending'
            }
        });
        let messages = setup.services.errorMessagesService as ErrorMessagesService;
        messages.register('calculation.pending', { en: 'Waiting', fr: 'En attente' });
        setup.valueHostsManager.behaviors.activeCultureId = 'fr';

        expect(setup.valueHost.textForUndefinedCalculationValue()).toBe('En attente');
        setup.valueHostsManager.behaviors.activeCultureId = 'en';
        expect(setup.valueHost.textForUndefinedCalculationValue()).toBe('Waiting');
    });

    test('A localized empty string is returned rather than the nonempty fallback', () =>
    {
        let setup = setupFieldValueHost({
            calculation: {
                sourceValueHostName: 'Calc',
                textForUndefined: 'Fallback',
                textForUndefinedl10n: 'calculation.pending'
            }
        });
        let messages = setup.services.errorMessagesService as ErrorMessagesService;
        messages.register('calculation.pending', { en: '' });

        expect(setup.valueHost.textForUndefinedCalculationValue()).toBe('');
    });

    test('Returns the display setting without changing the existing value, text or validation state', () =>
    {
        let setup = setupFieldValueHost({
            calculation: { sourceValueHostName: 'Calc', textForUndefined: 'Waiting for values' }
        }, { value: 42, textValue: '42', status: ValidationStatus.Valid });
        let callbacks = 0;
        setup.valueHostsManager.onValueChanged = () => { callbacks++; };
        setup.valueHostsManager.onTextValueChanged = () => { callbacks++; };

        expect(setup.valueHost.textForUndefinedCalculationValue()).toBe('Waiting for values');
        expect(setup.valueHost.getValue()).toBe(42);
        expect(setup.valueHost.getTextValue()).toBe('42');
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.Valid);
        expect(callbacks).toBe(0);
    });

    test('Uses the default culture when manager behaviors omit activeCultureId', () =>
    {
        let services = new MockJivsServices(true, true, 'en');
        let messages = services.errorMessagesService as ErrorMessagesService;
        messages.register('calculation.pending', { en: 'Waiting for values' });
        let manager = new ValueHostsManager({
            services: services,
            behaviors: {},
            valueHostConfigs: [{
                name: 'Result', valueHostType: ValueHostType.Field,
                calculation: { sourceValueHostName: 'Calc', textForUndefinedl10n: 'calculation.pending' },
                validatorConfigs: []
            } as FieldValueHostConfig]
        });

        expect(manager.getFieldValueHost('Result')!.textForUndefinedCalculationValue()).toBe('Waiting for values');
    });
});

describe('constructor and resulting property values', () =>
{

    test('constructor with valid parameters created and sets up Services, Config, and InstanceState', () =>
    {
        let services = new MockJivsServices(true, true);
        let vhm = new MockValueHostsManager(services);
        let testItem: FieldValueHost | null = null;
        expect(() => testItem = new FieldValueHost(vhm, {
            name: 'Field1',
            valueHostType: ValueHostType.Field,
            validatorConfigs: []
        },
            {
                name: 'Field1',
                status: ValidationStatus.NotAttempted,
                issuesFound: null,
                value: undefined
            })).not.toThrow();

        expect(testItem!.valueHostsManager).toBe(vhm);

        expect(testItem!.getType()).toBe(ValueHostType.Field);
        expect(testItem!.getName()).toBe('Field1');
        expect(testItem!.getPropertyName()).toBe('Field1');
        expect(testItem!.getElementIdentifier()).toBe('Field1');
        expect(testItem!.getLabel()).toBe('');
        expect(testItem!.hasElementIdentifier()).toBe(false);
        expect(testItem!.getDataType()).toBeNull();
        expect(testItem!.getValue()).toBeUndefined();
        expect(testItem!.isChanged).toBe(false);
        expect(testItem!.isValid).toBe(true);
        expect(testItem!.asyncProcessing).toBe(false);
        expect(testItem!.corrected).toBe(false);
        expect(testItem!.required).toBe(false);
        expect(testItem!.getInjectedError()).toBeNull();
        expect(testItem!.getParserLookupKey()).toBeUndefined();
        expect(testItem!.readOnly).toBe(false);
        expect(testItem!.isCalculated).toBe(false);
    });

    test('constructor with Config.propertyName sets up getPropertyName correctly', () =>
    {
        let services = new MockJivsServices(true, true);
        let vhm = new MockValueHostsManager(services);
        let testItem: FieldValueHost | null = null;
        expect(() => testItem = new FieldValueHost(vhm, {
            name: 'Field1',
            propertyName: 'Prop1',
            valueHostType: ValueHostType.Field,
            validatorConfigs: []
        },
            {
                name: 'Field1',
                status: ValidationStatus.NotAttempted,
                issuesFound: null,
                value: undefined
            })).not.toThrow();

        expect(testItem!.valueHostsManager).toBe(vhm);

        expect(testItem!.getName()).toBe('Field1');
        expect(testItem!.getPropertyName()).toBe('Prop1');

    });
    test('readOnly is true when driven by a calculation when sourceValueHostName is set', () =>
    {
        let services = new MockJivsServices(true, true);
        let vhm = new MockValueHostsManager(services);
        let testItem: FieldValueHost | null = null;
        expect(() => testItem = new FieldValueHost(vhm, {
            name: 'Field1',
            valueHostType: ValueHostType.Field,
            calculation: { sourceValueHostName: 'Source1' },
            validatorConfigs: []
        },
            {
                name: 'Field1',
                status: ValidationStatus.NotAttempted,
                issuesFound: null,
                value: undefined
            })).not.toThrow();

        expect(testItem!.readOnly).toBe(true);
        expect(testItem!.isCalculated).toBe(true);
    });
    test('readOnly is false when the calculation object exists but sourceValueHostName is not set', () =>
    {
        let services = new MockJivsServices(true, true);
        let vhm = new MockValueHostsManager(services);
        let testItem: FieldValueHost | null = null;
        expect(() => testItem = new FieldValueHost(vhm, {
            name: 'Field1',
            valueHostType: ValueHostType.Field,
            calculation: {} as FieldCalculationConfig,
            validatorConfigs: []
        },
            {
                name: 'Field1',
                status: ValidationStatus.NotAttempted,
                issuesFound: null,
                value: undefined
            })).not.toThrow();

        expect(testItem!.readOnly).toBe(false);
        expect(testItem!.isCalculated).toBe(false);
    });
});
describe('setValue', () =>
{
    test('Value was changed. OnValueChanged called. (confirm ancestor was not broken)', () => {
        let setup = setupFieldValueHost();
        let testItem = setup.valueHost;

        let callbackInvoked = 0;
        setup.valueHostsManager.onValueChanged = (valueHost, oldValue) => {
            callbackInvoked++;
        };
        testItem.setValue(100);
        expect(callbackInvoked).toBe(1);
    });

});
// A disabled field hides its text while keeping it available for re-enabling.
describe('getTextValue', () => {
    test('Set instanceState.TextValue to undefined; getTextValue is undefined', () => {
        let setup = setupFieldValueHost(null, {
            textValue: undefined
        });
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.NotAttempted);
        let value: any = null;
        expect(() => value = setup.valueHost.getTextValue()).not.toThrow();
        expect(value).toBeUndefined();
    });
    test('Set instanceState.TextValue to "abc"; getTextValue is "abc"', () => {
        let setup = setupFieldValueHost(null, {
            textValue: 'abc'
        });
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.NotAttempted);
        let value: any = null;
        expect(() => value = setup.valueHost.getTextValue()).not.toThrow();
        expect(value).toBe('abc');
    });
    test('an enabler hides both text and native values until its dependency enables the field', () => {
        let setup = setupFieldValueHost({
            enablerConfig: {
                conditionType: ConditionType.EqualTo,
                valueHostName: 'Control',
                secondValue: 'yes'
            }
        }, { value: 'abc', textValue: 'abc' });
        let control = setup.valueHostsManager.addMockValueHost('Control', LookupKey.String, 'Control', 'yes');
        setup.logger.minLevel = LoggingLevel.Info;

        expect(setup.valueHost.getTextValue()).toBe('abc');
        expect(setup.valueHost.getValue()).toBe('abc');
        control.setValue('no');
        setup.logger.clearAll();
        expect(setup.valueHost.getTextValue()).toBeUndefined();
        expect(setup.logger.findMessage('ValueHost "Field1" disabled. Value is undefined.', LoggingLevel.Info, null, {
            feature: 'ValueHost', identity: 'Field1', type: FieldValueHost
        })).toBeTruthy();
        setup.logger.clearAll();
        expect(setup.valueHost.getValue()).toBeUndefined();
        expect(setup.logger.findMessage('ValueHost "Field1" disabled. Value is undefined.', LoggingLevel.Info, null, {
            feature: 'ValueHost', identity: 'Field1', type: FieldValueHost
        })).toBeTruthy();
        control.setValue('yes');
        expect(setup.valueHost.getTextValue()).toBe('abc');
        expect(setup.valueHost.getValue()).toBe('abc');
    });
    test('a comparison enabler that reads its own field as the second value reports recursion', () => {
        let setup = setupFieldValueHost({
            enablerConfig: {
                conditionType: ConditionType.EqualTo,
                valueHostName: 'Control',
                secondValueHostName: 'Field1'
            }
        }, { value: 'yes', textValue: 'yes' });
        setup.valueHostsManager.addMockValueHost('Control', LookupKey.String, 'Control', 'yes');
        let message = "The Enabler condition for ValueHost 'Field1' cannot depend on that same ValueHost, either directly or through another ValueHost.";
        setup.logger.clearAll();

        expect(() => setup.valueHost.getValue()).toThrow(new CodingError(message));
        expect(setup.logger.findMessage(message, LoggingLevel.Error, LoggingCategory.Exception, {
            feature: 'ValueHost', identity: 'Field1'
        })).toBeTruthy();
    });

    // options.skipIfUnchanged=true cases. Includes tests with enabled=false and options.ensureEnabled=true
    test('options.skipIfUnchanged=true and value unchanged; value is a string, getTextValue returns current value', () => {
        let setup = setupFieldValueHost(null, {
            textValue: 'unchanged'
        });
        setup.logger.minLevel = LoggingLevel.Debug;
        let options: FieldValueHostSetValueOptions = { skipIfUnchanged: true };
        setup.valueHost.setTextValue('unchanged', options);
        expect(setup.valueHost.getTextValue()).toBe('unchanged');
        expect(setup.valueHost.isChanged).toBe(false);
        expect(setup.logger.findMessage('skipped because value is unchanged')).toBeTruthy();
    });
    test('options.skipIfUnchanged=true and value unchanged; value is undefined, getTextValue returns current value', () => {
        let setup = setupFieldValueHost(null, {
            textValue: undefined
        });
        setup.logger.minLevel = LoggingLevel.Debug;
        let options: FieldValueHostSetValueOptions = { skipIfUnchanged: true };
        setup.valueHost.setTextValue(undefined, options);
        expect(setup.valueHost.isChanged).toBe(false);
        expect(setup.valueHost.getTextValue()).toBeUndefined();
        expect(setup.logger.findMessage('skipped because value is unchanged')).toBeTruthy();
    });
    test('options.skipIfUnchanged=true and value changed; value is getTextValue returns new value', () => {
        let setup = setupFieldValueHost(null, {
            textValue: 'oldValue'
        });
        setup.logger.minLevel = LoggingLevel.Debug;
        let options: FieldValueHostSetValueOptions = { skipIfUnchanged: true };
        setup.valueHost.setTextValue('newValue', options);
        expect(setup.valueHost.isChanged).toBe(true);
        expect(setup.valueHost.getTextValue()).toBe('newValue');
        expect(setup.logger.findMessage('skipped because value is unchanged')).toBeFalsy();
    });
    test('options.skipIfUnchanged=true and value changed from undefined to a string, getTextValue returns new value', () => {
        let setup = setupFieldValueHost(null, {
            textValue: undefined
        });
        setup.logger.minLevel = LoggingLevel.Debug;
        let options: FieldValueHostSetValueOptions = { skipIfUnchanged: true };
        setup.valueHost.setTextValue('newValue', options);
        expect(setup.valueHost.isChanged).toBe(true);
        expect(setup.valueHost.getTextValue()).toBe('newValue');
        expect(setup.logger.findMessage('skipped because value is unchanged')).toBeFalsy();
    });
    test('options.skipIfUnchanged=true and value changed from a string to undefined, getTextValue returns new value', () => {
        let setup = setupFieldValueHost(null, {
            textValue: 'oldValue'
        });
        setup.logger.minLevel = LoggingLevel.Debug;
        let options: FieldValueHostSetValueOptions = { skipIfUnchanged: true };
        setup.valueHost.setTextValue(undefined, options);
        expect(setup.valueHost.isChanged).toBe(true);
        expect(setup.valueHost.getTextValue()).toBeUndefined();
        expect(setup.logger.findMessage('skipped because value is unchanged')).toBeFalsy();
    });
    // using enabled=false with skipIfUnchanged=true and ensureEnabled=true should still set the value and make it enabled and options.reset=true
    test('enabled=false with skipIfUnchanged=true and ensureEnabled=true should still set the value and make it enabled', () => {
        let setup = setupFieldValueHost(null, {
            textValue: 'oldValue'
        });
        setup.valueHost.setEnabled(false);
        setup.logger.minLevel = LoggingLevel.Debug;
        let options: FieldValueHostSetValueOptions = { skipIfUnchanged: true, ensureEnabled: true };
        setup.valueHost.setTextValue('newValue', options);
        expect(setup.valueHost.isChanged).toBe(false);  // because of options.reset changing to true
        expect(setup.valueHost.getTextValue()).toBe('newValue');
        expect(setup.valueHost.isEnabled()).toBe(true);
        expect(options.reset).toBe(true);
        expect(setup.logger.findMessage('skipped because value is unchanged')).toBeFalsy();
    }); 

});

describe('setTextValue with getTextValue to check result', () => {
    function testWithoutValidation(textValue: any,
        options: FieldValueHostSetValueOptions| null | undefined): void
    {
        let setup = setupFieldValueHost();
//        setup.services.loggingService.minLevel = LoggingLevel.Debug;
        setup.services.dataTypeParserService.enabled = false;

        expect(() => setup.valueHost.setTextValue(textValue, options!)).not.toThrow();
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.NeedsValidation);
        expect(setup.valueHost.isChanged).toBe(true);
        expect(setup.valueHost.getTextValue()).toBe(textValue);
  
        let capturedState = restoreCapturedState(setup.valueHostsManager);
        let fvh = <FieldValueHostInstanceState> capturedState.vh[0];
        expect(fvh.textValue).toBe(textValue);
        expect(fvh.changeCounter).toBe(1);
    }
    test('Value of "ABC", options is undefined. Sets value to "ABC" and does not validate. IsChanged is true', () => {
        testWithoutValidation("ABC", undefined);
    });
    test('Value of "ABC", options is empty object. Sets value to "ABC" and does not validate', () => {
        testWithoutValidation("ABC", {});
    });
    test('Value of "ABC", options is null. Sets value to "ABC" and does not validate', () => {
        testWithoutValidation("ABC", null);
    });
    test('Value of "ABC", options is { validate: false }. Sets value to "ABC" and does not validate', () => {
        testWithoutValidation("ABC", { validate: false });
    });
    test('Value of "ABC", options is { validate: true }. An undefined native value leaves validation undetermined', () => {
        let setup = setupFieldValueHost();
        setup.services.dataTypeParserService.enabled = false;

        expect(() => setup.valueHost.setTextValue("ABC", { validate: true })).not.toThrow();
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.Undetermined);
        expect(setup.valueHost.getIssuesFound()).toBeNull();
        expect(setup.valueHost.doNotSave).toBe(false);
        expect(setup.valueHost.isChanged).toBe(true);
        expect(setup.valueHost.getTextValue()).toBe("ABC");

        let capturedState = restoreCapturedState(setup.valueHostsManager);
        let vrChange = <FieldValueHostInstanceState> capturedState.vh[0];
        expect(vrChange.textValue).toBe("ABC");
        expect(vrChange.status).toBe(ValidationStatus.Undetermined);
        expect(vrChange.changeCounter).toBe(1);
    });

    test('Follow the state of corrected flag through multiple validated changes', () => {
        let setup = setupFieldValueHost({
            dataType: LookupKey.String,
            validatorConfigs: [<ValidatorConfig>{
                validatorType: ValidatorType.Validator,
                errorMessage: "Required text is missing",
                conditionConfig: <RequiredConditionConfig> {
                    conditionType: ConditionType.Required,
                }
            }]
        });
        // test -> native to get setup for validation
        setup.services.dataTypeParserService.register(new CleanUpStringParser(LookupKey.String, { trim: true }));

        // initial state
        setup.valueHost.setTextValue('', { reset: true});
        expect(setup.valueHost.corrected).toBe(false);
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.NotAttempted);

        // initial value is valid
        setup.valueHost.setTextValue('initialValue', { validate: true });
        expect(setup.valueHost.corrected).toBe(false);
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.Valid);

        // now invalid
        setup.valueHost.setTextValue('', { validate: true });
        expect(setup.valueHost.corrected).toBe(false);
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.Invalid);
        // validate again to be sure back to back validation doesn't change it
        setup.valueHost.validate();
        expect(setup.valueHost.corrected).toBe(false);
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.Invalid);

        // valid again: corrected -> true
        setup.valueHost.setTextValue('validValue', { validate: true });
        expect(setup.valueHost.corrected).toBe(true);
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.Valid);

        // validate with a different value: corrected -> false
        setup.valueHost.setTextValue('differentValue', { validate: true });
        expect(setup.valueHost.corrected).toBe(false);
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.Valid);

        // repeat corrected->true but use validate for the second validation
        setup.valueHost.setTextValue('', { validate: true });
        expect(setup.valueHost.corrected).toBe(false);
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.Invalid);

        setup.valueHost.setTextValue('validValue', { validate: true });
        expect(setup.valueHost.corrected).toBe(true);
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.Valid);
        // valid again: corrected -> false
        setup.valueHost.validate();
        expect(setup.valueHost.corrected).toBe(false);
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.Valid);

    });
    // with onTextValueChanged callback, the callback is called when the text value changes. The callback is not called when the text value does not change.
    test('with onTextValueChanged callback, the callback is called when the text value changes', () =>
    {
        let setup = setupFieldValueHost();
        setup.services.dataTypeParserService.enabled = false;
        let valueHostsCaptured: Array<FieldValueHost> = [];
        setup.valueHostsManager.onTextValueChanged = (valueHost, oldValue) =>
        {
            valueHostsCaptured.push(valueHost as FieldValueHost);
        }
        expect(() => setup.valueHost.setTextValue("ABC", { validate: true })).not.toThrow();
        expect(valueHostsCaptured.length).toBe(1);
        expect(valueHostsCaptured[0].getValue()).toBeUndefined();
        expect(valueHostsCaptured[0].getTextValue()).toBe("ABC");
    });
    // same but with onValueChanged set, it does not get called
    test('with onValueChanged callback, the callback is not called when the text value changes', () =>
    {
        let setup = setupFieldValueHost();
        setup.services.dataTypeParserService.enabled = false;
        let valueHostsCaptured: Array<FieldValueHost> = [];
        setup.valueHostsManager.onValueChanged = (valueHost, oldValue) =>
        {
            valueHostsCaptured.push(valueHost as FieldValueHost);
        }
        expect(() => setup.valueHost.setTextValue("ABC", { validate: true })).not.toThrow();
        expect(valueHostsCaptured.length).toBe(0);
    });
    test('Validation leaves an undefined native value undetermined, and reset returns status to NotAttempted', () => {
        let setup = setupFieldValueHost();
        setup.services.dataTypeParserService.enabled = false;

        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.NotAttempted);
        setup.valueHost.validate();
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.Undetermined);
        expect(setup.valueHost.getIssuesFound()).toBeNull();
        expect(setup.valueHost.doNotSave).toBe(false);
        expect(() => setup.valueHost.setTextValue('ABC', { reset: true })).not.toThrow();
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.NotAttempted);
        expect(setup.valueHost.getIssuesFound()).toBeNull();
        expect(setup.valueHost.isChanged).toBe(false);
    });

    describe('setTextValue with options to test injectedError', () =>
    {
        test('injectedError supplied and is saved in state when value is assigned', () =>
        {
            let setup = setupFieldValueHost();
            setup.services.dataTypeParserService.enabled = false;

            expect(() => setup.valueHost.setTextValue("ABC", { injectedError: { errorMessage: 'ERROR' } })).not.toThrow();
            expect(setup.valueHost.getInjectedError()).toEqual({ errorMessage: 'ERROR' });
            expect(setup.valueHost.getValue()).toBeUndefined();
            expect(setup.valueHost.getTextValue()).toBe("ABC");
        });
        test('injectedError supplied in setTextValue and then setValue without it does not retain it', () =>
        {
            let setup = setupFieldValueHost();
            setup.services.dataTypeParserService.enabled = false;
            expect(() => setup.valueHost.setTextValue("ABC", { injectedError: { errorMessage: 'ERROR' } })).not.toThrow();
            setup.valueHost.setValue('ABC');
            expect(setup.valueHost.getInjectedError()).toBeNull();
        });
        test('injectedError supplied in state using setValueToUndefined', () =>
        {
            let setup = setupFieldValueHost();
            setup.services.dataTypeParserService.enabled = false;

            setup.valueHost.setValueToUndefined({ injectedError: { errorMessage: 'ERROR' } });
            expect(setup.valueHost.getInjectedError()).toEqual({ errorMessage: 'ERROR' });
        });
    });    
    test('Log call when Level=Debug.', () => {
        const initialValue = 'A';
        const finalValue = 'B';
        let setup = setupFieldValueHost({}, { value: initialValue } );
        setup.services.loggingService.minLevel = LoggingLevel.Debug;
        let testItem = setup.valueHost;
        testItem.setTextValue(finalValue);
        let logger = setup.services.loggingService as TestingLoggingService;
        expect(logger.findMessage('setTextValue\\("B"\\)', LoggingLevel.Debug, null)).toBeTruthy();
    });
    test('isEnabled=false will not change the value.', () => {
        const initialValue = 'A';   // this is the native value
        const finalValue = 'B';
        let setup = setupFieldValueHost({}, { value: initialValue } );
        setup.services.loggingService.minLevel = LoggingLevel.Debug;
        let testItem = setup.valueHost;
        testItem.setEnabled(false);
        testItem.setTextValue(finalValue);
        expect(testItem.getTextValue()).toBeUndefined();   // never set it
        let logger = setup.services.loggingService as TestingLoggingService;
        expect(logger.findMessage('ValueHost "Field1" disabled.', LoggingLevel.Warn, null)).toBeTruthy();
        expect(logger.findMessage('overrideDisabled', LoggingLevel.Info, null)).toBeNull();
    });
    test('isEnabled=false will change the value when option.overrideDisabled=true.', () => {
        const initialValue = 'A';
        const finalValue = 'B';
        let setup = setupFieldValueHost({}, { value: initialValue } );
        setup.services.loggingService.minLevel = LoggingLevel.Debug;
        let testItem = setup.valueHost;
        testItem.setEnabled(false);
        testItem.setTextValue(finalValue, { overrideDisabled: true });
        expect(testItem.getTextValue()).toBeUndefined();
        let logger = setup.services.loggingService as TestingLoggingService;
        expect(logger.findMessage('overrideDisabled', LoggingLevel.Info, null)).toBeTruthy();
        expect(logger.findMessage('ValueHost "Field1" disabled.', LoggingLevel.Warn, null)).toBeNull();
        testItem.setEnabled(true);
        expect(testItem.getTextValue()).toBe(finalValue);
    });    
    test('config.initialEnabled=false, option.ensureEnabled=true, results in isEnabled=true, option.reset gets set to true', () =>
    {
        let setup = setupFieldValueHost({}, undefined);

        setup.services.loggingService.minLevel = LoggingLevel.Debug;
        setup.valueHost.setEnabled(false);

        let options: SetValueOptions = { ensureEnabled: true };
        setup.valueHost.setTextValue('someValue', options);
        expect(setup.valueHost.isEnabled()).toBe(true);
        expect(options.reset).toBe(true);
        expect(setup.valueHost.getTextValue()).toBe('someValue');
        expect(setup.logger.findMessage('setEnabled\\(true\\)')).toBeTruthy();
    });
    // same but ensureEnabled = false having no change to enabled
    test('config.initialEnabled=false, option.ensureEnabled=false, results in isEnabled=false, option.reset remains undefined', () =>
    {
        let setup = setupFieldValueHost({}, undefined);
        setup.logger.minLevel = LoggingLevel.Debug;
        setup.valueHost.setEnabled(false);

        let options: SetValueOptions = { ensureEnabled: false };
        setup.valueHost.setTextValue('someValue', options);
        expect(setup.valueHost.isEnabled()).toBe(false);
        expect(options.reset).toBeUndefined();
        expect(setup.valueHost.getTextValue()).not.toBe('someValue');
        setup.logger.toConsole();
        expect(setup.logger.findMessage('Value not changed')).toBeTruthy();
    });    
});
// setValues is the shared path for callers that already have both native and text values.
describe('setValues', () =>
{
    test('Changed values clear corrected state before validation', () =>
    {
        let setup = setupFieldValueHost(null, {
            value: 'oldValue',
            textValue: 'oldValue',
            corrected: true,
            status: ValidationStatus.Valid
        });

        setup.valueHost.setValues('newValue', 'newValue');

        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.NeedsValidation);
        expect(setup.valueHost.corrected).toBe(false);
    });

    test('Follow the state of corrected flag through multiple validated changes', () =>
    {
        expectCorrectedFlagSequence((vh, value, options) => vh.setValues(value, value, options));
    });
});
/**
 * FieldValueHost does not yet report readOnly=true on its own (its calculation option is not implemented).
 * This subclass simulates that condition to test the guards in its setters.
 */
class ReadOnlyFieldValueHost extends FieldValueHost
{
    public override get readOnly(): boolean
    {
        return true;
    }
}
function setupReadOnlyFieldValueHost(partialConfig?: Partial<FieldValueHostConfig>,
    partialState?: Partial<FieldValueHostInstanceState>): ITestSetupConfig & {
        textCallbacks: number, nativeCallbacks: number }
{
    let setup = setupFieldValueHost(partialConfig, partialState);
    setup.logger.minLevel = LoggingLevel.Info;
    let result = {
        ...setup,
        valueHost: new ReadOnlyFieldValueHost(setup.valueHostsManager, setup.config, setup.state),
        textCallbacks: 0,
        nativeCallbacks: 0
    };
    setup.valueHostsManager.onTextValueChanged = () => { result.textCallbacks++; };
    setup.valueHostsManager.onValueChanged = () => { result.nativeCallbacks++; };
    return result;
}

// With formatting enabled, an undefined native value clears the text and reports a text change.
// Formatting opt-outs and changed-only callbacks without reset still apply.
describe('FieldValueHost.setValue with an undefined native value', () =>
{
    test('Clears both values and notifies with the previous text', () =>
    {
        let setup = setupFieldValueHost({ dataType: LookupKey.Number },
            { value: 42, textValue: '42' });
        let calls: Array<{ host: IValidatableValueHost, oldText: string | null | undefined, native: any, text: string | undefined }> = [];
        setup.valueHostsManager.onTextValueChanged = (host, oldText) =>
        {
            calls.push({ host, oldText, native: host.getValue(), text: setup.valueHost.getTextValue() });
        };

        setup.valueHost.setValue(undefined);

        expect(setup.valueHost.getValue()).toBeUndefined();
        expect(setup.valueHost.getTextValue()).toBeUndefined();
        expect(calls).toHaveLength(1);
        expect(calls[0].host).toBe(setup.valueHost);
        expect(calls[0].oldText).toBe('42');
        expect(calls[0].native).toBeUndefined();
        expect(calls[0].text).toBeUndefined();
    });

    test('Does not notify when the native and stored text values are already undefined', () =>
    {
        let setup = setupFieldValueHost(null, { value: undefined, textValue: undefined });
        let calls: Array<string | null | undefined> = [];
        setup.valueHostsManager.onTextValueChanged = (host, oldText) => { calls.push(oldText); };

        setup.valueHost.setValue(undefined);
        setup.valueHost.setValue(undefined);

        expect(setup.valueHost.getValue()).toBeUndefined();
        expect(setup.valueHost.getTextValue()).toBeUndefined();
        expect(calls).toHaveLength(0);
    });

    test('Repeated undefined assignments notify only for the first text change', () =>
    {
        let setup = setupFieldValueHost(null, { value: 'old', textValue: 'old' });
        let calls: Array<string | null | undefined> = [];
        setup.valueHostsManager.onTextValueChanged = (host, oldText) => { calls.push(oldText); };

        setup.valueHost.setValue(undefined);
        setup.valueHost.setValue(undefined);

        expect(setup.valueHost.getTextValue()).toBeUndefined();
        expect(calls).toEqual(['old']);
    });

    test('Clears and reports existing text even when the native value was already undefined', () =>
    {
        let setup = setupFieldValueHost(null, { value: undefined, textValue: 'invalid input' });
        let calls: Array<string | null | undefined> = [];
        let nativeCalls = 0;
        setup.valueHostsManager.onTextValueChanged = (host, oldText) => { calls.push(oldText); };
        setup.valueHostsManager.onValueChanged = () => { nativeCalls++; };

        setup.valueHost.setValue(undefined);

        expect(setup.valueHost.getValue()).toBeUndefined();
        expect(setup.valueHost.getTextValue()).toBeUndefined();
        expect(calls).toEqual(['invalid input']);
        expect(nativeCalls).toBe(0);
    });

    test('setValueToUndefined also clears the stored text and notifies', () =>
    {
        let setup = setupFieldValueHost(null, { value: 'old', textValue: 'old' });
        let calls: Array<string | null | undefined> = [];
        setup.valueHostsManager.onTextValueChanged = (host, oldText) => { calls.push(oldText); };

        setup.valueHost.setValueToUndefined();

        expect(setup.valueHost.getValue()).toBeUndefined();
        expect(setup.valueHost.getTextValue()).toBeUndefined();
        expect(calls).toEqual(['old']);
    });

    test('skipValueChangedCallback suppresses the notification and a repeat does not report a change', () =>
    {
        let setup = setupFieldValueHost(null, { value: 'old', textValue: 'old' });
        let calls: Array<string | null | undefined> = [];
        setup.valueHostsManager.onTextValueChanged = (host, oldText) => { calls.push(oldText); };

        setup.valueHost.setValue(undefined, { skipValueChangedCallback: true });
        expect(setup.valueHost.getValue()).toBeUndefined();
        expect(setup.valueHost.getTextValue()).toBeUndefined();
        expect(calls).toEqual([]);

        setup.valueHost.setValue(undefined);
        expect(calls).toEqual([]);
    });

    test('A read-only field accepts overrideReadOnly and notifies when clearing the stored text', () =>
    {
        let setup = setupReadOnlyFieldValueHost(undefined, { value: 'old', textValue: 'old' });

        setup.valueHost.setValue(undefined, { overrideReadOnly: true });

        expect(setup.valueHost.getValue()).toBeUndefined();
        expect(setup.valueHost.getTextValue()).toBeUndefined();
        expect(setup.textCallbacks).toBe(1);
        expect(setup.nativeCallbacks).toBe(1);
        expect(setup.logger.findMessage('read-only', LoggingLevel.Info, null)).toBeNull();
    });

    test('disableFormatter retains the old text and does not send a text callback', () =>
    {
        let setup = setupFieldValueHost(null, { value: 'old', textValue: 'old' });
        setup.logger.minLevel = LoggingLevel.Debug;
        let calls = 0;
        setup.valueHostsManager.onTextValueChanged = () => { calls++; };

        setup.valueHost.setValue(undefined, { disableFormatter: true });

        expect(setup.valueHost.getValue()).toBeUndefined();
        expect(setup.valueHost.getTextValue()).toBe('old');
        expect(calls).toBe(0);
        expect(setup.logger.findMessage('option.disableFormatter=true', LoggingLevel.Debug, null)).toBeTruthy();
    });

    test('A null formatterLookupKey retains the old text and does not send a text callback', () =>
    {
        let setup = setupFieldValueHost({ formatterLookupKey: null }, { value: 'old', textValue: 'old' });
        setup.logger.minLevel = LoggingLevel.Debug;
        let calls = 0;
        setup.valueHostsManager.onTextValueChanged = () => { calls++; };

        setup.valueHost.setValue(undefined);

        expect(setup.valueHost.getValue()).toBeUndefined();
        expect(setup.valueHost.getTextValue()).toBe('old');
        expect(calls).toBe(0);
        expect(setup.logger.findMessage('config.formatterLookupKey=null', LoggingLevel.Debug, null)).toBeTruthy();
    });

    test('The manager formatting opt-out retains the old text and does not send a text callback', () =>
    {
        let setup = setupFieldValueHost(null, { value: 'old', textValue: 'old' });
        setup.logger.minLevel = LoggingLevel.Debug;
        setup.valueHostsManager.behaviors.disableFormattingOnValueChange = true;
        let calls = 0;
        setup.valueHostsManager.onTextValueChanged = () => { calls++; };

        setup.valueHost.setValue(undefined);

        expect(setup.valueHost.getValue()).toBeUndefined();
        expect(setup.valueHost.getTextValue()).toBe('old');
        expect(calls).toBe(0);
        expect(setup.logger.findMessage('behaviors.disableFormattingOnValueChange=true', LoggingLevel.Debug, null)).toBeTruthy();
    });

    test('Clears stored text without requiring an active formatter service', () =>
    {
        let setup = setupFieldValueHost(null, { value: 'old', textValue: 'old' });
        setup.services.dataTypeFormatterService.enabled = false;
        let calls: Array<string | null | undefined> = [];
        setup.valueHostsManager.onTextValueChanged = (host, oldText) => { calls.push(oldText); };

        setup.valueHost.setValue(undefined);

        expect(setup.valueHost.getValue()).toBeUndefined();
        expect(setup.valueHost.getTextValue()).toBeUndefined();
        expect(calls).toEqual(['old']);
    });

    test('setValues with undefined native value still reports and retains the supplied text', () =>
    {
        let setup = setupFieldValueHost(null, { value: 42, textValue: '42' });
        let calls: Array<{ oldText: string | null | undefined, text: string | undefined }> = [];
        setup.valueHostsManager.onTextValueChanged = (host, oldText) =>
        {
            calls.push({ oldText, text: setup.valueHost.getTextValue() });
        };

        setup.valueHost.setValues(undefined, 'invalid input');

        expect(setup.valueHost.getValue()).toBeUndefined();
        expect(setup.valueHost.getTextValue()).toBe('invalid input');
        expect(calls).toEqual([{ oldText: '42', text: 'invalid input' }]);
    });
});

// Reset republishes supplied values even when unchanged, while respecting the setter's
// formatting, parsing, callback suppression, and skipIfUnchanged options.
describe('FieldValueHost setters with reset', () =>
{
    test('setValues republishes unchanged native and text values and clears change tracking', () =>
    {
        let setup = setupFieldValueHost(null, {
            value: 'old', textValue: 'old', changeCounter: 2, status: ValidationStatus.Valid
        });
        let nativeOld: any[] = [];
        let textOld: Array<string | null | undefined> = [];
        setup.valueHostsManager.onValueChanged = (host, old) => { nativeOld.push(old); };
        setup.valueHostsManager.onTextValueChanged = (host, old) => { textOld.push(old); };

        setup.valueHost.setValues('old', 'old', { reset: true });

        expect(setup.valueHost.getValue()).toBe('old');
        expect(setup.valueHost.getTextValue()).toBe('old');
        expect(nativeOld).toEqual(['old']);
        expect(textOld).toEqual(['old']);
        expect(setup.valueHost.isChanged).toBe(false);
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.NotAttempted);
    });

    test('setValue republishes an unchanged formatted value through both callbacks', () =>
    {
        let setup = setupFieldValueHost({ dataType: LookupKey.Number, formatterLookupKey: LookupKey.Number },
            { value: 42, textValue: '42' });
        let nativeOld: any[] = [];
        let textOld: Array<string | null | undefined> = [];
        setup.valueHostsManager.onValueChanged = (host, old) => { nativeOld.push(old); };
        setup.valueHostsManager.onTextValueChanged = (host, old) => { textOld.push(old); };

        setup.valueHost.setValue(42, { reset: true });

        expect(nativeOld).toEqual([42]);
        expect(textOld).toEqual(['42']);
        expect(setup.valueHost.isChanged).toBe(false);
    });

    test('setValueToUndefined republishes already undefined values on each reset', () =>
    {
        let setup = setupFieldValueHost(null, { value: undefined, textValue: undefined });
        let nativeOld: any[] = [];
        let textOld: Array<string | null | undefined> = [];
        setup.valueHostsManager.onValueChanged = (host, old) => { nativeOld.push(old); };
        setup.valueHostsManager.onTextValueChanged = (host, old) => { textOld.push(old); };

        setup.valueHost.setValueToUndefined({ reset: true });
        setup.valueHost.setValueToUndefined({ reset: true });

        expect(nativeOld).toHaveLength(2);
        expect(nativeOld).toStrictEqual([undefined, undefined]);
        expect(textOld).toHaveLength(2);
        expect(textOld).toStrictEqual([undefined, undefined]);
        expect(setup.valueHost.isChanged).toBe(false);
    });

    test('setValue with formatting disabled republishes only the unchanged native value', () =>
    {
        let setup = setupFieldValueHost(null, { value: 'old', textValue: 'old' });
        setup.logger.minLevel = LoggingLevel.Debug;
        let nativeOld: any[] = [];
        let textCalls = 0;
        setup.valueHostsManager.onValueChanged = (host, old) => { nativeOld.push(old); };
        setup.valueHostsManager.onTextValueChanged = () => { textCalls++; };

        setup.valueHost.setValue('old', { reset: true, disableFormatter: true });

        expect(nativeOld).toEqual(['old']);
        expect(textCalls).toBe(0);
        expect(setup.valueHost.getTextValue()).toBe('old');
        expect(setup.valueHost.isChanged).toBe(false);
        expect(setup.logger.findMessage('option.disableFormatter=true', LoggingLevel.Debug, null)).toBeTruthy();
    });

    test('setTextValue with parsing disabled republishes only the unchanged text', () =>
    {
        let setup = setupFieldValueHost(null, { value: 'old', textValue: 'old' });
        setup.logger.minLevel = LoggingLevel.Debug;
        let nativeCalls = 0;
        let textOld: Array<string | null | undefined> = [];
        setup.valueHostsManager.onValueChanged = () => { nativeCalls++; };
        setup.valueHostsManager.onTextValueChanged = (host, old) => { textOld.push(old); };

        setup.valueHost.setTextValue('old', { reset: true, disableParser: true });

        expect(nativeCalls).toBe(0);
        expect(textOld).toEqual(['old']);
        expect(setup.valueHost.getValue()).toBe('old');
        expect(setup.valueHost.isChanged).toBe(false);
        expect(setup.logger.findMessage('option.disableParser=true', LoggingLevel.Debug, null)).toBeTruthy();
    });

    test('setTextValue with a parser republishes both unchanged values', () =>
    {
        let setup = setupFieldValueHost({ dataType: LookupKey.Number, parserLookupKey: LookupKey.Number },
            { value: 42, textValue: '42' });
        registerDataTypeParsers(setup.services.dataTypeParserService);
        setup.logger.minLevel = LoggingLevel.Debug;
        let nativeOld: any[] = [];
        let textOld: Array<string | null | undefined> = [];
        setup.valueHostsManager.onValueChanged = (host, old) => { nativeOld.push(old); };
        setup.valueHostsManager.onTextValueChanged = (host, old) => { textOld.push(old); };

        setup.valueHost.setTextValue('42', { reset: true });

        expect(setup.valueHost.getValue()).toBe(42);
        expect(setup.valueHost.getTextValue()).toBe('42');
        expect(nativeOld).toEqual([42]);
        expect(textOld).toEqual(['42']);
        expect(setup.valueHost.isChanged).toBe(false);
        expect(setup.logger.findMessage('Parsed into native value', LoggingLevel.Debug, null)).toBeTruthy();
    });

    test('skipIfUnchanged takes precedence over reset and preserves validation and change tracking', () =>
    {
        let setup = setupFieldValueHost(null, {
            value: 'old', textValue: 'old', changeCounter: 2, status: ValidationStatus.Valid
        });
        setup.logger.minLevel = LoggingLevel.Debug;
        let callbacks = 0;
        setup.valueHostsManager.onValueChanged = () => { callbacks++; };
        setup.valueHostsManager.onTextValueChanged = () => { callbacks++; };

        setup.valueHost.setTextValue('old', { reset: true, skipIfUnchanged: true });

        expect(callbacks).toBe(0);
        expect(setup.valueHost.isChanged).toBe(true);
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.Valid);
        expect(setup.logger.findMessage('skipped because value is unchanged with skipIfUnchanged=true', LoggingLevel.Debug, null)).toBeTruthy();
    });

    test('skipValueChangedCallback suppresses both callbacks despite reset', () =>
    {
        let setup = setupFieldValueHost(null, { value: 'old', textValue: 'old', changeCounter: 2 });
        let callbacks = 0;
        setup.valueHostsManager.onValueChanged = () => { callbacks++; };
        setup.valueHostsManager.onTextValueChanged = () => { callbacks++; };

        setup.valueHost.setValues('old', 'old', { reset: true, skipValueChangedCallback: true });

        expect(callbacks).toBe(0);
        expect(setup.valueHost.isChanged).toBe(false);
    });

    test('A read-only field still rejects reset without overrideReadOnly', () =>
    {
        let setup = setupReadOnlyFieldValueHost(undefined, { value: 'old', textValue: 'old', changeCounter: 2 });

        setup.valueHost.setValues('old', 'old', { reset: true });

        expect(setup.textCallbacks).toBe(0);
        expect(setup.nativeCallbacks).toBe(0);
        expect(setup.valueHost.isChanged).toBe(true);
        expect(setup.logger.findMessage('ValueHost "Field1" read-only.', LoggingLevel.Info, null)).toBeTruthy();
    });
});

// Verifies that a read-only FieldValueHost rejects setValue, setValues, setTextValue and setValueToUndefined
// without changing values, validation, change tracking or callbacks, unless overrideReadOnly=true.
describe('FieldValueHost readOnly and SetValueOptions.overrideReadOnly', () =>
{
    const initialState = { value: 'old', textValue: 'old', status: ValidationStatus.Valid };
    function expectUnchanged(setup: ReturnType<typeof setupReadOnlyFieldValueHost>): void
    {
        expect(setup.valueHost.getValue()).toBe('old');
        expect(setup.valueHost.getTextValue()).toBe('old');
        expect(setup.valueHost.isChanged).toBe(false);
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.Valid);
        expect(setup.textCallbacks).toBe(0);
        expect(setup.nativeCallbacks).toBe(0);
        expect(setup.logger.findMessage('ValueHost "Field1" read-only.', LoggingLevel.Info, null)).toBeTruthy();
    }
    test('readOnly is false by default', () =>
    {
        let setup = setupFieldValueHost();
        expect(setup.valueHost.readOnly).toBe(false);
    });
    test('setValue is rejected', () =>
    {
        let setup = setupReadOnlyFieldValueHost({ dataType: LookupKey.String }, initialState);
        setup.valueHost.setValue('new');
        expectUnchanged(setup);
    });
    test('setValue is rejected before the formatter runs, even with a formatter configured', () =>
    {
        let setup = setupReadOnlyFieldValueHost({ dataType: LookupKey.Number, formatterLookupKey: LookupKey.Number },
            { value: 1, textValue: '1', status: ValidationStatus.Valid });
        setup.valueHost.setValue(2);
        expect(setup.valueHost.getValue()).toBe(1);
        expect(setup.valueHost.getTextValue()).toBe('1');
        expect(setup.textCallbacks).toBe(0);
        expect(setup.nativeCallbacks).toBe(0);
    });
    test('setValueToUndefined is rejected', () =>
    {
        let setup = setupReadOnlyFieldValueHost({ dataType: LookupKey.String }, initialState);
        setup.valueHost.setValueToUndefined();
        expectUnchanged(setup);
    });
    test('setTextValue is rejected even when the parser is configured', () =>
    {
        let setup = setupReadOnlyFieldValueHost({ dataType: LookupKey.String }, initialState);
        setup.valueHost.setTextValue('new');
        expectUnchanged(setup);
    });
    test('setValues is rejected', () =>
    {
        let setup = setupReadOnlyFieldValueHost({ dataType: LookupKey.String }, initialState);
        setup.valueHost.setValues('new', 'new');
        expectUnchanged(setup);
    });
    test('A rejected call with validate=true does not run validation', () =>
    {
        let setup = setupReadOnlyFieldValueHost({ dataType: LookupKey.String }, initialState);
        setup.valueHost.setValue('new', { validate: true });
        setup.valueHost.setTextValue('new', { validate: true });
        setup.valueHost.setValues('new', 'new', { validate: true });
        expectUnchanged(setup);
    });
    test('setValue with overrideReadOnly=true changes the value, formats it, and invokes callbacks', () =>
    {
        let setup = setupReadOnlyFieldValueHost({ dataType: LookupKey.Number, formatterLookupKey: LookupKey.Number },
            { value: 1, textValue: '1', status: ValidationStatus.Valid });
        setup.valueHost.setValue(2, { overrideReadOnly: true });
        // the option must survive the hand-off from setValue to setValues in the formatter path
        expect(setup.valueHost.getValue()).toBe(2);
        expect(setup.valueHost.getTextValue()).toBe('2');
        expect(setup.valueHost.isChanged).toBe(true);
        expect(setup.nativeCallbacks).toBe(1);
        expect(setup.textCallbacks).toBe(1);
        expect(setup.logger.findMessage('read-only', LoggingLevel.Info, null)).toBeNull();
    });
    test('setValue with overrideReadOnly=true and no formatter changes the native value', () =>
    {
        let setup = setupReadOnlyFieldValueHost({ dataType: LookupKey.String }, initialState);
        setup.valueHost.setValue('new', { overrideReadOnly: true });
        expect(setup.valueHost.getValue()).toBe('new');
        // String has a default formatter, so the text follows the native value
        expect(setup.valueHost.getTextValue()).toBe('new');
        expect(setup.nativeCallbacks).toBe(1);
    });
    test('setValueToUndefined with overrideReadOnly=true sets the native value to undefined', () =>
    {
        let setup = setupReadOnlyFieldValueHost({ dataType: LookupKey.String }, initialState);
        setup.valueHost.setValueToUndefined({ overrideReadOnly: true });
        expect(setup.valueHost.getValue()).toBeUndefined();
    });
    test('setTextValue with overrideReadOnly=true changes the text value', () =>
    {
        let setup = setupReadOnlyFieldValueHost({ dataType: LookupKey.String, parserLookupKey: null }, initialState);
        setup.valueHost.setTextValue('new', { overrideReadOnly: true });
        expect(setup.valueHost.getTextValue()).toBe('new');
        expect(setup.textCallbacks).toBe(1);
    });
    test('setTextValue with overrideReadOnly=true and a parser sets both values through setValues', () =>
    {
        let setup = setupReadOnlyFieldValueHost({ dataType: LookupKey.Number, parserLookupKey: LookupKey.Number },
            { value: 1, textValue: '1', status: ValidationStatus.Valid });
        registerDataTypeParsers(setup.services.dataTypeParserService);
        setup.valueHost.setTextValue('5', { overrideReadOnly: true });
        expect(setup.valueHost.getTextValue()).toBe('5');
        expect(setup.valueHost.getValue()).toBe(5);
    });
    test('setValues with overrideReadOnly=true changes both values', () =>
    {
        let setup = setupReadOnlyFieldValueHost({ dataType: LookupKey.String }, initialState);
        setup.valueHost.setValues('new', 'newText', { overrideReadOnly: true });
        expect(setup.valueHost.getValue()).toBe('new');
        expect(setup.valueHost.getTextValue()).toBe('newText');
        expect(setup.nativeCallbacks).toBe(1);
        expect(setup.textCallbacks).toBe(1);
    });
    test('overrideReadOnly does not bypass the disabled check', () =>
    {
        let setup = setupReadOnlyFieldValueHost({ dataType: LookupKey.String }, initialState);
        setup.valueHost.setEnabled(false);
        setup.valueHost.setValue('new', { overrideReadOnly: true });
        setup.valueHost.setTextValue('new', { overrideReadOnly: true });
        setup.valueHost.setValues('new', 'new', { overrideReadOnly: true });
        expect(setup.valueHost.getValue()).toBeUndefined();
        expect(setup.valueHost.getTextValue()).toBeUndefined();
        setup.valueHost.setEnabled(true);
        expect(setup.valueHost.getValue()).toBe('old');
        expect(setup.valueHost.getTextValue()).toBe('old');
        expect(setup.logger.findMessage('disabled', LoggingLevel.Warn, null)).toBeTruthy();
    });
});

// setValue (inherited from ValidatableValueHostBase) is the third setter that must follow the corrected rules.
describe('setValue', () =>
{
    test('Follow the state of corrected flag through multiple validated changes', () =>
    {
        expectCorrectedFlagSequence((vh, value, options) => vh.setValue(value, options));
    });
});

// Runs the same Invalid->Valid->Valid sequence through any setter. Corrected must be true
// only for the validation cycle that follows an Invalid status.
function expectCorrectedFlagSequence(
    setter: (vh: FieldValueHost, value: string, options: FieldValueHostSetValueOptions) => void): void
{
    let setup = setupFieldValueHost({
        dataType: LookupKey.String,
        validatorConfigs: [<ValidatorConfig>{
            validatorType: ValidatorType.Validator,
            errorMessage: "Required text is missing",
            conditionConfig: <RequiredConditionConfig> {
                conditionType: ConditionType.Required,
            }
        }]
    });
    const vh = setup.valueHost;
    const expectState = (status: ValidationStatus, corrected: boolean) => {
        expect(vh.validationStatus).toBe(status);
        expect(vh.corrected).toBe(corrected);
    };

    setter(vh, '', { reset: true });
    expectState(ValidationStatus.NotAttempted, false);

    setter(vh, 'initialValue', { validate: true });
    expectState(ValidationStatus.Valid, false);

    setter(vh, '', { validate: true });
    expectState(ValidationStatus.Invalid, false);

    vh.validate();
    expectState(ValidationStatus.Invalid, false);

    setter(vh, 'validValue', { validate: true });
    expectState(ValidationStatus.Valid, true);

    setter(vh, 'differentValue', { validate: true });
    expectState(ValidationStatus.Valid, false);

    setter(vh, '', { validate: true });
    expectState(ValidationStatus.Invalid, false);

    setter(vh, 'validValue', { validate: true });
    expectState(ValidationStatus.Valid, true);

    vh.validate();
    expectState(ValidationStatus.Valid, false);
}
describe('setTextValue with parserLookupKey enabled to see both text value and native values are assigned', () => {
    function testWithParser(textValue: any,
        nativeDataTypeLookupKey: string,
        parserLookupKey: string | null | undefined,
        options: FieldValueHostSetValueOptions| null | undefined,
        expectedNativeValue: any,
        expectParserCreatorToBeCalled: boolean = false
        ): ITestSetupConfig
    {
        let ivh: FieldValueHostConfig = {
            name: 'Field1',
            validatorConfigs: [],
            dataType: nativeDataTypeLookupKey,
            parserLookupKey: parserLookupKey
        }
        let setup = setupFieldValueHost(ivh);
        setup.services.loggingService.minLevel = LoggingLevel.Debug;
        registerDataTypeParsers(setup.services.dataTypeParserService);
        setup.services.lookupKeyFallbackService.register(LookupKey.Integer, LookupKey.Number);

        expect(() => setup.valueHost.setTextValue(textValue, options!)).not.toThrow();
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.NeedsValidation);
        expect(setup.valueHost.isChanged).toBe(true);
        expect(setup.valueHost.getTextValue()).toBe(textValue);
        expect(setup.valueHost.getValue()).toBe(expectedNativeValue);     
        expect(setup.valueHost.getInjectedError()).toBeNull();
        expect(setup.valueHost.getParserLookupKey()).toBe(parserLookupKey);
        let logger = setup.services.loggingService as TestingLoggingService;
        expect(logger.findMessage('Attempt to parse into native value', LoggingLevel.Debug,    
            null)).toBeTruthy();  
        expect(logger.findMessage('Parsed into native value', LoggingLevel.Debug,    
            null, { hasData: true })).toBeTruthy();
        if (expectParserCreatorToBeCalled)
            expect(logger.findMessage('Parsing', LoggingLevel.Info,    
                null)).toBeTruthy();
        return setup;
    }
    function testWithParserWithErrorMessage(textValue: any,
        nativeDataTypeLookupKey: string,
        parserLookupKey: string | null | undefined,
        options: FieldValueHostSetValueOptions| null | undefined
        ): ITestSetupConfig
    {
        let ivh: FieldValueHostConfig = {
            name: 'Field1',
            validatorConfigs: [],
            dataType: nativeDataTypeLookupKey,
            parserLookupKey: parserLookupKey
        }
        let setup = setupFieldValueHost(ivh);
        setup.services.loggingService.minLevel = LoggingLevel.Debug;
 //       (setup.services.loggingService as TestingLoggingService).
        registerDataTypeParsers(setup.services.dataTypeParserService);
        setup.services.lookupKeyFallbackService.register(LookupKey.Integer, LookupKey.Number);

        expect(() => setup.valueHost.setTextValue(textValue, options!)).not.toThrow();
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.NeedsValidation);
        expect(setup.valueHost.isChanged).toBe(true);
        expect(setup.valueHost.getTextValue()).toBe(textValue);
        expect(setup.valueHost.getValue()).toBeUndefined();     
        expect(setup.valueHost.getInjectedError()).toBeTruthy();
        let logger = setup.services.loggingService as TestingLoggingService;
        expect(logger.findMessage('Attempt to parse into native value', LoggingLevel.Debug,    
            null)).toBeTruthy();  
        expect(logger.findMessage('Parser reported error', LoggingLevel.Debug,    
            null, { hasData: true })).toBeTruthy();  

        return setup;
    }    

    function testWithDisabledParser(textValue: any,
        nativeDataTypeLookupKey: string,
        parserLookupKey: string | null | undefined, // when null, no parser
        options: FieldValueHostSetValueOptions | null | undefined,    // when disableParser = true
        errorMsg: string | null, // the message to find in the log
        isActiveParser: boolean = true  // when false, no parser
        ): ITestSetupConfig
    {
        let ivh: FieldValueHostConfig = {
            name: 'Field1',
            validatorConfigs: [],
            dataType: nativeDataTypeLookupKey,
            parserLookupKey: parserLookupKey
        }
        let setup = setupFieldValueHost(ivh);
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;
        setup.valueHostsManager.behaviors.disableParsingOnValueChange = !isActiveParser;
        registerDataTypeParsers(setup.services.dataTypeParserService);
        setup.services.lookupKeyFallbackService.register(LookupKey.Integer, LookupKey.Number);

        expect(() => setup.valueHost.setTextValue(textValue, options!)).not.toThrow();
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.NeedsValidation);
        expect(setup.valueHost.isChanged).toBe(true);
        expect(setup.valueHost.getTextValue()).toBe(textValue);    
        expect(setup.valueHost.getInjectedError()).toBeNull();
        if (errorMsg)
            expect(logger.findMessage(errorMsg, LoggingLevel.Debug,
                null)).toBeTruthy();
        return setup;
    }    


    test('As a string with dataType=string, expecting to parse and update native value. The parser will be CleanupStringParser set only to trim. This parser does not encounter any errors', () => {
        testWithParser('ABC', LookupKey.String, undefined, {}, 'ABC');
        testWithParser(' ABC ', LookupKey.String, undefined, {}, 'ABC');     
        testWithParser('ABC', LookupKey.String, LookupKey.String, {}, 'ABC');     
        testWithParser('ABC', null!, LookupKey.String, {}, 'ABC');         
        testWithParser('ABC', undefined!, LookupKey.String, {}, 'ABC');     
        testWithParser('ABC', undefined!, LookupKey.String, { disableParser: false}, 'ABC');           
      
    });
    test('As a string representing a number with dataType=number, expecting to parse and update native value. None will generate errors', () => {
        testWithParser('10', LookupKey.Number, undefined, {}, 10);
        testWithParser(' 20 ', LookupKey.Number, undefined, {}, 20);     
        testWithParser('30', LookupKey.Number, LookupKey.Number, {}, 30);        
        testWithParser('30', null!, LookupKey.Number, {}, 30);           
        testWithParser('30', undefined!, LookupKey.Number, {}, 30);                
        testWithParser('30', undefined!, LookupKey.Number, { disableParser: false }, 30);

    });
    test('As a string representing a number with dataType=integer, expecting to parse using fallback lookupkey and update native value. None will generate errors', () => {
        testWithParser('10', LookupKey.Integer, undefined, {}, 10);
        testWithParser(' 20 ', LookupKey.Integer, undefined, {}, 20);     
        testWithParser('30', null!, LookupKey.Integer, {}, 30);        
        testWithParser('30', undefined!, LookupKey.Integer, {}, 30);

    });    

    test('As a string that cannot parse to a number, but using datatype=number, reports an error', () => {
        testWithParserWithErrorMessage('ABC', LookupKey.Number, undefined, {});
        testWithParserWithErrorMessage('ABC', undefined!, LookupKey.Number, {});
        testWithParserWithErrorMessage('ABC', LookupKey.Integer, undefined, {});
        testWithParserWithErrorMessage('ABC', undefined!, LookupKey.Integer, {});       
    });

    test('parserLookupKey = null disables parsing, resulting in just updating text value but no change to native value', () => {
        testWithDisabledParser('ABC', LookupKey.String, null, {}, 'config.parserLookupKey=null');   // parserLookupKey = null
    });

    test('option.disableParser=true disables parsing, resulting in just updating text value but no change to native value', () => {
        testWithDisabledParser('ABC', LookupKey.String, undefined, { disableParser: true }, 'option.disableParser=true');
    });   
    test('option.duringEdit=true disables parsing, resulting in just updating text value but no change to native value', () => {
        testWithDisabledParser('ABC', LookupKey.String, undefined, { duringEdit: true }, null);
    });        
    test('behaviors.disableParsingOnValueChange=true disables parsing, resulting in just updating text value but no change to native value', () => {
        testWithDisabledParser('ABC', LookupKey.String, null, { }, 'behaviors.disableParsingOnValueChange=true', false);  // behaviors.disableParsingOnValueChange=true
    });    
    test('value is not a string disables parsing, resulting in just updating text value but no change to native value', () => {
        testWithDisabledParser(10, LookupKey.Number, undefined, {}, null); // not a string
        testWithDisabledParser(false, LookupKey.Number, undefined, {}, null); // not a string
        testWithDisabledParser(new Date(), LookupKey.Number, undefined, {}, null); // not a string
    });    

    class TestWithExceptionParser implements IDataTypeParser<string> {
        supports(dataTypeLookupKey: string, cultureId: string, text: string): boolean
        {
            return true;
        }
        isCompatible(dataTypeLookupKey: string, cultureId: string): boolean
        {
            return true;
        }
        parse(text: string, dataTypeLookupKey: string, cultureId: string): DataTypeResolution<string | null>
        {
            throw new CodingError('EXCEPTION');
        }
        returnError(message?: string, errorCode?: string): DataTypeResolution<string>
        {
            return {
                errorDetails: {
                    errorMessage: 'TEST',
                    errorCode: 'badData'
                }
            };
        }
    };
    test('Parser throws', () => {  
        let ivh: FieldValueHostConfig = {
            name: 'Field1',
            validatorConfigs: [],
            dataType: LookupKey.Number,
            parserLookupKey: 'TESTWITHEXCEPTION'
        };
        let setup = setupFieldValueHost(ivh);
        setup.services.loggingService.minLevel = LoggingLevel.Debug;

        setup.services.dataTypeParserService.register(new TestWithExceptionParser());
        const errorMsg = 'EXCEPTION';
        let regex = new RegExp(errorMsg);
        expect(() => setup.valueHost.setTextValue('Test')).toThrow(regex);
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.NotAttempted);
        expect(setup.valueHost.isChanged).toBe(false);
        expect(setup.valueHost.getTextValue()).toBeUndefined();
        expect(setup.valueHost.getValue()).toBeUndefined();
        expect(setup.valueHost.getInjectedError()).toBeNull();
        let logger = setup.services.loggingService as TestingLoggingService;
        expect(logger.findMessage('Attempt to parse into native value', LoggingLevel.Debug,
            null)).toBeTruthy();
        expect(logger.findMessage(errorMsg, LoggingLevel.Error,
            LoggingCategory.Exception)).toBeTruthy();        
    });
});

describe('setTextValue focusing on the reformatTextValue feature ', () =>
{
    function setupForTryReformatTextValue(partialIVHConfig: Partial<FieldValueHostConfig>,
        textValue: string | undefined, nativeValue: any | undefined
    ): ITestSetupConfig
    {
        partialIVHConfig.valueHostType = TestFieldValueHostType;  // will cause valueHostFactory to return TestFieldValueHost
        let services = new MockJivsServices(true, true);
        (services.loggingService as TestingLoggingService).chainedLogger = new ConsoleLoggingService(services.loggingService.minLevel);
        (services.loggingService as TestingLoggingService).overrideMinLevelWhen({ hasData: true });

        supportTestValueHostInServices(services);   // Field will resolve to TestFieldValueHost

        let vhm = new MockValueHostsManager(services);
        let valueHostConfig = finishPartialFieldValueHostConfig(partialIVHConfig ?? null);
        let updatedState = finishPartialFieldValueHostInstanceState(null);
        let vh = vhm.addFieldValueHostWithConfig(valueHostConfig, updatedState);    // valueHostFactory will return TestFieldValueHost
        vh.setValues(nativeValue, textValue, { validate: false, reset: true });
        return {
            services: services,
            valueHostsManager: vhm,
            config: valueHostConfig,
            state: updatedState,
            valueHost: vh as FieldValueHost,
            logger: services.loggingService as TestingLoggingService
        };
    }
    // tests initially are built around PublicifyFieldValueHost.publicify_tryReformatTextValue
    test('dataType=Number. formattingLookupKey=Currency. Input "10" expected to reformat to "$10.00"', () =>
    {
        let setup = setupForTryReformatTextValue({
            reformatTextValue: true,
            dataType: LookupKey.Number,
            formatterLookupKey: LookupKey.Currency  // will cause reformatting to happen so long as original was not formatted as a currency
        }, '10', 10);
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;

        let valueHostsCaptured: Array<FieldValueHost> = [];
        setup.valueHostsManager.onTextValueChanged = (valueHost, oldValue) =>
        {
            valueHostsCaptured.push(valueHost as FieldValueHost);
        };
        let valueHost: TestFieldValueHost = setup.valueHost as TestFieldValueHost;
        expect(() => valueHost.publicifiy_TryReformatTextValue('10', {})).not.toThrow();

        expect(valueHostsCaptured[0].getTextValue()).toBe('$10.00');
        expect(valueHostsCaptured[0].getValue()).toBe(10);
        expect(valueHostsCaptured.length).toBe(1);
        expect(logger.findMessage('Attempt to format into text value', LoggingLevel.Debug)).toBeTruthy();
        expect(logger.findMessage('Reformatting updated text value', LoggingLevel.Debug)).toBeTruthy();
    });
    test('dataType=Number. formattingLookupKey=Currency. Input "$10.00" expected to remain "$10.00"', () =>
    {
        let setup = setupForTryReformatTextValue({
            reformatTextValue: true,
            dataType: LookupKey.Number,
            formatterLookupKey: LookupKey.Currency  // will cause reformatting to happen so long as original was not formatted as a currency
        }, '$10.00', 10);
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;
        let valueHostsCaptured: Array<FieldValueHost> = [];
        setup.valueHostsManager.onTextValueChanged = (valueHost, oldValue) =>
        {
            valueHostsCaptured.push(valueHost as FieldValueHost);
        };
        let valueHost: TestFieldValueHost = setup.valueHost as TestFieldValueHost;
        expect(() => valueHost.publicifiy_TryReformatTextValue('$10.00', {})).not.toThrow();
        expect(valueHost.getTextValue()).toBe('$10.00');
        expect(valueHost.getValue()).toBe(10);
        expect(valueHostsCaptured.length).toBe(0);
        expect(logger.findMessage('Attempt to format into text value', LoggingLevel.Debug)).toBeTruthy();
        expect(logger.findMessage('same as original', LoggingLevel.Debug)).toBeTruthy();
    });
    // without formatterLookupKey, supply '10.0', it will reformat to '10'
    test('dataType=Number. No formattingLookupKey. Input "10.0" expected to reformat to "10"', () =>
    {
        let setup = setupForTryReformatTextValue({
            reformatTextValue: true,
            dataType: LookupKey.Number
        }, '10.0', 10);
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;
        let valueHostsCaptured: Array<FieldValueHost> = [];
        setup.valueHostsManager.onTextValueChanged = (valueHost, oldValue) =>
        {
            valueHostsCaptured.push(valueHost as FieldValueHost);
        };
        let valueHost: TestFieldValueHost = setup.valueHost as TestFieldValueHost;
        expect(() => valueHost.publicifiy_TryReformatTextValue('10.0', {})).not.toThrow();
        expect(valueHostsCaptured[0].getTextValue()).toBe('10');
        expect(valueHostsCaptured[0].getValue()).toBe(10);
        expect(valueHostsCaptured.length).toBe(1);
        expect(logger.findMessage('Attempt to format into text value', LoggingLevel.Debug)).toBeTruthy();
        expect(logger.findMessage('Reformatting updated text value', LoggingLevel.Debug)).toBeTruthy();
    });
    test('dataType=Number. formattingLookupKey=null, which indicates disable formatting. Input "10" expected to remain "10"', () =>
    {
        let setup = setupForTryReformatTextValue({
            reformatTextValue: true,
            dataType: LookupKey.Number,
            formatterLookupKey: null  // disables formatting even though dataType is supplied
        }, '10', 10);
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;

        let valueHostsCaptured: Array<FieldValueHost> = [];
        setup.valueHostsManager.onTextValueChanged = (valueHost, oldValue) =>
        {
            valueHostsCaptured.push(valueHost as FieldValueHost);
        };
        let valueHost: TestFieldValueHost = setup.valueHost as TestFieldValueHost;
        expect(() => valueHost.publicifiy_TryReformatTextValue('10', {})).not.toThrow();
        expect(valueHost.getTextValue()).toBe('10');
        expect(valueHost.getValue()).toBe(10);
        expect(valueHostsCaptured.length).toBe(0);
        expect(logger.findMessage('Either nativeValue is undefined or formatting is disabled.', LoggingLevel.Debug)).toBeTruthy();
    });
    test('reformatTextValue = false. dataType=Number. formattingLookupKey=Currency. No reformatting should occur', () =>
    {
        let setup = setupForTryReformatTextValue({
            reformatTextValue: false,
            dataType: LookupKey.Number,
            formatterLookupKey: LookupKey.Currency  // will cause reformatting to happen so long as original was not formatted as a currency
        }, '10', 10);
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;

        let valueHostsCaptured: Array<FieldValueHost> = [];
        setup.valueHostsManager.onTextValueChanged = (valueHost, oldValue) =>
        {
            valueHostsCaptured.push(valueHost as FieldValueHost);
        };
        let valueHost: TestFieldValueHost = setup.valueHost as TestFieldValueHost;
        expect(() => valueHost.publicifiy_TryReformatTextValue('10', {})).not.toThrow();

        expect(valueHost.getTextValue()).toBe('10');
        expect(valueHost.getValue()).toBe(10);
        expect(valueHostsCaptured.length).toBe(0);
        expect(logger.entryCount).toBe(0);
    });
    test('reformatTextValue = unassigned. Behaviors.reformatTextValue=true. dataType=Number. formattingLookupKey=Currency. Expect reformatting', () =>
    {
        let setup = setupForTryReformatTextValue({
            dataType: LookupKey.Number,
            formatterLookupKey: LookupKey.Currency  // will cause reformatting to happen so long as original was not formatted as a currency    
        }, '10', 10);
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;

        setup.valueHostsManager.behaviors.reformatTextValue = true;
        let valueHostsCaptured: Array<FieldValueHost> = [];
        setup.valueHostsManager.onTextValueChanged = (valueHost, oldValue) =>
        {
            valueHostsCaptured.push(valueHost as FieldValueHost);
        };
        let valueHost: TestFieldValueHost = setup.valueHost as TestFieldValueHost;
        expect(() => valueHost.publicifiy_TryReformatTextValue('10', {})).not.toThrow();
        expect(valueHost.getTextValue()).toBe('$10.00');
        expect(valueHost.getValue()).toBe(10);
        expect(valueHostsCaptured.length).toBe(1);
        expect(logger.findMessage('Attempt to format into text value', LoggingLevel.Debug)).toBeTruthy();
        expect(logger.findMessage('Reformatting updated text value', LoggingLevel.Debug)).toBeTruthy();
    });
    test('reformatTextValue = unassigned. Behaviors.reformatTextValue=false. dataType=Number. formattingLookupKey=Currency. Expect no reformatting', () =>
    {
        let setup = setupForTryReformatTextValue({
            dataType: LookupKey.Number,
            formatterLookupKey: LookupKey.Currency  // will cause reformatting to happen so long as original was not formatted as a currency    
        }, '10', 10);
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;

        setup.valueHostsManager.behaviors.reformatTextValue = false;
        let valueHostsCaptured: Array<FieldValueHost> = [];
        setup.valueHostsManager.onTextValueChanged = (valueHost, oldValue) =>
        {
            valueHostsCaptured.push(valueHost as FieldValueHost);
        };
        let valueHost: TestFieldValueHost = setup.valueHost as TestFieldValueHost;
        expect(() => valueHost.publicifiy_TryReformatTextValue('10', {})).not.toThrow();
        expect(valueHost.getTextValue()).toBe('10');
        expect(valueHost.getValue()).toBe(10);
        expect(valueHostsCaptured.length).toBe(0);
        expect(logger.entryCount).toBe(0);
    });
    test('reformatTextValue = unassigned. Behaviors.reformatTextValue=unassigned which means do not reformat. dataType=Number. formattingLookupKey=Currency. Expect no reformatting', () =>
    {
        let setup = setupForTryReformatTextValue({
            dataType: LookupKey.Number,
            formatterLookupKey: LookupKey.Currency  // will cause reformatting to happen so long as original was not formatted as a currency    
        }, '10', 10);
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;

        let valueHostsCaptured: Array<FieldValueHost> = [];
        setup.valueHostsManager.onTextValueChanged = (valueHost, oldValue) =>
        {
            valueHostsCaptured.push(valueHost as FieldValueHost);
        };
        setup.valueHostsManager.behaviors.reformatTextValue = undefined;
        let valueHost: TestFieldValueHost = setup.valueHost as TestFieldValueHost;
        expect(() => valueHost.publicifiy_TryReformatTextValue('10', {})).not.toThrow();
        expect(valueHost.getTextValue()).toBe('10');
        expect(valueHost.getValue()).toBe(10);
        expect(valueHostsCaptured.length).toBe(0);
        expect(logger.entryCount).toBe(0);
    });
    test('TextValue="ABC", nativeValue=undefined. DataType=Number. No formatting because nativeValue is undefined. Expect no reformatting', () =>
    {
        let setup = setupForTryReformatTextValue({
            reformatTextValue: true,
            dataType: LookupKey.Number,
            formatterLookupKey: LookupKey.Currency  // will cause reformatting to happen so long as original was not formatted as a currency    
        }, 'ABC', undefined);
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;

        let valueHostsCaptured: Array<FieldValueHost> = [];
        setup.valueHostsManager.onTextValueChanged = (valueHost, oldValue) =>
        {
            valueHostsCaptured.push(valueHost as FieldValueHost);
        };
        let valueHost: TestFieldValueHost = setup.valueHost as TestFieldValueHost;
        expect(() => valueHost.publicifiy_TryReformatTextValue('ABC', {})).not.toThrow();
        expect(valueHost.getTextValue()).toBe('ABC');
        expect(valueHost.getValue()).toBe(undefined);
        expect(logger.findMessage('Either nativeValue is undefined or formatting is disabled.', LoggingLevel.Debug)).toBeTruthy();
    });
    // behaviors.disableFormattingOnValueChange === true blocks reformatting. TextValue='10', nativeValue=10, dataType=Number, formattingLookupKey=Currency. Expect no reformatting
    test('behaviors.disableFormattingOnValueChange === true blocks reformatting. TextValue="10", nativeValue=10, dataType=Number, formattingLookupKey=Currency. Expect no reformatting', () =>
    {
        let setup = setupForTryReformatTextValue({
            reformatTextValue: true,
            dataType: LookupKey.Number,
            formatterLookupKey: LookupKey.Currency  // will cause reformatting to happen so long as original was not formatted as a currency    
        }, '10', 10);
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;

        setup.valueHostsManager.behaviors.disableFormattingOnValueChange = true;

        let valueHost: TestFieldValueHost = setup.valueHost as TestFieldValueHost;
        expect(() => valueHost.publicifiy_TryReformatTextValue('10', {})).not.toThrow();
        expect(valueHost.getTextValue()).toBe('10');
        expect(valueHost.getValue()).toBe(10);
        expect(logger.findMessage('Either nativeValue is undefined or formatting is disabled.', LoggingLevel.Debug)).toBeTruthy();
    });
    test('options.disableFormatter === true blocks reformatting. TextValue="10", nativeValue=10, dataType=Number, formattingLookupKey=Currency. Expect no reformatting', () =>
    {
        let setup = setupForTryReformatTextValue({
            reformatTextValue: true,
            dataType: LookupKey.Number,
            formatterLookupKey: LookupKey.Currency  // will cause reformatting to happen so long as original was not formatted as a currency    
        }, '10', 10);
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;

        let valueHost: TestFieldValueHost = setup.valueHost as TestFieldValueHost;
        expect(() => valueHost.publicifiy_TryReformatTextValue('10', { disableFormatter: true })).not.toThrow();
        expect(valueHost.getTextValue()).toBe('10');
        expect(valueHost.getValue()).toBe(10);
        expect(logger.findMessage('Either nativeValue is undefined or formatting is disabled.', LoggingLevel.Debug)).toBeTruthy();
    });
    // services.dataTypeFormatterService.enabled = false blocks reformatting. TextValue='10', nativeValue=10, dataType=Number, formattingLookupKey=Currency. Expect no reformatting
    test('services.dataTypeFormatterService.enabled = false blocks reformatting. TextValue="10", nativeValue=10, dataType=Number, formattingLookupKey=Currency. Expect no reformatting', () =>
    {
        let setup = setupForTryReformatTextValue({
            reformatTextValue: true,
            dataType: LookupKey.Number,
            formatterLookupKey: LookupKey.Currency  // will cause reformatting to happen so long as original was not formatted as a currency    
        }, '10', 10);
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;
        setup.services.dataTypeFormatterService.enabled = false;
        let valueHost: TestFieldValueHost = setup.valueHost as TestFieldValueHost;
        expect(() => valueHost.publicifiy_TryReformatTextValue('10', { disableFormatter: true })).not.toThrow();
        expect(valueHost.getTextValue()).toBe('10');
        expect(valueHost.getValue()).toBe(10);
        expect(logger.findMessage('Either nativeValue is undefined or formatting is disabled.', LoggingLevel.Debug)).toBeTruthy();
    });
    // register a customformatter that throws an exception. TextValue='10', nativeValue=10, dataType=Number, formattingLookupKey=Currency. Expect no reformatting and an exception to be thrown
    test('register a customformatter that throws an exception. TextValue="10", nativeValue=10, dataType=Number, formattingLookupKey=Currency. Expect no reformatting and an exception to be thrown', () =>
    {
        let setup = setupForTryReformatTextValue({
            reformatTextValue: true,
            dataType: LookupKey.Number,
            formatterLookupKey: LookupKey.Currency  // will cause reformatting to happen so long as original was not formatted as a currency    
        }, '10', 10);
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;
        class TestFormatterThatThrows implements IDataTypeFormatter
        {
            supports(dataTypeLookupKey: string, cultureId: string): boolean
            {
                return true
            }
            format(value: any, dataTypeLookupKey: string, cultureId: string): DataTypeResolution<string>
            {
                throw new Error('EXCEPTION');
            }

        }
        let dtfs = new DataTypeFormatterService();
        setup.services.dataTypeFormatterService = dtfs;
        dtfs.register(new TestFormatterThatThrows());

        let valueHost: TestFieldValueHost = setup.valueHost as TestFieldValueHost;
        expect(() => valueHost.publicifiy_TryReformatTextValue('10', {})).not.toThrow();
        expect(valueHost.getTextValue()).toBe('10');
        expect(valueHost.getValue()).toBe(10);
        expect(logger.findMessage('Attempt to format into text value', LoggingLevel.Debug)).toBeTruthy();
        expect(logger.findMessage('EXCEPTION', LoggingLevel.Error, LoggingCategory.Exception)).toBeTruthy();
    });

    // now a few full setTextValue tests using happy paths based on the previous tests
    test('setTextValue with reformatTextValue=true, dataType=Number, formattingLookupKey=Currency. Input "10" expected to reformat to "$10.00"', () =>
    {
        let setup = setupForTryReformatTextValue({
            reformatTextValue: true,
            dataType: LookupKey.Number,
            formatterLookupKey: LookupKey.Currency  // will cause reformatting to happen so long as original was not formatted as a currency    
        }, undefined, undefined);
        registerDataTypeParsers(setup.services.dataTypeParserService);
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;
        expect(() => setup.valueHost.setTextValue('10', { validate: false })).not.toThrow();

        expect(setup.valueHost.getTextValue()).toBe('$10.00');
        expect(setup.valueHost.getValue()).toBe(10);
        expect(logger.findMessage('Attempt to format into text value', LoggingLevel.Debug)).toBeTruthy();
        expect(logger.findMessage('Reformatting updated text value', LoggingLevel.Debug)).toBeTruthy();
    });
    test('setTextValue with reformatTextValue=true, dataType=Number, formattingLookupKey=Currency. Input "$10.00" expected to remain "$10.00"', () =>
    {
        let setup = setupForTryReformatTextValue({
            reformatTextValue: true,
            dataType: LookupKey.Number,
            formatterLookupKey: LookupKey.Currency,  // will cause reformatting to happen so long as original was not formatted as a currency
            parserLookupKey: LookupKey.Currency  // will cause parsing to happen so long as original was not formatted as a currency
        }, undefined, undefined);
        registerDataTypeParsers(setup.services.dataTypeParserService);
     
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;
        expect(() => setup.valueHost.setTextValue('$10.00', { validate: false })).not.toThrow();

        expect(setup.valueHost.getTextValue()).toBe('$10.00');
        expect(setup.valueHost.getValue()).toBe(10);
        expect(logger.findMessage('Attempt to format into text value', LoggingLevel.Debug)).toBeTruthy();
        expect(logger.findMessage('same as original', LoggingLevel.Debug)).toBeTruthy();
    });
    test('setTextValue with reformatTextValue=true, dataType=Number, formattingLookupKey=null. Input "10" expected to remain "10"', () =>
    {
        let setup = setupForTryReformatTextValue({
            reformatTextValue: true,
            dataType: LookupKey.Number,
            formatterLookupKey: null  // disables formatting even though dataType is supplied
        }, undefined, undefined);
        registerDataTypeParsers(setup.services.dataTypeParserService);
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;
        expect(() => setup.valueHost.setTextValue('10', { validate: false })).not.toThrow();
        logger.toConsole();
        expect(setup.valueHost.getTextValue()).toBe('10');
        expect(setup.valueHost.getValue()).toBe(10);
        expect(logger.findMessage('Either nativeValue is undefined or formatting is disabled.', LoggingLevel.Debug)).toBeTruthy();
    });
});

describe('FieldValueHost.setValues with getTextValue and getValue to check result', () => {
    test('Text value of "10", Value of 10, options is undefined. Sets both values, IsChanged = true, and does not validate', () => {
        let setup = setupFieldValueHost();

        expect(() => setup.valueHost.setValues(10, "10")).not.toThrow();
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.NeedsValidation);
        expect(setup.valueHost.isChanged).toBe(true);
        expect(setup.valueHost.getValue()).toBe(10);
        expect(setup.valueHost.getTextValue()).toBe("10");

        let capturedState = restoreCapturedState(setup.valueHostsManager);
        let valueHostState = capturedState.vh[0] as FieldValueHostInstanceState;
        expect(valueHostState.value).toBe(10);
        expect(valueHostState.textValue).toBe("10");
        expect(valueHostState.changeCounter).toBe(1);

        expect(setup.valueHost.getInjectedError()).toBeNull();
    });
    test('Text value of "10", Value of 10, options is empty object. Sets both values, IsChanged = true, and does not validate', () => {
        let setup = setupFieldValueHost();

        expect(() => setup.valueHost.setValues(10, "10", {})).not.toThrow();
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.NeedsValidation);
        expect(setup.valueHost.isChanged).toBe(true);
        expect(setup.valueHost.getValue()).toBe(10);
        expect(setup.valueHost.getTextValue()).toBe("10");

        let capturedState = restoreCapturedState(setup.valueHostsManager);
        let valueHostState = capturedState.vh[0] as FieldValueHostInstanceState;
        expect(valueHostState.value).toBe(10);
        expect(valueHostState.textValue).toBe("10");
        expect(valueHostState.changeCounter).toBe(1);
    });
    test('Text value of "10", Value of 10, options is null. Sets both values, IsChanged = true, and does not validate', () => {
        let setup = setupFieldValueHost();

        expect(() => setup.valueHost.setValues(10, "10", null!)).not.toThrow();
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.NeedsValidation);
        expect(setup.valueHost.isChanged).toBe(true);
        expect(setup.valueHost.getValue()).toBe(10);
        expect(setup.valueHost.getTextValue()).toBe("10");
        
        let capturedState = restoreCapturedState(setup.valueHostsManager);
        let valueHostState = capturedState.vh[0] as FieldValueHostInstanceState;
        expect(valueHostState.value).toBe(10);
        expect(valueHostState.textValue).toBe("10");
        expect(valueHostState.changeCounter).toBe(1);
    });
    test('Text value of "10", Value of 10, options is { validate: false }. Sets both values, IsChanged = true, and does not validate', () => {
        let setup = setupFieldValueHost();

        expect(() => setup.valueHost.setValues(10, "10", { validate: false })).not.toThrow();
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.NeedsValidation);
        expect(setup.valueHost.isChanged).toBe(true);
        expect(setup.valueHost.getValue()).toBe(10);
        expect(setup.valueHost.getTextValue()).toBe("10");
        
        let capturedState = restoreCapturedState(setup.valueHostsManager);
        let valueHostState = capturedState.vh[0] as FieldValueHostInstanceState;
        expect(valueHostState.value).toBe(10);
        expect(valueHostState.textValue).toBe("10");
        expect(valueHostState.changeCounter).toBe(1);
    });
    test('Text value of "10", Value of 10, options is { validate: true }. Values match the Number data type and validate', () => {
        let setup = setupFieldValueHost({ dataType: LookupKey.Number });

        expect(() => setup.valueHost.setValues(10, "10", { validate: true })).not.toThrow();
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.Valid);
        expect(setup.valueHost.getIssuesFound()).toBeNull();
        expect(setup.valueHost.isChanged).toBe(true);
        expect(setup.valueHost.getValue()).toBe(10);
        expect(setup.valueHost.getTextValue()).toBe("10");

        let capturedState = restoreCapturedState(setup.valueHostsManager);
        let valueHostState = capturedState.vh[0] as FieldValueHostInstanceState;
        expect(valueHostState.value).toBe(10);
        expect(valueHostState.textValue).toBe("10");
        expect(valueHostState.status).toBe(ValidationStatus.Valid);
        expect(valueHostState.changeCounter).toBe(1);
    });
    // Calls both onValueChanged and onTextValueChanged callbacks when both are set. The callbacks are called when the value changes. The callbacks are not called when the value does not change.
    test('Calls both onValueChanged and onTextValueChanged callbacks when both are set', () =>
    {
        let setup = setupFieldValueHost();
        let valueChangedHosts: Array<FieldValueHost> = [];
        setup.valueHostsManager.onValueChanged = (valueHost, oldValue) =>
        {
            valueChangedHosts.push(valueHost as FieldValueHost);
        }
        let textValueChangedHosts: Array<FieldValueHost> = [];
        setup.valueHostsManager.onTextValueChanged = (valueHost, oldValue) =>
        {
            textValueChangedHosts.push(valueHost as FieldValueHost);
        }
        expect(() => setup.valueHost.setValues(10, "10", { validate: true })).not.toThrow();
        expect(valueChangedHosts.length).toBe(1);
        expect(valueChangedHosts[0].getValue()).toBe(10);
        expect(valueChangedHosts[0].getTextValue()).toBe("10");
        expect(textValueChangedHosts[0].getValue()).toBe(10);
        expect(textValueChangedHosts[0].getTextValue()).toBe("10");
    });

    test('injectedError supplied and is saved when native value is undefined', () => {
        let setup = setupFieldValueHost();

        expect(() => setup.valueHost.setValues(undefined, "ABC", { injectedError: { errorMessage: 'ERROR' } })).not.toThrow();
        expect(setup.valueHost.getInjectedError()).toEqual({ errorMessage: 'ERROR' });
        expect(setup.valueHost.isChanged).toBe(true);
    });
    test('injectedError supplied but is saved when native value is defined', () => {
        let setup = setupFieldValueHost();

        expect(() => setup.valueHost.setValues(10, "10", { injectedError: { errorMessage: 'ERROR' } })).not.toThrow();
        expect(setup.valueHost.getInjectedError()).toEqual({ errorMessage: 'ERROR' });
        expect(setup.valueHost.isChanged).toBe(true);
    });
    test('injectedError supplied in first call but not in second does not have first injected error', () => {
        let setup = setupFieldValueHost();

        expect(() => setup.valueHost.setValues(undefined, undefined, { injectedError: { errorMessage: 'ERROR' } })).not.toThrow();
        setup.valueHost.setValues(10, "10");
        expect(setup.valueHost.getInjectedError()).toBeNull();
    });
    test('injectedError supplied in first call but not in second does not have first injected error', () =>
    {
        let setup = setupFieldValueHost();

        expect(() => setup.valueHost.setValues(undefined, undefined, { injectedError: { errorMessage: 'ERROR' } })).not.toThrow();
        setup.valueHost.setValues(10, "10", { injectedError: { errorMessage: 'ERROR2' } });
        expect(setup.valueHost.getInjectedError()).toEqual({ errorMessage: 'ERROR2' });
    });    
    test('injectedError and Reset supplied; injectedError wins because they are mutually exclusive, while reset still marks as unchanged', () => {
        let setup = setupFieldValueHost();

        setup.valueHost.setValues(10, "10", { injectedError: { errorMessage: 'ERROR' }, reset: true });
        expect(setup.valueHost.getInjectedError()).toEqual({ errorMessage: 'ERROR' });
        expect(setup.valueHost.isChanged).toBe(false);
    });
    test('Reset without injectedError clears a previously stored injectedError and marks as unchanged', () => {
        let setup = setupFieldValueHost();

        setup.valueHost.setValues(10, "10", { injectedError: { errorMessage: 'ERROR' } });
        expect(setup.valueHost.getInjectedError()).not.toBeNull();
        setup.valueHost.setValues(10, "10", { reset: true });
        expect(setup.valueHost.getInjectedError()).toBeNull();
        expect(setup.valueHost.isChanged).toBe(false);
    });
    test('Log call when Level=Debug.', () => {
        const initialValue = 'A';
        const finalValue = 'B';
        let setup = setupFieldValueHost({}, { value: initialValue } );
        setup.services.loggingService.minLevel = LoggingLevel.Debug;
        let testItem = setup.valueHost;
        testItem.setValues(finalValue, ' B ');
        let logger = setup.services.loggingService as TestingLoggingService;
        expect(logger.findMessage('setValues\\("B", " B "\\)', LoggingLevel.Debug, null)).toBeTruthy();
    });
    test('isEnabled=false will not change the value.', () => {
        const initialValue = 'A';
        const finalValue = 'B';
        let setup = setupFieldValueHost({}, { value: initialValue } );
        setup.services.loggingService.minLevel = LoggingLevel.Debug;
        let testItem = setup.valueHost;
        testItem.setEnabled(false);
        testItem.setValues(finalValue, " B ");
        expect(testItem.getValue()).toBeUndefined();
        expect(testItem.getTextValue()).toBeUndefined();
        let logger = setup.services.loggingService as TestingLoggingService;
        expect(logger.findMessage('ValueHost "Field1" disabled.', LoggingLevel.Warn, null)).toBeTruthy();
        expect(logger.findMessage('overrideDisabled', LoggingLevel.Info, null)).toBeNull();
        testItem.setEnabled(true);
        expect(testItem.getValue()).toBe(initialValue);
        expect(testItem.getTextValue()).toBeUndefined();
    });
    test('isEnabled=false will change the value when option.overrideDisabled=true.', () => {
        const initialValue = 'A';
        const finalValue = 'B';
        let setup = setupFieldValueHost({}, { value: initialValue } );
        setup.services.loggingService.minLevel = LoggingLevel.Debug;
        let testItem = setup.valueHost;
        testItem.setEnabled(false);
        testItem.setValues(finalValue, " B ", { overrideDisabled: true });
        expect(testItem.getValue()).toBeUndefined();
        expect(testItem.getTextValue()).toBeUndefined();
        let logger = setup.services.loggingService as TestingLoggingService;
        expect(logger.findMessage('overrideDisabled', LoggingLevel.Info, null)).toBeTruthy();
        expect(logger.findMessage('ValueHost "Field1" disabled.', LoggingLevel.Warn, null)).toBeNull();
        testItem.setEnabled(true);
        expect(testItem.getValue()).toBe(finalValue);
        expect(testItem.getTextValue()).toBe(" B ");
    });    
});

describe('FieldValueHost using FieldValueHostConfig.formatterLookupKey features with setValue()', () =>
{
    // setValue has been tested without any formatter options. Now to handle
    // config.formatterLookupKey.
    // When either is provided, setValue will defer to setValues(nativeValue, textValue, options)
    // and tests should confirm that both the native value and text value are set correctly.
    // Tests include logging with Level=Debug to confirm that the formatter is being used 
    // and that the text value is being set correctly.
    // setValue's options includes option.disableFormatter which when true will disable the formatter 
    // and continue using setValue().
    
    // Create some test cases
    // 1. formatterLookupKey is provided and registered, and setValue is called with a native value. Confirm that the text value is set correctly using the formatter.
    // 2. option.disableFormatter=true is provided in setValue's options, and confirm that the formatter is not used and the text value is not set.
    // 3. formatterLookupKey=null is provided in setValue's options, and confirm that the formatter is not used and the text value is not set.
    // 4. formatterLookupKey is provided but not registered, and setValue is called with a native value. Confirm that an error is thrown.
    // 5. behaviors.disableFormattingOnValueChange=true disables formatting, resulting in just updating native value but no change to text value.
     
    test('formatterLookupKey is provided and registered, and setValue is called with a native value. Confirm that the text value is set correctly using the formatter.', () =>
    {
        // setupFieldValueHost will configure all built-in formatters, so we can use LookupKey.Number
        let setup = setupFieldValueHost({
            name: 'Field1',
            dataType: LookupKey.Number,
            formatterLookupKey: LookupKey.Number
        });
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;
        setup.valueHost.setValue(123);

        expect(setup.valueHost.getTextValue()).toBe('123');
        expect(setup.valueHost.getValue()).toBe(123);
        expect(logger.findMessage('Attempt to format into text value', LoggingLevel.Debug)).toBeTruthy();
        expect(logger.findMessage('Formatter used', LoggingLevel.Debug)).toBeTruthy();
    });
    test('option.disableFormatter=true is provided in setValue\'s options, and confirm that the formatter is not used and the text value is not set.', () =>
    {
        let setup = setupFieldValueHost({
            name: 'Field1',
            dataType: LookupKey.Number,
            formatterLookupKey: LookupKey.Number
        });
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;
        setup.valueHost.setValue(123, <FieldValueHostSetValueOptions> { disableFormatter: true });
        expect(setup.valueHost.getTextValue()).toBeUndefined();
        expect(setup.valueHost.getValue()).toBe(123);
        expect(logger.findMessage('option.disableFormatter=true', LoggingLevel.Debug)).toBeTruthy();
    });
    test('formatterLookupKey is provided but not registered, and setValue is called with a native value. Confirm that an error is thrown.', () =>
    {
        let setup = setupFieldValueHost({
            name: 'Field1',
            dataType: LookupKey.Number,
            formatterLookupKey: 'NonExistentFormatter'
        });
        expect(() => setup.valueHost.setValue(123)).toThrow(/No DataTypeFormatter for LookupKey/);
    });
    test('behaviors.disableFormattingOnValueChange=true disables formatting, resulting in just updating native value but no change to text value.', () =>
    {
        let setup = setupFieldValueHost({
            name: 'Field1',
            dataType: LookupKey.Number,
            formatterLookupKey: LookupKey.Number
        });
        setup.valueHostsManager.behaviors.disableFormattingOnValueChange = true;
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;
        setup.valueHost.setValue(123);
        expect(setup.valueHost.getTextValue()).toBeUndefined();
        expect(setup.valueHost.getValue()).toBe(123);
        expect(logger.findMessage('behaviors.disableFormattingOnValueChange=true', LoggingLevel.Debug)).toBeTruthy();
    });
    // service.isActive() is false (DataTypeFormatterService.enabled=false), and setValue is called with a native value. Confirm that the formatter is not used and the text value is not set.
    test('service.isActive() is false (DataTypeFormatterService.enabled=false), and setValue is called with a native value. Confirm that the formatter is not used and the text value is not set.', () =>
    {
        let setup = setupFieldValueHost({
            name: 'Field1',
            dataType: LookupKey.Number,
            formatterLookupKey: LookupKey.Number
        });
        setup.services.dataTypeFormatterService.enabled = false;
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;
        setup.valueHost.setValue(123);
        expect(setup.valueHost.getTextValue()).toBeUndefined();
        expect(setup.valueHost.getValue()).toBe(123);
        expect(logger.findMessage('Attempt to format into text value', LoggingLevel.Debug)).toBeFalsy();
    });

    // let's focus on the ValueHostsManager.onValueChanged callback to be sure its called in the normal case
    test('ValueHostsManager.onValueChanged callback is called when setValues is called', () =>
    {
        let setup = setupFieldValueHost({
            name: 'Field1',
            dataType: LookupKey.Number,
            formatterLookupKey: LookupKey.Number
        });
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;

        let valHostsThatChanged: Array<FieldValueHost> = [];
        setup.valueHostsManager.onValueChanged = (valueHost, validateResult) =>
        {
            valHostsThatChanged.push(valueHost as FieldValueHost);
        };
        setup.valueHost.setValue(10);

        expect(valHostsThatChanged.length).toBe(1);
        expect(valHostsThatChanged[0]).toBeInstanceOf(FieldValueHost);
        expect(valHostsThatChanged[0].getValue()).toBe(10);
        expect(valHostsThatChanged[0].getTextValue()).toBe("10");
        expect(logger.findMessage('Formatter used', LoggingLevel.Debug)).toBeTruthy();
        expect(logger.findMessage('notifyOtherValueHostsOfValueChange', LoggingLevel.Debug)).toBeTruthy();
    });
    test('ValueHostsManager.onTextValueChanged callback is called when setValues is called', () =>
    {
        let setup = setupFieldValueHost({
            name: 'Field1',
            dataType: LookupKey.Number,
            formatterLookupKey: LookupKey.Number
        });
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;
        let valHostsThatTextChanged: Array<FieldValueHost> = [];
        setup.valueHostsManager.onTextValueChanged = (valueHost, validateResult) =>
        {
            valHostsThatTextChanged.push(valueHost as FieldValueHost);
        };
        setup.valueHost.setValue(10);

        expect(valHostsThatTextChanged.length).toBe(1);
        expect(valHostsThatTextChanged[0]).toBeInstanceOf(FieldValueHost);
        expect(valHostsThatTextChanged[0].getValue()).toBe(10);
        expect(valHostsThatTextChanged[0].getTextValue()).toBe("10");

        expect(logger.findMessage('Formatter used', LoggingLevel.Debug)).toBeTruthy();
        expect(logger.findMessage('notifyOtherValueHostsOfValueChange', LoggingLevel.Debug)).toBeTruthy();
    });
    test('ValueHostsManager.onValueHostValidationStateChanged callback is called when setValues is called', () =>
    {
        let setup = setupFieldValueHost({
            name: 'Field1',
            dataType: LookupKey.Number,
            formatterLookupKey: LookupKey.Number
        });
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;
        let valHostsThatValidated: Array<FieldValueHost> = [];
        setup.valueHostsManager.onValueHostValidationStateChanged = (valueHost, validateResult) =>
        {
            valHostsThatValidated.push(valueHost as FieldValueHost);
        };

        setup.valueHost.setValue(10);
        expect(valHostsThatValidated.length).toBe(1);
        expect(valHostsThatValidated[0]).toBeInstanceOf(FieldValueHost);

        expect(logger.findMessage('Formatter used', LoggingLevel.Debug)).toBeTruthy();
        expect(logger.findMessage('notifyOtherValueHostsOfValueChange', LoggingLevel.Debug)).toBeTruthy();
    });
    // when formatterLookupKey=null, does not format and logs 'Did not format'
    test('when formatterLookupKey=null, does not format and logs "formatterLookupKey=null"', () =>
    {
        let setup = setupFieldValueHost({
            name: 'Field1',
            dataType: LookupKey.Number,
            formatterLookupKey: null
        });
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;

        setup.valueHost.setValue(10);
        expect(setup.valueHost.getTextValue()).toBeUndefined();
        expect(logger.findMessage('formatterLookupKey=null', LoggingLevel.Debug)).toBeTruthy();
    });
    // both formatterLookupKey and dataType config options are undefined. Logs 'No lookupKey supplied'
    test('both formatterLookupKey and dataType config options are undefined. Logs "No lookupKey supplied"', () =>
    {
        let setup = setupFieldValueHost({
            name: 'Field1',
            dataType: undefined,
            formatterLookupKey: undefined
        });
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;
        setup.valueHost.setValue(10);
        expect(setup.valueHost.getTextValue()).toBeUndefined();
        expect(logger.findMessage('No lookupKey supplied', LoggingLevel.Debug)).toBeTruthy();
    });
    class FormatterThrows implements IDataTypeFormatter
    {
        supports(dataTypeLookupKey: string, cultureId: string): boolean
        {
            return true
        }
        format(value: any, dataTypeLookupKey: string, cultureId: string): DataTypeResolution<string>
        {
            throw new CodingError('EXCEPTION');
        }
    }

    test('Formatter throws', () =>
    {
        let setup = setupFieldValueHost({
            name: 'Field1',
            dataType: LookupKey.Number,
            formatterLookupKey: 'FormatterThrows'   
        });
        setup.services.dataTypeFormatterService.register(new FormatterThrows());
        setup.services.loggingService.minLevel = LoggingLevel.Debug;
        const errorMsg = 'EXCEPTION';
        let regex = new RegExp(errorMsg);
        expect(() => setup.valueHost.setValue(10)).toThrow(regex);
        expect(setup.valueHost.getValue()).toBeUndefined();
        expect(setup.valueHost.getTextValue()).toBeUndefined();
        let logger = setup.services.loggingService as TestingLoggingService;
        expect(logger.findMessage('Attempt to format into text value', LoggingLevel.Debug,
            null)).toBeTruthy();
        expect(logger.findMessage(errorMsg, LoggingLevel.Error,
            LoggingCategory.Exception)).toBeTruthy();        
    });
    // demonstrate setValues and setTextValue do not use the formatter
    test('setValues does not use the formatter', () =>
    {
        let setup = setupFieldValueHost({
            name: 'Field1',
            dataType: LookupKey.Number,
            formatterLookupKey: LookupKey.Currency    
        });
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;
        setup.valueHost.setValues(10, '20');    // this text value is definitely not what the formatter would produce, but setValues does not use the formatter
        expect(setup.valueHost.getTextValue()).toBe('20');
        expect(setup.valueHost.getValue()).toBe(10);
        expect(logger.findMessage('Attempt to format into text value', LoggingLevel.Debug,
            null)).toBeNull();
    });
    test('setTextValue does not use the formatter', () =>
    {
        let setup = setupFieldValueHost({
            name: 'Field1',
            dataType: LookupKey.Number,
            formatterLookupKey: LookupKey.Currency
        });
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;
        setup.valueHost.setTextValue('20');
        expect(setup.valueHost.getTextValue()).toBe('20');  // if the formatter was used, it would have been '$20.00' or similar
        expect(setup.valueHost.getValue()).toBeUndefined();
        expect(logger.findMessage('Attempt to format into text value', LoggingLevel.Debug,
            null)).toBeNull();
    });
});

// A field owns the native-type guard and may attach additional rules for its Lookup Key.
describe('FieldValueHost.validate uses autogenerated DataTypeCheck condition', () => {
    test('No conditions at all. DataTypeCheckCondition gets added', () => {
        let ivConfigs: Array<Partial<ValidatorConfig>> = [
        ];
        let state: Partial<FieldValueHostInstanceState> = {};
        let setup = setupFieldValueHostForValidate(ivConfigs, state);
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Info;
        setup.services.dataTypeCheckExtensionService.enabled = true;
        (setup.services.errorMessagesService as ErrorMessagesService).registerErrorMessage(ConditionType.DataTypeCheck, null, {
            '*': 'Error Found'
        });

        let onValStateChanged: ValueHostValidationState | null = null;
        setup.valueHostsManager.onValueHostValidationStateChanged = (valueHost, validateResult) => {
            onValStateChanged = validateResult;
        };
        setup.valueHost.setValues(123, 'ABC');   // incompatible with the String data type
        expect(onValStateChanged).toEqual(
            <ValueHostValidationState>{
                status: ValidationStatus.NeedsValidation,
                issuesFound: null,
                isValid: true,
                doNotSave: true,
                asyncProcessing: false,
                corrected: false,
            });           
        setup.valueHost.validate();
        expect(onValStateChanged).toEqual(
            <ValueHostValidationState>{
                issuesFound: [{
                    errorCode: ConditionType.DataTypeCheck,
                    valueHostName: 'Field1',
                    type: IssueType.IllegalInput,
                    severity: ValidationSeverity.Severe,    // due to DataTypeCheck
                    errorMessage: 'Error Found',
                    summaryMessage: 'Error Found',
                    doNotSave: true
                }],
                isValid: false,
                doNotSave: true,
                asyncProcessing: false,
                status: ValidationStatus.Invalid,
                corrected: false
            }
        );        

        expect(logger.findMessage('Condition for Data Type Check', LoggingLevel.Info, LoggingCategory.Result)).toBeTruthy();
    });
    test('1 condition exists and it is not a DataTypeCheck category. DataTypeCheckCondition gets added', () => {
        let ivConfigs: Array<Partial<ValidatorConfig>> = [
            {
                conditionConfig: {
                    conditionType: AlwaysMatchesConditionType
                }
            }
        ];
        let state: Partial<FieldValueHostInstanceState> = {};
        let setup = setupFieldValueHostForValidate(ivConfigs, state);
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Info;
        setup.services.dataTypeCheckExtensionService.enabled = true;
        (setup.services.errorMessagesService as ErrorMessagesService).registerErrorMessage(ConditionType.DataTypeCheck, null, {
            '*': 'Error Found'
        });

        let onValStateChanged: ValueHostValidationState | null = null;
        setup.valueHostsManager.onValueHostValidationStateChanged = (valueHost, validateResult) => {
            onValStateChanged = validateResult;
        };
        setup.valueHost.setValues(123, 'ABC');   // incompatible with the String data type
        expect(onValStateChanged).toEqual(
            <ValueHostValidationState>{
                status: ValidationStatus.NeedsValidation,
                issuesFound: null,
                isValid: true,
                doNotSave: true,
                asyncProcessing: false,
                corrected: false,
            });           
        setup.valueHost.validate();
        expect(onValStateChanged).toEqual(
            <ValueHostValidationState>{
                issuesFound: [{
                    errorCode: ConditionType.DataTypeCheck,
                    valueHostName: 'Field1',
                    type: IssueType.IllegalInput,
                    severity: ValidationSeverity.Severe,    // due to DataTypeCheck
                    errorMessage: 'Error Found',
                    summaryMessage: 'Error Found',
                    doNotSave: true
                }],
                isValid: false,
                doNotSave: true,
                asyncProcessing: false,
                status: ValidationStatus.Invalid,
                corrected: false
            }
        );


        expect(logger.findMessage('Condition for Data Type Check', LoggingLevel.Info, LoggingCategory.Result)).toBeTruthy();
    });
    test('1 condition and it is an actual DataTypeCheckCondition. No DataTypeCheckCondition gets added.', () => {
        let ivConfigs: Array<Partial<ValidatorConfig>> = [
            {
                conditionConfig: {
                    conditionType: ConditionType.DataTypeCheck
                },
                errorMessage: null, // so we can use ErrorMessagesService
                summaryMessage: null
            }
        ];
        let state: Partial<FieldValueHostInstanceState> = {};
        let setup = setupFieldValueHostForValidate(ivConfigs, state);
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Info;
        setup.services.dataTypeCheckExtensionService.enabled = true;
        (setup.services.errorMessagesService as ErrorMessagesService).registerErrorMessage(ConditionType.DataTypeCheck, null, {
            '*': 'Error Found'
        });

        let onValStateChanged: ValueHostValidationState | null = null;
        setup.valueHostsManager.onValueHostValidationStateChanged = (valueHost, validateResult) => {
            onValStateChanged = validateResult;
        };
        setup.valueHost.setValues(123, 'ABC');   // incompatible with the String data type
        expect(onValStateChanged).toEqual(
            <ValueHostValidationState>{
                status: ValidationStatus.NeedsValidation,
                issuesFound: null,
                isValid: true,
                doNotSave: true,
                asyncProcessing: false,
                corrected: false,
            });           
        setup.valueHost.validate();
        expect(onValStateChanged).toEqual(
            <ValueHostValidationState>{
                issuesFound: [{
                    errorCode: ConditionType.DataTypeCheck,
                    valueHostName: 'Field1',
                    type: IssueType.IllegalInput,
                    severity: ValidationSeverity.Severe,
                    errorMessage: 'Error Found',
                    summaryMessage: 'Error Found',
                    doNotSave: true
                }],
                isValid: false,
                doNotSave: true,
                asyncProcessing: false,
                status: ValidationStatus.Invalid,
                corrected: false
            }
        );        

        expect(logger.findMessage('Added DataTypeCheck Condition for Data Type Check', LoggingLevel.Info, LoggingCategory.Result)).toBeNull();
    });

    test('1 condition has ConditionCategory=DataTypeCheck. A separate DataTypeCheckCondition is added.', () => {
        let ivConfigs: Array<Partial<ValidatorConfig>> = [
            {
                conditionConfig: <RegExpConditionConfig>{
                    conditionType: ConditionType.RegExp,
                    expressionAsString: '^A$', // will match only "A" and we will supply "ABC"
                    category: ConditionCategory.DataTypeCheck
                },
                errorMessage: null, // so we can use ErrorMessagesService
                summaryMessage: null
            }
        ];
        let state: Partial<FieldValueHostInstanceState> = {};
        let setup = setupFieldValueHostForValidate(ivConfigs, state);
        (setup.services.conditionFactory as ConditionFactory).register<RegExpConditionConfig>(
            ConditionType.RegExp, (config) => new RegExpCondition(config));
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Info;
        setup.services.dataTypeCheckExtensionService.enabled = true;
        (setup.services.errorMessagesService as ErrorMessagesService).registerErrorMessage(ConditionType.RegExp, null, {
            '*': 'Error Found'
        });
        let onValStateChanged: ValueHostValidationState | null = null;
        setup.valueHostsManager.onValueHostValidationStateChanged = (valueHost, validateResult) => {
            onValStateChanged = validateResult;
        };
        setup.valueHost.setValues('ABC', 'ABC');   // will violate the regexp
        expect(onValStateChanged).toEqual(
            <ValueHostValidationState>{
                status: ValidationStatus.NeedsValidation,
                issuesFound: null,
                isValid: true,
                doNotSave: true,
                asyncProcessing: false,
                corrected: false,
            });           
        setup.valueHost.validate();
        expect(onValStateChanged).toEqual(
            <ValueHostValidationState>{
                issuesFound: [{
                    errorCode: ConditionType.RegExp,
                    valueHostName: 'Field1',
                    severity: ValidationSeverity.Severe,    // due to regexp
                    errorMessage: 'Error Found',
                    summaryMessage: 'Error Found',
                    doNotSave: true
                }],
                isValid: false,
                doNotSave: true,
                asyncProcessing: false,
                status: ValidationStatus.Invalid,
                corrected: false
            }
        );        

        expect(logger.findMessage('Added DataTypeCheck Condition for Data Type Check', LoggingLevel.Info, LoggingCategory.Result)).toBeTruthy();
    });
    test('Register a DataTypeCheckCondition for PhoneNumber and ensure it gets autogenerated and used', () => {
        const phoneNumberLookupKey = 'PhoneNumber';
        const phoneNumberConditionType = 'PhoneNumber';
        class PhoneNumberDataTypeCheckExtension implements IDataTypeCheckExtension {
            supportsValue(dataTypeLookupKey: string): boolean {
                return dataTypeLookupKey === phoneNumberLookupKey;
            }
            createConditions(valueHost: IFieldValueHost, dataTypeLookupKey: string, conditionFactory: IConditionFactory): Array<ICondition> {
                return [new RegExpCondition({
                    conditionType: phoneNumberConditionType,
                    expression: /^\d\d\d \d\d\d\-\d{4}$/, // ### ###-####
                    valueHostName: null
                })];
            }

        }
        let services = new MockJivsServices(true, true);
        let logger = services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Info;
        services.lookupKeyFallbackService.register(phoneNumberLookupKey, LookupKey.String);
        services.dataTypeCheckExtensionService.enabled = true;
        (services.dataTypeCheckExtensionService as DataTypeCheckExtensionService).
            register(new PhoneNumberDataTypeCheckExtension());

        (services.errorMessagesService as ErrorMessagesService).
            registerErrorMessage(phoneNumberConditionType, null,
                {
                    '*': 'Error Found'
                });

        let configs: Array<ValueHostConfig> = [
            <FieldValueHostConfig>{
                valueHostType: ValueHostType.Field,
                name: 'Field1',
                dataType: phoneNumberLookupKey,
                validatorConfigs: []
            }
        ];

        let onValStateChanged: ValueHostValidationState | null = null;        
        let vmConfig: ValueHostsManagerConfig = {
            services: services,
            valueHostConfigs: configs,
        };
        let vhm = new ValueHostsManager(vmConfig);
        vhm.onValueHostValidationStateChanged = (valueHost, validateResult) => {
                onValStateChanged = validateResult;
            }
        let vh = vhm.getValueHost('Field1') as FieldValueHost;     
        vh.setValues('ABC', 'ABC');   // will violate the regexp
        expect(onValStateChanged).toEqual(
            <ValueHostValidationState>{
                status: ValidationStatus.NeedsValidation,
                issuesFound: null,
                isValid: true,
                doNotSave: true,
                asyncProcessing: false,
                corrected: false,
            });        
        
        vh.validate();
        expect(onValStateChanged).toEqual(
            <ValueHostValidationState>{
                issuesFound: [{
                    errorCode: phoneNumberConditionType,
                    valueHostName: 'Field1',
                    severity: ValidationSeverity.Severe, // due to regexp
                    errorMessage: 'Error Found',
                    summaryMessage: 'Error Found',
                    doNotSave: true
                }],
                isValid: false,
                doNotSave: true,
                asyncProcessing: false,
                status: ValidationStatus.Invalid,
                corrected: false
            });        

        expect(logger.findMessage('PhoneNumber Condition for Data Type Check', LoggingLevel.Info)).toBeTruthy();
    });
    // test built-in registered generators
    // IntegerDataTypeCheckExtension by using LookupKey.Integer
    test('IntegerDataTypeCheckExtension is registered and supports LookupKey.Integer', () => {
        
        let setup = setupFieldValueHost({
            name: 'Field1',
            dataType: LookupKey.Integer
        });
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Info;
        setup.services.dataTypeCheckExtensionService.enabled = true;
        setup.services.dataTypeCheckExtensionService.register(new IntegerDataTypeCheckExtension());
        expect(setup.services.dataTypeCheckExtensionService.find(LookupKey.Integer)).toBeInstanceOf(IntegerDataTypeCheckExtension);
        
        (setup.services.errorMessagesService as ErrorMessagesService).registerErrorMessage(
            ConditionType.Integer, LookupKey.Integer, {
            '*': 'Error Found as Integer'
        });

        let onValStateChanged: ValueHostValidationState | null = null;
        setup.valueHostsManager.onValueHostValidationStateChanged = (valueHost, validateResult) =>
        {
            onValStateChanged = validateResult;
        };
        // Using decimals instead of strings because string into LookupKey integer
        // violates the DataTypeCheckCondition which is also added.
        // IntegerDataTypeCheckExtension takes on the case where we have a number, but not an integer
        setup.valueHost.setValues(1.5, '1.5');   // will violate IntegerDataTypeCheckExtension
        setup.valueHost.validate();
        expect(onValStateChanged).toEqual(
            <ValueHostValidationState> {
                issuesFound: [{
                    errorCode: ConditionType.Integer,
                    valueHostName: 'Field1',
                    severity: ValidationSeverity.Severe,    // due to DataTypeCheck
                    errorMessage: 'Error Found as Integer',
                    summaryMessage: 'Error Found as Integer',
                    doNotSave: true
                }],
                isValid: false,
                doNotSave: true,
                asyncProcessing: false,
                status: ValidationStatus.Invalid,
                corrected: false
            }
        );

        expect(logger.findMessage('Condition for Data Type Check', LoggingLevel.Info, LoggingCategory.Result)).toBeTruthy();

    });

    // use registerDataType('email', regexp for email)
    test('registerDataType for email works correctly', () =>
    {
        const lookupKey = 'Email';
        const regexp = /^([\w\.!#\$%\-+.'_]+@[A-Za-z0-9\-]+(\.[A-Za-z0-9\-]{2,})+)/i;
        let setup = setupFieldValueHost({
            name: 'Field1',
            dataType: lookupKey
        });
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Info;
        // Email values are strings; the regular expression checks their format separately.
        setup.services.lookupKeyFallbackService.register(lookupKey, LookupKey.String);
        setup.services.dataTypeCheckExtensionService.enabled = true;
        setup.services.dataTypeCheckExtensionService.registerDataType(lookupKey, regexp);
        expect(setup.services.dataTypeCheckExtensionService.find(lookupKey)).toBeInstanceOf(RegExpDataTypeCheckExtension);

        (setup.services.errorMessagesService as ErrorMessagesService).registerErrorMessage(
            ConditionType.RegExp, lookupKey, {
            '*': 'Error Found as Email'
        });

        let onValStateChanged: ValueHostValidationState | null = null;
        setup.valueHostsManager.onValueHostValidationStateChanged = (valueHost, validateResult) =>
        {
            onValStateChanged = validateResult;
        };
        setup.valueHost.setValues('ABC', 'ABC');   // will violate RegExpDataTypeCheckExtension
        setup.valueHost.validate();
        expect(onValStateChanged).toEqual(
            <ValueHostValidationState> {
                issuesFound: [{
                    errorCode: ConditionType.RegExp,
                    valueHostName: 'Field1',
                    severity: ValidationSeverity.Severe,    // due to DataTypeCheck
                    errorMessage: 'Error Found as Email',
                    summaryMessage: 'Error Found as Email',
                    doNotSave: true
                }],
                isValid: false,
                doNotSave: true,
                asyncProcessing: false,
                status: ValidationStatus.Invalid,
                corrected: false
            }
        );

        expect(logger.findMessage('Condition for Data Type Check', LoggingLevel.Info, LoggingCategory.Result)).toBeTruthy();

    });

});

// Verify the field-owned guard, its ordering, and its independence from supplemental Lookup-Key rules.
describe('FieldValueHost native-type guard and extensions', () => {
    test('Undefined optional fields do not produce issues or block manager saving', async () => {
        let services = createJivsServicesForTesting({ registerConditions: 'all' });
        let manager = new ValueHostsManager({
            services,
            valueHostConfigs: [
                { valueHostType: ValueHostType.Field, name: 'Optional', dataType: LookupKey.String },
            ]
        });

        manager.getFieldValueHost('Optional')!.setValue(undefined);
        let absent = await manager.validate();
        expect(absent.runOutcome).toBe(ValidationRunOutcome.Completed);
        expect(absent.isValid).toBe(true);
        expect(absent.doNotSave).toBe(false);
        expect(manager.doNotSave).toBe(false);
        expect(absent.issuesFound).toBeNull();
    });

    class Publicify_FieldValueHost extends FieldValueHost {
        public publicify_validators(): Array<IValidator> {
            return super.validators();
        }
        public publicify_ensureDataTypeCheckConditions(validators: Array<IValidator>): boolean {
            return super.ensureDataTypeCheckConditions(validators);
        }
        public publicify_orderValidators(validators: Array<IValidator>): Array<IValidator> {
            return super.orderValidators(validators);
        }
        public publicify_isNativeValueGuard(validator: IValidator): boolean {
            return super.isNativeValueGuard(validator);
        }
    }

    test('Ordering promotes only the native guard and preserves the relative order of other categories', () => {
        let setup = setupFieldValueHost();
        let field = new Publicify_FieldValueHost(setup.valueHostsManager, setup.config, setup.state);
        let configs = finishPartialValidatorConfigs([
            { errorCode: 'Contents', conditionConfig: {
                conditionType: UserSuppliedResultConditionType, category: ConditionCategory.Contents
            } },
            { errorCode: 'Pattern1', conditionConfig: <RegExpConditionConfig>{
                conditionType: ConditionType.RegExp, category: ConditionCategory.DataTypeCheck, expression: /a/
            } },
            { errorCode: 'Required1', conditionConfig: { conditionType: ConditionType.Required } },
            { errorCode: 'Guard', conditionConfig: { conditionType: ConditionType.DataTypeCheck } },
            { errorCode: 'Pattern2', conditionConfig: <RegExpConditionConfig>{
                conditionType: ConditionType.RegExp, category: ConditionCategory.DataTypeCheck, expression: /b/
            } },
            { errorCode: 'Required2', conditionConfig: { conditionType: ConditionType.Required } }
        ]);
        let validators = configs.map(config => setup.services.validatorFactory.create(field, config));

        expect(field.publicify_orderValidators(validators).map(validator => validator.errorCode)).toEqual([
            'Guard', 'Required1', 'Required2', 'Pattern1', 'Pattern2', 'Contents'
        ]);
        expect(setup.logger.captured.filter(entry => entry.level >= LoggingLevel.Warn)).toEqual([]);
    });

    test('Ordering without a native guard keeps normal category order, including for an empty list', () => {
        let setup = setupFieldValueHost();
        let field = new Publicify_FieldValueHost(setup.valueHostsManager, setup.config, setup.state);
        let configs = finishPartialValidatorConfigs([
            { errorCode: 'Pattern', conditionConfig: <RegExpConditionConfig>{
                conditionType: ConditionType.RegExp, category: ConditionCategory.DataTypeCheck, expression: /a/
            } },
            { errorCode: 'Required', conditionConfig: { conditionType: ConditionType.Required } }
        ]);
        let validators = configs.map(config => setup.services.validatorFactory.create(field, config));

        expect(field.publicify_orderValidators([])).toEqual([]);
        expect(field.publicify_orderValidators(validators).map(validator => validator.errorCode))
            .toEqual(['Required', 'Pattern']);
        expect(setup.logger.captured.filter(entry => entry.level >= LoggingLevel.Warn)).toEqual([]);
    });

    test('A conditional DataTypeCheck child is not the top-level guard and cannot suppress its generation', () => {
        let setup = setupFieldValueHost({
            validatorConfigs: finishPartialValidatorConfigs([{
                errorCode: 'ConditionalCheck',
                conditionConfig: <WhenConditionConfig>{
                    conditionType: ConditionType.When,
                    whenToEnableConfig: { conditionType: AlwaysMatchesConditionType },
                    thenConfig: { conditionType: ConditionType.DataTypeCheck }
                }
            }, {
                errorCode: 'Required',
                conditionConfig: { conditionType: ConditionType.Required }
            }])
        });
        setup.services.dataTypeCheckExtensionService.enabled = false;
        setup.logger.minLevel = LoggingLevel.Info;
        let field = new Publicify_FieldValueHost(setup.valueHostsManager, setup.config, setup.state);

        let validators = field.publicify_validators();
        expect(validators.map(validator => validator.errorCode))
            .toEqual([ConditionType.DataTypeCheck, 'Required', 'ConditionalCheck']);
        expect(field.publicify_isNativeValueGuard(validators[0])).toBe(true);
        expect(validators[2].condition).toBeInstanceOf(DataTypeCheckCondition);
        expect(field.publicify_isNativeValueGuard(validators[2])).toBe(false);
        expect(field.publicify_isNativeValueGuard(validators[1])).toBe(false);
        expect(setup.logger.findMessage('Added DataTypeCheck Condition for Data Type Check',
            LoggingLevel.Info, LoggingCategory.Result, { feature: 'ValueHost', identity: 'Field1', hasData: false }))
            .toMatchObject({ type: 'Publicify_FieldValueHost' });
        expect(setup.logger.captured.filter(entry => entry.level >= LoggingLevel.Warn)).toEqual([]);
    });

    test.each([false, true])('Required remains true with a disabled Require validator and injected error present=%s', injected => {
        let setup = setupFieldValueHost({
            validatorConfigs: finishPartialValidatorConfigs([{
                conditionConfig: { conditionType: ConditionType.Required },
                enabled: false
            }])
        });
        setup.services.dataTypeCheckExtensionService.enabled = false;
        if (injected)
            setup.valueHost.setInjectedError({ errorMessage: 'Parser error' });

        expect(setup.valueHost.required).toBe(true);
        expect(setup.logger.captured.filter(entry => entry.level >= LoggingLevel.Warn)).toEqual([]);
    });

    test.each([false, true])('A non-nullable null is illegal before NotNull, including preliminary=%s', preliminary => {
        let setup = setupFieldValueHost({
            dataType: LookupKey.String,
            nullable: false,
            validatorConfigs: finishPartialValidatorConfigs([{
                conditionConfig: { conditionType: ConditionType.NotNull },
                errorMessage: 'A value is required'
            }])
        });
        setup.services.dataTypeCheckExtensionService.enabled = false;
        setup.logger.minLevel = LoggingLevel.Info;
        (setup.services.errorMessagesService as ErrorMessagesService).registerErrorMessage(
            ConditionType.DataTypeCheck, LookupKey.String, { en: 'Invalid native value' });
        setup.valueHost.setValues(null, '');

        setup.valueHost.validate({ preliminary });
        expect(setup.valueHost.getIssuesFound()).toEqual([expect.objectContaining({
            errorCode: ConditionType.DataTypeCheck,
            type: IssueType.IllegalInput,
            severity: ValidationSeverity.Severe,
            doNotSave: true
        })]);
        expect(setup.valueHost.required).toBe(true);
        expect(setup.logger.findMessage('Added DataTypeCheck Condition for Data Type Check',
            LoggingLevel.Info, LoggingCategory.Result, { feature: 'ValueHost', identity: 'Field1', hasData: false })).toBeTruthy();
        expect(setup.logger.captured.filter(entry => entry.level >= LoggingLevel.Warn)).toEqual([]);
    });

    test('A nullable null passes the guard and produces an ordinary NotNull issue', () => {
        let setup = setupFieldValueHost({
            dataType: LookupKey.String,
            nullable: true,
            validatorConfigs: finishPartialValidatorConfigs([{
                conditionConfig: { conditionType: ConditionType.NotNull },
                errorMessage: 'A value is required'
            }])
        });
        setup.services.dataTypeCheckExtensionService.enabled = false;
        setup.logger.minLevel = LoggingLevel.Info;
        setup.valueHost.setValues(null, '');

        setup.valueHost.validate();
        let issues = setup.valueHost.getIssuesFound()!;
        expect(issues).toEqual([expect.objectContaining({
            errorCode: ConditionType.NotNull,
            errorMessage: 'A value is required',
            doNotSave: true
        })]);
        expect(issues[0].type).toBeUndefined();
        expect(setup.valueHost.required).toBe(true);
        expect(setup.logger.findMessage('Added DataTypeCheck Condition for Data Type Check',
            LoggingLevel.Info, LoggingCategory.Result, { feature: 'ValueHost', identity: 'Field1', hasData: false })).toBeTruthy();
        expect(setup.logger.captured.filter(entry => entry.level >= LoggingLevel.Warn)).toEqual([]);
    });

    test('A non-Severe guard allows NotNull to report after an illegal-input issue', () => {
        let setup = setupFieldValueHost({
            dataType: LookupKey.String,
            nullable: false,
            validatorConfigs: finishPartialValidatorConfigs([{
                conditionConfig: { conditionType: ConditionType.NotNull },
                errorMessage: 'A value is required'
            }, {
                conditionConfig: { conditionType: ConditionType.DataTypeCheck },
                errorMessage: 'Invalid native value',
                severity: ValidationSeverity.Error
            }])
        });
        setup.services.dataTypeCheckExtensionService.enabled = false;
        setup.logger.minLevel = LoggingLevel.Info;
        setup.valueHost.setValues(null, '');

        setup.valueHost.validate();
        let issues = setup.valueHost.getIssuesFound()!;
        expect(issues).toEqual([
            expect.objectContaining({ errorCode: ConditionType.DataTypeCheck, type: IssueType.IllegalInput, severity: ValidationSeverity.Error }),
            expect.objectContaining({ errorCode: ConditionType.NotNull, errorMessage: 'A value is required' })
        ]);
        expect(issues[1].type).toBeUndefined();
        expect(setup.logger.findMessage('Added DataTypeCheck Condition for Data Type Check',
            LoggingLevel.Info, LoggingCategory.Result)).toBeNull();
        expect(setup.logger.findMessage('Validation result: Invalid', LoggingLevel.Info, LoggingCategory.Result,
            { feature: 'ValueHost', identity: 'Field1' })).toBeTruthy();
        expect(setup.logger.captured.filter(entry => entry.level >= LoggingLevel.Warn)).toEqual([]);
    });

    test('An injected parser error stays before the guard and Require without changing required', () => {
        let setup = setupFieldValueHost({
            dataType: LookupKey.String,
            validatorConfigs: finishPartialValidatorConfigs([{
                conditionConfig: { conditionType: ConditionType.Required },
                errorMessage: 'A value is required'
            }])
        });
        setup.services.dataTypeCheckExtensionService.enabled = false;
        setup.logger.minLevel = LoggingLevel.Info;
        let field = new Publicify_FieldValueHost(setup.valueHostsManager, setup.config, setup.state);
        field.setValues(undefined, 'bad', { injectedError: { errorMessage: 'Cannot parse' } });

        field.validate();
        expect(field.publicify_validators().map(validator => validator.errorCode)).toEqual([
            InjectedErrorValidatorErrorCode, ConditionType.DataTypeCheck, ConditionType.Required
        ]);
        let issues = field.getIssuesFound()!;
        expect(issues).toEqual([expect.objectContaining({
            errorCode: InjectedErrorValidatorErrorCode,
            errorMessage: 'Cannot parse',
            severity: ValidationSeverity.Severe
        })]);
        expect(issues[0].type).toBeUndefined();
        expect(field.required).toBe(true);
        expect(setup.logger.findMessage('Added DataTypeCheck Condition for Data Type Check',
            LoggingLevel.Info, LoggingCategory.Result, { feature: 'ValueHost', identity: 'Field1', hasData: false })).toBeTruthy();
        expect(setup.logger.captured.filter(entry => entry.level >= LoggingLevel.Warn)).toEqual([]);
    });

    test('Ensuring a guard reports whether a validator was added and does not add it twice', () => {
        let setup = setupFieldValueHost();
        setup.services.dataTypeCheckExtensionService.enabled = false;
        setup.logger.minLevel = LoggingLevel.Info;
        let field = new Publicify_FieldValueHost(setup.valueHostsManager, setup.config, setup.state);
        let validators: Array<IValidator> = [];

        expect(field.publicify_ensureDataTypeCheckConditions(validators)).toBe(true);
        expect(validators).toHaveLength(1);
        let guard = validators[0];
        expect(guard.condition).toBeInstanceOf(DataTypeCheckCondition);
        expect(field.publicify_ensureDataTypeCheckConditions(validators)).toBe(false);
        expect(validators).toEqual([guard]);
        expect(setup.logger.captured.filter(entry =>
            entry.message === 'Added DataTypeCheck Condition for Data Type Check' &&
            entry.level === LoggingLevel.Info && entry.category === LoggingCategory.Result
        )).toHaveLength(1);
    });

    test('A DataTypeCheck-category RegExp does not suppress the guard for a non-string value', () => {
        let setup = setupFieldValueHost({
            dataType: LookupKey.String,
            validatorConfigs: finishPartialValidatorConfigs([{
                conditionConfig: <RegExpConditionConfig>{
                    conditionType: ConditionType.RegExp,
                    category: ConditionCategory.DataTypeCheck,
                    expression: /^A$/
                }
            }])
        });
        setup.logger.minLevel = LoggingLevel.Info;
        setup.valueHost.setValues(123, '123');

        setup.valueHost.validate();

        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.Invalid);
        expect(setup.valueHost.getIssuesFound()).toEqual([
            expect.objectContaining({ errorCode: ConditionType.DataTypeCheck, severity: ValidationSeverity.Severe })
        ]);
        let guard = setup.valueHost.getValidator(ConditionType.DataTypeCheck);
        expect(guard?.condition).toBeInstanceOf(DataTypeCheckCondition);
        expect(setup.valueHost.getValidator(ConditionType.RegExp)).not.toBeNull();
        let log = setup.logger.findMessage('Added DataTypeCheck Condition for Data Type Check',
            LoggingLevel.Info, LoggingCategory.Result, { feature: 'ValueHost', identity: 'Field1', hasData: false });
        expect(log).toMatchObject({
            message: 'Added DataTypeCheck Condition for Data Type Check',
            level: LoggingLevel.Info,
            category: LoggingCategory.Result,
            feature: 'ValueHost',
            identity: 'Field1'
        });
        expect(log?.type).toBe('FieldValueHost');
    });

    test('An explicit Integer rule rejects a non-integer only after the native-type guard passes', () => {
        let setup = setupFieldValueHost({
            dataType: LookupKey.Number,
            validatorConfigs: finishPartialValidatorConfigs([{
                conditionConfig: { conditionType: ConditionType.Integer }
            }])
        });
        setup.services.dataTypeCheckExtensionService.enabled = false;
        setup.valueHost.setValues('not a number', 'not a number');
        setup.valueHost.validate();
        expect(setup.valueHost.getIssuesFound()).toEqual([
            expect.objectContaining({ errorCode: ConditionType.DataTypeCheck, severity: ValidationSeverity.Severe })
        ]);

        setup.valueHost.setValues(1.5, '1.5');
        setup.valueHost.validate();
        expect(setup.valueHost.getIssuesFound()).toEqual([
            expect.objectContaining({ errorCode: ConditionType.Integer, severity: ValidationSeverity.Severe })
        ]);
    });

    test('An explicitly supplied DataTypeCheckCondition subclass is reused and its custom evaluation runs', () => {
        class CustomDataTypeCheckCondition extends DataTypeCheckCondition {
            public calls = 0;
            public override evaluate(valueHost: IValueHost | null, manager: IValueHostsManager): ConditionEvaluateResult {
                this.calls++;
                let result = super.evaluate(valueHost, manager);
                return result === ConditionEvaluateResult.Match && valueHost?.getValue() === 'blocked'
                    ? ConditionEvaluateResult.NoMatch : result;
            }
        }
        let condition = new CustomDataTypeCheckCondition({
            conditionType: ConditionType.DataTypeCheck,
            valueHostName: null
        });
        let setup = setupFieldValueHost({
            dataType: LookupKey.String,
            validatorConfigs: finishPartialValidatorConfigs([{
                conditionCreator: () => condition,
                errorCode: 'CustomGuard',
                errorMessage: 'Custom guard rejected this value'
            }])
        });
        setup.logger.minLevel = LoggingLevel.Info;
        setup.services.dataTypeCheckExtensionService.enabled = false;
        setup.valueHost.setValues('blocked', 'blocked');

        setup.valueHost.validate();

        expect(setup.valueHost.getValidator('CustomGuard')?.condition).toBe(condition);
        expect(condition.calls).toBe(1);
        expect(setup.valueHost.getIssuesFound()).toEqual([
            expect.objectContaining({
                errorCode: 'CustomGuard',
                severity: ValidationSeverity.Severe,
                errorMessage: 'Custom guard rejected this value'
            })
        ]);
        expect(setup.logger.findMessage('Added DataTypeCheck Condition for Data Type Check',
            LoggingLevel.Info, LoggingCategory.Result)).toBeNull();
    });

    test.each([false, true])('An explicit guard is reused with extension service enabled=%s', enabled => {
        let setup = setupFieldValueHost({
            dataType: LookupKey.Integer,
            validatorConfigs: finishPartialValidatorConfigs([{
                conditionConfig: { conditionType: ConditionType.DataTypeCheck },
                errorCode: 'CustomGuard',
                errorMessage: 'Custom type message',
                severity: ValidationSeverity.Error
            }])
        });
        setup.logger.minLevel = LoggingLevel.Info;
        setup.services.dataTypeCheckExtensionService.register(new IntegerDataTypeCheckExtension());
        setup.services.dataTypeCheckExtensionService.enabled = enabled;
        setup.valueHost.setValues('wrong type', 'wrong type');
        setup.valueHost.validate();

        expect(setup.valueHost.getValidator('CustomGuard')?.condition).toBeInstanceOf(DataTypeCheckCondition);
        expect(setup.valueHost.getValidator(ConditionType.DataTypeCheck)).toBeNull();
        expect(setup.valueHost.getValidator(ConditionType.Integer) !== null).toBe(enabled);
        expect(setup.valueHost.getIssueFound('CustomGuard')).toMatchObject({
            errorMessage: 'Custom type message',
            severity: ValidationSeverity.Error
        });
        expect(setup.logger.findMessage('Added DataTypeCheck Condition for Data Type Check',
            LoggingLevel.Info, LoggingCategory.Result)).toBeNull();
        expect(setup.logger.findMessage('Added Integer Condition for Data Type Check',
            LoggingLevel.Info, LoggingCategory.Result, { feature: 'ValueHost', identity: 'Field1', hasData: false }) !== null).toBe(enabled);
        setup.valueHost.setValues(1.5, '1.5');
        setup.valueHost.validate();
        expect(setup.valueHost.getIssueFound('CustomGuard')).toBeNull();
        expect(setup.valueHost.getIssueFound(ConditionType.Integer) !== null).toBe(enabled);
    });

    test('Disabling a registered extension leaves the generated guard active without its supplemental validator', () => {
        let setup = setupFieldValueHost({ dataType: LookupKey.Integer });
        setup.logger.minLevel = LoggingLevel.Info;
        setup.services.dataTypeCheckExtensionService.register(new IntegerDataTypeCheckExtension());
        setup.services.dataTypeCheckExtensionService.enabled = false;
        setup.valueHost.setValues('wrong type', 'wrong type');
        setup.valueHost.validate();

        expect(setup.valueHost.getValidator(ConditionType.DataTypeCheck)?.condition).toBeInstanceOf(DataTypeCheckCondition);
        expect(setup.valueHost.getValidator(ConditionType.Integer)).toBeNull();
        expect(setup.valueHost.getIssueFound(ConditionType.DataTypeCheck)).toMatchObject({
            severity: ValidationSeverity.Severe
        });
        expect(setup.logger.findMessage('Added DataTypeCheck Condition for Data Type Check',
            LoggingLevel.Info, LoggingCategory.Result, { feature: 'ValueHost', identity: 'Field1' })).toBeTruthy();
        expect(setup.logger.findMessage('Added Integer Condition for Data Type Check',
            LoggingLevel.Info, LoggingCategory.Result)).toBeNull();
    });

    test('All rules from a multi-condition extension are attached and validate after the native guard', () => {
        let setup = setupFieldValueHost({ dataType: LookupKey.Number });
        setup.logger.minLevel = LoggingLevel.Info;
        setup.services.dataTypeCheckExtensionService.enabled = true;
        setup.services.dataTypeCheckExtensionService.registerDataType(LookupKey.Number, [
            { conditionType: ConditionType.Integer },
            <RangeConditionConfig>{ conditionType: ConditionType.Range, minimum: 0, maximum: 100 }
        ]);
        setup.valueHost.setValues(1.5, '1.5');
        setup.valueHost.validate();

        expect(setup.valueHost.getValidator(ConditionType.DataTypeCheck)?.condition).toBeInstanceOf(DataTypeCheckCondition);
        expect(setup.valueHost.getValidator(ConditionType.Integer)).not.toBeNull();
        expect(setup.valueHost.getValidator(ConditionType.Range)).not.toBeNull();
        expect(setup.valueHost.getIssuesFound()).toEqual([
            expect.objectContaining({ errorCode: ConditionType.Integer })
        ]);
        setup.valueHost.setValues(101, '101');
        setup.valueHost.validate();
        expect(setup.valueHost.getIssuesFound()).toEqual([
            expect.objectContaining({ errorCode: ConditionType.Range })
        ]);
        setup.valueHost.setValues(10, '10');
        setup.valueHost.validate();
        expect(setup.valueHost.validationStatus).toBe(ValidationStatus.Valid);
        expect(setup.valueHost.getIssuesFound()).toBeNull();
        for (let conditionType of [ConditionType.DataTypeCheck, ConditionType.Integer, ConditionType.Range]) {
            expect(setup.logger.findMessage(`Added ${conditionType} Condition for Data Type Check`,
                LoggingLevel.Info, LoggingCategory.Result, { feature: 'ValueHost', identity: 'Field1', hasData: false }))
                .toMatchObject({ type: 'FieldValueHost' });
        }
    });

    test('An unmatched extension still leaves the generated guard to reject an incompatible value', () => {
        let setup = setupFieldValueHost({ dataType: LookupKey.String });
        setup.logger.minLevel = LoggingLevel.Info;
        setup.services.dataTypeCheckExtensionService.register(new IntegerDataTypeCheckExtension());
        setup.services.dataTypeCheckExtensionService.enabled = true;
        setup.valueHost.setValues(123, '123');
        setup.valueHost.validate();

        expect(setup.valueHost.getValidator(ConditionType.DataTypeCheck)?.condition).toBeInstanceOf(DataTypeCheckCondition);
        expect(setup.valueHost.getValidator(ConditionType.Integer)).toBeNull();
        expect(setup.valueHost.getIssueFound(ConditionType.DataTypeCheck)).toBeTruthy();
        expect(setup.logger.findMessage('Added DataTypeCheck Condition for Data Type Check',
            LoggingLevel.Info, LoggingCategory.Result, { feature: 'ValueHost', identity: 'Field1' })).toBeTruthy();
        expect(setup.logger.findMessage('Added Integer Condition for Data Type Check',
            LoggingLevel.Info, LoggingCategory.Result)).toBeNull();
    });

    test('With no Lookup Key, the field still creates a guard without requesting an extension', () => {
        let setup = setupFieldValueHost({ dataType: undefined });
        setup.logger.minLevel = LoggingLevel.Info;
        setup.services.dataTypeCheckExtensionService.enabled = true;
        let extensionService = setup.services.dataTypeCheckExtensionService;
        let originalCreateConditions = extensionService.createConditions.bind(extensionService);
        let calls = 0;
        extensionService.createConditions = (valueHost, dataType) => {
            calls++;
            return originalCreateConditions(valueHost, dataType);
        };
        setup.valueHost.validate();

        expect(setup.valueHost.getValidator(ConditionType.DataTypeCheck)?.condition).toBeInstanceOf(DataTypeCheckCondition);
        expect(setup.valueHost.getIssueFound(ConditionType.DataTypeCheck)).toBeNull();
        expect(setup.logger.findMessage('Added DataTypeCheck Condition for Data Type Check',
            LoggingLevel.Info, LoggingCategory.Result, { feature: 'ValueHost', identity: 'Field1' })).toBeTruthy();
        expect(calls).toBe(0);
    });

    test.each([false, true])('The %s explicit guard precedes Require and other DataTypeCheck validators', explicit => {
        let configs: Array<Partial<ValidatorConfig>> = [{
            conditionConfig: <RegExpConditionConfig>{
                conditionType: ConditionType.RegExp,
                category: ConditionCategory.DataTypeCheck,
                expression: /^A$/
            }
        }];
        if (explicit)
            configs.push({ conditionConfig: { conditionType: ConditionType.DataTypeCheck }, errorCode: 'CustomGuard' });
        configs.push({ conditionConfig: { conditionType: ConditionType.Required } });
        let setup = setupFieldValueHost({ validatorConfigs: finishPartialValidatorConfigs(configs) });
        setup.services.dataTypeCheckExtensionService.enabled = false;
        let field = new Publicify_FieldValueHost(setup.valueHostsManager, setup.config, setup.state);

        let validators = field.publicify_validators();
        expect(validators.map(validator => validator.conditionType)).toEqual([
            ConditionType.DataTypeCheck, ConditionType.Required, ConditionType.RegExp
        ]);
        expect(validators.filter(validator => validator.condition instanceof DataTypeCheckCondition)).toHaveLength(1);
        expect(validators[0].errorCode).toBe(explicit ? 'CustomGuard' : ConditionType.DataTypeCheck);
    });

    test.each([false, true])('A null value with nullable=%s is handled by the guard before another rule', nullable => {
        let setup = setupFieldValueHost({
            dataType: LookupKey.String,
            nullable,
            validatorConfigs: finishPartialValidatorConfigs([{
                conditionConfig: { conditionType: NeverMatchesConditionType }
            }])
        });
        setup.services.dataTypeCheckExtensionService.enabled = false;
        setup.valueHost.setValues(null, '');
        setup.valueHost.validate();

        expect(setup.valueHost.getIssuesFound()).toEqual([
            expect.objectContaining({
                errorCode: nullable ? NeverMatchesConditionType : ConditionType.DataTypeCheck
            })
        ]);
    });

    test('During-edit validation skips the native guard, but ordinary validation rejects the same value', () => {
        let setup = setupFieldValueHost({ dataType: LookupKey.String });
        setup.services.dataTypeCheckExtensionService.enabled = false;
        setup.valueHost.setValues(123, '123');

        setup.valueHost.validate({ duringEdit: true });
        expect(setup.valueHost.getIssueFound(ConditionType.DataTypeCheck)).toBeNull();
        setup.valueHost.validate();
        expect(setup.valueHost.getIssueFound(ConditionType.DataTypeCheck)).toMatchObject({
            severity: ValidationSeverity.Severe
        });
    });
});
describe('getElementIdentifier and setElementIdentifier', () =>
{
    test('getElementIdentifier defaults to getName', () =>
    {
        let setup = setupFieldValueHost();
        expect(setup.valueHost.getElementIdentifier()).toBe('Field1');
    });
    // pass template with {0} but no elementIdentifier set. Expect getElementIdentifier to return undefined
    test('getElementIdentifier returns getName when template has {0} but no elementIdentifier set', () =>
    {
        let setup = setupFieldValueHost({
            name: 'Field1'
        });
        expect(setup.valueHost.getElementIdentifier("{0}")).toBe('Field1');
    });
    test('getElementIdentifier returns the elementIdentifier when set', () =>
    {
        let setup = setupFieldValueHost({
            name: 'Field1',
            elementIdentifier: 'MyElement'
        });
        expect(setup.valueHost.getElementIdentifier()).toBe('MyElement');
    });
    test('getElementIdentifier returns the elementIdentifier when set and template has {0}', () =>
    {
        let setup = setupFieldValueHost({
            name: 'Field1',
            elementIdentifier: 'MyElement'
        });
        expect(setup.valueHost.getElementIdentifier("{0}")).toBe('MyElement');
    });
    // "prefix-{0}-suffix" template with elementIdentifier set to "MyElement" should return "prefix-MyElement-suffix"
    test('getElementIdentifier returns the elementIdentifier when set and template has "prefix-{0}-suffix"', () =>
    {
        let setup = setupFieldValueHost({
            name: 'Field1',
            elementIdentifier: 'MyElement'
        });
        expect(setup.valueHost.getElementIdentifier("prefix-{0}-suffix")).toBe('prefix-MyElement-suffix');
    });
    // using setElementIdentifier to change the elementIdentifier and then getElementIdentifier should return the new value. Confirm instanceState is updated as well.
    test('setElementIdentifier changes the elementIdentifier and getElementIdentifier returns the new value', () =>
    {
        let setup = setupFieldValueHost({
            name: 'Field1',
            elementIdentifier: 'MyElement'
        });
        let fromState: string | null | undefined;
        // (valueHost: IValueHost, stateToRetain: ValueHostInstanceState) => void;
        setup.valueHostsManager.onNotifyValueHostInstanceStateChanged = (valueHost: IValueHost, instanceState: ValueHostInstanceState): void =>
        {
            fromState = (instanceState as FieldValueHostInstanceState).elementIdentifier;
        };
        expect(setup.valueHost.getElementIdentifier()).toBe('MyElement');
        setup.valueHost.setElementIdentifier('NewElement');
        expect(setup.valueHost.getElementIdentifier()).toBe('NewElement');
        expect(fromState).toBe('NewElement'); // confirms instanceState was updated
    });
    // same but test with template "prefix-{0}-suffix" and confirm getElementIdentifier returns "prefix-NewElement-suffix"
    test('setElementIdentifier changes the elementIdentifier and getElementIdentifier returns the new value with template "prefix-{0}-suffix"', () =>
    {
        let setup = setupFieldValueHost({
            name: 'Field1',
            elementIdentifier: 'MyElement'
        });
        let fromState: string | null | undefined;
        setup.valueHostsManager.onNotifyValueHostInstanceStateChanged = (valueHost: IValueHost, instanceState: ValueHostInstanceState): void =>
        {
            fromState = (instanceState as FieldValueHostInstanceState).elementIdentifier;
        };
        expect(setup.valueHost.getElementIdentifier("prefix-{0}-suffix")).toBe('prefix-MyElement-suffix');
        setup.valueHost.setElementIdentifier('NewElement');
        expect(setup.valueHost.getElementIdentifier("prefix-{0}-suffix")).toBe('prefix-NewElement-suffix');
        expect(fromState).toBe('NewElement'); // confirms instanceState was updated
    });
    // hasElementIdentifier returns true when elementIdentifier is set, false when not set
    // Set means in config or after setElementIdentifier is called. 
    test('hasElementIdentifier returns true when elementIdentifier is set', () =>
    {
        let setup = setupFieldValueHost({
            name: 'Field1',
            elementIdentifier: 'MyElement'
        });
        expect(setup.valueHost.hasElementIdentifier()).toBe(true);
    });
    test('hasElementIdentifier returns false when elementIdentifier is not set', () =>
    {
        let setup = setupFieldValueHost({
            name: 'Field1'
        });
        expect(setup.valueHost.hasElementIdentifier()).toBe(false);
    });
    test('hasElementIdentifier returns true after setElementIdentifier is called', () =>
    {
        let setup = setupFieldValueHost({
            name: 'Field1'
        });
        setup.valueHost.setElementIdentifier('NewElement');
        expect(setup.valueHost.hasElementIdentifier()).toBe(true);
    });
    // when setElementIdentifier is called with null or undefined, hasElementIdentifier returns false 
    // and getElementIdentifier uses its default behavior (returns getName() or undefined if template has {0})
    test('hasElementIdentifier returns true when elementIdentifier is set in config even after setElementIdentifier is called with null', () =>
    {
        let setup = setupFieldValueHost({
            name: 'Field1',
            elementIdentifier: 'MyElement'
        });
        expect(setup.valueHost.getElementIdentifier()).toBe('MyElement');
        setup.valueHost.setElementIdentifier('Override');
        expect(setup.valueHost.hasElementIdentifier()).toBe(true);
        expect(setup.valueHost.getElementIdentifier()).toBe('Override');
        setup.valueHost.setElementIdentifier(null);
        expect(setup.valueHost.hasElementIdentifier()).toBe(true); // because it was set in the config
        expect(setup.valueHost.getElementIdentifier()).toBe('MyElement'); // because it was in the config
    });
    // same idea with elementIdentifier not set in config, will return getName()
    test('hasElementIdentifier returns false after setElementIdentifier is called with null when elementIdentifier not set in config', () =>
    {
        let setup = setupFieldValueHost({
            name: 'Field1'
        });
        expect(setup.valueHost.getElementIdentifier()).toBe('Field1');
        setup.valueHost.setElementIdentifier('Override');
        expect(setup.valueHost.hasElementIdentifier()).toBe(true);
        expect(setup.valueHost.getElementIdentifier()).toBe('Override');
        setup.valueHost.setElementIdentifier(null);
        expect(setup.valueHost.hasElementIdentifier()).toBe(false); // because it was not set in the config
        expect(setup.valueHost.getElementIdentifier()).toBe('Field1'); // because it was not in the config
    });
});

describe('FieldValueHostGenerator members', () => {
    test('CanCreate returns true for ValueHostType.Field', () => {
        let testItem = new FieldValueHostGenerator();
        expect(testItem.canCreate(<FieldValueHostConfig>{
            valueHostType: ValueHostType.Field,
            name: 'Field1',
            label: '',
            validatorConfigs: null
        })).toBe(true);
    });
    test('CanCreate returns false for unexpected type', () => {
        let testItem = new FieldValueHostGenerator();
        expect(testItem.canCreate(<FieldValueHostConfig>{
            valueHostType: 'Unexpected',
            name: 'Field1',
            label: '',
            validatorConfigs: null
        })).toBe(false);
    });

    test('CanCreate returns true for Type not defined and presence of ValidationConfig property (using null as a value)', () => {
        let testItem = new FieldValueHostGenerator();
        expect(testItem.canCreate(<any>{
            name: 'Field1',
            label: '',
            validatorConfigs: null
        })).toBe(true);
    });
    test('CanCreate returns true for Type not defined and presence of ValidationConfig property using [] as a value', () => {
        let testItem = new FieldValueHostGenerator();
        expect(testItem.canCreate(<any>{
            name: 'Field1',
            label: '',
            validatorConfigs: []
        })).toBe(true);
    });
    test('CanCreate returns false for Type not defined and lack of ValidationConfig property', () => {
        let testItem = new FieldValueHostGenerator();
        expect(testItem.canCreate(<any>{
            name: 'Field1',
            label: ''
        })).toBe(false);
    });

    test('CanCreate returns false for Type=undefined and lack of ValidationConfig property', () => {
        let testItem = new FieldValueHostGenerator();
        expect(testItem.canCreate(<any>{
            Type: undefined,
            name: 'Field1',
            label: ''
        })).toBe(false);
    });

    test('create returns instance of FieldValueHost with VM, Config and State established', () => {
        let services = new MockJivsServices(false, false);
        let vhm = new MockValueHostsManager(services);
        let config: FieldValueHostConfig = {
            name: 'Field1',
            valueHostType: ValueHostType.Field,
            label: '',
            validatorConfigs: null
        };
        let state: FieldValueHostInstanceState = {
            name: 'Field1',
            issuesFound: null,
            status: ValidationStatus.NotAttempted,
            value: undefined,
            textValue: 'TEST'
        };
        let testItem = new FieldValueHostGenerator();
        let vh: IFieldValueHost | null = null;
        expect(() => vh = testItem.create(vhm, config, state)).not.toThrow();
        expect(vh).not.toBeNull();
        expect(vh).toBeInstanceOf(FieldValueHost);
        expect(vh!.getName()).toBe(config.name);    // check Config value
        expect(vh!.getTextValue()).toBe('TEST');  // check instanceState value
    });
});
describe('FieldValueHost.required', () => {
    test('Has a RequiredCondition. required returns true', () => {
        let ivConfigs: Array<Partial<ValidatorConfig>> = [
            {
                conditionConfig: {
                    conditionType: ConditionType.Required
                }
            }
        ];
        let state: Partial<FieldValueHostInstanceState> = {
        };
        let setup = setupFieldValueHostForValidate(ivConfigs, state);
        expect(setup.valueHost.required).toBe(true);
    });
    test('Has a custom condition with Category=Require. required returns true', () => {
        let ivConfigs: Array<Partial<ValidatorConfig>> = [
            {
                conditionConfig: {
                    conditionType: UserSuppliedResultConditionType,
                    category: ConditionCategory.Require
                }
            }
        ];
        let state: Partial<FieldValueHostInstanceState> = {
        };
        let setup = setupFieldValueHostForValidate(ivConfigs, state);
        expect(setup.valueHost.required).toBe(true);
    });    
    test('Lacks a condition with category=Require. required returns false', () => {
        let ivConfigs: Array<Partial<ValidatorConfig>> = [
            {
                conditionConfig: {
                    conditionType: ConditionType.DataTypeCheck
                }
            }
        ];
        let state: Partial<FieldValueHostInstanceState> = {
        };
        let setup = setupFieldValueHostForValidate(ivConfigs, state);
        expect(setup.valueHost.required).toBe(false);
    });
    test('Has a RequiredCondition but its last amongst several. required returns true', () => {
        let ivConfigs: Array<Partial<ValidatorConfig>> = [
            {
                conditionConfig: {
                    conditionType: NeverMatchesConditionType
                }
            },
            {
                conditionConfig: {
                    conditionType: ConditionType.DataTypeCheck
                }
            },
            {
                conditionConfig: {
                    conditionType: ConditionType.Required
                }
            }
        ];
        let state: Partial<FieldValueHostInstanceState> = {
        };
        let setup = setupFieldValueHostForValidate(ivConfigs, state);
        expect(setup.valueHost.required).toBe(true);
    });
    test('Has a custom condition with Category=Require but its last amongst several. required returns true', () => {
        let ivConfigs: Array<Partial<ValidatorConfig>> = [
            {
                conditionConfig: {
                    conditionType: NeverMatchesConditionType
                }
            },
            {
                conditionConfig: {
                    conditionType: ConditionType.DataTypeCheck
                }
            },
            {
                conditionConfig: {
                    conditionType: UserSuppliedResultConditionType,
                    category: ConditionCategory.Require
                }
            }
        ];
        let state: Partial<FieldValueHostInstanceState> = {
        };
        let setup = setupFieldValueHostForValidate(ivConfigs, state);
        expect(setup.valueHost.required).toBe(true);
    });    
});
describe('broadcastState', () =>
{
    // hook up all callbacks supported by broadcastState and call broadcastState
    // to see those get called with the existing state.
    // Setup ValueHostsManager with config.capturedState that will be checked.
    test('Calls all registered callbacks with existing state', () =>
    {
        let fvhConfig = finishPartialFieldValueHostConfig({
            dataType: LookupKey.String,
            initialValue : undefined // we are going to expect state to replace this
        });
        let fvhState = createFieldValueHostInstanceState(1);
        fvhState.textValue = 'ABC';
        fvhState.status = ValidationStatus.Valid;

        let setup = setupFieldValueHost(fvhConfig, fvhState)
        let testItem = setup.valueHost;

        let textValChangedInvoked = 0; 
        let replacedTextValue: any;
        setup.valueHostsManager.onTextValueChanged = (valueHost, oldValue) =>
        {
            textValChangedInvoked++;
            replacedTextValue = (<IFieldValueHost>valueHost).getTextValue();
        };

        let valChangedInvoked = 0;  // should NOT be invoked
        setup.valueHostsManager.onValueChanged = (valueHost, oldValue) =>
        {
            valChangedInvoked++;
        };
        let valStateChangedInvoked = 0; 
        let replacedStatus: any;
        setup.valueHostsManager.onValueHostValidationStateChanged = (valueHost, valState) =>
        {
            valStateChangedInvoked++;
            replacedStatus = valState.status;
        };
        testItem.broadcastState();
        expect(textValChangedInvoked).toBe(1);
        expect(valChangedInvoked).toBe(0);
        expect(valStateChangedInvoked).toBe(1);
        expect(replacedTextValue).toBe('ABC');
        expect(replacedStatus).toBe(ValidationStatus.Valid);

    });

    // The two flags are independent. Each case counts which callback fired.
    function broadcastWith(validationState?: boolean, values?: boolean): { text: number, validation: number, loggingEntries: number }
    {
        let fvhConfig = finishPartialFieldValueHostConfig({
            dataType: LookupKey.String,
            initialValue: undefined
        });
        let fvhState = createFieldValueHostInstanceState(1);
        fvhState.textValue = 'ABC';
        fvhState.status = ValidationStatus.Valid;
        let setup = setupFieldValueHost(fvhConfig, fvhState);
        let result = { text: 0, validation: 0, loggingEntries: 0 };
        setup.valueHostsManager.onTextValueChanged = () => { result.text++; };
        setup.valueHostsManager.onValueHostValidationStateChanged = () => { result.validation++; };
        setup.valueHost.broadcastState(validationState, values);
        result.loggingEntries = setup.logger.entryCount;
        return result;
    }

    test('validationState=true, values=false sends only the validation state', () =>
    {
        let result = broadcastWith(true, false);
        expect(result.validation).toBe(1);
        expect(result.text).toBe(0);
        expect(result.loggingEntries).toBe(0);
    });

    test('validationState=false, values=true sends only the text value', () =>
    {
        let result = broadcastWith(false, true);
        expect(result.validation).toBe(0);
        expect(result.text).toBe(1);
        expect(result.loggingEntries).toBe(0);
    });

    test('validationState=false, values=false sends nothing', () =>
    {
        let result = broadcastWith(false, false);
        expect(result.validation).toBe(0);
        expect(result.text).toBe(0);
        expect(result.loggingEntries).toBe(0);
    });
});
describe('toIFieldValueHost function', () => {
    test('Passing actual FieldValueHost matches interface returns same object.', () => {
        let vhm = new MockValueHostsManager(new MockJivsServices(false, false));
        let testItem = new FieldValueHost(vhm, {
            name: 'Field1',
            label: 'Label1',
            validatorConfigs: []
        },
            {
                name: 'Field1',
                value: undefined,
                issuesFound: null,
                status: ValidationStatus.NotAttempted,
                textValue: undefined
            });
        expect(toIFieldValueHost(testItem)).toBe(testItem);
    });
    class TestIFieldValueHostImplementation implements IFieldValueHost {
        valueHostsManager: IValueHostsManager = {} as IValueHostsManager;       
        dispose(): void { }
        groupCheck(options?: ValidateOptions | undefined): boolean {
            throw new Error("Method not implemented.");
        }
        
        gatherValueHostNames(collection: Set<string>, valueHostResolver: IValueHostResolver): void {
            throw new Error("Method not implemented.");
        }


        getTextValue(): string | undefined {
            throw new Error("Method not implemented.");
        }
        setTextValue(textValue: string | undefined, options?: SetValueOptions | undefined): void {
            throw new Error("Method not implemented.");
        }
        setValues(nativeValue: any, textValue: string | undefined, options?: SetValueOptions | undefined): void {
            throw new Error("Method not implemented.");
        }
        otherValueHostChangedNotification(valueHostIdThatChanged: string, revalidate: boolean): void {
            throw new Error("Method not implemented.");
        }
        validate(options?: ValidateOptions | undefined): ValueHostValidateResult {
            throw new Error("Method not implemented.");
        }
        clearValidation(): boolean {
            throw new Error("Method not implemented.");
        }
        isValid: boolean = true;
        validationStatus: ValidationStatus = ValidationStatus.NotAttempted;
        asyncProcessing: boolean = false;
        corrected: boolean = false;
        hasAsyncValidators: boolean = false;

        addExternalIssuesFound(issuesFound: IssueFound[], determinedLocally: boolean, options?: ValidateOptions | undefined): boolean {
            throw new Error("Method not implemented.");
        }
        addExternalIssueFound(issueFound: IssueFound, determinedLocally: boolean, options?: ValidateOptions | undefined): boolean {
            throw new Error("Method not implemented.");
        }        
        clearExternalIssuesFound(options?: ValidateOptions): boolean {
            throw new Error("Method not implemented.");
        }
        get doNotSave(): boolean {
            throw new Error("Method not implemented.");
        }

        get currentValidationState(): ValueHostValidationState {
            throw new Error("Method not implemented.");
        }

        getIssueFound(errorCode: string): IssueFound | null {
            throw new Error("Method not implemented.");
        }

        getIssuesFound(group?: string | undefined): IssueFound[] {
            throw new Error("Method not implemented.");
        }
        getInjectedError(): InjectedError | null
        {
            throw new Error('Method not implemented.');
        }
        setInjectedError(injectedError: InjectedError): void
        {
            throw new Error('Method not implemented.');
        }
        clearInjectedError(): void
        {
            throw new Error('Method not implemented.');
        }
        getParserLookupKey(): string | null | undefined
        {
            throw new Error("Method not implemented.");
        }        
        required: boolean = false;
        getType(): ValueHostType {
            throw new Error("Method not implemented.");
        }
        getName(): string {
            throw new Error("Method not implemented.");
        }
        getLabel(): string {
            throw new Error("Method not implemented.");
        }

        getValue() {
            throw new Error("Method not implemented.");
        }
        setValue(value: any, options?: SetValueOptions | undefined): void {
            throw new Error("Method not implemented.");
        }
        setValueToUndefined(options?: SetValueOptions | undefined): void {
            throw new Error("Method not implemented.");
        }
        getDataType(): string | null {
            throw new Error("Method not implemented.");
        }
        getDataTypeLabel(): string {
            throw new Error("Method not implemented.");
        }
        isNullable: boolean = false;
        getPropertyName(): string {
            return this.getName();
        }        
        getReaderRule(): ValueAdapterRule | undefined
        {
            throw new Error('Method not implemented.');
        }
        getWriterRule(): ValueAdapterRule | undefined
        {
            throw new Error('Method not implemented.');
        }
        getElementIdentifier(template?: string): string
        {
            throw new Error("Method not implemented.");
        }

        setElementIdentifier(elementIdentifier: string | null | undefined): void
        {
            throw new Error("Method not implemented.");
        }
        hasElementIdentifier(): boolean
        {
            throw new Error("Method not implemented.");
        }
        isChanged: boolean = false;
        changeCounter: number = 0;
        readOnly: boolean = false;
        isCalculated: boolean = false;
        calculate(options: FieldValueHostSetValueOptions, valueHostIdThatChanged?: ValueHostName): boolean {
            throw new Error("Method not implemented.");
        }
        textForUndefinedCalculationValue(): string {
            throw new Error("Method not implemented.");
        }
        saveIntoInstanceState(key: string, value: ValidTypesForInstanceStateStorage | undefined): void {
            throw new Error("Method not implemented.");
        }
        getFromInstanceState(key: string): ValidTypesForInstanceStateStorage | undefined {
            throw new Error("Method not implemented.");
        }
        getValidator(errorCode: string): IValidator | null {
            throw new Error("Method not implemented.");
        }
        isEnabled(): boolean {
            throw new Error("Method not implemented.");
        }
        setEnabled(enabled: boolean): void {
            throw new Error("Method not implemented.");
        }
        get initialEnabled(): boolean | undefined
        {
            return undefined;
        }

        _captureState(stateContainer: StateContainer): void {
            throw new Error("Method not implemented.");
        }        
        broadcastState(validationState: boolean = true, values: boolean = true): void
        {
            throw new Error("Method not implemented.");
        }        
    }
    test('Passing object with interface match returns same object.', () => {
        let testItem = new TestIFieldValueHostImplementation();

        expect(toIFieldValueHost(testItem)).toBe(testItem);
    });
  
    test('StaticValueHost return null.', () => {
        let vhm = new MockValueHostsManager(new MockJivsServices(false, false));
        let testItem = new StaticValueHost(vhm, {
                name: 'Field1',
                label: 'Label1'
            },
            {
                name: 'Field1',
                value: undefined
            });
        expect(toIFieldValueHost(testItem)).toBeNull();
    });            
    test('CalcValueHost return null.', () => {
        let vhm = new MockValueHostsManager(new MockJivsServices(false, false));
        let testItem = new CalcValueHost(vhm, {
                name: 'Field1',
                label: 'Label1',
                calcFn: (host, manager)=> 0
            },
            {
                name: 'Field1',
                value: undefined
            });
        expect(toIFieldValueHost(testItem)).toBeNull();
    });            
    test('Non-matching interface returns null.', () => {
        let testItem = {};
        expect(toIFieldValueHost(testItem)).toBeNull();
    });
    test('null returns null.', () => {
        expect(toIFieldValueHost(null)).toBeNull();
    });
    test('Non-object returns null.', () => {
        expect(toIFieldValueHost(100)).toBeNull();
    });
});

describe('toIFieldValueHostCallbacks function', () => {
    test('Passing actual FieldValueHost matches interface returns same object.', () => {
        let testItem = new MockValueHostsManager(new MockJivsServices(false, false));

        expect(toIFieldValueHostCallbacks(testItem)).toBe(testItem);
    });
    class TestIFieldValueHostCallbacksImplementation implements IFieldValueHostCallbacks {
        onValueChanged(vh: IValueHost, old: any) { }
        onValueHostInstanceStateChanged(vh: IValueHost, state: ValueHostInstanceState) { }
        onTextValueChanged(vh: IValidatableValueHost, old: any) { }
        onValueHostValidationStateChanged(vh: IValidatableValueHost, validationState: ValueHostValidationState) { }
    }
    test('Passing object with interface match returns same object.', () => {
        let testItem = new TestIFieldValueHostCallbacksImplementation();

        expect(toIFieldValueHostCallbacks(testItem)).toBe(testItem);
    });
    test('Non-matching interface returns null.', () => {
        let testItem = {};
        expect(toIFieldValueHostCallbacks(testItem)).toBeNull();
    });
    test('null returns null.', () => {
        expect(toIFieldValueHostCallbacks(null)).toBeNull();
    });
    test('Non-object returns null.', () => {
        expect(toIFieldValueHostCallbacks(100)).toBeNull();
    });
});

describe('No mocks!', () => {
    function createServices(logLevel: LoggingLevel = LoggingLevel.Debug): IJivsServices {
        let services = createJivsServicesForTesting();
        services.loggingService.minLevel = logLevel;
        return services;
    }

    test('setValue with validate=true, onValueHostValidationStateChanged called', () => {
        let onValidateResult: ValueHostValidationState | null = null;
        let services = createServices(LoggingLevel.Error);
        let logger = services.loggingService as ConsoleLoggingService;
        logger.overrideMinLevelWhen({
            feature: 'ValueHost',
            identity: 'Field1'
        });
        logger.overrideMinLevelWhen({
            category: LoggingCategory.Result,
        });
        let vmConfig = <ValueHostsManagerConfig>{
            services: services,
            valueHostConfigs: [],
        };
        vmConfig.valueHostConfigs.push(<FieldValueHostConfig>{
            valueHostType: ValueHostType.Field,
            name: 'Field1',
            lookupKey: LookupKey.String,
            validatorConfigs: [<ValidatorConfig>{
                validatorType: ValidatorType.Validator,
                errorMessage: 'error',
                conditionConfig: {
                    conditionType: ConditionType.Required
                }
            }]
        });

        let vhm = new ValueHostsManager(vmConfig);
        vhm.onValueHostValidationStateChanged = (vh, vr) => {
            onValidateResult = vr;
        };
        let vh = vhm.vh.field('Field1');
        vh.setValues('', '', { validate: true });   // empty is invalid

        expect(onValidateResult).toEqual(<ValueHostValidationState>{
            isValid: false,
            issuesFound: [{
                errorCode: ConditionType.Required,
                valueHostName: 'Field1',
                severity: ValidationSeverity.Severe,
                errorMessage: 'error',
                summaryMessage: 'error',
                doNotSave: true
            } ],
            doNotSave: true,
            asyncProcessing: false,
            status: ValidationStatus.Invalid,
            corrected: false
        });
    });        
});