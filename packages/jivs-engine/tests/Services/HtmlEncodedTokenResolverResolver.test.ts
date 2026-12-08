import { IFieldValueHost } from '../../src/Interfaces/FieldValueHost';
import { IMessageTokenSource, TokenLabelAndValue } from '../../src/Interfaces/MessageTokenSource';
import { IValueHostResolver } from '../../src/Interfaces/ValueHostResolver';
import { HtmlEncodedTokenResolverResolver } from '../../src/Services/HtmlEncodedTokenResolverResolver';
import { createMockValueHostsManagerForMessageTokenResolver } from '../TestSupport/mocks';

/**
 * Verifies HTML output encoding while confirming token resolution remains unencoded.
 */
describe('HtmlEncodedTokenResolverResolver.prepareForOutput', () => {
    test('String messages are HTML encoded', () => {
        let testItem = new HtmlEncodedTokenResolverResolver();

        expect(testItem.prepareForOutput('For <Ada> & "Bob"'))
            .toBe('For &lt;Ada&gt; &amp; &quot;Bob&quot;');
    });

    test('Literal text and formatted values are encoded independently', () => {
        let testItem = new HtmlEncodedTokenResolverResolver();

        expect(testItem.prepareForOutput([
            { text: 'For <' },
            { formatted: '<Ada>', purpose: 'value' }
        ])).toBe('For &lt;<span class="token value">&lt;Ada&gt;</span>');
    });

    test('Purpose is omitted when absent and an empty purpose is omitted', () => {
        let testItem = new HtmlEncodedTokenResolverResolver();

        expect(testItem.prepareForOutput([
            { formatted: '<Ada>' },
            { text: '/' },
            { formatted: '<Bob>', purpose: '' }
        ])).toBe(
            '<span class="token">&lt;Ada&gt;</span>/' +
            '<span class="token">&lt;Bob&gt;</span>'
        );
    });

    test('Empty formatted values produce an empty purpose span', () => {
        let testItem = new HtmlEncodedTokenResolverResolver();

        expect(testItem.prepareForOutput([
            { formatted: '', purpose: 'value' }
        ])).toBe('<span class="token value"></span>');
    });

    test('Empty text and purpose-only parts produce no output', () => {
        let testItem = new HtmlEncodedTokenResolverResolver();

        expect(testItem.prepareForOutput([
            { text: '' },
            { purpose: 'value' }
        ])).toBe('');
    });

    test('Text properties take precedence over formatted properties', () => {
        let testItem = new HtmlEncodedTokenResolverResolver();

        expect(testItem.prepareForOutput([
            { text: '<literal>', formatted: '<ignored>', purpose: 'value' }
        ])).toBe('&lt;literal&gt;');
    });

    test('A string containing apostrophes and quotes is encoded once', () => {
        let testItem = new HtmlEncodedTokenResolverResolver();

        expect(testItem.prepareForOutput(`Ada's "quoted" <value>`))
            .toBe('Ada&#39;s &quot;quoted&quot; &lt;value&gt;');
    });

    test('Empty string output remains empty', () => {
        let testItem = new HtmlEncodedTokenResolverResolver();

        expect(testItem.prepareForOutput('')).toBe('');
        expect(testItem.prepareForOutput([])).toBe('');
    });

    test('Ampersands and all special characters are encoded in one pass', () => {
        let testItem = new HtmlEncodedTokenResolverResolver();

        expect(testItem.prepareForOutput('&<>\'"'))
            .toBe('&amp;&lt;&gt;&#39;&quot;');
    });

    test('Purpose strings are not HTML encoded or validated', () => {
        let testItem = new HtmlEncodedTokenResolverResolver();

        expect(testItem.prepareForOutput([
            { formatted: 'value', purpose: 'custom-purpose' }
        ])).toBe('<span class="token custom-purpose">value</span>');
    });
});

/**
 * Verifies resolution inheritance and that HTML output preparation does not
 * introduce encoding or markup during resolution.
 */
