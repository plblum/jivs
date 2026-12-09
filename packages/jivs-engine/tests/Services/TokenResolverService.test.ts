import { IMessageTokenSource, TokenLabelAndValue } from '../../src/Interfaces/MessageTokenSource';
import { IValueHostResolver } from '../../src/Interfaces/ValueHostResolver';
import { IFieldValueHost } from '../../src/Interfaces/FieldValueHost';
import { LookupKey } from '../../src/DataTypes/LookupKeys';
import { LoggingCategory, LoggingLevel } from '../../src/Interfaces/LoggingService';
import { TokenResolverService } from '../../src/Services/TokenResolverService';
import { TestingLoggingService } from '../../src/Support/TestingLoggingService';
import { createMockValueHostsManagerForMessageTokenResolver } from '../TestSupport/mocks';

/**
 * Verifies plain token resolution and logging while preserving the old resolver's
 * formatting, precedence, and source behavior.
 */
describe('TokenResolverService.resolveTokens', () => {
    test('Invalid parameters are rejected', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(false);
        let source: IMessageTokenSource = {
            getValuesForTokens(valueHost: IFieldValueHost, resolver: IValueHostResolver):
                Array<TokenLabelAndValue> {
                return [];
            }
        };
        let testItem = new TokenResolverService();
        testItem.services = vhm.services;

        expect(() => testItem.resolveTokens(null!, null!, vhm, source)).toThrow(/message/);
        expect(() => testItem.resolveTokens('message', null!, null!, source)).toThrow(/valueHostResolver/);
        expect(() => testItem.resolveTokens('message', null!, vhm, null!)).toThrow(/hosts/);
    });

    test('A message without tokens is returned unchanged', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(false);
        let source: IMessageTokenSource = {
            getValuesForTokens(): Array<TokenLabelAndValue> {
                return [];
            }
        };
        let testItem = new TokenResolverService();
        testItem.services = vhm.services;

        expect(testItem.resolveTokens('message', null!, vhm, source)).toBe('message');
        expect(testItem.resolveTokens('message{', null!, vhm, source)).toBe('message{');
        expect(testItem.resolveTokens('message}', null!, vhm, source)).toBe('message}');
        expect(testItem.resolveTokens('{ message }', null!, vhm, source)).toBe('{ message }');
        expect(testItem.resolveTokens('', null!, vhm, source)).toBe('');
    });

    test('Message parts are returned as the same instance without resolving tokens inside them', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(false);
        let source: IMessageTokenSource = {
            getValuesForTokens(): Array<TokenLabelAndValue> {
                return [{ tokenLabel: 'Label', associatedValue: 'X' }];
            }
        };
        let testItem = new TokenResolverService();
        testItem.services = vhm.services;
        let parts = [{ text: 'Has {Label} literal' }, { formatted: '{Label}', purpose: 'label' }];

        expect(testItem.resolveTokens(parts, null!, vhm, source)).toBe(parts);
        expect(parts).toEqual([{ text: 'Has {Label} literal' }, { formatted: '{Label}', purpose: 'label' }]);
        let empty: any[] = [];
        expect(testItem.resolveTokens(empty, null!, vhm, source)).toBe(empty);
    });

    test('An empty token source array is safe and unresolved tokens are retained', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(false);
        let source: IMessageTokenSource = {
            getValuesForTokens(): Array<TokenLabelAndValue> {
                return [];
            }
        };
        let testItem = new TokenResolverService();
        testItem.services = vhm.services;

        expect(testItem.resolveTokens('{Value}', null!, vhm, source))
            .toEqual([{ text: '{Value}' }]);
    });

    test('A null or undefined token source result is handled as no supplied tokens', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(false);
        let nullSource: IMessageTokenSource = {
            getValuesForTokens(): Array<TokenLabelAndValue> {
                return null!;
            }
        };
        let undefinedSource: IMessageTokenSource = {
            getValuesForTokens(): Array<TokenLabelAndValue> {
                return undefined!;
            }
        };
        let testItem = new TokenResolverService();
        testItem.services = vhm.services;

        expect(testItem.resolveTokens('{Value}', null!, vhm, nullSource))
            .toEqual([{ text: '{Value}' }]);
        expect(testItem.resolveTokens('{Value}', null!, vhm, undefinedSource))
            .toEqual([{ text: '{Value}' }]);
    });

    test('A throwing token source propagates the source exception', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(false);
        let source: IMessageTokenSource = {
            getValuesForTokens(): Array<TokenLabelAndValue> {
                throw new Error('source unavailable');
            }
        };
        let testItem = new TokenResolverService();
        testItem.services = vhm.services;

        expect(() => testItem.resolveTokens('{Value}', null!, vhm, source))
            .toThrow(/source unavailable/);
    });

    test('Resolved tokens preserve literal text, purpose, repeated tokens, and order', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(true);
        let source: IMessageTokenSource = {
            getValuesForTokens(): Array<TokenLabelAndValue> {
                return [
                    { tokenLabel: 'Label', associatedValue: 'Name', purpose: 'label' },
                    { tokenLabel: 'Value', associatedValue: '<Ada>', purpose: 'value' }
                ];
            }
        };
        let testItem = new TokenResolverService();
        testItem.services = vhm.services;

        expect(testItem.resolveTokens(
            '{Label}: {Value} / {Value} / {Unknown}',
            null!,
            vhm,
            source
        )).toEqual([
            { formatted: 'Name', purpose: 'label' },
            { text: ': ' },
            { formatted: '<Ada>', purpose: 'value' },
            { text: ' / ' },
            { formatted: '<Ada>', purpose: 'value' },
            { text: ' / {Unknown}' }
        ]);

        let logger = vhm.services.loggingService as TestingLoggingService;
        expect(logger.findMessage('{Unknown}', LoggingLevel.Warn)).toBeTruthy();
    });

    test('The first matching token source supplies a token', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(true);
        let firstSource: IMessageTokenSource = {
            getValuesForTokens(): Array<TokenLabelAndValue> {
                return [{ tokenLabel: 'Value', associatedValue: 'first', purpose: 'value' }];
            }
        };
        let secondSource: IMessageTokenSource = {
            getValuesForTokens(): Array<TokenLabelAndValue> {
                return [{ tokenLabel: 'Value', associatedValue: 'second', purpose: 'value' }];
            }
        };
        let testItem = new TokenResolverService();
        testItem.services = vhm.services;

        expect(testItem.resolveTokens('{Value}', null!, vhm, firstSource, secondSource))
            .toEqual([{ formatted: 'first', purpose: 'value' }]);
    });

    test('Active culture formatting supports strings, numbers, dates, and booleans', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(true);
        let source: IMessageTokenSource = {
            getValuesForTokens(): Array<TokenLabelAndValue> {
                return [
                    { tokenLabel: 'Text', associatedValue: 'aBC dEF' },
                    { tokenLabel: 'Number', associatedValue: 2100 },
                    { tokenLabel: 'Date', associatedValue: new Date(2000, 0, 15) },
                    { tokenLabel: 'Boolean', associatedValue: false }
                ];
            }
        };
        let testItem = new TokenResolverService();
        testItem.services = vhm.services;

        expect(testItem.resolveTokens(
            '{Text} / {Text:' + LookupKey.Uppercase + '} / {Number} / {Date} / {Boolean}',
            null!,
            vhm,
            source
        )).toEqual([
            { formatted: 'aBC dEF' },
            { text: ' / ' },
            { formatted: 'ABC DEF' },
            { text: ' / ' },
            { formatted: '2,100' },
            { text: ' / ' },
            { formatted: '1/15/2000' },
            { text: ' / ' },
            { formatted: 'false' }
        ]);
    });

    test('An empty formatted value remains a formatted part', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(true);
        let source: IMessageTokenSource = {
            getValuesForTokens(): Array<TokenLabelAndValue> {
                return [{ tokenLabel: 'Value', associatedValue: '', purpose: 'value' }];
            }
        };
        let testItem = new TokenResolverService();
        testItem.services = vhm.services;

        expect(testItem.resolveTokens('before{Value}after', null!, vhm, source)).toEqual([
            { text: 'before' },
            { formatted: '', purpose: 'value' },
            { text: 'after' }
        ]);
    });

    test('Token-like text in a formatted value is not rescanned', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(true);
        let source: IMessageTokenSource = {
            getValuesForTokens(): Array<TokenLabelAndValue> {
                return [{ tokenLabel: 'Value', associatedValue: '{Unknown}' }];
            }
        };
        let testItem = new TokenResolverService();
        testItem.services = vhm.services;

        expect(testItem.resolveTokens('{Value}', null!, vhm, source))
            .toEqual([{ formatted: '{Unknown}' }]);
    });

    test('Case-insensitive token names match while formatter keys remain usable', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(true);
        let source: IMessageTokenSource = {
            getValuesForTokens(): Array<TokenLabelAndValue> {
                return [{ tokenLabel: 'VaLuE', associatedValue: 'aBC dEF', purpose: 'value' }];
            }
        };
        let testItem = new TokenResolverService();
        testItem.services = vhm.services;

        expect(testItem.resolveTokens(
            '{value:' + LookupKey.Uppercase + '}',
            null!,
            vhm,
            source
        )).toEqual([{ formatted: 'ABC DEF', purpose: 'value' }]);
    });

    test('Adjacent unresolved tokens merge into one literal part', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(false);
        let source: IMessageTokenSource = {
            getValuesForTokens(): Array<TokenLabelAndValue> {
                return [];
            }
        };
        let testItem = new TokenResolverService();
        testItem.services = vhm.services;

        expect(testItem.resolveTokens('{Unknown}{Other}', null!, vhm, source))
            .toEqual([{ text: '{Unknown}{Other}' }]);

        let logger = vhm.services.loggingService as TestingLoggingService;
        expect(logger.findMessage('{{Unknown}}: Token not replaced.', LoggingLevel.Warn)).toBeTruthy();
        expect(logger.findMessage('{{Other}}: Token not replaced.', LoggingLevel.Warn)).toBeTruthy();
    });

    test('A formatter failure is logged as configuration and remains unresolved', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(true);
        let source: IMessageTokenSource = {
            getValuesForTokens(): Array<TokenLabelAndValue> {
                return [{
                    tokenLabel: 'Value',
                    associatedValue: new Date(2000, 0, 15),
                    purpose: 'value'
                }];
            }
        };
        let testItem = new TokenResolverService();
        testItem.services = vhm.services;

        expect(testItem.resolveTokens(
            '{Value:' + LookupKey.Number + '}',
            null!,
            vhm,
            source
        )).toEqual([{ text: '{Value:' + LookupKey.Number + '}' }]);

        let logger = vhm.services.loggingService as TestingLoggingService;
        expect(logger.findMessage('Value:', LoggingLevel.Error, LoggingCategory.Configuration)).toBeTruthy();
        expect(logger.findMessage('Token not replaced.', LoggingLevel.Warn)).toBeTruthy();
    });

    test('A formatter errorDetails result is logged and leaves the token unresolved', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(false);
        vhm.services.dataTypeFormatterService.format = (): { value?: string; errorDetails?: any } => ({
            errorDetails: { errorMessage: 'Value cannot be formatted' }
        });
        let source: IMessageTokenSource = {
            getValuesForTokens(): Array<TokenLabelAndValue> {
                return [{ tokenLabel: 'Value', associatedValue: 'invalid', purpose: 'value' }];
            }
        };
        let testItem = new TokenResolverService();
        testItem.services = vhm.services;

        expect(testItem.resolveTokens('{Value}', null!, vhm, source))
            .toEqual([{ text: '{Value}' }]);

        let logger = vhm.services.loggingService as TestingLoggingService;
        expect(logger.findMessage(
            '{Value}: Value cannot be formatted',
            LoggingLevel.Error,
            LoggingCategory.Configuration
        )).toBeTruthy();
        expect(logger.findMessage('Token not replaced.', LoggingLevel.Warn)).toBeTruthy();
    });

    test('An unresolved token is logged and retained as literal text', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(false);
        let source: IMessageTokenSource = {
            getValuesForTokens(): Array<TokenLabelAndValue> {
                return [];
            }
        };
        let testItem = new TokenResolverService();
        testItem.services = vhm.services;

        expect(testItem.resolveTokens('{Unknown}', null!, vhm, source))
            .toEqual([{ text: '{Unknown}' }]);

        let logger = vhm.services.loggingService as TestingLoggingService;
        expect(logger.findMessage('{{Unknown}}: Token not replaced.', LoggingLevel.Warn))
            .toBeTruthy();
    });

    test('A token-source or formatter exception is logged with token data', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(true);
        vhm.services.cultureService.register({ cultureId: 'de-DE' });
        vhm.behaviors.activeCultureId = 'de-DE';
        let source: IMessageTokenSource = {
            getValuesForTokens(): Array<TokenLabelAndValue> {
                return [{ tokenLabel: 'Value', associatedValue: new Date(2000, 0, 15) }];
            }
        };
        let testItem = new TokenResolverService();
        testItem.services = vhm.services;

        expect(() => testItem.resolveTokens('{Value:UNKNOWNLOOKUPKEY}', null!, vhm, source))
            .toThrow();

        let logger = vhm.services.loggingService as TestingLoggingService;
        expect(logger.findMessage(
            'No DataTypeFormatter for LookupKey',
            LoggingLevel.Error,
            LoggingCategory.Exception,
            { data: { token: '{Value:UNKNOWNLOOKUPKEY}' } }
        )).toBeTruthy();
    });
});

