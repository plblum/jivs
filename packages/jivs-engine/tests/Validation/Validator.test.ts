import
    {
        type RangeConditionConfig,
        type RequireTextConditionConfig,
        DataTypeCheckCondition,
        DataTypeCheckConditionConfig,
        RangeCondition,
        RequireTextCondition
    } from "../../src/Conditions/ConcreteConditions";

import { EqualToCondition, EqualToConditionConfig } from '../../src/Conditions/ComparisonCondition_classes';
import { ConditionFactory } from "../../src/Conditions/ConditionFactory";
import { ConditionType } from "../../src/Conditions/ConditionTypes";
import { WhenConditionConfig } from "../../src/Conditions/WhenCondition";
import { ValueHostName } from '../../src/DataTypes/BasicTypes';
import { LookupKey } from "../../src/DataTypes/LookupKeys";
import { type ICondition, ConditionCategory, ConditionEvaluateResult } from '../../src/Interfaces/Conditions';
import { FieldValueHostConfig, IFieldValueHost } from '../../src/Interfaces/FieldValueHost';
import { IDisposable } from "../../src/Interfaces/General_Purpose";
import type { IJivsServices } from "../../src/Interfaces/JivsServices";
import { LogDetails, LoggingCategory, LoggingLevel } from "../../src/Interfaces/LoggingService";
import { type TokenLabelAndValue, IMessageTokenSource, toIMessageTokenSource } from "../../src/Interfaces/MessageTokenSource";
import { IssueFound, IssueType, ValidateOptions, ValidationSeverity } from '../../src/Interfaces/Validation';
import { ErrorMessageAsFallbackPrefix, IValidator, ValidatorConfig, ValidatorType, ValidatorValidateResult } from '../../src/Interfaces/Validator';
import { IValidatorsValueHost } from "../../src/Interfaces/ValidatorsValueHostBase";
import { IValueHost } from '../../src/Interfaces/ValueHost';
import { IValueHostResolver } from '../../src/Interfaces/ValueHostResolver';
import { IValueHostsManager } from "../../src/Interfaces/ValueHostsManager";
import { ValueHostType } from "../../src/Interfaces/ValueHostFactory";
import { ErrorMessagesService } from '../../src/Services/ErrorMessagesService';
import { TestingLoggingService } from "../../src/Support/TestingLoggingService";
import { AlwaysMatchesConditionType, IsUndeterminedConditionType, NeverMatchesConditionType, ThrowsExceptionConditionType } from "../../src/Support/conditionsForTesting";
import { createJivsServicesForTesting, registerAllConditions } from "../../src/Support/createJivsServicesForTesting";
import { Validator, highestSeverity } from "../../src/Validation/Validator";
import { ValidatorFactory } from '../../src/Validation/ValidatorFactory';
import { ValueHostsManager } from '../../src/Validation/ValueHostsManager';

import { MockFieldValueHost, MockJivsServices, MockValueHostsManager } from "../TestSupport/mocks";


// subclass of Validator to expose many of its protected members so they
// can be individually tested
class PublicifiedValidator extends Validator {
    public exposeConfig(): ValidatorConfig {
        return this.config;
    }
    public exposeServices(): IJivsServices {
        return this.services;
    }
    public exposeValueHostsManager(): IValueHostsManager {
        return this.valueHostsManager;
    }
    public exposeValueHost(): IValidatorsValueHost {
        return this.valueHost;
    }

    public exposeEnabler(): ICondition | null {
        return this.enabler;
    }

    public exposeResolveSeverity(value: ValidationSeverity | ((validator: this) => ValidationSeverity) | null | undefined): ValidationSeverity
    {
        return this.resolveSeverity(value);
    }


    public exposeGetErrorMessageTemplate(): string {
        return this.getErrorMessageTemplate();
    }
    public exposeGetSummaryMessageTemplate(): string {
        return this.getSummaryMessageTemplate();
    }
}
/**
 * Returns an Validator (PublicifiedValidator subclass) ready for testing.
 * The returned ValueHostsManager includes two FieldValueHosts with IDs "Field1" and "Field2".
 * @param config - Provide just the properties that you want to test.
 * Any not supplied but are required will be assigned using these rules:
 * ConditionConfig - RequireTextConditiontType, ValueHostName: null
 * errorMessage: 'Local'
 * summaryMessage: 'Summary'
 * @returns An object with all of the parts that were setup including 
 * ValueHostsManager, Services, two ValueHosts, the complete Config,
 * and the Validator.
 */
function setupWithField1AndField2(config?: Partial<ValidatorConfig>,
    defaultCultureId: string = 'en'
): {
    vhm: MockValueHostsManager,
    services: MockJivsServices,
    valueHost1: MockFieldValueHost,
    valueHost2: MockFieldValueHost,
    config: ValidatorConfig,
    validator: PublicifiedValidator
} {
    let services = new MockJivsServices(true, true, defaultCultureId);
    let vhm = new MockValueHostsManager(services);
    let vh = vhm.addMockFieldValueHost('Field1', LookupKey.String, 'Label1');
    let vh2 = vhm.addMockFieldValueHost('Field2', LookupKey.String, 'Label2');
    const defaultConfig: ValidatorConfig = {
        validatorType: ValidatorType.Validator,
        conditionConfig: <RequireTextConditionConfig>
            { conditionType: ConditionType.RequireText, valueHostName: 'Field1' },
        errorMessage: 'Local',
        summaryMessage: 'Summary'
    };

    let updatedConfig: ValidatorConfig = (!config) ?
        defaultConfig :
        { ...defaultConfig, ...config };

    let testItem = new PublicifiedValidator(vh, updatedConfig);
    return {
        vhm: vhm,
        services: services,
        valueHost1: vh,
        valueHost2: vh2,
        config: updatedConfig,
        validator: testItem
    };
}