describe('HtmlEncodedTokenResolverResolver.resolveTokens', () => {
    test('Resolved values remain unencoded structured parts', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(true);
        let source: IMessageTokenSource = {
            getValuesForTokens(
                valueHost: IFieldValueHost,
                resolver: IValueHostResolver
            ): Array<TokenLabelAndValue> {
                return [
                    { tokenLabel: 'Label', associatedValue: 'Name', purpose: 'label' },
                    { tokenLabel: 'Value', associatedValue: '<Ada>', purpose: 'value' }
                ];
            }
        };
        let testItem = new HtmlEncodedTokenResolverResolver();
        testItem.services = vhm.services;

        let resolved = testItem.resolveTokens(
            '{Label}: {Value}',
            null!,
            vhm,
            source
        );

        expect(resolved).toEqual([
            { formatted: 'Name', purpose: 'label' },
            { text: ': ' },
            { formatted: '<Ada>', purpose: 'value' }
        ]);
        expect(testItem.prepareForOutput(resolved))
            .toBe('<span class="token label">Name</span>: ' +
                '<span class="token value">&lt;Ada&gt;</span>');
    });

    test('Repeated tokens retain their purpose and order', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(true);
        let source: IMessageTokenSource = {
            getValuesForTokens(): Array<TokenLabelAndValue> {
                return [{ tokenLabel: 'Value', associatedValue: '<Ada>', purpose: 'value' }];
            }
        };
        let testItem = new HtmlEncodedTokenResolverResolver();
        testItem.services = vhm.services;

        expect(testItem.prepareForOutput(testItem.resolveTokens(
            '{Value} / {Value}',
            null!,
            vhm,
            source
        ))).toBe(
            '<span class="token value">&lt;Ada&gt;</span> / ' +
            '<span class="token value">&lt;Ada&gt;</span>'
        );
    });

    test('Unresolved tokens remain literal text and are encoded for HTML output', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(false);
        let source: IMessageTokenSource = {
            getValuesForTokens(): Array<TokenLabelAndValue> {
                return [];
            }
        };
        let testItem = new HtmlEncodedTokenResolverResolver();
        testItem.services = vhm.services;

        let resolved = testItem.resolveTokens('{Unknown}', null!, vhm, source);
        expect(resolved).toEqual([{ text: '{Unknown}' }]);
        expect(testItem.prepareForOutput(resolved)).toBe('{Unknown}');
    });

    test('A no-token string is returned by resolution and encoded by output preparation', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(false);
        let source: IMessageTokenSource = {
            getValuesForTokens(): Array<TokenLabelAndValue> {
                return [];
            }
        };
        let testItem = new HtmlEncodedTokenResolverResolver();
        testItem.services = vhm.services;

        let resolved = testItem.resolveTokens('Plain <text> & "value"', null!, vhm, source);
        expect(resolved).toBe('Plain <text> & "value"');
        expect(testItem.prepareForOutput(resolved))
            .toBe('Plain &lt;text&gt; &amp; &quot;value&quot;');
    });

    test('Formatted tokens without purpose use the base token span', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(true);
        let source: IMessageTokenSource = {
            getValuesForTokens(): Array<TokenLabelAndValue> {
                return [{ tokenLabel: 'Value', associatedValue: '<Ada>' }];
            }
        };
        let testItem = new HtmlEncodedTokenResolverResolver();
        testItem.services = vhm.services;

        let resolved = testItem.resolveTokens('A: {Value}', null!, vhm, source);
        expect(resolved).toEqual([
            { text: 'A: ' },
            { formatted: '<Ada>' }
        ]);
        expect(testItem.prepareForOutput(resolved))
            .toBe('A: <span class="token">&lt;Ada&gt;</span>');
    });

    test('Empty formatted values remain empty token spans after resolution', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(true);
        let source: IMessageTokenSource = {
            getValuesForTokens(): Array<TokenLabelAndValue> {
                return [{ tokenLabel: 'Value', associatedValue: '', purpose: 'value' }];
            }
        };
        let testItem = new HtmlEncodedTokenResolverResolver();
        testItem.services = vhm.services;

        let resolved = testItem.resolveTokens('before{Value}after', null!, vhm, source);
        expect(resolved).toEqual([
            { text: 'before' },
            { formatted: '', purpose: 'value' },
            { text: 'after' }
        ]);
        expect(testItem.prepareForOutput(resolved))
            .toBe('before<span class="token value"></span>after');
    });

    test('Adjacent literal text around tokens is encoded without extra markup', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(true);
        let source: IMessageTokenSource = {
            getValuesForTokens(): Array<TokenLabelAndValue> {
                return [{ tokenLabel: 'Value', associatedValue: 'Ada', purpose: 'value' }];
            }
        };
        let testItem = new HtmlEncodedTokenResolverResolver();
        testItem.services = vhm.services;

        expect(testItem.prepareForOutput(testItem.resolveTokens(
            '<{Value}>',
            null!,
            vhm,
            source
        ))).toBe('&lt;<span class="token value">Ada</span>&gt;');
    });

    test('Dispose does not affect HTML output preparation of prepared text', () => {
        let vhm = createMockValueHostsManagerForMessageTokenResolver(false);
        let testItem = new HtmlEncodedTokenResolverResolver();
        testItem.services = vhm.services;

        testItem.dispose();
        expect(testItem.prepareForOutput('<plain>')).toBe('&lt;plain&gt;');
    });
});
