import { DataTypeCheckCondition, DataTypeCheckConditionConfig, IntegerCondition, RangeCondition, RangeConditionConfig, RegExpCondition } from '../../src/Conditions/ConcreteConditions';
import { ConditionBase } from '../../src/Conditions/ConditionBase';
import { ConditionType } from '../../src/Conditions/ConditionTypes';
import
    {
        IntegerDataTypeCheckExtension,
        ListOfConditionsDataTypeCheckExtension,
        RegExpDataTypeCheckExtension
    } from '../../src/DataTypes/DataTypeCheckExtensions';
import { LookupKey } from '../../src/DataTypes/LookupKeys';
import { ConditionCategory, ConditionConfig, ConditionEvaluateResult, ICondition } from '../../src/Interfaces/Conditions';
import { MockJivsServices, MockValueHostsManager } from '../TestSupport/mocks';


// Verify extensions create only Lookup-Key-specific conditions; FieldValueHost supplies the native-type guard.
describe('DataTypeCheckExtension concrete classes', () => {
    // Integer fields need an integer rule in addition to the FieldValueHost-owned native-type guard.
    describe('IntegerDataTypeCheckExtension', () => {
        test('supportsValue is true for LookupKey.Integer only', () => {
            let testItem = new IntegerDataTypeCheckExtension();
            expect(testItem.supportsValue(LookupKey.Integer)).toBe(true);
            expect(testItem.supportsValue(LookupKey.Number)).toBe(false);
        });
        test('created with alternative lookupkey, supportsValue is true for supplied lookup key only', () => {
            let testItem = new IntegerDataTypeCheckExtension('TEST');
            expect(testItem.supportsValue('TEST')).toBe(true);
            expect(testItem.supportsValue(LookupKey.Integer)).toBe(false);
            expect(testItem.supportsValue(LookupKey.Number)).toBe(false);
        });        
        test('createConditions', () => {
            let services = new MockJivsServices(true, true);
            let vhm = new MockValueHostsManager(services);
            let vh = vhm.addMockFieldValueHost('Field1', LookupKey.Integer, 'Field 1');
            let testItem = new IntegerDataTypeCheckExtension();
            let results: Array<ICondition> = [];

            expect(() => results = testItem.createConditions(vh, LookupKey.Integer, services.conditionFactory)).not.toThrow();
            expect(results).toHaveLength(1);
            expect(results[0]).toBeInstanceOf(IntegerCondition);
            expect(results.some(condition => condition instanceof DataTypeCheckCondition)).toBe(false);
            let names = new Set<string>();
            (results[0] as ConditionBase<any>).gatherValueHostNames(names, vhm);
            expect(names.has('Field1')).toBe(true);
        });
        // An extension can target a custom Lookup Key without changing which condition it supplies.
        test('alternative lookup key', () => {
            let testItem = new IntegerDataTypeCheckExtension('TEST');
            expect(testItem.supportsValue('TEST')).toBe(true);
            expect(testItem.supportsValue(LookupKey.Integer)).toBe(false);
            expect(testItem.supportsValue(LookupKey.Number)).toBe(false);
        });
    });
    // Verify that generated conditions honor regular expressions and match listed strings completely.
    // These rules supplement native string validation; they do not generate its guard.
    describe('RegExpDataTypeCheckExtension', () =>
    {
        
        class Publicify_RegExpDataTypeCheckExtension extends RegExpDataTypeCheckExtension {
            public getPublicDataTypeLookupKey(): string {
                return this.dataType;
            }
            public getPublicRegExp(): RegExp {
                return this.RegExp;
            }
        }
        // constructor tests for Publicify_RegExpDataTypeCheckExtension
        test('public getters return correct values', () => {
            let testItem = new Publicify_RegExpDataTypeCheckExtension('TEST', /abc/);
            expect(testItem.getPublicDataTypeLookupKey()).toBe('TEST');
            expect(testItem.getPublicRegExp().source).toBe('abc');
        });
        // array of strings converts correctly
        test('array of strings converts correctly', () => {
            let testItem = new Publicify_RegExpDataTypeCheckExtension('TEST', ['abc', 'def']);
            expect(testItem.getPublicDataTypeLookupKey()).toBe('TEST');
            expect(testItem.getPublicRegExp().source).toBe('^(?:abc|def)$');
            expect(testItem.getPublicRegExp().flags).toBe('');
        });
        test('constructor throws when data is null', () =>
        {
            expect(() => new RegExpDataTypeCheckExtension('TEST', null as any)).toThrow();
        });        
        // Tests for RegExpDataTypeCheckExtension would go here
        test('supportsValue is true for the supplied lookup key only', () => {
            let testItem = new RegExpDataTypeCheckExtension('TEST', /abc/);
            expect(testItem.supportsValue('TEST')).toBe(true);
            expect(testItem.supportsValue(LookupKey.Integer)).toBe(false);
            expect(testItem.supportsValue(LookupKey.Number)).toBe(false);
        });
        // array of strings
        test('supportsValue is true for the supplied lookup key only with array of strings', () => {
            let testItem = new RegExpDataTypeCheckExtension('TEST', ['abc', 'def']);
            expect(testItem.supportsValue('TEST')).toBe(true);
            expect(testItem.supportsValue(LookupKey.Integer)).toBe(false);
            expect(testItem.supportsValue(LookupKey.Number)).toBe(false);
        });
        // null throws

        test('createConditions from regexp data', () => {
            let services = new MockJivsServices(true, true);
            let vhm = new MockValueHostsManager(services);
            let vh = vhm.addMockFieldValueHost('Field1', 'TEST', 'Field 1');
            let testItem = new RegExpDataTypeCheckExtension('TEST', /abc/);
            let results: Array<ICondition> = [];

            expect(() => results = testItem.createConditions(vh, 'TEST', services.conditionFactory)).not.toThrow();
            expect(results).toHaveLength(1);
            expect(results[0]).toBeInstanceOf(RegExpCondition);
            expect(results.some(condition => condition instanceof DataTypeCheckCondition)).toBe(false);

            // test with data in evaluate() function
            let condition = results[0] as RegExpCondition;
            vh.setValue('abc');
            expect(condition.evaluate(vh, vhm)).toBe(ConditionEvaluateResult.Match);
            vh.setValue('def');
            expect(condition.evaluate(vh, vhm)).toBe(ConditionEvaluateResult.NoMatch);
            vh.setValue('ABC');
            expect(condition.evaluate(vh, vhm)).toBe(ConditionEvaluateResult.NoMatch);

        });
        test('createConditions from array of strings', () => {
            let services = new MockJivsServices(true, true);
            let vhm = new MockValueHostsManager(services);
            let vh = vhm.addMockFieldValueHost('Field1', 'TEST', 'Field 1');
            let testItem = new RegExpDataTypeCheckExtension('TEST', ['abc', 'def']);
            let results: Array<ICondition> = [];

            expect(() => results = testItem.createConditions(vh, 'TEST', services.conditionFactory)).not.toThrow();
            expect(results).toHaveLength(1);
            expect(results[0]).toBeInstanceOf(RegExpCondition);
            expect(results.some(condition => condition instanceof DataTypeCheckCondition)).toBe(false);

            // test with data in evaluate() function
            let condition = results[0] as RegExpCondition;
            vh.setValue('abc');
            expect(condition.evaluate(vh, vhm)).toBe(ConditionEvaluateResult.Match);
            vh.setValue('def');
            expect(condition.evaluate(vh, vhm)).toBe(ConditionEvaluateResult.Match);
            vh.setValue('ghi');
            expect(condition.evaluate(vh, vhm)).toBe(ConditionEvaluateResult.NoMatch);
            vh.setValue('a');
            expect(condition.evaluate(vh, vhm)).toBe(ConditionEvaluateResult.NoMatch);
            vh.setValue('ABC');
            expect(condition.evaluate(vh, vhm)).toBe(ConditionEvaluateResult.NoMatch);
        });

        test('String list matches every complete choice and rejects prefixes and suffixes', () => {
            let services = new MockJivsServices(true, true);
            let vhm = new MockValueHostsManager(services);
            let vh = vhm.addMockFieldValueHost('Field1', 'TEST', 'Field 1');
            let testItem = new RegExpDataTypeCheckExtension('TEST', ['abc', 'def', 'ghi']);
            let conditions = testItem.createConditions(vh, 'TEST', services.conditionFactory);
            let condition = conditions[0];

            for (let value of ['abc', 'def', 'ghi']) {
                vh.setValue(value);
                expect(condition.evaluate(vh, vhm)).toBe(ConditionEvaluateResult.Match);
            }
            // Exercise both anchors for the first, middle, and last alternatives.
            for (let value of ['xabc', 'abcx', 'xdef', 'defx', 'xghi', 'ghix']) {
                vh.setValue(value);
                expect(condition.evaluate(vh, vhm)).toBe(ConditionEvaluateResult.NoMatch);
            }
        });

        test('String list treats regular expression characters literally and still matches the whole value', () => {
            let services = new MockJivsServices(true, true);
            let vhm = new MockValueHostsManager(services);
            let vh = vhm.addMockFieldValueHost('Field1', 'TEST', 'Field 1');
            let testItem = new RegExpDataTypeCheckExtension('TEST', ['a+b', 'x.y', '[z]']);
            let conditions = testItem.createConditions(vh, 'TEST', services.conditionFactory);
            let condition = conditions[0];

            for (let value of ['a+b', 'x.y', '[z]']) {
                vh.setValue(value);
                expect(condition.evaluate(vh, vhm)).toBe(ConditionEvaluateResult.Match);
            }
            for (let value of ['aaab', 'xay', 'z', 'a+bx', 'xx.y', 'x[z]']) {
                vh.setValue(value);
                expect(condition.evaluate(vh, vhm)).toBe(ConditionEvaluateResult.NoMatch);
            }
        });

    });
    // Each configured rule becomes a separate supplemental condition, in the supplied order.
    describe('ListOfConditionsDataTypeCheckExtension', () =>
    {
        class Publicify_ListOfConditionsDataTypeCheckExtension extends ListOfConditionsDataTypeCheckExtension
        {
            
            public get publicify_conditionConfigs(): Array<ConditionConfig>
            {
                return super.conditionConfigs;
            }
        }
        test('constructor with valid parameters', () =>
        {
            let services = new MockJivsServices(true, true);
            let vhm = new MockValueHostsManager(services);
            let vh = vhm.addMockFieldValueHost('Field1', 'TEST', 'Field 1');
            let conditionConfigs: Array<ConditionConfig> = [
                {
                    conditionType: ConditionType.RegExp,
                    valueHostName: vh.getName()
                } as DataTypeCheckConditionConfig
            ];
            let testItem = new Publicify_ListOfConditionsDataTypeCheckExtension('TEST', conditionConfigs);
            expect(testItem.publicify_conditionConfigs).toBe(conditionConfigs);
            expect(testItem.publicify_conditionConfigs[0].category).toBe(ConditionCategory.DataTypeCheck);
        });
        test('constructor with null for array', () =>
        {
            expect(() => new Publicify_ListOfConditionsDataTypeCheckExtension('TEST', null!)).toThrow();
        });
        test('constructor with empty array', () =>
        {
            expect(() => new Publicify_ListOfConditionsDataTypeCheckExtension('TEST', [])).toThrow();
        });
        test('supportsValue is true for the supplied lookup key only', () =>
        {
            let testItem = new Publicify_ListOfConditionsDataTypeCheckExtension('TEST', [
                {
                    conditionType: ConditionType.RegExp,
                    valueHostName: 'Field1'
                } as DataTypeCheckConditionConfig
            ]);
            expect(testItem.supportsValue('TEST')).toBe(true);
            expect(testItem.supportsValue(LookupKey.Integer)).toBe(false);
            expect(testItem.supportsValue(LookupKey.Number)).toBe(false);
        });
        test('createConditions with one rule creates that rule without a DataTypeCheckCondition', () =>
        {
            let services = new MockJivsServices(true, true);
            let vhm = new MockValueHostsManager(services);
            let vh = vhm.addMockFieldValueHost('Field1', 'TEST', 'Field 1');
            let conditionConfigs: Array<ConditionConfig> = [
                <RangeConditionConfig> {
                    conditionType: ConditionType.Range,
                    minimum: 0,
                    maximum: 100
                }
            ];
            let testItem = new Publicify_ListOfConditionsDataTypeCheckExtension('TEST', conditionConfigs);
            let results: Array<ICondition> = [];
            expect(() => results = testItem.createConditions(vh, 'TEST', services.conditionFactory)).not.toThrow();
            expect(results).toHaveLength(1);
            expect(results[0]).toBeInstanceOf(RangeCondition);
            expect(results.some(condition => condition instanceof DataTypeCheckCondition)).toBe(false);
            expect(testItem.publicify_conditionConfigs[0].category).toBe(ConditionCategory.DataTypeCheck);
        });
        test('createConditions retains multiple rules in order and marks each as DataTypeCheck', () =>
        {
            let services = new MockJivsServices(true, true);
            let vhm = new MockValueHostsManager(services);
            let vh = vhm.addMockFieldValueHost('Field1', LookupKey.Number, 'Field 1');
            let conditionConfigs: Array<ConditionConfig> = [
                { conditionType: ConditionType.Integer, category: ConditionCategory.Contents },
                <RangeConditionConfig>{
                    conditionType: ConditionType.Range,
                    minimum: 0,
                    maximum: 100
                }
            ];
            let testItem = new ListOfConditionsDataTypeCheckExtension(LookupKey.Number, conditionConfigs);
            let results = testItem.createConditions(vh, LookupKey.Number, services.conditionFactory);

            expect(results).toHaveLength(2);
            expect(results[0]).toBeInstanceOf(IntegerCondition);
            expect(results[1]).toBeInstanceOf(RangeCondition);
            expect(results.map(condition => condition.category)).toEqual([
                ConditionCategory.DataTypeCheck, ConditionCategory.DataTypeCheck
            ]);
            expect(results.some(condition => condition instanceof DataTypeCheckCondition)).toBe(false);
            vh.setValue(1.5);
            expect(results[0].evaluate(vh, vhm)).toBe(ConditionEvaluateResult.NoMatch);
            expect(results[1].evaluate(vh, vhm)).toBe(ConditionEvaluateResult.Match);
            vh.setValue(101);
            expect(results[0].evaluate(vh, vhm)).toBe(ConditionEvaluateResult.Match);
            expect(results[1].evaluate(vh, vhm)).toBe(ConditionEvaluateResult.NoMatch);
        });
    });
});