// constructor(valueHost: IFieldValueHost, config: ValidatorConfig)
describe('Validator.constructor and initial property values', () => {
    test('valueHost parameter null throws', () => {
        let config: ValidatorConfig = {
            validatorType: ValidatorType.Validator,
            conditionConfig: { conditionType: '' },
            errorMessage: ''
        };
        expect(() => new Validator(null!, config)).toThrow(/valueHost/);
    });
    test('config parameter null throws', () => {
        let services = new MockJivsServices(false, false);
        let vhm = new MockValueHostsManager(services);
        let vh = new MockFieldValueHost(vhm, '', '',);
        expect(() => new Validator(vh, null!)).toThrow(/config/);
    });
    test('Valid parameters create and setup supporting properties', () => {
        let setup = setupWithField1AndField2({
            conditionConfig: { conditionType: '' },
        });
        expect(setup.validator.exposeConfig()).toBe(setup.config);
        expect(setup.validator.exposeValueHostsManager()).toBe(setup.vhm);
        expect(()=>setup.validator.errorCode).toThrow();   // because errorCode is undefined and type=''
    });
});
describe('errorCode', () => {
    test('Value assigned is returned regardless of ConditionType', () => {
        let setup = setupWithField1AndField2({
            errorCode: 'TEST',
            conditionConfig: { conditionType: ConditionType.RequireText },
        });
        expect(setup.validator.errorCode).toBe('TEST');
    });
    test('Value assigned with whitespace is returned trimmed regardless of ConditionType', () => {
        let setup = setupWithField1AndField2({
            errorCode: ' TEST ',
            conditionConfig: { conditionType: ConditionType.RequireText },
        });
        expect(setup.validator.errorCode).toBe('TEST');
    });    
    test('Value empty string returns ConditionType', () => {
        let setup = setupWithField1AndField2({
            errorCode: '',
            conditionConfig: { conditionType: ConditionType.RequireText },
        });
        expect(setup.validator.errorCode).toBe(ConditionType.RequireText);
    });    
    test('Value undefined returns ConditionType', () => {
        let setup = setupWithField1AndField2({
            conditionConfig: { conditionType: ConditionType.RequireText },
        });
        expect(setup.validator.errorCode).toBe(ConditionType.RequireText);
    });   
    /* Couldn't find a way to set this up as omitted and unknown types both throw exceptions.
    test('Value undefined and same with conditiontype returns"UNKNOWN"', () => {
        let setup = setupWithField1AndField2({
            conditionConfig: { conditionType: '' },
        });
        
        expect(setup.validator.errorCode).toBe(ConditionType.Unknown);
    });     
    */
});
describe('Validator.condition', () => {
    test('Successful creation of RequireTextCondition using ConditionConfig', () => {
        let setup = setupWithField1AndField2({
            conditionConfig: <RequireTextConditionConfig>
                { conditionType: ConditionType.RequireText, valueHostName: null },
        });

        let condition: ICondition | null = null;
        expect(() => condition = setup.validator.condition).not.toThrow();
        expect(condition).not.toBeNull();
        expect(condition).toBeInstanceOf(RequireTextCondition);
    });
    test('Attempt to create Condition with ConditionConfig with invalid type throws', () => {
        let setup = setupWithField1AndField2({
            conditionConfig: { conditionType: 'UnknownType' },
        });

        let condition: ICondition | null = null;
        expect(() => condition = setup.validator.condition).toThrow(/not registered/);
    });
    test('Successful creation using ConditionCreator', () => {
        let setup = setupWithField1AndField2({
            conditionConfig: null,   // because the Setup function provides a default
            conditionCreator: (requestor) => {
                return {
                    conditionType: 'TEST',
                    evaluate: (valueHost, valueHostsManager) => {
                        return ConditionEvaluateResult.Match;
                    },
                    category: ConditionCategory.Undetermined
                };
            }
        });

        let condition: ICondition | null = null;
        expect(() => condition = setup.validator.condition).not.toThrow();
        expect(condition).not.toBeNull();
        expect(condition!.conditionType).toBe('TEST');
        expect(condition!.category).toBe(ConditionCategory.Undetermined);
        expect(condition!.evaluate(null, setup.vhm)).toBe(ConditionEvaluateResult.Match);
    });
    test('Neither Config or Creator setup throws', () => {
        let setup = setupWithField1AndField2({
            conditionConfig: null   // because the Setup function provides a default
        });

        let condition: ICondition | null = null;
        expect(() => condition = setup.validator.condition).toThrow(/setup/);
    });
    test('Both Config and Creator setup throws', () => {
        let setup = setupWithField1AndField2({
            conditionConfig: { conditionType: ConditionType.RequireText },
            conditionCreator: (requestor) => {
                return {
                    conditionType: 'TEST',
                    evaluate: (valueHost, valueHostsManager) => {
                        return ConditionEvaluateResult.Match;
                    },
                    category: ConditionCategory.Undetermined
                };
            }
        });

        let condition: ICondition | null = null;
        expect(() => condition = setup.validator.condition).toThrow(/both/);
    });
    test('ConditionCreator returns null throws', () => {
        let setup = setupWithField1AndField2({
            conditionConfig: null,
            conditionCreator: (requestor) => null
        });

        let condition: ICondition | null = null;
        expect(() => condition = setup.validator.condition).toThrow(/instance/);
    });
});
describe('Validator.enabler', () => {
//NOTE: Enabler is setup by using WhenCondition as the top level condition.    
    test('ValidatorConfig has no Enabler assigned sets Enabler to null', () => {
        let setup = setupWithField1AndField2({});

        let enabler: ICondition | null = null;
        expect(() => enabler = setup.validator.exposeEnabler()).not.toThrow();
        expect(enabler).toBeNull();
    });
    test('Successful creation of EqualToCondition', () => {
        let setup = setupWithField1AndField2({
            conditionConfig: <WhenConditionConfig>{
                conditionType: ConditionType.When,
                whenToEnableConfig: <EqualToConditionConfig>{
                    conditionType: ConditionType.EqualTo,
                    valueHostName: null
                },
                thenConfig: {
                    conditionType: ConditionType.RequireText,
                    valueHostName: 'Field1'
                }
            }            

        });

        let enabler: ICondition | null = null;
        expect(() => enabler = setup.validator.exposeEnabler()).not.toThrow();
        expect(enabler).not.toBeNull();
        expect(enabler).toBeInstanceOf(EqualToCondition);
    });
    test('Attempt to create Enabler with invalid type logs and replaces the condition with ErrorResponseCondition', () => {
        let setup = setupWithField1AndField2({
            conditionConfig: <WhenConditionConfig>{
                conditionType: ConditionType.When,
                whenToEnableConfig: {
                    conditionType: 'UnknownType'
                },
                thenConfig: {
                    conditionType: ConditionType.RequireText,
                    valueHostName: 'Field1'
                }
            }            
        });

        expect(() => setup.validator.exposeEnabler()).toThrow(/ConditionType/);

        let logger = setup.services.loggingService as TestingLoggingService;
        expect(logger.findMessage('UnknownType', LoggingLevel.Error, null)).toBeTruthy();
    });
    test('Attempt to create WhenCondition child condition with invalid type logs, throws, and replaces the condition with ErrorResponseCondition', () => {
        let setup = setupWithField1AndField2({
            conditionConfig: <WhenConditionConfig>{
                conditionType: ConditionType.When,
                whenToEnableConfig: {
                    conditionType: AlwaysMatchesConditionType
                },
                thenConfig: {
                    conditionType:  'UnknownType'
                }
            }            
        });
        let child: ICondition | null = null;
        expect(() => child = setup.validator.condition).toThrow(/ConditionType/);

        let enabler: ICondition | null = null;
        expect(() => enabler = setup.validator.exposeEnabler()).not.toThrow();
        expect(enabler).toBeNull(); // because of the error
        let logger = setup.services.loggingService as TestingLoggingService;
        expect(logger.findMessage('UnknownType', LoggingLevel.Error, null)).toBeTruthy();
    });    

    test('Not using WhenCondition sets enabler to null', () => {
        let setup = setupWithField1AndField2({
        });

        let enabler: ICondition | null = null;
        expect(() => enabler = setup.validator.exposeEnabler()).not.toThrow();
        expect(enabler).toBeNull();
    });
});
// Verify ordinary validators follow their configuration while the required native-type guard stays enabled.
describe('Validator.enabled', () => {
    test('Config.enabled = true, Enabled=true', () => {
        let setup = setupWithField1AndField2({
            enabled: true
        });

        expect(setup.validator.enabled).toBe(true);
    });
    test('Config.enabled = false, Enabled=false', () => {
        let setup = setupWithField1AndField2({
            enabled: false
        });

        expect(setup.validator.enabled).toBe(false);
    });
    test('Config.enabled = undefined, Enabled=true', () => {
        let setup = setupWithField1AndField2({
            enabled: undefined
        });

        expect(setup.validator.enabled).toBe(true);
    });
    test('Config.enabled = function, Enabled= result of function', () => {
        let setup = setupWithField1AndField2({

            enabled: (iv: IValidator) => enabledForFn
        });

        let enabledForFn = true;
        expect(setup.validator.enabled).toBe(true);
        enabledForFn = false;
        expect(setup.validator.enabled).toBe(false);
    });

    test('Config.enabled = false for DataTypeCheckCondition, Enabled=true and instance state is updated', () => {
        let setup = setupWithField1AndField2({
            conditionConfig: <DataTypeCheckConditionConfig>{ conditionType: ConditionType.DataTypeCheck, valueHostName: null },
            enabled: false
        });

        expect(setup.validator.condition).toBeInstanceOf(DataTypeCheckCondition);
        expect(setup.validator.enabled).toBe(true);
        expect(setup.valueHost1.getFromInstanceState('_IV[DataTypeCheck].enabled')).toBe(true);
    });

    test('setEnabled(false) for DataTypeCheckCondition keeps it enabled in instance state', () => {
        let setup = setupWithField1AndField2({
            conditionConfig: <DataTypeCheckConditionConfig>{ conditionType: ConditionType.DataTypeCheck, valueHostName: null }
        });

        setup.validator.setEnabled(false);

        expect(setup.validator.enabled).toBe(true);
        expect(setup.valueHost1.getFromInstanceState('_IV[DataTypeCheck].enabled')).toBe(true);
    });

    test('Config.enabled = true but setEnabled sets it to false, Enabled=false', () => {
        let setup = setupWithField1AndField2({
            enabled: true
        });

        setup.validator.setEnabled(false);
        expect(setup.validator.enabled).toBe(false);
        setup.validator.setEnabled(true);
        expect(setup.validator.enabled).toBe(true);
    });    
});


