/**
 * Demo end-user guidance:
 * Purpose: provide month-and-year expiry handling for the simulated payment form.
 * Jivs-specific features: data-type lookup key, parsers, formatter, converter, and registration helper.
 * Key features: parses month/year text into a UTC Date or patterned string, formats UTC dates,
 * and converts dates for comparisons. Expo configures its parser and formatter in expoSetup.ts.
 * Copied from jivs-examples; this local copy is maintained independently.
 *
 * Introduces a data type for month and year values, such as credit card expiry dates.
 * Includes:
 * - 'Expiry' data type lookup key.
 * - 'ExpiryConverter' for comparing two month-year values.
 * - 'ExpiryParser' for parsing month-year strings into a Date object.
 * - 'ExpiryFormatter' for displaying Date objects as a month and year.
 * - 'StringPatternedExpiryParser' for parsing month-year strings 
 *    into a string with a specific pattern.
 * - Registration helpers for the converter and parsers. Register the formatter separately
 *   with a parser configured for the format it produces.
 */

import { IJivsServices } from '@plblum/jivs-engine/build/Interfaces/JivsServices';
import { DataTypeConverterService } from '@plblum/jivs-engine/build/Services/DataTypeConverterService';
import { LookupKey } from '@plblum/jivs-engine/build/DataTypes/LookupKeys';
import { DataTypeConverterBase } from '@plblum/jivs-engine/build/DataTypes/DataTypeConverters';
import { DateTimeFormatterBase } from '@plblum/jivs-engine/build/DataTypes/DataTypeFormatters';
import { DataTypeParserOptions, SpecificCulturesPatternParserBase }
    from '@plblum/jivs-engine/build/DataTypes/DataTypeParserBase';
import { escapeRegExp } from '@plblum/jivs-engine/build/Utilities/Utilities';
import { DataTypeResolution } from '@plblum/jivs-engine/build/Interfaces/DataTypes';

export const ExpiryLookupKey = 'Expiry';

/**
 * Formats an Expiry Date as a numeric month and four-digit year using the requested culture.
 * UTC is used so dates on the first of a month do not display as the preceding month.
 * Null and undefined become an empty string. Invalid dates and years outside 1000-9999
 * return a formatting error.
 *
 * The culture determines the order and separator. Configure ExpiryParser to accept that
 * output; for example, en-US uses month/year with a slash. Gregorian dates and Latin digits
 * are used to match the parser's numeric input.
 */
export class ExpiryFormatter extends DateTimeFormatterBase
{
    public constructor()
    {
        super();
    }

    protected getDefaultOptions(): Intl.DateTimeFormatOptions
    {
        return { year: 'numeric', month: '2-digit', timeZone: 'UTC', calendar: 'gregory', numberingSystem: 'latn' };
    }

    protected get expectedLookupKeys(): string
    {
        return ExpiryLookupKey;
    }

    protected supportsCulture(cultureId: string): boolean
    {
        return true;
    }

    public override format(value: any, dataTypeLookupKey: string, cultureId: string): DataTypeResolution<string>
    {
        if (value instanceof Date)
        {
            if (isNaN(value.getTime()))
                return this.returnFormatDateTimeError();
            if (value.getUTCFullYear() < 1000 || value.getUTCFullYear() > 9999)
                return this.returnError('Expiry year must be from 1000 to 9999.');
        }
        return super.format(value, dataTypeLookupKey, cultureId);
    }
}

/**
 * An implementation of IDataTypeConverter for JavaScript Date objects that only use the month and year values.
 * That is sometimes done for credit card expiry dates.
 * Effectively, the Date.getUTCDate() is treated as 1 here even if
 * that's not what was supplied.
 * DataType LookupKey: "Expiry".
 */
export class ExpiryConverter extends DataTypeConverterBase
{
    public convert(value: any, sourceLookupKey: string | null, resultLookupKey: string): number | undefined
    {
        if (isNaN(value.getTime()))
            return undefined;
        let dateOnly = new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), 1));
        return dateOnly.getTime();
    }
    protected validValue(value: any): boolean {
        return value instanceof Date;
    }
    public supportedResultLookupKeys(): string[] {
        return [LookupKey.Number];
    }
    public supportedSourceLookupKeys(): (string | null)[] {
        return [ExpiryLookupKey];
    }
}

/* PARSERS ------------------------------------------------------
 * There are several ways to parse month-year strings into native values.
 * Its source is expected to be a localized string with 2 or 4 digit year and 1 or 2 digit month.
 * Its output is may be one of several structured data types.
 * 
 * Classes:
 * - ExpiryParserBase - Base class for parsing month-year strings into structured data types.
 * - ExpiryParser - Native value is a Date object with the day of month set to 1.
 * - StringPatternedExpiryParser - Native value is a string formatted according to a template.
 */


