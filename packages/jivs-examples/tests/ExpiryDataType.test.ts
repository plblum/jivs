import { DataTypeParserBase } from '@plblum/jivs-engine/build/DataTypes/DataTypeParserBase';
import { LookupKey } from '@plblum/jivs-engine/build/DataTypes/LookupKeys';
import { ComparersResult } from '@plblum/jivs-engine/build/Interfaces/DataTypeComparerService';
import { DataTypeComparerService } from '@plblum/jivs-engine/build/Services/DataTypeComparerService';
import { DataTypeConverterService } from '@plblum/jivs-engine/build/Services/DataTypeConverterService';
import
    {
        invalidMonthErrorCode, invalidMonthErrorMessage, invalidYearErrorCode,
        invalidYearErrorMessage, ExpiryLookupKey, ExpiryParser, ExpiryParserOptions, ExpiryConverter,
        ExpiryFormatter
    } from '../src/ExpiryDataType';
import { createMinimalJivsServices } from '../src/support';

// Verify dates displayed for Expo's cultures can be parsed back without changing their UTC month.
describe('ExpiryFormatter and month/year parser', () =>
{
    test.each(['en-US', 'fr-US', 'es-US'])(
        'formats UTC dates as month/four-digit year and round-trips in %s',
        (culture) =>
        {
            let formatter = new ExpiryFormatter();
            let parser = new ExpiryParser(ExpiryLookupKey, [culture], { order: 'my', separator: '/' });
            for (let [date, text] of [
                [new Date(Date.UTC(2029, 0, 1)), '01/2029'],
                [new Date(Date.UTC(2031, 11, 1)), '12/2031'],
                [new Date(Date.UTC(1000, 0, 1)), '01/1000'],
                [new Date(Date.UTC(9999, 11, 1)), '12/9999']
            ] as Array<[Date, string]>)
            {
                expect(formatter.format(date, ExpiryLookupKey, culture)).toEqual({ value: text });
                expect(parser.parse(text, ExpiryLookupKey, culture)).toEqual({ value: date });
            }
        }
    );
});

// Verify formatter selection, empty values, and invalid native values are handled explicitly.
describe('ExpiryFormatter selection and invalid values', () =>
{
    test('supports the expiry key without claiming other data types', () =>
    {
        let formatter = new ExpiryFormatter();
        expect(formatter.supports(ExpiryLookupKey, 'fr-US')).toBe(true);
        expect(formatter.supports(LookupKey.Date, 'en-US')).toBe(false);
    });

    test('returns empty text for null and undefined', () =>
    {
        let formatter = new ExpiryFormatter();
        expect(formatter.format(null, ExpiryLookupKey, 'en-US')).toEqual({ value: '' });
        expect(formatter.format(undefined, ExpiryLookupKey, 'en-US')).toEqual({ value: '' });
    });

    test('reports invalid dates, non-dates, and years that cannot round-trip through the parser', () =>
    {
        let formatter = new ExpiryFormatter();
        for (let value of [new Date('invalid'), '01/2029'])
            expect(formatter.format(value, ExpiryLookupKey, 'en-US').errorDetails)
                .toMatchObject({ errorCode: 'NotADate' });
        for (let year of [999, 10000])
            expect(formatter.format(new Date(Date.UTC(year, 0, 1)), ExpiryLookupKey, 'en-US').errorDetails)
                .toMatchObject({ errorMessage: 'Expiry year must be from 1000 to 9999.' });
    });
});