describe('Validator.severity', () => {
    test('Config.severity = Error, severity=Error', () => {
        let setup = setupWithField1AndField2({
            severity: ValidationSeverity.Error
        });

        expect(setup.validator.exposeResolveSeverity(setup.validator.exposeConfig().severity)).toBe(ValidationSeverity.Error);
    });
    test('Config.severity = Warning, severity=Warning', () => {
        let setup = setupWithField1AndField2({
            severity: ValidationSeverity.Warning
        });

        expect(setup.validator.exposeResolveSeverity(setup.validator.exposeConfig().severity)).toBe(ValidationSeverity.Warning);
    });
    test('Config.severity = Severe, severity=Severe', () => {
        let setup = setupWithField1AndField2({
            severity: ValidationSeverity.Severe
        });

        expect(setup.validator.exposeResolveSeverity(setup.validator.exposeConfig().severity)).toBe(ValidationSeverity.Severe);
    });  
    test('Conditions that use severity=Severe when Config.severity = undefined', () => {
        function checkDefaultSeverity(conditionType: string, ) {
            let setup = setupWithField1AndField2({
                conditionConfig: {
                    conditionType: conditionType
                },
                severity: undefined
            });
            registerAllConditions((setup.services.conditionFactory as ConditionFactory));

            expect(setup.validator.exposeResolveSeverity(setup.validator.exposeConfig().severity)).toBe(ValidationSeverity.Severe);
        }
        checkDefaultSeverity(ConditionType.RequireText);
        checkDefaultSeverity(ConditionType.DataTypeCheck);
        checkDefaultSeverity(ConditionType.RegExp);
        checkDefaultSeverity(ConditionType.NotNull);
    });
    test('Conditions that use severity=Error when Config.severity = undefined', () => {
        function checkDefaultSeverity(conditionType: string) {
            let setup = setupWithField1AndField2({
                conditionConfig: {
                    conditionType: conditionType
                },
                severity: undefined
            });

            expect(setup.validator.exposeResolveSeverity(setup.validator.exposeConfig().severity)).toBe(ValidationSeverity.Error);
        }
        checkDefaultSeverity(ConditionType.Range);
        checkDefaultSeverity(ConditionType.StringLength);
        checkDefaultSeverity(ConditionType.EqualTo);
        checkDefaultSeverity(ConditionType.NotEqualTo);
        checkDefaultSeverity(ConditionType.GreaterThan);
        checkDefaultSeverity(ConditionType.GreaterThanOrEqual);
        checkDefaultSeverity(ConditionType.LessThan);
        checkDefaultSeverity(ConditionType.LessThanOrEqual);
        checkDefaultSeverity(ConditionType.All);
        checkDefaultSeverity(ConditionType.Any);
        checkDefaultSeverity(ConditionType.CountMatches);

    });
    test('RangeCondition Config.severity = undefined, severity=Error', () => {
        let setup = setupWithField1AndField2({
            conditionConfig: {
                conditionType: ConditionType.Range
            },
            severity: undefined
        });

        expect(setup.validator.exposeResolveSeverity(setup.validator.exposeConfig().severity)).toBe(ValidationSeverity.Error);
    });
    test('AllMatchCondition Config.severity = undefined, severity=Error', () => {
        let setup = setupWithField1AndField2({
            conditionConfig: {
                conditionType: ConditionType.All
            },
            severity: undefined
        });

        expect(setup.validator.exposeResolveSeverity(setup.validator.exposeConfig().severity)).toBe(ValidationSeverity.Error);
    });
    test('Config.severity = function, severity= result of function', () => {
        let setup = setupWithField1AndField2({
            severity: (iv: IValidator) => severityForFn
        });

        let severityForFn: ValidationSeverity = ValidationSeverity.Warning;
        expect(setup.validator.exposeResolveSeverity(setup.validator.exposeConfig().severity)).toBe(ValidationSeverity.Warning);
        severityForFn = ValidationSeverity.Error;
        expect(setup.validator.exposeResolveSeverity(setup.validator.exposeConfig().severity)).toBe(ValidationSeverity.Error);
        severityForFn = ValidationSeverity.Severe;
        expect(setup.validator.exposeResolveSeverity(setup.validator.exposeConfig().severity)).toBe(ValidationSeverity.Severe);
    });
});

function setupForLocalization(activeCultureID: string): PublicifiedValidator {
    let setup = setupWithField1AndField2({
        errorMessage: 'EM-fallback',
        errorMessagel10n: 'EM',
        summaryMessage: 'SEM-fallback',
        summaryMessagel10n: 'SEM'
    }, activeCultureID);
    let tlService = setup.services.errorMessagesService as ErrorMessagesService;
    tlService.register('EM', {
        'en': 'enErrorMessage',
        'es': 'esErrorMessage'
    });
    tlService.register('SEM', {
        'en': 'enSummaryMessage',
        'es': 'esSummaryMessage'
    });
    return setup.validator;
}
describe('Validator.getErrorMessageTemplate', () => {
    test('Config.errorMessage = string, return the same string', () => {
        let setup = setupWithField1AndField2({
            errorMessage: 'Test',
        });

        expect(setup.validator.exposeGetErrorMessageTemplate()).toBe('Test');
    });

    test('Config.errorMessage = function, getErrorMessageTemplate= result of function', () => {
        let setup = setupWithField1AndField2({
            errorMessage: (iv: IValidator) => errorMessageForFn
        });

        let errorMessageForFn = 'Test';
        expect(setup.validator.exposeGetErrorMessageTemplate()).toBe('Test');
    });
    test('Config.errorMessage = function, throws when function returns static error message', () => {
        let setup = setupWithField1AndField2({
            errorMessage: (iv: IValidator) => null!
        });

        expect(setup.validator.exposeGetErrorMessageTemplate()).toBe(Validator.errorMessageMissing);
    });

    test('ErrorMessagesService used for labels with existing en language and active culture of en', () => {
        let testItem = setupForLocalization('en');
        expect(testItem.exposeGetErrorMessageTemplate()).toBe('enErrorMessage');
    });

    test('ErrorMessagesService used for labels with existing en language and active culture of en-US', () => {
        let testItem = setupForLocalization('en-US');
        expect(testItem.exposeGetErrorMessageTemplate()).toBe('enErrorMessage');
    });

    test('ErrorMessagesService used for labels with existing es language and active culture of es-SP', () => {
        let testItem = setupForLocalization('es-SP');
        expect(testItem.exposeGetErrorMessageTemplate()).toBe('esErrorMessage');
    });

    test('ErrorMessagesService not setup for fr language and active culture of fr uses errorMessage property', () => {
        let testItem = setupForLocalization('fr');
        expect(testItem.exposeGetErrorMessageTemplate()).toBe('EM-fallback');
    });
    test('ErrorMessagesService not setup for fr-FR language and active culture of fr uses errorMessage property', () => {
        let testItem = setupForLocalization('fr-FR');
        expect(testItem.exposeGetErrorMessageTemplate()).toBe('EM-fallback');
    });

    test('ErrorMessagesService.GetErrorMessage used because errorMessage is not supplied', () => {
      
        let setup = setupWithField1AndField2({
            errorMessage: null,
            errorMessagel10n: null,
        }, 'en');
        (setup.services.errorMessagesService as ErrorMessagesService).registerErrorMessage(ConditionType.RequireText, null, {
            '*': 'Default Error Message'
        });
        let testItem = setup.validator;
    
        expect(testItem.exposeGetErrorMessageTemplate()).toBe('Default Error Message');
    });    
    test('ErrorMessagesService.GetErrorMessage is not used because errorMessage is supplied', () => {
      
        let setup = setupWithField1AndField2({
            errorMessage: 'supplied',
            errorMessagel10n: null,
        }, 'en');

        (setup.services.errorMessagesService as ErrorMessagesService).registerErrorMessage(ConditionType.RequireText, null, {
            '*': 'Default Error Message'
        });
        let testItem = setup.validator;
    
        expect(testItem.exposeGetErrorMessageTemplate()).toBe('supplied');
    });        
    test('ErrorMessagesService.GetErrorMessage together with both Condition Type and DataTypeLookupKey', () => {
      
        let setup = setupWithField1AndField2({
            conditionConfig: {
                conditionType: ConditionType.DataTypeCheck
            },
            errorMessage: null,
            errorMessagel10n: null,
        }, 'en');
        (setup.services.errorMessagesService as ErrorMessagesService).registerErrorMessage(ConditionType.DataTypeCheck, LookupKey.String, // LookupKey must conform to ValueHost.dataType
        {
            '*': 'Default Error Message'
        });
        let testItem = setup.validator;
    
        expect(testItem.exposeGetErrorMessageTemplate()).toBe('Default Error Message');
    });        
    test('ErrorMessagesService.GetErrorMessage where DataTypeLookupKey does not match and ConditionType alone works', () => {
      
        let setup = setupWithField1AndField2({
            conditionConfig: {
                conditionType: ConditionType.DataTypeCheck
            },
            errorMessage: null,
            errorMessagel10n: null,
        }, 'en');
        (setup.services.errorMessagesService as ErrorMessagesService).registerErrorMessage(ConditionType.DataTypeCheck, null,
        {
            '*': 'Default Error Message'
        });        
        (setup.services.errorMessagesService as ErrorMessagesService).registerErrorMessage(ConditionType.DataTypeCheck, LookupKey.Date, // LookupKey of VH is LookupKey.String
        {
            '*': 'Default Error Message-String'
        });
        let testItem = setup.validator;
    
        expect(testItem.exposeGetErrorMessageTemplate()).toBe('Default Error Message');
    }); 
});

