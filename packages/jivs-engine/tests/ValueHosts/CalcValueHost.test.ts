import { LookupKey } from "../../src/DataTypes/LookupKeys";
import { CalcValueHostConfig, CalcValueHostInstanceState, ICalcValueHost } from "../../src/Interfaces/CalcValueHost";
import { ValueHostType } from "../../src/Interfaces/ValueHostFactory";
import { IValueHostsManager, StateContainer } from "../../src/Interfaces/ValueHostsManager";
import { CalcValueHost, CalcValueHostGenerator, toICalcValueHost } from "../../src/ValueHosts/CalcValueHost";
import { createJivsServicesForTesting } from '../../src/Support/createJivsServicesForTesting';
import { MockJivsServices, MockValueHostsManager } from "../TestSupport/mocks";
import { ValueHostsManager } from "../../src/Validation/ValueHostsManager";
import { LoggingLevel } from "../../src/Interfaces/LoggingService";
import { TestingLoggingService } from "../../src/Support/TestingLoggingService";
import { ValidationStatus } from "../../src/Interfaces/Validation";
import { SetValueOptions, ValidTypesForInstanceStateStorage } from "../../src/Interfaces/ValueHost";
import { FieldValueHost } from "../../src/ValueHosts/FieldValueHost";
import { StaticValueHost } from "../../src/ValueHosts/StaticValueHost";
import { SimpleValueType } from "../../src/Interfaces/DataTypeConverterService";
import { UTCDateOnlyConverter } from "../../src/DataTypes/DataTypeConverters";

function TestCalcFunctionReturnsOne(calcValueHost: ICalcValueHost, findValueHost: IValueHostsManager):
    SimpleValueType {
    return 1;
}
function TestCalcFunctionReturnsValueOfField1(calcValueHost: ICalcValueHost, findValueHost: IValueHostsManager):
    SimpleValueType {
    return findValueHost.getValueHost('Field1')?.getValue();
}
function TestCalcFunctionReentrant(calcValueHost: ICalcValueHost, findValueHost: IValueHostsManager):
    SimpleValueType {
    return findValueHost.getValueHost(calcValueHost.getName())?.getValue();
}
function TestCalcFunctionUsingConvert(calcValueHost: ICalcValueHost, findValueHost: IValueHostsManager):
    SimpleValueType {
    let date1 = new Date(Date.UTC(2000, 0, 1));
    return calcValueHost.convert(date1, 'Date', LookupKey.Number);
}
function TestCalcFunctionUsingConvertToPrimitive(calcValueHost: ICalcValueHost, findValueHost: IValueHostsManager):
    SimpleValueType {
    let date1 = new Date(Date.UTC(2000, 0, 1));
    return calcValueHost.convertToPrimitive(date1, 'Date', LookupKey.Number);
}


describe('CalcValueHost constructor', () => {
    test('constructor with valid parameters created and sets up Services, Config, and InstanceState', () => {
        let services = new MockJivsServices(false, false);
        let vhm = new MockValueHostsManager(services);
        let testItem: CalcValueHost | null = null;
        expect(() => testItem = new CalcValueHost(vhm, {
            name: 'Field1',
            valueHostType: ValueHostType.Calc,
            label: 'Label1',
            calcFn: TestCalcFunctionReturnsOne
        },
            {
                name: 'Field1',
                value: undefined
            })).not.toThrow();

        expect(testItem!.valueHostsManager).toBe(vhm);

        expect(testItem!.getType()).toBe(ValueHostType.Calc);
        expect(testItem!.getName()).toBe('Field1');
        expect(testItem!.getLabel()).toBe('Label1');
        expect(testItem!.getDataType()).toBeNull();
        expect(testItem!.isChanged).toBe(false);
        expect(testItem!.changeCounter).toBe(0);
        expect(testItem!.readOnly).toBe(true);
        expect(testItem!.dependencyValueHostNames).toBeUndefined();

        // now run the calc
        expect(testItem!.getValue()).toBe(1);
        expect(testItem!.changeCounter).toBe(1);
        expect(testItem!.isChanged).toBe(true);
    });

    test('dependencyValueHostNames returns the configured dependencies', () => {
        let services = new MockJivsServices(false, false);
        let vhm = new MockValueHostsManager(services);
        let testItem = new CalcValueHost(vhm, {
            name: 'Field1',
            valueHostType: ValueHostType.Calc,
            label: 'Label1',
            calcFn: TestCalcFunctionReturnsOne,
            dependencyValueHostNames: ['Dep1', 'Dep2']
        },
        {
            name: 'Field1',
            value: undefined
        });
        expect(testItem.dependencyValueHostNames).toEqual(['Dep1', 'Dep2']);
    });
    test('dependencyValueHostNames returns undefined when config with []', () =>
    {
        let services = new MockJivsServices(false, false);
        let vhm = new MockValueHostsManager(services);
        let testItem = new CalcValueHost(vhm, {
            name: 'Field1',
            valueHostType: ValueHostType.Calc,
            label: 'Label1',
            calcFn: TestCalcFunctionReturnsOne,
            dependencyValueHostNames: []
        },
            {
                name: 'Field1',
                value: undefined
            });
        expect(testItem.dependencyValueHostNames).toBeUndefined();
    });
});