/**
 * Verifies plain output assembly and dispose behavior.
 */
describe('TokenResolverService.prepareForOutput', () => {
    test('Strings pass through without encoding', () => {
        let testItem = new TokenResolverService();
        expect(testItem.prepareForOutput('Plain <text>')).toBe('Plain <text>');
    });

    test('Text and formatted properties are concatenated and empty values remain valid', () => {
        let testItem = new TokenResolverService();
        expect(testItem.prepareForOutput([
            { text: 'For <' },
            { formatted: '<Ada>', purpose: 'value' },
            { formatted: '', purpose: 'value' },
            { text: '' }
        ])).toBe('For <<Ada>');
    });

    test('Empty and purpose-only parts distinguish empty text from absent properties', () => {
        let testItem = new TokenResolverService();
        expect(testItem.prepareForOutput([])).toBe('');
        expect(testItem.prepareForOutput([{ purpose: 'value' }])).toBe('');
        expect(testItem.prepareForOutput([{ text: '' }, { purpose: 'value' }])).toBe('');
    });

    test('A present text property takes precedence over a formatted property', () => {
        let testItem = new TokenResolverService();
        expect(testItem.prepareForOutput([
            { text: '', formatted: 'ignored' },
            { text: 'literal', formatted: 'ignored-too' }
        ])).toBe('literal');
    });

    test('Dispose releases the services accessor without affecting plain preparation', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(false);
        let testItem = new TokenResolverService();
        testItem.services = vhm.services;

        testItem.dispose();
        expect(testItem.prepareForOutput('unchanged')).toBe('unchanged');
    });
});