function registeredMessages(setup: ReturnType<typeof setupWithField1AndField2>): ErrorMessagesService {
    return setup.services.errorMessagesService as ErrorMessagesService;
}

// A message starting with ErrorMessageAsFallbackPrefix is only used when nothing is registered for it.
describe('Validator.getErrorMessageTemplate with ErrorMessageAsFallbackPrefix', () => {
    const fallback = ErrorMessageAsFallbackPrefix + 'Fallback';

    test('Nothing registered: the message is returned without the prefix', () => {
        let setup = setupWithField1AndField2({ errorMessage: fallback });
        expect(setup.validator.exposeGetErrorMessageTemplate()).toBe('Fallback');
    });
    test('A function returning a prefixed message is treated the same as a string', () => {
        let setup = setupWithField1AndField2({ errorMessage: (iv: IValidator) => fallback });
        expect(setup.validator.exposeGetErrorMessageTemplate()).toBe('Fallback');
    });
    test('A message registered for the errorCode wins over the fallback', () => {
        let setup = setupWithField1AndField2({ errorMessage: fallback });
        registeredMessages(setup).registerErrorMessage(ConditionType.RequireText, null, { '*': 'Registered' });
        expect(setup.validator.exposeGetErrorMessageTemplate()).toBe('Registered');
    });
    test('A message registered for the errorCode and data type wins over one for the errorCode only', () => {
        let setup = setupWithField1AndField2({ errorMessage: fallback });
        registeredMessages(setup).registerErrorMessage(ConditionType.RequireText, null, { '*': 'Registered' });
        registeredMessages(setup).registerErrorMessage(ConditionType.RequireText, LookupKey.String, { '*': 'Registered for String' });
        expect(setup.validator.exposeGetErrorMessageTemplate()).toBe('Registered for String');
    });
    test('A message found by errorMessagel10n wins over the registered message', () => {
        let setup = setupWithField1AndField2({ errorMessage: fallback, errorMessagel10n: 'KEY' }, 'en');
        registeredMessages(setup).register('KEY', { 'en': 'Localized' });
        registeredMessages(setup).registerErrorMessage(ConditionType.RequireText, null, { '*': 'Registered' });
        expect(setup.validator.exposeGetErrorMessageTemplate()).toBe('Localized');
    });
    test('errorMessagel10n not found: the registered message wins over the fallback', () => {
        let setup = setupWithField1AndField2({ errorMessage: fallback, errorMessagel10n: 'UNKNOWN' }, 'en');
        registeredMessages(setup).registerErrorMessage(ConditionType.RequireText, null, { '*': 'Registered' });
        expect(setup.validator.exposeGetErrorMessageTemplate()).toBe('Registered');
    });
    test('errorMessagel10n not found and nothing registered: the message is returned without the prefix', () => {
        let setup = setupWithField1AndField2({ errorMessage: fallback, errorMessagel10n: 'UNKNOWN' }, 'en');
        expect(setup.validator.exposeGetErrorMessageTemplate()).toBe('Fallback');
    });
});