/**
 * Base class for a parser to convert a localized month and year string into a native value.
 */
export abstract class ExpiryParserBase<TDataType, TOptions extends ExpiryParserOptions<TDataType | null> = ExpiryParserOptions<TDataType | null>>
    extends SpecificCulturesPatternParserBase<TDataType, TOptions>
{
    constructor(supportedLookupKey: string, supportedCultures: Array<string>, options: TOptions)
    {
        super(supportedLookupKey, supportedCultures, options);
        this.assertMustHaveCharacter(options.separator, 'separator');
        this._escapedShortDateSeparator = escapeRegExp(options.separator);
    }
    private readonly _escapedShortDateSeparator: string;

    protected override initUndefinedOptions(options: TOptions): void
    {
        super.initUndefinedOptions(options);
        if (!options.order)
            throw new Error('The "order" option must be specified.');
    }
    protected patternDidNotMatchMessage(): string
    {
        return ExpiryParserBase.badExpiryMessage;
    }

    public static readonly badExpiryMessage = 'Expecting a month and year';
    /**
     * Returns an expression with 3 groups of digits where 1 group has 4 digits
     * based on the order. Allows for lead and trailing spaces.
     * @param dataTypeLookupKey 
     * @param cultureId 
     */
    protected createRegExp(dataTypeLookupKey: string, cultureId: string): RegExp
    {
        let pattern = '^\\s*';
        switch (this.options.order)
        {
            case 'my': // year at the end. Using space delimiters temporarily
                pattern += '(\\d{1,2}) (\\d{4}|\\d{2})';
                break;
            default: // year at the start
                pattern += '(\\d{4}|\\d{2}) (\\d{1,2})';
                break;
        }
        pattern = pattern.replace(/ /g, this._escapedShortDateSeparator);
        pattern += '\\s*$';
        return new RegExp(pattern);
    }

    protected override processPattern(pattern: RegExpExecArray, text: string, dataTypeLookupKey: string, cultureId: string): DataTypeResolution<TDataType>
    {
        let y: number = 0;
        let m: number = 0;
        let groupLocation = 1;
        for (const char of this.options.order)
        {
            switch (char)
            {
                case 'y':
                    y = parseInt(pattern[groupLocation], 10);
                    break;
                case 'm':
                    m = parseInt(pattern[groupLocation], 10);
                    break;
            }
            groupLocation++;
        }
        if (m <= 0 || m > 12)
            return this.returnError(invalidMonthErrorMessage, invalidMonthErrorCode);
        if (y < 100)
            y += 2000;
        else if (y < 1000)
            return this.returnError(invalidYearErrorMessage, invalidYearErrorCode);

        return this.toNativeType(y, m);
    }

    /**
     * Provide the native type representation of the month-year combination
     * or report an error.
     * @param y The year component - already adjusted to 4 digits
     * @param m The month component (1-based)
     */
    protected abstract toNativeType(y: number, m: number): DataTypeResolution<TDataType>;
}
export const invalidMonthErrorMessage = 'Invalid month';
export const invalidYearErrorMessage = 'Invalid year';
export const invalidMonthErrorCode = 'Parser_INVALID_MONTH';
export const invalidYearErrorCode = 'Parser_INVALID_YEAR';

export interface ExpiryParserOptions<TDataType> extends DataTypeParserOptions<TDataType>
{
    order: 'my' | 'ym';
    separator: string;
}

/**
 * Parser for month-year strings, converting it to Date objects where the day of month
 * is always 1.
 */
export class ExpiryParser extends ExpiryParserBase<Date>
{
    constructor(supportedLookupKey: string, supportedCultures: Array<string>, options: ExpiryParserOptions<Date>)
    {
        super(supportedLookupKey, supportedCultures, options);

    }
    protected override toNativeType(y: number, m: number): DataTypeResolution<Date>
    {
        const date = new Date(Date.UTC(y, m - 1, 1));
        if (isNaN(date.getTime()))
            return this.returnError();  // uses default message and error code
        return { value: date };
    }

    protected override defaultEmptyStringResult(): Date | null
    {
        return null;
    }
}

