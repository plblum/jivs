import { IFieldValueHost } from '../../src/Interfaces/FieldValueHost';
import { IMessageTokenSource, TokenLabelAndValue } from '../../src/Interfaces/MessageTokenSource';
import { IValueHostResolver } from '../../src/Interfaces/ValueHostResolver';
import { ServerToClientTokenResolverService } from '../../src/Services/ServerToClientTokenResolverService';
import { createMockValueHostsManagerForMessageTokenResolver } from '../TestSupport/mocks';

/**
 * Verifies server templates are preserved without consulting token sources or formatters.
 */
describe('ServerToClientTokenResolverService.resolveTokens', () => {
    test('A template is returned unchanged and token sources are not consulted', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(true);
        let sourceCalls = 0;
        let source: IMessageTokenSource = {
            getValuesForTokens(
                valueHost: IFieldValueHost,
                resolver: IValueHostResolver
            ): Array<TokenLabelAndValue> {
                sourceCalls++;
                return [{ tokenLabel: 'Value', associatedValue: '<Ada>', purpose: 'value' }];
            }
        };
        let testItem = new ServerToClientTokenResolverService();
        testItem.services = vhm.services;

        let resolved = testItem.resolveTokens(
            '{Label}: {Value} / {Unknown}',
            null!,
            vhm,
            source
        );

        expect(resolved).toBe('{Label}: {Value} / {Unknown}');
        expect(sourceCalls).toBe(0);
    });

    test('Empty and no-token messages are returned unchanged', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(false);
        let source: IMessageTokenSource = {
            getValuesForTokens(): Array<TokenLabelAndValue> {
                return [];
            }
        };
        let testItem = new ServerToClientTokenResolverService();
        testItem.services = vhm.services;

        expect(testItem.resolveTokens('', null!, vhm, source)).toBe('');
        expect(testItem.resolveTokens('Plain <message>', null!, vhm, source))
            .toBe('Plain <message>');
    });

    test('Message parts are returned as the same instance', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(false);
        let testItem = new ServerToClientTokenResolverService();
        testItem.services = vhm.services;
        let parts = [{ text: 'a {Label}' }, { formatted: 'b' }];

        expect(testItem.resolveTokens(parts, null!, vhm)).toBe(parts);
    });

    test('No hosts are required', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(false);
        let testItem = new ServerToClientTokenResolverService();
        testItem.services = vhm.services;

        expect(testItem.resolveTokens('{Value}', null!, vhm)).toBe('{Value}');
    });

    test('Formatter calls are not made', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(true);
        let formatterCalls = 0;
        vhm.services.dataTypeFormatterService.format = (): any => {
            formatterCalls++;
            return { value: 'formatted' };
        };
        let testItem = new ServerToClientTokenResolverService();
        testItem.services = vhm.services;

        expect(testItem.resolveTokens('{Value:' + 'Number' + '}', null!, vhm))
            .toBe('{Value:' + 'Number' + '}');
        expect(formatterCalls).toBe(0);
    });
});

/**
 * Verifies plain output preparation inherited from TokenResolverService.
 */
describe('ServerToClientTokenResolverService.prepareForOutput', () => {
    test('String messages pass through unchanged', () => {
        let testItem = new ServerToClientTokenResolverService();

        expect(testItem.prepareForOutput('{Label}: {Value}'))
            .toBe('{Label}: {Value}');
    });

    test('Message parts concatenate text and formatted values without HTML', () => {
        let testItem = new ServerToClientTokenResolverService();

        expect(testItem.prepareForOutput([
            { text: 'For <' },
            { formatted: '<Ada>', purpose: 'value' }
        ])).toBe('For <<Ada>');
    });

    test('Empty and purpose-only parts produce empty output', () => {
        let testItem = new ServerToClientTokenResolverService();

        expect(testItem.prepareForOutput([])).toBe('');
        expect(testItem.prepareForOutput([
            { text: '' },
            { formatted: '', purpose: 'value' },
            { purpose: 'label' }
        ])).toBe('');
    });

    test('Dispose does not affect plain output preparation', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(false);
        let testItem = new ServerToClientTokenResolverService();
        testItem.services = vhm.services;

        testItem.dispose();
        expect(testItem.prepareForOutput('{Value}')).toBe('{Value}');
    });
});