describe('Validator.getSummaryMessageTemplate with ErrorMessageAsFallbackPrefix', () => {
    const fallback = ErrorMessageAsFallbackPrefix + 'Summary fallback';

    test('Nothing registered: the summary message is returned without the prefix, not the error message', () => {
        let setup = setupWithField1AndField2({ errorMessage: 'Local', summaryMessage: fallback });
        expect(setup.validator.exposeGetSummaryMessageTemplate()).toBe('Summary fallback');
    });
    test('A registered summary message wins over the fallback', () => {
        let setup = setupWithField1AndField2({ errorMessage: 'Local', summaryMessage: fallback });
        registeredMessages(setup).registerSummaryMessage(ConditionType.RequireText, null, { '*': 'Registered' });
        expect(setup.validator.exposeGetSummaryMessageTemplate()).toBe('Registered');
    });
    test('Prefixed summary with summaryMessagel10n not found and nothing registered returns the fallback', () => {
        let setup = setupWithField1AndField2({ errorMessage: 'Local', summaryMessage: fallback, summaryMessagel10n: 'UNKNOWN' }, 'en');
        expect(setup.validator.exposeGetSummaryMessageTemplate()).toBe('Summary fallback');
    });
    test('summaryMessagel10n not found and summaryMessage unassigned uses the registered summary message', () => {
        let setup = setupWithField1AndField2({ errorMessage: 'Local', summaryMessage: null, summaryMessagel10n: 'UNKNOWN' }, 'en');
        registeredMessages(setup).registerSummaryMessage(ConditionType.RequireText, null, { '*': 'Registered' });
        expect(setup.validator.exposeGetSummaryMessageTemplate()).toBe('Registered');
    });
    test('summaryMessagel10n not found, summaryMessage unassigned and nothing registered uses the error message', () => {
        let setup = setupWithField1AndField2({ errorMessage: 'Local', summaryMessage: null, summaryMessagel10n: 'UNKNOWN' }, 'en');
        expect(setup.validator.exposeGetSummaryMessageTemplate()).toBe('Local');
    });
    test('No summary message: a prefixed error message is used without the prefix', () => {
        let setup = setupWithField1AndField2({ errorMessage: ErrorMessageAsFallbackPrefix + 'Fallback', summaryMessage: null });
        expect(setup.validator.exposeGetSummaryMessageTemplate()).toBe('Fallback');
    });
});
describe('Validator.GetSummaryMessageTemplate', () => {
    test('Config.summaryMessage = string, return the same string', () => {
        let setup = setupWithField1AndField2({
            errorMessage: 'Local',
            summaryMessage: 'Summary',
        });

        expect(setup.validator.exposeGetSummaryMessageTemplate()).toBe('Summary');
    });
    test('Config.summaryMessage = null, return errorMessage', () => {
        let setup = setupWithField1AndField2({
            errorMessage: 'Local',
            summaryMessage: null,
        });

        expect(setup.validator.exposeGetSummaryMessageTemplate()).toBe('Local');
    });
    test('Config.summaryMessage = undefined, return errorMessage', () => {
        let setup = setupWithField1AndField2({
            errorMessage: 'Local',
            summaryMessage: undefined
        });

        expect(setup.validator.exposeGetSummaryMessageTemplate()).toBe('Local');
    });
    test('Config.summaryMessage = function, GetSummaryMessageTemplate= result of function', () => {
        let setup = setupWithField1AndField2({
            errorMessage: 'Local',
            summaryMessage: (iv: IValidator) => summaryMessageForFn
        });

        let summaryMessageForFn = 'Summary';
        expect(setup.validator.exposeGetSummaryMessageTemplate()).toBe('Summary');
    });
    test('Config.summaryMessage = function that returns null GetSummaryMessageTemplate = errorMessage', () => {
        let setup = setupWithField1AndField2({
            errorMessage: 'Local',
            summaryMessage: (iv: IValidator) => null!
        });

        expect(setup.validator.exposeGetSummaryMessageTemplate()).toBe('Local');
    });

    test('ErrorMessagesService used for labels with existing en language and active culture of en', () => {
        let testItem = setupForLocalization('en');
        expect(testItem.exposeGetSummaryMessageTemplate()).toBe('enSummaryMessage');
    });

    test('ErrorMessagesService used for labels with existing en language and active culture of en-US', () => {
        let testItem = setupForLocalization('en-US');
        expect(testItem.exposeGetSummaryMessageTemplate()).toBe('enSummaryMessage');
    });

    test('ErrorMessagesService used for labels with existing es language and active culture of es-SP', () => {
        let testItem = setupForLocalization('es-SP');
        expect(testItem.exposeGetSummaryMessageTemplate()).toBe('esSummaryMessage');
    });

    test('ErrorMessagesService not setup for fr language and active culture of fr uses summaryMessage property', () => {
        let testItem = setupForLocalization('fr');
        expect(testItem.exposeGetSummaryMessageTemplate()).toBe('SEM-fallback');
    });
    test('ErrorMessagesService not setup for fr-FR language and active culture of fr uses summaryMessage property', () => {
        let testItem = setupForLocalization('fr-FR');
        expect(testItem.exposeGetSummaryMessageTemplate()).toBe('SEM-fallback');
    });
    test('ErrorMessagesService.GetSummaryMessage used because summaryMessage is not supplied', () => {
      
        let setup = setupWithField1AndField2({
            summaryMessage: null,
            summaryMessagel10n: null,
        }, 'en');
        (setup.services.errorMessagesService as ErrorMessagesService).registerSummaryMessage(ConditionType.RequireText, null, {
            '*': 'Default Error Message'
        });
        let testItem = setup.validator;
    
        expect(testItem.exposeGetSummaryMessageTemplate()).toBe('Default Error Message');
    });    
    test('ErrorMessagesService.GetSummaryMessage is not used because summaryMessage is supplied', () => {
      
        let setup = setupWithField1AndField2({
            summaryMessage: 'supplied',
            summaryMessagel10n: null,
        }, 'en');

        (setup.services.errorMessagesService as ErrorMessagesService).registerSummaryMessage(ConditionType.RequireText, null, {
            '*': 'Default Error Message'
        });
        let testItem = setup.validator;
    
        expect(testItem.exposeGetSummaryMessageTemplate()).toBe('supplied');
    });        
    test('ErrorMessagesService.GetSummaryMessage together with both Condition Type and DataTypeLookupKey', () => {
      
        let setup = setupWithField1AndField2({
            conditionConfig: {
                conditionType: ConditionType.DataTypeCheck
            },
            summaryMessage: null,
            summaryMessagel10n: null,
        }, 'en');
        (setup.services.errorMessagesService as ErrorMessagesService).registerSummaryMessage(ConditionType.DataTypeCheck, LookupKey.String, // LookupKey must conform to ValueHost.dataType
        {
            '*': 'Default Error Message'
        });
        let testItem = setup.validator;
    
        expect(testItem.exposeGetSummaryMessageTemplate()).toBe('Default Error Message');
    });        
    test('ErrorMessagesService.GetSummaryMessage where DataTypeLookupKey does not match and ConditionType alone works', () => {
      
        let setup = setupWithField1AndField2({
            conditionConfig: {
                conditionType: ConditionType.DataTypeCheck
            },
            summaryMessage: null,
            summaryMessagel10n: null,
        }, 'en');
        (setup.services.errorMessagesService as ErrorMessagesService).registerSummaryMessage(ConditionType.DataTypeCheck, null,
        {
            '*': 'Default Error Message'
        });        
        (setup.services.errorMessagesService as ErrorMessagesService).registerSummaryMessage(ConditionType.DataTypeCheck, LookupKey.Date, // LookupKey of VH is LookupKey.String
        {
            '*': 'Default Error Message-String'
        });
        let testItem = setup.validator;
    
        expect(testItem.exposeGetSummaryMessageTemplate()).toBe('Default Error Message');
    }); 

});
// validate(group?: string): IssueFound | null
describe('Validator.validate', () => {

    test('No issue found. Returns ConditionEvaluateResult.Match', () => {
        let setup = setupWithField1AndField2();
        setup.services.loggingService.minLevel = LoggingLevel.Info;
        setup.valueHost1.setValue('valid');

        let vrResult: ValidatorValidateResult | Promise<ValidatorValidateResult> | null = null;
        expect(() => vrResult = setup.validator.validate({})).not.toThrow();
        expect(vrResult).not.toBeNull();
        expect(vrResult).not.toBeInstanceOf(Promise);
        vrResult = vrResult as unknown as ValidatorValidateResult;
        expect(vrResult!.issueFound).toBeNull();
        expect(vrResult!.conditionEvaluateResult).toBe(ConditionEvaluateResult.Match);
        let logger = setup.services.loggingService as TestingLoggingService;
        expect(logger.findMessage('Match', LoggingLevel.Info, LoggingCategory.Result)).toBeTruthy();
    });
    function testSeverity(severity: ValidationSeverity): void {
        let setup = setupWithField1AndField2({
            severity: severity
        });
        setup.services.loggingService.minLevel = LoggingLevel.Info;
        setup.valueHost1.setValue('');   // will be invalid
        let vrResult: ValidatorValidateResult | Promise<ValidatorValidateResult> | null = null;
        expect(() => vrResult = setup.validator.validate({})).not.toThrow();
        expect(vrResult).not.toBeNull();
        expect(vrResult).not.toBeInstanceOf(Promise);
        vrResult = vrResult as unknown as ValidatorValidateResult;
        expect(vrResult!.issueFound).not.toBeNull();
        expect(vrResult!.issueFound!.errorCode).toBe(ConditionType.RequireText);
        expect(vrResult!.issueFound!.severity).toBe(severity);
        expect(vrResult!.conditionEvaluateResult).toBe(ConditionEvaluateResult.NoMatch);
        let logger = setup.services.loggingService as TestingLoggingService;
        expect(logger.findMessage('NoMatch', LoggingLevel.Info, LoggingCategory.Result)).toBeTruthy();     
        expect(logger.findMessage('Validation errorcode "RequireText"', LoggingLevel.Info, LoggingCategory.Result)).toBeTruthy();                
    }
    test('Warning Issue found. Returns the issue with severity = warning', () => {
        testSeverity(ValidationSeverity.Warning);
    });
    test('Error Issue found. Returns the issue with severity = error', () => {
        testSeverity(ValidationSeverity.Error);
    });
    test('Severe Issue found. Returns the issue with severity = severe', () => {
        testSeverity(ValidationSeverity.Severe);
    });
    function testErrorMessages(errorMessage: string | ((host: IValidator) => string),
        summaryMessage: string | ((host: IValidator) => string) | null,
        expectedErrorMessage: string, expectedSummaryMessage: string): void {
        let setup = setupWithField1AndField2({
            errorMessage: errorMessage,
            summaryMessage: summaryMessage,
        });
        setup.valueHost1.setValue('');   // will be an issue
        let vrResult: ValidatorValidateResult | Promise<ValidatorValidateResult> | null = null;
        expect(() => vrResult = setup.validator.validate({})).not.toThrow();
        expect(vrResult).not.toBeNull();
        expect(vrResult).not.toBeInstanceOf(Promise);
        vrResult = vrResult as unknown as ValidatorValidateResult;
        expect(vrResult!.issueFound).not.toBeNull();

        let issueFound = vrResult!.issueFound;
        expect(issueFound!.errorCode).toBe(ConditionType.RequireText);
        expect(issueFound!.errorMessage).toEqual(expectedErrorMessage);
        expect(issueFound!.summaryMessage).toEqual(expectedSummaryMessage);
    }
    test('Issue found. Only errorMessage supplied. Summary is the same as errorMessage', () => {
        testErrorMessages('Local', null, 'Local', 'Local');
    });
    test('Issue found. errorMessage and summaryMessage supplied. Issue reflects them', () => {
        testErrorMessages('Local', 'Summary', 'Local', 'Summary');
    });
    test('Issue found. errorMessage and summaryMessage supplied each with tokens. Error messages both have correctly replaced the tokens.', () => {
        testErrorMessages(
            '{Label} Local',
            '{Label} Summary',
            [{ formatted: 'Label1', purpose: 'label' }, { text: ' Local' }] as any,
            [{ formatted: 'Label1', purpose: 'label' }, { text: ' Summary' }] as any
        );
    });
    function testConditionHasIssueButDisabledReturnsNull(configChanges: Partial<ValidatorConfig>,
        loggedMessage: string, loggingLevel: LoggingLevel): void {
        let setup = setupWithField1AndField2(configChanges);
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;  // to confirm logged condition result        
        setup.valueHost1.setValue('');   // will be invalid
        setup.valueHost2.setValueToUndefined();   // for use by Enabler to be invalid
        let vrResult: ValidatorValidateResult | Promise<ValidatorValidateResult> | null = null;
        expect(() => vrResult = setup.validator.validate({})).not.toThrow();
        expect(vrResult).not.toBeNull();
        expect(vrResult).not.toBeInstanceOf(Promise);
        vrResult = vrResult as unknown as ValidatorValidateResult;
        expect(vrResult!.issueFound).toBeNull();
        expect(logger.findMessage(loggedMessage, loggingLevel)).toBeTruthy();
    }
    test('Issue exists. Enabled = false. Returns null', () => {
        testConditionHasIssueButDisabledReturnsNull({
            enabled: false
        }, 'Config.enabled', LoggingLevel.Info);
    });
    test('Issue exists. Enabler = NoMatch. Returns null', () => {
        testConditionHasIssueButDisabledReturnsNull({
            conditionConfig: <WhenConditionConfig>{
                conditionType: ConditionType.When,
                whenToEnableConfig: <RequireTextConditionConfig>{
                    conditionType: ConditionType.RequireText,
                    valueHostName: 'Field2'
                },
                thenConfig: {
                    conditionType: ConditionType.RequireText,
                    valueHostName: 'Field1'
                }
            }
        }, 'Enabler using', LoggingLevel.Info);
    });
    test('Issue exists. Enabler = Undetermined. Returns null', () => {
        testConditionHasIssueButDisabledReturnsNull({
            conditionConfig: <WhenConditionConfig>{
                conditionType: ConditionType.When,
                whenToEnableConfig: <RequireTextConditionConfig>{
                    conditionType: IsUndeterminedConditionType,
                    valueHostName: 'Field2'
                },
                thenConfig: {
                    conditionType: ConditionType.RequireText,
                    valueHostName: 'Field1'
                }
            }
        }, 'Enabler using', LoggingLevel.Info);
    });
    function testConditionHasIssueAndBlockingCheckPermitsValidation(
        configChanges: Partial<ValidatorConfig>,
        validateOptions: ValidateOptions, loggedMessage: string | null,
        logLevel: LoggingLevel | null,
        issueExpected: boolean = true): void {
        let setup = setupWithField1AndField2(configChanges);
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;  // to confirm logged condition result
        setup.valueHost1.setValue('');   // will be invalid
        setup.valueHost2.setValue('ABC');   // for use by Enabler to enable the condition
        let vrResult: ValidatorValidateResult | Promise<ValidatorValidateResult> | null = null;
        expect(() => vrResult = setup.validator.validate(validateOptions)).not.toThrow();
        expect(vrResult).not.toBeNull();
        expect(vrResult).not.toBeInstanceOf(Promise);
        vrResult = vrResult as unknown as ValidatorValidateResult;
        if (issueExpected)
            expect(vrResult!.issueFound).not.toBeNull();
        else
            expect(vrResult!.issueFound).toBeNull();

        if (loggedMessage || logLevel)
            expect(logger.findMessage(loggedMessage, logLevel)).toBeTruthy();
    }


    test('Issue exists. Enabler = Match. Returns Issue with correct error messages', () => {
        testConditionHasIssueAndBlockingCheckPermitsValidation({
            conditionConfig: <WhenConditionConfig>{
                conditionType: ConditionType.When,
                whenToEnableConfig: <RequireTextConditionConfig>{
                // the text value is 'ABC', which causes this condition to return Match
                    conditionType: ConditionType.RequireText,
                    valueHostName: 'Field2'
                },
                thenConfig: {
                    conditionType: ConditionType.RequireText,
                    valueHostName: 'Field1'
                }
            }            
        }, {}, null, null);
    });
    test('Issue exists and Require is still evaluated by Validator when IValidateOption.Preliminary = true. ValidatorsValueHostBase decides whether to keep it.', () => {
        testConditionHasIssueAndBlockingCheckPermitsValidation({
        }, { preliminary: true }, null, null, true);
    });
    test('Issue exists and Require is evaluated (as NoMatch) because IValidateOption.Preliminary = false.', () => {
        testConditionHasIssueAndBlockingCheckPermitsValidation({
        }, { preliminary: false }, null, null, true);
    });

    test('Demonstrate that duringEdit=false does not use evaluateDuringEdits.', () => {
        testConditionHasIssueAndBlockingCheckPermitsValidation({
        }, { duringEdit: false }, null, null, true);
    });
    test('Issue exists but NeverMatchCondition is skipped because IValidateOption.DuringEdit = true.', () => {
        testConditionHasIssueAndBlockingCheckPermitsValidation({
            conditionConfig: {
                conditionType: NeverMatchesConditionType
            }
        }, { duringEdit: true }, null, null, false);
    });
    test('Issue exists and NeverMatchCondition is run because IValidateOption.DuringEdit = false.', () => {
        testConditionHasIssueAndBlockingCheckPermitsValidation({
            conditionConfig: {
                conditionType: NeverMatchesConditionType
            }
        }, { duringEdit: false }, null, null, true);
    });

    function testDuringEditIsTrue(configChanges: Partial<ValidatorConfig>,
        textValue: string, 
        loggedMessage: string, logLevel: LoggingLevel, issueExpected: boolean = true): void {
        let setup = setupWithField1AndField2(configChanges);
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;  // to confirm logged condition result
        setup.valueHost1.setTextValue(textValue);   // for RequireTextCondition.evaluateDuringEdit
        let vrResult: ValidatorValidateResult | Promise<ValidatorValidateResult> | null = null;
        expect(() => vrResult = setup.validator.validate({ duringEdit: true})).not.toThrow();
        expect(vrResult).not.toBeNull();
        expect(vrResult).not.toBeInstanceOf(Promise);
        vrResult = vrResult as unknown as ValidatorValidateResult;
        if (issueExpected)
            expect(vrResult!.issueFound).not.toBeNull();
        else
            expect(vrResult!.issueFound).toBeNull();

        expect(logger.findMessage(loggedMessage, logLevel)).toBeTruthy();
    }
    test('ValidationOption.duringEdit = true with issue found.', () => {
        testDuringEditIsTrue({}, '', 'DuringEdit', LoggingLevel.Debug, true);
    });    
    test('ValidationOption.duringEdit = true with no issue found.', () => {
        testDuringEditIsTrue({}, 'A', 'DuringEdit', LoggingLevel.Debug, false);
    });        
    test('Condition throws causing result of Undetermined and log to identify exception', () => {
        let setup = setupWithField1AndField2({
            conditionConfig: { conditionType: ThrowsExceptionConditionType }
        });

        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Info;  // to confirm logged condition result
        let vrResult: ValidatorValidateResult | Promise<ValidatorValidateResult> | null = null;
        expect(() => vrResult = setup.validator.validate({})).not.toThrow();
        expect(vrResult).not.toBeNull();
        expect(vrResult).not.toBeInstanceOf(Promise);
        vrResult = vrResult as unknown as ValidatorValidateResult;
        expect(vrResult).not.toBeNull();
        expect(vrResult!.issueFound).toBeNull();
        expect(vrResult!.conditionEvaluateResult).toBe(ConditionEvaluateResult.Undetermined);

        expect(logger.findMessage('Always throws', LoggingLevel.Error)).toBeTruthy();
    });

    test('With loggingLevel=Debug, expect validate() to log Starting Validation for error code [errorCode]', () => {
        let setup = setupWithField1AndField2();
        let logger = setup.services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;
        setup.valueHost1.setValue('valid');

        setup.validator.validate({});
        expect(logger.findMessage('Starting Validation for errorcode', LoggingLevel.Debug)).toBeTruthy();
    });    
});
// The issue type belongs to the exact evaluation, even when logging reenters validation.
describe('Validator evaluated issue classification', () => {
    class ReentrantLoggingService extends TestingLoggingService {
        public onConditionResult: (() => void) | null = null;
        protected override writeLog(level: LoggingLevel, details: LogDetails): void {
            super.writeLog(level, details);
            if (details.message === 'Condition Stateful evaluated as NoMatch' && this.onConditionResult) {
                let callback = this.onConditionResult;
                this.onConditionResult = null;
                callback();
            }
        }
    }

    test.each([false, true])('Captures the evaluated type before a reentrant log callback, duringEdit=%s', duringEdit => {
        let currentType: IssueType | undefined;
        let calls = 0;
        let evaluate = () => {
            calls++;
            currentType = calls === 1 ? IssueType.IllegalInput : IssueType.Failure;
            return ConditionEvaluateResult.NoMatch;
        };
        let setup = setupWithField1AndField2({
            conditionConfig: null,
            errorCode: 'Stateful',
            conditionCreator: () => ({
                conditionType: 'Stateful',
                category: ConditionCategory.Contents,
                get evaluatedIssueType() { return currentType; },
                evaluate,
                evaluateDuringEdits: evaluate
            })
        });
        let logger = new ReentrantLoggingService(LoggingLevel.Debug);
        setup.services.loggingService = logger;
        setup.valueHost1.setTextValue('editing');
        let nested: ValidatorValidateResult | undefined;
        logger.onConditionResult = () => {
            let result = setup.validator.validate({ duringEdit });
            if (result instanceof Promise)
                throw new Error('Expected synchronous validation');
            nested = result;
        };

        let outer = setup.validator.validate({ duringEdit });
        expect(outer).not.toBeInstanceOf(Promise);
        if (outer instanceof Promise)
            throw new Error('Expected synchronous validation');
        expect(calls).toBe(2);
        expect(nested?.issueFound?.type).toBe(IssueType.Failure);
        expect(outer.issueFound?.type).toBe(IssueType.IllegalInput);
        expect(currentType).toBe(IssueType.Failure);
        expect(logger.captured.filter(entry =>
            entry.message === 'Condition Stateful evaluated as NoMatch' &&
            entry.level === LoggingLevel.Info && entry.category === LoggingCategory.Result &&
            entry.feature === 'Validator'
        )).toHaveLength(2);
        expect(logger.captured.filter(entry => entry.level >= LoggingLevel.Warn)).toEqual([]);
    });

    test.each([ConditionEvaluateResult.Match, ConditionEvaluateResult.Undetermined])(
        'Does not consult the issue type when evaluation returns %s', outcome => {
            let setup = setupWithField1AndField2({
                conditionConfig: null,
                errorCode: 'Stateful',
                conditionCreator: () => ({
                    conditionType: 'Stateful',
                    category: ConditionCategory.Contents,
                    get evaluatedIssueType(): IssueType | undefined {
                        throw new Error('Issue type must not be read');
                    },
                    evaluate: () => outcome
                })
            });
            let logger = new TestingLoggingService(LoggingLevel.Debug);
            setup.services.loggingService = logger;

            let result = setup.validator.validate({});
            expect(result).not.toBeInstanceOf(Promise);
            if (result instanceof Promise)
                throw new Error('Expected synchronous validation');
            expect(result.conditionEvaluateResult).toBe(outcome);
            expect(result.issueFound).toBeNull();
            expect(logger.findMessage(`Condition Stateful evaluated as ${ConditionEvaluateResult[outcome]}`,
                LoggingLevel.Info, LoggingCategory.Result, { feature: 'Validator', identity: 'Stateful' })).toBeTruthy();
            expect(logger.captured.filter(entry => entry.level >= LoggingLevel.Warn)).toEqual([]);
        });
});