describe('CalcValueHostGenerator members', () => {
    test('CanCreate returns true for ValueHostType.Calc', () => {
        let testItem = new CalcValueHostGenerator();
        expect(testItem.canCreate({
            valueHostType: ValueHostType.Calc,
            name: 'Field1',
            label: ''
        })).toBe(true);
    });
    test('CanCreate returns false for unexpected type', () => {
        let testItem = new CalcValueHostGenerator();
        expect(testItem.canCreate({
            valueHostType: 'Unexpected',
            name: 'Field1',
            label: ''
        })).toBe(false);
    });
    test('CanCreate returns true for type omitted and lack of ValidatorConfigs property', () => {
        let testItem = new CalcValueHostGenerator();
        expect(testItem.canCreate({
            name: 'Field1',
            label: ''
        })).toBe(false);
    });

    test('create returns instance of CalcValueHost with VM, Config and InstanceState established', () => {
        let services = new MockJivsServices(false, false);
        let vhm = new MockValueHostsManager(services);
        let config: CalcValueHostConfig = {
            name: 'Field1',
            valueHostType: ValueHostType.Calc,
            label: '',
            calcFn: TestCalcFunctionReturnsOne
        };
        let state: CalcValueHostInstanceState = {
            name: 'Field1',
            value: undefined,
            items: {
                letters: 'ABC'
            }
        };
        let testItem = new CalcValueHostGenerator();
        let vh: ICalcValueHost | null = null;
        expect(() => vh = testItem.create(vhm, config, state)).not.toThrow();
        expect(vh).not.toBeNull();
        expect(vh).toBeInstanceOf(CalcValueHost);
        expect(vh!.getName()).toBe(config.name);    // check Config values
        expect(vh!.getValue()).toBe(1); // from calculation
        expect(vh!.getFromInstanceState('letters')).toBe('ABC');
    });
    test('cleanupInstanceState existing state takes no action. Returns the same data', () => {
        let originalState: CalcValueHostInstanceState = {
            name: 'Field1',
            value: undefined,
            items: {
                letters: 'ABC'
            }
        };
        let state = { ...originalState };
        let config: CalcValueHostConfig = {
            name: 'Field1',
            valueHostType: ValueHostType.Calc,
            label: '',
            calcFn: TestCalcFunctionReturnsOne
        };
        let testItem = new CalcValueHostGenerator();
        expect(() => testItem.cleanupInstanceState(state, config)).not.toThrow();
        expect(state).toEqual(originalState);
    });

    test('createInstanceState returns instance with name and InitialValue from Config', () => {
        let testItem = new CalcValueHostGenerator();
        let config: CalcValueHostConfig = {
            name: 'Field1',
            valueHostType: ValueHostType.Calc,
            label: '',
            initialValue: 'TEST',
            calcFn: TestCalcFunctionReturnsOne
        };
        let state: CalcValueHostInstanceState | null = null;
        expect(() => state = testItem.createInstanceState(config)).not.toThrow();
        expect(state).not.toBeNull();
        expect(state!.name).toBe(config.name);
        expect(state!.value).toBe(config.initialValue);
    });
});
describe('getValue using the calcFn', () => {
    test('Through ValueHostsManager, TestCalcFunctionReturnsOne always returns 1', () => {
        let services = createJivsServicesForTesting();
        let vhm = new ValueHostsManager({
            services: services,
            valueHostConfigs: [ 
                <CalcValueHostConfig>{
                    name: 'Field1',
                    valueHostType: ValueHostType.Calc,
                    calcFn: TestCalcFunctionReturnsOne
                }
            ]
        });
        let testItem = vhm.getValueHost('Field1');
        expect(testItem).toBeInstanceOf(CalcValueHost);
        expect(testItem!.getValue()).toBe(1);
        expect(testItem!.changeCounter).toBe(1);
        expect(testItem!.isChanged).toBe(true);
    });
    test('Through ValueHostsManager, TestCalcFunctionReturnsValueOfField1 always returns the value from Field1', () => {
        let services = createJivsServicesForTesting();
        let vhm = new ValueHostsManager({
            services: services,
            valueHostConfigs: [ 
                {
                    name: 'Field1',
                    valueHostType: ValueHostType.Static,
                    dataType: LookupKey.String
                },
                <CalcValueHostConfig>{
                    name: 'Field2',
                    valueHostType: ValueHostType.Calc,
                    calcFn: TestCalcFunctionReturnsValueOfField1
                }
            ]
        });
        let testItem = vhm.getValueHost('Field2');
        expect(testItem).toBeInstanceOf(CalcValueHost);
        let field1ValueHost = vhm.getValueHost('Field1');

        expect(testItem!.getValue()).toBeUndefined();
        field1ValueHost!.setValue('B');
        expect(testItem!.getValue()).toBe('B');
        expect(testItem!.changeCounter).toBe(1);
        expect(testItem!.isChanged).toBe(true);

    });    
    // value did not change on the second try leaving changeCounter and isChanged as is.
    test('value did not change on the second try leaves changeCounter and isChanged as is', () => {
        let services = createJivsServicesForTesting();
        let vhm = new ValueHostsManager({
            services: services,
            valueHostConfigs: [ 
                {
                    name: 'Field1',
                    valueHostType: ValueHostType.Static,
                    dataType: LookupKey.String
                },
                <CalcValueHostConfig>{
                    name: 'Field2',
                    valueHostType: ValueHostType.Calc,
                    calcFn: TestCalcFunctionReturnsValueOfField1
                }
            ]
        });
        let testItem = vhm.getValueHost('Field2');
        expect(testItem).toBeInstanceOf(CalcValueHost);
        let field1ValueHost = vhm.getValueHost('Field1');

        expect(testItem!.getValue()).toBeUndefined();
        field1ValueHost!.setValue('B');
        expect(testItem!.getValue()).toBe('B');
        expect(testItem!.changeCounter).toBe(1);
        expect(testItem!.isChanged).toBe(true);

        // call getValue again without changing Field1
        expect(testItem!.getValue()).toBe('B');
        expect(testItem!.changeCounter).toBe(1);
        expect(testItem!.isChanged).toBe(true);
    });

    test('Through ValueHostsManager, function that calls getValue on itself throws', () => {
        let services = createJivsServicesForTesting();
        let vhm = new ValueHostsManager({
            services: services,
            valueHostConfigs: [ 
                <CalcValueHostConfig>{
                    name: 'Field1',
                    valueHostType: ValueHostType.Calc,
                    calcFn: TestCalcFunctionReentrant
                }
            ]
        });
        let testItem = vhm.getValueHost('Field1');
        expect(testItem).toBeInstanceOf(CalcValueHost);
        expect(() => testItem?.getValue()).toThrow(/Recursive/);
    });     
    test('function is null returns undefined and logs', () => {
        let services = createJivsServicesForTesting();
        let logger = new TestingLoggingService();
        logger.minLevel = LoggingLevel.Info;
        services.loggingService = logger;        
        let vhm = new ValueHostsManager({
            services: services,
            valueHostConfigs: [ 
                <CalcValueHostConfig>{
                    name: 'Field1',
                    valueHostType: ValueHostType.Calc,
                    calcFn: null as any
                }
            ]
        });
        let testItem = vhm.getValueHost('Field1');
        expect(testItem).toBeInstanceOf(CalcValueHost);
        expect(testItem?.getValue()).toBeUndefined();
        expect(logger.findMessage('calcFn', LoggingLevel.Warn)).toBeTruthy();

    });          
    test('function uses convert on a Date and gets a total number of days', () => {
        let services = createJivsServicesForTesting();
        services.dataTypeConverterService.register(new UTCDateOnlyConverter());
        let vhm = new ValueHostsManager({
            services: services,
            valueHostConfigs: [ 
                <CalcValueHostConfig>{
                    name: 'Field1',
                    valueHostType: ValueHostType.Calc,
                    calcFn: TestCalcFunctionUsingConvert
                }
            ]
        });
        let testItem = vhm.getValueHost('Field1');
        expect(testItem).toBeInstanceOf(CalcValueHost);
        expect(typeof testItem?.getValue()).toBe('number');
    });      
    test('function uses convertToPrimitive on a Date and gets a total number of days', () => {
        let services = createJivsServicesForTesting();
        services.dataTypeConverterService.register(new UTCDateOnlyConverter());
        let vhm = new ValueHostsManager({
            services: services,
            valueHostConfigs: [ 
                <CalcValueHostConfig>{
                    name: 'Field1',
                    valueHostType: ValueHostType.Calc,
                    calcFn: TestCalcFunctionUsingConvertToPrimitive
                }
            ]
        });
        let testItem = vhm.getValueHost('Field1');
        expect(testItem).toBeInstanceOf(CalcValueHost);
        expect(typeof testItem?.getValue()).toBe('number');
    });      
});
// A CalcValueHost is conceptually always enabled. enablerConfig, initialEnabled and setEnabled() are ignored.
describe('CalcValueHost is always enabled', () => {
    function setupCalc(partialConfig?: Partial<CalcValueHostConfig>) {
        let services = createJivsServicesForTesting();
        let logger = new TestingLoggingService();
        logger.minLevel = LoggingLevel.Debug;
        services.loggingService = logger;
        let vhm = new ValueHostsManager({
            services: services,
            valueHostConfigs: [
                <CalcValueHostConfig>{
                    name: 'Field1',
                    valueHostType: ValueHostType.Calc,
                    calcFn: TestCalcFunctionReturnsOne,
                    ...partialConfig
                }
            ]
        });
        return { logger, valueHost: vhm.getValueHost('Field1')! };
    }
    test('isEnabled is true by default', () => {
        expect(setupCalc().valueHost.isEnabled()).toBe(true);
    });
    test('isEnabled is true even when config.initialEnabled=false', () => {
        expect(setupCalc({ initialEnabled: false }).valueHost.isEnabled()).toBe(true);
    });
    test('isEnabled is true even when config.enablerConfig would disable it', () => {
        let setup = setupCalc({
            enablerConfig: { conditionType: 'NeverMatches' } as any
        } as any);
        expect(setup.valueHost.isEnabled()).toBe(true);
    });
    test('setEnabled(false) takes no action other than a Debug log', () => {
        let setup = setupCalc();
        setup.valueHost.setEnabled(false);
        expect(setup.valueHost.isEnabled()).toBe(true);
        expect(setup.logger.findMessage('always enabled', LoggingLevel.Debug, null)).toBeTruthy();
    });
});