// Register after you have JivsServices instance. Setup only on the JivsServices
export function registerExpiry(services: IJivsServices,
    supportedCultures: string[]): void
{
    services.lookupKeyFallbackService.register(ExpiryLookupKey, LookupKey.Date);
    let dtcs = services.dataTypeConverterService as DataTypeConverterService;
    // or move just this line into registerDataTypeConverters() function         
    dtcs.register(new ExpiryConverter());

    // This gets used ONLY when the ValueHostConfig.dataType with "Expiry".
    // When its time to compare, the ExpiryConverter is asked if it supports the value.
    // If so, the comparision immediately calls convert and now has a Date value.
    // The dataTypeConverterService knows to convert Date to a number, so it can be used by the 
    // default converter (DefaultConverter function supports comparing numbers)

    let dtps = services.dataTypeParserService;
    dtps.register(new ExpiryParser(ExpiryLookupKey, supportedCultures, {
        order: 'ym',
        separator: '-'
    }));

    // register error messages for invalid month and year
    services.errorMessagesService.registerErrorMessage(invalidMonthErrorCode, ExpiryLookupKey, {
        '*': invalidMonthErrorMessage
    });
    services.errorMessagesService.registerSummaryMessage(invalidMonthErrorCode, ExpiryLookupKey, {
        '*': invalidMonthErrorMessage
    });
    services.errorMessagesService.registerErrorMessage(invalidYearErrorCode, ExpiryLookupKey, {
        '*': invalidYearErrorMessage
    });
    services.errorMessagesService.registerSummaryMessage(invalidYearErrorCode, ExpiryLookupKey, {
        '*': invalidYearErrorMessage
    });
    // {DataType} token for localization
    services.errorMessagesService.registerDataTypeLabel(ExpiryLookupKey, {
        '*': 'Expiry Date'
    });
}

/**
 * Parser for month-year strings, converting it to a string representation based on a template.
 * The template string is expected to have a strict pattern, not based on localization,
 * such that it may be passed to another system or stored consistently.
 * 
 * Template pattern will replace the following placeholders:
 * - YYYY
 * - YY
 * - MM - two-digit month with leading zero
 * - M - single-digit month without leading zero
 * 
 * Returns the empty string if the input is empty.
 */
export class StringPatternedExpiryParser extends ExpiryParserBase<string, StringPatternedExpiryParserOptions> 
{

    constructor(supportedLookupKey: string, supportedCultures: Array<string>, options: StringPatternedExpiryParserOptions)
    {
        super(supportedLookupKey, supportedCultures, options);
    }

    protected override initUndefinedOptions(options: StringPatternedExpiryParserOptions): void
    {
        super.initUndefinedOptions(options);
        if (!options.template)
            throw new Error('Template is required for StringPatternedExpiryParser');
    }

    protected override toNativeType(y: number, m: number): DataTypeResolution<string>
    {
        if (m <= 0 || m > 12)
            return this.returnError(invalidMonthErrorMessage, invalidMonthErrorCode);
        if (y < 100)
            y += 2000;
        else if (y < 1000)
            return this.returnError(invalidYearErrorMessage, invalidYearErrorCode);
        let template = this.options.template;
        let result = template.replace('YYYY', y.toString())
            .replace('YY', (y % 100).toString().padStart(2, '0'))
            .replace('MM', m.toString().padStart(2, '0'))
            .replace('M', m.toString());

        return { value: result };
    }
    protected override defaultEmptyStringResult(): string | null
    {
        return '';
    }
}

export interface StringPatternedExpiryParserOptions extends ExpiryParserOptions<string>
{
    /**
     * The template string used to shape the native value. 
     * The placeholders in the template will be replaced with the corresponding year and month values.
     * Template placeholders will be replaced as follows:
     * - YYYY with the full year
     * - YY with the last two digits of the year
     * - MM with the two-digit month
     * - M with the single-digit month
     * 
     * Requires a value.
     */
    template: string;
}


// Register after you have JivsServices instance. Setup only on the JivsServices
export function registerStringPatternedExpiry(services: IJivsServices,
    supportedCultures: string[]): void
{
    let dtps = services.dataTypeParserService;

    dtps.register(new StringPatternedExpiryParser(ExpiryLookupKey, supportedCultures, {
        order: 'ym',
        separator: '-',
        template: 'YYYY-MM' // output format
    }));

    // parser error messages for localization
    services.errorMessagesService.registerErrorMessage(invalidMonthErrorCode, ExpiryLookupKey, {
        '*': invalidMonthErrorMessage
    });
    services.errorMessagesService.registerSummaryMessage(invalidMonthErrorCode, ExpiryLookupKey, {
        '*': invalidMonthErrorMessage
    });
    services.errorMessagesService.registerErrorMessage(invalidYearErrorCode, ExpiryLookupKey, {
        '*': invalidYearErrorMessage
    });
    services.errorMessagesService.registerSummaryMessage(invalidYearErrorCode, ExpiryLookupKey, {
        '*': invalidYearErrorMessage
    });
    // {DataType} token
    services.errorMessagesService.registerDataTypeLabel(ExpiryLookupKey, {
        '*': 'Expiry Date'
    });

}