// Both the validation condition and its enabler can depend on other ValueHosts.
describe('Validator.gatherValueHostNames', () => {
    test('RequireTextCondition supplies its ValueHostName', () => {
        let setup = setupWithField1AndField2({
            conditionConfig: <RequireTextConditionConfig>
                { conditionType: ConditionType.RequireText, valueHostName: 'Property1' },
        });
        let collection = new Set<ValueHostName>();
        expect(() => setup.validator.gatherValueHostNames(collection, setup.vhm)).not.toThrow();
        expect(collection.size).toBe(1);
        expect(collection.has('Property1')).toBe(true);
    });
    test.each([false, true])(
        'A WhenCondition supplies both condition and enabler names when condition was previously accessed: %s',
        (initializeCondition) => {
            let setup = setupWithField1AndField2({
                conditionConfig: <WhenConditionConfig>{
                    conditionType: ConditionType.When,
                    whenToEnableConfig: <EqualToConditionConfig>{
                        conditionType: ConditionType.EqualTo,
                        valueHostName: 'Field2',
                        secondValue: 'Senior management'
                    },
                    thenConfig: <RequireTextConditionConfig>{
                        conditionType: ConditionType.RequireText,
                        valueHostName: 'Field1'
                    }
                }
            });
            if (initializeCondition)
                expect(setup.validator.condition).toBeInstanceOf(RequireTextCondition);

            let collection = new Set<ValueHostName>();
            setup.validator.gatherValueHostNames(collection, setup.vhm);
            expect(collection).toEqual(new Set(['Field1', 'Field2']));
        }
    );
});