describe('getValue when calcFn throws', () => {
    test('Logs the error, rethrows it, and a later getValue can still run (reentrancy count was released)', () => {
        let services = createJivsServicesForTesting();
        let logger = new TestingLoggingService();
        logger.minLevel = LoggingLevel.Info;
        services.loggingService = logger;
        let shouldThrow = true;
        let vhm = new ValueHostsManager({
            services: services,
            valueHostConfigs: [
                <CalcValueHostConfig>{
                    name: 'Field1',
                    valueHostType: ValueHostType.Calc,
                    calcFn: () => { if (shouldThrow) throw new Error('boom'); return 1; }
                }
            ]
        });
        let testItem = vhm.getValueHost('Field1')!;
        expect(() => testItem.getValue()).toThrow('boom');
        expect(logger.findMessage('boom', LoggingLevel.Error, null)).toBeTruthy();
        shouldThrow = false;
        expect(testItem.getValue()).toBe(1);
    });
});

describe('setValue', () => {
    test('setValue only logs. Has no impact on calculation', () => {
        let services = createJivsServicesForTesting();
        let logger = new TestingLoggingService();
        logger.minLevel = LoggingLevel.Info;
        services.loggingService = logger;
        let vhm = new ValueHostsManager({
            services: services,
            valueHostConfigs: [ 
                <CalcValueHostConfig>{
                    name: 'Field1',
                    valueHostType: ValueHostType.Calc,
                    calcFn: TestCalcFunctionReturnsOne
                }
            ]
        });
        let testItem = vhm.getValueHost('Field1');
        expect(testItem).toBeInstanceOf(CalcValueHost);
        expect(() => testItem?.setValue(0)).not.toThrow();

        expect(logger.findMessage('read-only', LoggingLevel.Info)).toBeTruthy();
    });
});