describe('ExpiryConverter', () => {
    test('canConvert', () => {
        let testItem = new ExpiryConverter();
        expect(testItem.canConvert(new Date(), ExpiryLookupKey, LookupKey.Number)).toBe(true);
        expect(testItem.canConvert(new Date(), ExpiryLookupKey, LookupKey.String)).toBe(false);
        expect(testItem.canConvert(new Date(), null, LookupKey.Number)).toBe(false); // always requires ExpiryLookupKey            
        expect(testItem.canConvert(0, ExpiryLookupKey, LookupKey.Number)).toBe(false);
        expect(testItem.canConvert(null, ExpiryLookupKey, LookupKey.Number)).toBe(false);
    })
    test('convert', () => {
        let testItem = new ExpiryConverter();
        // convert expects to be called after canConvert is true.
        // So no illegal values as parameters tested
        let test1 = new Date(Date.UTC(2000, 10, 5));
        let test1montyear = new Date(Date.UTC(2000, 10, 1));
        let test2 = new Date(Date.UTC(2023, 0, 2, 4, 30));
        let test2monthyear = new Date(Date.UTC(2023, 0, 1));
        expect(testItem.convert(test1, ExpiryLookupKey, LookupKey.Number)).toBe(test1montyear.getTime());
        expect(testItem.convert(test2, ExpiryLookupKey, LookupKey.Number)).toBe(test2monthyear.getTime());
        // dates with an illegal value will convert to undefined
        let illegalDate = new Date('foo');
        expect(testItem.convert(illegalDate, ExpiryLookupKey, LookupKey.Number)).toBeUndefined();
    });
    test('Within dataTypeConverterService', () => {
        let date1 = new Date(Date.UTC(2000, 10, 1));
        let date2 = new Date(Date.UTC(2000, 10, 5, 2, 3, 4));
        let date3 = new Date(Date.UTC(2000, 9, 1));
        let date5 = new Date(Date.UTC(2000, 10, 2));
        let date6 = new Date(Date.UTC(2000, 10, 1, 1, 0, 0));
        let date7 = new Date(Date.UTC(2000, 10, 30, 23, 59, 59));
        let date8 = new Date(Date.UTC(2001, 10, 1));
        
        let vs = createMinimalJivsServices('en');
        vs.lookupKeyFallbackService.register(ExpiryLookupKey, LookupKey.Date);
        let dtcs = vs.dataTypeConverterService as DataTypeConverterService;    
        dtcs.register(new ExpiryConverter());
        let compareService = vs.dataTypeComparerService as DataTypeComparerService;

        expect(compareService.compare(date1, date1, ExpiryLookupKey, ExpiryLookupKey)).toBe(ComparersResult.Equal);
        expect(compareService.compare(date1, date2, ExpiryLookupKey, ExpiryLookupKey)).toBe(ComparersResult.Equal);
        expect(compareService.compare(date5, date1, ExpiryLookupKey, ExpiryLookupKey)).toBe(ComparersResult.Equal);
        expect(compareService.compare(date6, date7, ExpiryLookupKey, ExpiryLookupKey)).toBe(ComparersResult.Equal);
        expect(compareService.compare(date3, date1, ExpiryLookupKey, ExpiryLookupKey)).toBe(ComparersResult.LessThan); 
        expect(compareService.compare(date1, date3, ExpiryLookupKey, ExpiryLookupKey)).toBe(ComparersResult.GreaterThan);            
        expect(compareService.compare(date8, date7, ExpiryLookupKey, ExpiryLookupKey)).toBe(ComparersResult.GreaterThan);            
        // these are due to the DataTypeComparerService.compare function itself
        expect(compareService.compare(null, null, ExpiryLookupKey, ExpiryLookupKey)).toBe(ComparersResult.Equal);
        expect(compareService.compare(date1, null, ExpiryLookupKey, ExpiryLookupKey)).toBe(ComparersResult.Undetermined);
        expect(compareService.compare(null, date2, ExpiryLookupKey, ExpiryLookupKey)).toBe(ComparersResult.Undetermined);
    });
});    

function createParser(
    order: 'my' | 'ym' = 'my',
    separator: string = '/'
): ExpiryParser
{
    const options: ExpiryParserOptions<Date> = { order, separator };
    return new ExpiryParser('Expiry', ['en-US'], options);
}