// A real manager uses Validator dependencies to revalidate fields when an enabler changes.
describe('Validator WhenCondition dependency integration', () => {
    test.each([
        ['Other', 'Senior management', '', false, true],
        ['Senior management', 'Other', '', true, false],
        ['Other', 'Senior management', undefined, false, true],
        ['Senior management', 'Other', undefined, true, false]
    ])(
        'Changing role from %s to %s with job title %s updates the issue',
        async (initialRole, nextRole, initialTitle, initialIssue, expectedIssue) => {
            let services = createJivsServicesForTesting({ registerConditions: 'all', registerFormatters: true });
            let logger = services.loggingService as TestingLoggingService;
            logger.minLevel = LoggingLevel.Info;
            let manager = new ValueHostsManager({
                services,
                valueHostConfigs: [
                    <FieldValueHostConfig>{
                        name: 'Role', valueHostType: ValueHostType.Field, dataType: LookupKey.String,
                        initialValue: initialRole, validatorConfigs: []
                    },
                    <FieldValueHostConfig>{
                        name: 'JobTitle', valueHostType: ValueHostType.Field, dataType: LookupKey.String,
                        initialValue: initialTitle, validatorConfigs: [<ValidatorConfig>{
                            validatorType: ValidatorType.Validator,
                            conditionConfig: <WhenConditionConfig>{
                                conditionType: ConditionType.When,
                                whenToEnableConfig: <EqualToConditionConfig>{
                                    conditionType: ConditionType.EqualTo,
                                    valueHostName: 'Role',
                                    secondValue: 'Senior management'
                                },
                                thenConfig: <RequireTextConditionConfig>{
                                    conditionType: ConditionType.RequireText,
                                    valueHostName: 'JobTitle'
                                }
                            },
                            errorMessage: 'Job title is required.'
                        }]
                    }
                ]
            });
            try {
                let jobTitle = manager.getFieldValueHost('JobTitle')!;
                await manager.validate();
                expect(jobTitle.getIssuesFound()?.some((issue) => issue.errorCode === ConditionType.RequireText) ?? false)
                    .toBe(initialIssue);

                manager.getFieldValueHost('Role')!.setValue(nextRole, { validate: true });
                expect(jobTitle.getIssuesFound()?.some((issue) => issue.errorCode === ConditionType.RequireText) ?? false)
                    .toBe(expectedIssue);
                expect(jobTitle.getValue()).toBe(initialTitle);
                expect(logger.findMessage('Condition RequireText evaluated as NoMatch',
                    LoggingLevel.Info, LoggingCategory.Result,
                    { feature: 'Validator', identity: ConditionType.RequireText })).toBeTruthy();
                expect(logger.captured.filter(entry => entry.level >= LoggingLevel.Warn)).toEqual([]);
            }
            finally {
                manager.dispose();
            }
        }
    );
});

