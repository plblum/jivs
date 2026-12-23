import { LookupKey } from '../../src/DataTypes/LookupKeys';
import { ValidationStatus } from '../../src/Interfaces/Validation';
import { ValidatorsValueHostBaseConfig, ValidatorsValueHostBaseInstanceState } from '../../src/Interfaces/ValidatorsValueHostBase';
import { ErrorMessagesService } from '../../src/Services/ErrorMessagesService';
import { ValueHostMessageTokenSource } from '../../src/Validation/ValueHostMessageTokenSource';
import { ValidatorsValueHostBase } from '../../src/ValueHosts/ValidatorsValueHostBase';
import { createMockValueHostsManagerForMessageTokenResolver } from '../TestSupport/mocks';

/** A validators host without the field-specific getTextValue method. */
class TestValidatorsValueHost extends ValidatorsValueHostBase<ValidatorsValueHostBaseConfig, ValidatorsValueHostBaseInstanceState>
{
}

/** Simulates a localization service that cannot return a placeholder. */
class NullErrorMessagesService extends ErrorMessagesService
{
    public override localize(cultureIdToMatch: string, l10nKey: string | null, fallback: string | null): string | null
    {
        return null;
    }
}

/**
 * Verifies the common ValueHost token values, order, purposes, and text fallback.
 */