describe('toICalcValueHost function', () => {
    test('Passing actual CalcValueHost matches interface returns same object.', () => {
        let vhm = new MockValueHostsManager(new MockJivsServices(false, false));
        let testItem = new CalcValueHost(vhm, {
                name: 'Field1',
                label: 'Label1',
                calcFn: (host, manager) => null
            },
            {
                name: 'Field1',
                value: undefined
            });
        expect(toICalcValueHost(testItem)).toBe(testItem);
    });
    test('Passing FieldValueHost returns null.', () => {
        let vhm = new MockValueHostsManager(new MockJivsServices(false, false));
        let testItem = new FieldValueHost(vhm, {
                name: 'Field1',
                label: 'Label1',
                validatorConfigs: []
            },
            {
                name: 'Field1',
                value: undefined,
                status: ValidationStatus.NotAttempted,
                issuesFound: null
            });
        expect(toICalcValueHost(testItem)).toBeNull();
    });  
    test('Passing StaticValueHost returns null.', () => {
        let vhm = new MockValueHostsManager(new MockJivsServices(false, false));
        let testItem = new StaticValueHost(vhm, {
                name: 'Field1',
                label: 'Label1'
            },
            {
                name: 'Field1',
                value: undefined
            });
        expect(toICalcValueHost(testItem)).toBeNull();
    });        
    class TestICalcValueHostImplementation implements ICalcValueHost {
        valueHostsManager: IValueHostsManager = {} as IValueHostsManager;    
        dispose(): void {}

        public get dependencyValueHostNames(): readonly string[] | undefined
        {
            return undefined;
        }        
        convert(value: any, dataTypeLookupKey: string | null): SimpleValueType {
            throw new Error("Method not implemented.");
        }
        convertToPrimitive(value: any, dataTypeLookupKey: string | null): string | number | Date | null | undefined {
            throw new Error("Method not implemented.");
        }
        getType(): string {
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
        saveIntoInstanceState(key: string, value: ValidTypesForInstanceStateStorage | undefined): void {
            throw new Error("Method not implemented.");
        }
        getFromInstanceState(key: string): ValidTypesForInstanceStateStorage | undefined {
            throw new Error("Method not implemented.");
        }
        isChanged: boolean = false;
        changeCounter: number = 0;
        readOnly: boolean = false;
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
        let testItem = new TestICalcValueHostImplementation();

        expect(toICalcValueHost(testItem)).toBe(testItem);
    });
    test('Non-matching interface returns null.', () => {
        let testItem = {};
        expect(toICalcValueHost(testItem)).toBeNull();
    });
    test('null returns null.', () => {
        expect(toICalcValueHost(null)).toBeNull();
    });
    test('Non-object returns null.', () => {
        expect(toICalcValueHost(100)).toBeNull();
    });
});