describe('getValuesForTokens', () => {
    test('RequireTextCondition returns 3 tokens: Label, Value, and DataType', () => {
        let setup = setupWithField1AndField2({
            conditionConfig: <RequireTextConditionConfig>{
                conditionType: ConditionType.RequireText,
                valueHostName: null
            }
        });
        setup.valueHost1.setTextValue('Value1');
        let tlvs: Array<TokenLabelAndValue> | null = null;
        expect(() => tlvs = setup.validator.getValuesForTokens(setup.valueHost1, setup.vhm)).not.toThrow();
        expect(tlvs).not.toBeNull();
        expect(tlvs).toEqual([
            {
                tokenLabel: 'Label',
                associatedValue: 'Label1',
                purpose: 'label'
            },
            {
                tokenLabel: 'Value',
                associatedValue: 'Value1',
                purpose: 'value'
            },
            {
                tokenLabel: 'DataType',
                associatedValue: 'String',
                purpose: 'message'
            }
        ]);
    });
    test('RangeCondition returns 5 tokens: Label, Value, DataType, Minimum, Maximum', () => {
        let setup = setupWithField1AndField2({
            conditionConfig: <RangeConditionConfig>{
                conditionType: ConditionType.Range, valueHostName: null,
                minimum: 'A',
                maximum: 'Z'
            }
        });
        (setup.services.conditionFactory as ConditionFactory).register<RangeConditionConfig>(
            ConditionType.RegExp, (config) => new RangeCondition(config));                
        setup.valueHost1.setTextValue('C');
        let tlvs: Array<TokenLabelAndValue> | null = null;
        expect(() => tlvs = setup.validator.getValuesForTokens(setup.valueHost1, setup.vhm)).not.toThrow();
        expect(tlvs).not.toBeNull();
        expect(tlvs).toEqual([
            {
                tokenLabel: 'Label',
                associatedValue: 'Label1',
                purpose: 'label'
            },
            {
                tokenLabel: 'Value',
                associatedValue: 'C',
                purpose: 'value'
            },
            {
                tokenLabel: 'DataType',
                associatedValue: 'String',
                purpose: 'message'
            },
            {
                tokenLabel: 'Minimum',
                associatedValue: 'A',
                purpose: 'parameter'
            },
            {
                tokenLabel: 'Maximum',
                associatedValue: 'Z',
                purpose: 'parameter'
            },
        ]);
    });
});

describe('ValidatorFactory.create', () => {
    function setupValidatorFactory(): {
        vhm: MockValueHostsManager,
        vh: MockFieldValueHost,
        validatorConfig: ValidatorConfig,
        factory: ValidatorFactory
    }
    {
        let services = new MockJivsServices(true, true);
        let vhm = new MockValueHostsManager(services);
        let vh = vhm.addMockFieldValueHost('Field1', LookupKey.String, 'Label1');
        const config: ValidatorConfig = {
            validatorType: ValidatorType.Validator,
            conditionConfig: <RequireTextConditionConfig>{
                conditionType: ConditionType.RequireText,
                valueHostName: 'Field1'
            },
            errorMessage: 'Local',
            summaryMessage: 'Summary'
        };
        let factory = new ValidatorFactory();
        return {
            vhm: vhm,
            vh: vh,
            validatorConfig: config,
            factory: factory
        }
    }
    class TestValidator extends Validator
    {
        constructor(valueHost: IFieldValueHost, validatorConfig: ValidatorConfig)
        {
            super(valueHost, validatorConfig);
        }
    }
    test('ValidatorConfig.validatorType = undefined returns a Validator', () => {
        let setup = setupValidatorFactory();
        let testItem = setup.factory;
        let created: IValidator | null = null;
        expect(() => created = testItem.create(setup.vh, setup.validatorConfig)).not.toThrow();
        expect(created).not.toBeNull();
        expect(created).toBeInstanceOf(Validator);
    });
    test('ValidatorConfig.validatorType = null returns a Validator', () => {
        let setup = setupValidatorFactory();
        setup.validatorConfig.validatorType = null!;
        let testItem = setup.factory;
        let created: IValidator | null = null;
        expect(() => created = testItem.create(setup.vh, setup.validatorConfig)).not.toThrow();
        expect(created).not.toBeNull();
        expect(created).toBeInstanceOf(Validator);
    });    
    test('ValidatorConfig.validatorType non null and nothing matching registered throws', () => {
        let setup = setupValidatorFactory();
        setup.validatorConfig.validatorType = 'TEST';
        let testItem = setup.factory;
        let created: IValidator | null = null;
        expect(() => created = testItem.create(setup.vh, setup.validatorConfig)).toThrow(/not supported/);
    });    
    test('Register new Validator and confirm it gets created returns that class', () => {
        let setup = setupValidatorFactory();
        setup.validatorConfig.validatorType = 'TEST';
        let testItem = setup.factory;
        expect(testItem.isRegistered('TEST')).toBe(false);
        testItem.register('TEST', (valueHost, config) => new TestValidator(setup.vh, config as ValidatorConfig));
        let created: IValidator | null = null;
        expect(() => created = testItem.create(setup.vh, setup.validatorConfig)).not.toThrow();
        expect(created).not.toBeNull();
        expect(created).toBeInstanceOf(TestValidator);
    });        
});

describe('toIMessageTokenSource', () => {
    test('Valid object with getValuesForTokens=null returns it', () => {
        let test: IMessageTokenSource = {
            getValuesForTokens: null!
        };
        expect(toIMessageTokenSource(test)).toBe(test);
    });
    test('Valid object with getValuesForTokens assigned returns it', () => {
        let test: IMessageTokenSource = {
            getValuesForTokens: (vh: IFieldValueHost, vhr: IValueHostResolver) => []
        };
        expect(toIMessageTokenSource(test)).toBe(test);
    });    
    test('Invalid object returns null', () => {
        expect(toIMessageTokenSource({})).toBeNull();
        expect(toIMessageTokenSource({ GETValuesForTokens: null })).toBeNull();        
    });    
});

describe('dispose', () => {
    test('dispose kills many references including state and config', () => {
        let setup = setupWithField1AndField2({
            errorCode: ' TEST ',
            conditionConfig: { conditionType: ConditionType.RequireText },
        });
        setup.validator.dispose();
        expect(() => setup.validator.errorCode).toThrow(TypeError);  // value is from config which is undefined
        // config items locally can be checked
        expect(setup.config.conditionConfig).toBeUndefined();
        expect(setup.config.conditionCreator).toBeUndefined();
    });   
    
    test('dispose with validatorConfig having its own dispose kills what the config.dispose expects', () => {
        interface X extends ValidatorConfig, IDisposable
        {
            x: {}
        }

        let setup = setupWithField1AndField2({
            errorCode: ' TEST ',
            conditionConfig: { conditionType: ConditionType.RequireText },
        });
        let valConfig = setup.config as X;
        valConfig.x = {};
        valConfig.dispose = () => { (valConfig.x as any) = undefined };
        setup.validator.dispose();

        expect(valConfig.x).toBeUndefined();

    });               

});

describe('highestSeverity', () => {
    // Tests the highestSeverity function against an array of IssueFound objects, 0 IssueFound, or null.
    function createIF(severity: ValidationSeverity): IssueFound {
        return {
            valueHostName: 'name',
            errorCode: 'code',
            severity: severity,
            errorMessage: '',
            summaryMessage: undefined,
            doNotSave: severity !== ValidationSeverity.Warning   // just to have some difference in the objects based on severity
        };
    }
    
    test('highestSeverity returns the highest severity from an array of issues', () => {
        let issues: IssueFound[] = [
            createIF(ValidationSeverity.Warning),
            createIF(ValidationSeverity.Error),
            createIF(ValidationSeverity.Severe)
        ];
        expect(highestSeverity(issues)).toBe(ValidationSeverity.Severe);
    });
    test('highestSeverity returns null when passed an empty array', () => {
        expect(highestSeverity([])).toBeNull();
    });
    test('highestSeverity returns null when passed null', () => {
        expect(highestSeverity(null)).toBeNull();
    }); 
    test('highestSeverity returns the severity when passed a single IssueFound', () => {
        let issue: IssueFound = createIF(ValidationSeverity.Warning);
        expect(highestSeverity([issue])).toBe(ValidationSeverity.Warning);
    }); 
    test('highestSeverity returns the Warning severity when passed 3 warning IssueFounds', () => {
        let issues: IssueFound[] = [
            createIF(ValidationSeverity.Warning),
            createIF(ValidationSeverity.Warning),
            createIF(ValidationSeverity.Warning)
        ];

        expect(highestSeverity(issues)).toBe(ValidationSeverity.Warning);
    });
    test('highestSeverity returns the Error severity when passed 2 warning and one Error IssueFounds', () => {
        let issues: IssueFound[] = [
            createIF(ValidationSeverity.Warning),
            createIF(ValidationSeverity.Warning),
            createIF(ValidationSeverity.Error)
        ];

        expect(highestSeverity(issues)).toBe(ValidationSeverity.Error);
    });    
    test('highestSeverity returns the Severe severity when passed 2 warning and 1 severe IssueFounds', () => {
        let issues: IssueFound[] = [
            createIF(ValidationSeverity.Severe),
            createIF(ValidationSeverity.Warning),
            createIF(ValidationSeverity.Warning)
        ];

        expect(highestSeverity(issues)).toBe(ValidationSeverity.Severe);
    });    
});