describe('ValueHostMessageTokenSource.getValuesForTokens', () => {
    test('Supplies Label, Value, and DataType in their established order', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(true);
        let valueHost = vhm.addMockFieldValueHost('Field1', LookupKey.String, 'Label1');
        valueHost.setValues('Ada', 'Ada');
        let testItem = new ValueHostMessageTokenSource();

        expect(testItem.getValuesForTokens(valueHost, vhm)).toEqual([
            {
                tokenLabel: 'Label',
                associatedValue: 'Label1',
                purpose: 'label'
            },
            {
                tokenLabel: 'Value',
                associatedValue: 'Ada',
                purpose: 'value'
            },
            {
                tokenLabel: 'DataType',
                associatedValue: 'String',
                purpose: 'message'
            }
        ]);
    });

    test('Returns native value without falling back to text value', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(true);
        let valueHost = vhm.addMockFieldValueHost('Field1', LookupKey.String, 'Label1');
        valueHost.setValues('Native', 'Text');
        let testItem = new ValueHostMessageTokenSource();

        let tokens = testItem.getValuesForTokens(valueHost, vhm);
        expect(tokens[1]).toEqual({
            tokenLabel: 'Value',
            associatedValue: 'Native',
            purpose: 'value'
        });
    });

    test('Falls back to field text value only when native value is undefined', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(true);
        let valueHost = vhm.addMockFieldValueHost('Field1', LookupKey.String, 'Label1');
        valueHost.setValues(undefined, 'Text only');
        let testItem = new ValueHostMessageTokenSource();

        let tokens = testItem.getValuesForTokens(valueHost, vhm);
        expect(tokens[1]).toEqual({
            tokenLabel: 'Value',
            associatedValue: 'Text only',
            purpose: 'value'
        });
    });

    test('Uses the default placeholder when native and text values are undefined', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(true);
        let valueHost = vhm.addMockFieldValueHost('Field1', LookupKey.String, 'Label1');
        valueHost.setValues(undefined, undefined);
        let testItem = new ValueHostMessageTokenSource();

        let tokens = testItem.getValuesForTokens(valueHost, vhm);
        expect(tokens[1]).toEqual({
            tokenLabel: 'Value',
            associatedValue: '[NO VALUE]',
            purpose: 'value'
        });
    });

    test('Native null is preserved instead of falling back to text value', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(true);
        let valueHost = vhm.addMockFieldValueHost('Field1', LookupKey.String, 'Label1');
        valueHost.setValues(null, 'Text');
        let testItem = new ValueHostMessageTokenSource();

        let tokens = testItem.getValuesForTokens(valueHost, vhm);
        expect(tokens[1]).toEqual({
            tokenLabel: 'Value',
            associatedValue: null,
            purpose: 'value'
        });
    });

    test.each([
        ['empty string', ''],
        ['zero', 0],
        ['false', false]
    ])('Native %s is preserved instead of falling back to text value', (_name, nativeValue) => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(true);
        let valueHost = vhm.addMockFieldValueHost('Field1', LookupKey.String, 'Label1');
        valueHost.setValues(nativeValue, 'Text');
        let testItem = new ValueHostMessageTokenSource();

        let tokens = testItem.getValuesForTokens(valueHost, vhm);
        expect(tokens[1]).toEqual({
            tokenLabel: 'Value',
            associatedValue: nativeValue,
            purpose: 'value'
        });
    });

    test('Uses the default placeholder when native value is undefined and text is empty', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(true);
        let valueHost = vhm.addMockFieldValueHost('Field1', LookupKey.String, 'Label1');
        valueHost.setValues(undefined, '');
        let testItem = new ValueHostMessageTokenSource();

        let tokens = testItem.getValuesForTokens(valueHost, vhm);
        expect(tokens[1]).toEqual({
            tokenLabel: 'Value',
            associatedValue: '[NO VALUE]',
            purpose: 'value'
        });
    });

    test('Localizes the placeholder using the ValueHost manager culture, not the resolver culture', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(true);
        vhm.behaviors.activeCultureId = 'es';
        let messages = new ErrorMessagesService();
        messages.register('NoValueForToken', { en: '[NO VALUE]', es: '[SIN VALOR]' });
        vhm.services.errorMessagesService = messages;
        let valueHost = vhm.addMockFieldValueHost('Field1', LookupKey.String, 'Label1');
        let resolver = createMockValueHostsManagerForMessageTokenResolver(true);
        resolver.behaviors.activeCultureId = 'en';
        let testItem = new ValueHostMessageTokenSource();

        let tokens = testItem.getValuesForTokens(valueHost, resolver);
        expect(tokens[1]).toEqual({
            tokenLabel: 'Value',
            associatedValue: '[SIN VALOR]',
            purpose: 'value'
        });
    });

    test('Uses the placeholder for a validators host without a text value method', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(true);
        let valueHost = new TestValidatorsValueHost(vhm, {
            name: 'Field1',
            valueHostType: 'TestValidatorsValueHost',
            dataType: LookupKey.String,
            validatorConfigs: []
        }, {
            name: 'Field1',
            status: ValidationStatus.NotAttempted,
            issuesFound: null,
            value: undefined
        });
        let testItem = new ValueHostMessageTokenSource();

        let tokens = testItem.getValuesForTokens(valueHost, vhm);
        expect(tokens[1]).toEqual({
            tokenLabel: 'Value',
            associatedValue: '[NO VALUE]',
            purpose: 'value'
        });
    });

    test('Uses an empty token when the localization service returns null', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(true);
        vhm.services.errorMessagesService = new NullErrorMessagesService();
        let valueHost = vhm.addMockFieldValueHost('Field1', LookupKey.String, 'Label1');
        let testItem = new ValueHostMessageTokenSource();

        let tokens = testItem.getValuesForTokens(valueHost, vhm);
        expect(tokens[1]).toEqual({
            tokenLabel: 'Value',
            associatedValue: '',
            purpose: 'value'
        });
    });

    test('Uses the data-type label already supplied by the ValueHost', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(true);
        let valueHost = vhm.addMockFieldValueHost('Field1', LookupKey.String, 'Label1');
        valueHost.getDataTypeLabel = () => 'Localized text';
        let testItem = new ValueHostMessageTokenSource();

        let tokens = testItem.getValuesForTokens(valueHost, vhm);
        expect(tokens[2]).toEqual({
            tokenLabel: 'DataType',
            associatedValue: 'Localized text',
            purpose: 'message'
        });
    });

});