// Verify accepted month/year formats produce UTC dates normalized to the first of the month.
describe('ExpiryParser valid input', () =>
{
    test('parses a two-digit year as 20YY and returns UTC midnight on day one', () =>
    {
        const parser = createParser();

        expect(parser.parse('11/26', 'Expiry', 'en-US')).toEqual({
            value: new Date(Date.UTC(2026, 10, 1))
        });
        expect(parser.parse('11/26', 'Expiry', 'en-US').value?.toISOString())
            .toBe('2026-11-01T00:00:00.000Z');
    });

    test('parses an unpadded month and a four-digit year', () =>
    {
        const parser = createParser();

        expect(parser.parse('3/2031', 'Expiry', 'en-US')).toEqual({
            value: new Date(Date.UTC(2031, 2, 1))
        });
    });

    test.each([
        ['1/00', new Date(Date.UTC(2000, 0, 1))],
        ['12/99', new Date(Date.UTC(2099, 11, 1))]
    ])('maps two-digit year boundaries in %s to 20YY', (text, expected) =>
    {
        const parser = createParser();

        expect(parser.parse(text, 'Expiry', 'en-US')).toEqual({ value: expected });
    });

    test('supports year-first order and escapes a regular-expression separator', () =>
    {
        const parser = createParser('ym', '.');

        expect(parser.parse('2027.4', 'Expiry', 'en-US')).toEqual({
            value: new Date(Date.UTC(2027, 3, 1))
        });
        expect(parser.parse('2027x4', 'Expiry', 'en-US').errorDetails)
            .toMatchObject({
                errorMessage: 'Expecting a month and year',
                errorCode: DataTypeParserBase.ParserErrorCode
            });
    });

    test('trims surrounding whitespace before parsing', () =>
    {
        const parser = createParser();

        expect(parser.parse('  03/2031  ', 'Expiry', 'en-US')).toEqual({
            value: new Date(Date.UTC(2031, 2, 1))
        });
    });

    test('returns null for empty or whitespace-only input', () =>
    {
        const parser = createParser();

        expect(parser.parse('', 'Expiry', 'en-US')).toEqual({ value: null });
        expect(parser.parse(' \t ', 'Expiry', 'en-US')).toEqual({ value: null });
    });

});

// Verify malformed input and invalid months become parser errors with stable codes for the UI.
describe('ExpiryParser invalid input', () =>
{
    test.each(['0/26', '13/26'])('rejects invalid month input %s', (text) =>
    {
        const parser = createParser();

        expect(parser.parse(text, 'Expiry', 'en-US')).toEqual({
            errorDetails: {
                errorMessage: invalidMonthErrorMessage,
                errorMessagel10n: `${ invalidMonthErrorCode }_Expiry_l10n`,
                errorCode: invalidMonthErrorCode
            }
        });
    });

    test('rejects a four-digit year below 1000', () =>
    {
        const parser = createParser();

        expect(parser.parse('1/0100', 'Expiry', 'en-US')).toEqual({
            errorDetails: {
                errorMessage: invalidYearErrorMessage,
                errorMessagel10n: `${ invalidYearErrorCode }_Expiry_l10n`,
                errorCode: invalidYearErrorCode
            }
        });
    });

    test.each(['2026', '1/202', 'month/2026'])(
        'rejects malformed month/year input %s',
        (text) =>
        {
            const parser = createParser();

            expect(parser.parse(text, 'Expiry', 'en-US')).toEqual({
                errorDetails: {
                    errorMessage: 'Expecting a month and year',
                    errorMessagel10n: `${ DataTypeParserBase.ParserErrorCode }_Expiry_l10n`,
                    errorCode: DataTypeParserBase.ParserErrorCode
                }
            });
        }
    );
});

// Verify parser selection is limited to its lookup key, supported culture, and recognized input pattern.
describe('ExpiryParser supports', () =>
{
    test('accepts supported month/year text and empty input only for its configured lookup key and culture', () =>
    {
        const parser = createParser();

        expect(parser.supports('Expiry', 'en-US', '11/26')).toBe(true);
        expect(parser.supports('Expiry', 'en-US', '')).toBe(true);
        expect(parser.supports('Expiry', 'en-US', 'not a date')).toBe(false);
        expect(parser.supports('Other', 'en-US', '11/26')).toBe(false);
        expect(parser.supports('Expiry', 'fr-FR', '11/26')).toBe(false);
    });
});