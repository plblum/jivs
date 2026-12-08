/**
 * @inheritdoc jivs-engine/Support/CreateJivsServicesForTesting!createJivsServicesForTesting
 * @module jivs-engine/Support/CreateJivsServicesForTesting
 */

import
    {

        EqualToCondition,
        EqualToConditionConfig,
        GreaterThanOrEqualCondition,
        GreaterThanOrEqualConditionConfig,
        GreaterThanCondition,
        GreaterThanConditionConfig,
        LessThanOrEqualCondition,
        LessThanOrEqualConditionConfig,
        LessThanCondition,
        LessThanConditionConfig,
        NotEqualToCondition,
        NotEqualToConditionConfig,
    } from '../Conditions/ComparisonCondition_classes';
import
    {
        AllMatchCondition, AllMatchConditionConfig, AnyMatchCondition,
        AnyMatchConditionConfig, CountMatchesCondition, CountMatchesConditionConfig,
        DataTypeCheckCondition,
        IntegerCondition,
        IntegerConditionConfig,
        MaxDecimalsCondition,
        MaxDecimalsConditionConfig,
        NotNullCondition, NotNullConditionConfig,
        PositiveCondition,
        PositiveConditionConfig,
        RangeCondition,
        RegExpCondition,
        RequireTextCondition,
        StringLengthCondition,
        StringLengthConditionConfig
    } from '../Conditions/ConcreteConditions';

import { NotCondition, NotConditionConfig } from '../Conditions/NotCondition';
import { WhenCondition, WhenConditionConfig } from '../Conditions/WhenCondition';

import { DataTypeCheckConditionConfig, RangeConditionConfig, RegExpConditionConfig, RequireTextConditionConfig } from '../Conditions/ConcreteConditions';
import { ConditionFactory } from '../Conditions/ConditionFactory';
import { ConditionType } from '../Conditions/ConditionTypes';
import
    {
        CaseInsensitiveStringConverter, DateTimeConverter, IntegerConverter, LocalDateOnlyConverter,
        NumericStringToNumberConverter, TimeOfDayHMSOnlyConverter, TimeOfDayOnlyConverter, UTCDateOnlyConverter
    } from '../DataTypes/DataTypeConverters';
import
    {
        AbbrevDOWDateFormatter, AbbrevDateFormatter,
        BooleanFormatter, CapitalizeStringFormatter, CurrencyFormatter,
        DateFormatter,
        DateTimeFormatter,
        IntegerFormatter,
        LongDOWDateFormatter, LongDateFormatter,
        LowercaseStringFormatter,
        NumberFormatter,
        Percentage100Formatter, PercentageFormatter,
        StringFormatter,
        TimeofDayFormatter, TimeofDayHMSFormatter, UppercaseStringFormatter
    } from '../DataTypes/DataTypeFormatters';
import { CleanUpStringParser, CurrencyParser, NumberParser } from '../DataTypes/DataTypeParsers';
import { LookupKey } from '../DataTypes/LookupKeys';
import { IConditionFactory } from '../Interfaces/Conditions';
import { CultureIdWithFallback, ICultureService } from '../Interfaces/CultureService';
import { IDataTypeParserService } from '../Interfaces/DataTypeParserService';
import { IJivsServices, JivsEnvironment } from '../Interfaces/JivsServices';
import { LoggingLevel } from '../Interfaces/LoggingService';
import { DataTypeCheckGeneratorService } from '../Services/DataTypeCheckGeneratorService';
import { ValidatorConfigMergeService, ValueHostConfigMergeService } from '../Services/ConfigMergeService';
import { ConsoleLoggingService } from '../Services/ConsoleLoggingService';
import { DataTypeComparerService } from '../Services/DataTypeComparerService';
import { DataTypeConverterService } from '../Services/DataTypeConverterService';
import { DataTypeFormatterService } from '../Services/DataTypeFormatterService';
import { DataTypeIdentifierService } from '../Services/DataTypeIdentifierService';
import { DataTypeParserService } from '../Services/DataTypeParserService';
import { JivsServices } from '../Services/JivsServices';
import { MessageTokenResolverService } from '../Services/MessageTokenResolverService';
import { TokenResolverService } from '../Services/TokenResolverService';
import { ErrorMessagesService } from '../Services/ErrorMessagesService';
import { TestingLoggingService } from './TestingLoggingService';
import { registerTestingOnlyConditions } from './conditionsForTesting';


/**
 * Every app should have a function like this to create the JivsServices object.
 * They normally have one that is edited. This one is for testing and has fixed objects.
 * - It has options to determine what those objects are.
 * - By default, it uses the TestingLoggingService with LoggingLevel.Error.
 * - By default, it uses the culture 'en' and registers a few cultures with fallbacks.
 * - By default, it always adds the Conditions exclusively designed for testing in the conditionsForTesting.ts file.
 * - By default, it also adds DataTypeCheckCondition and RequireTextCondition to the ConditionFactory.
 *   If you want more, use options.registerConditions = 'all'.
 * - By default, it does not add any DataTypeFormatters. If you want them, use options.registerFormatters = true.
 * - By default, it adds all built-in DataTypeConverters.
 * - By default, it does not add any DataTypeParsers. If you want them, use options.registerDataTypeParsers = true.
 * @param options 
 * @returns 
 */
export function createJivsServicesForTesting(options?: TestingJivsServicesOptions): TestingJivsServices {
    if (!options) options = {};


    const vs = new TestingJivsServices(options.defaultCultureId ?? 'en');
    vs.settings.environment = options.environment ?? JivsEnvironment.DOM;

    const consoleLogger = new ConsoleLoggingService(options.loggerLevel ?? LoggingLevel.Error);
    const testingLogger = new TestingLoggingService(options.loggerLevel ?? LoggingLevel.Error, consoleLogger);
    vs.loggingService = testingLogger;

    if (options.cultures)
        options.cultures.forEach((culture) => { vs.cultureService.register(culture); });
    else
        registerCultures(vs.cultureService);

    const cf = new ConditionFactory();
    vs.conditionFactory = cf;
    if (options.registerTestingConditions || options.registerTestingConditions === undefined)
        registerTestingOnlyConditions(cf);    
    switch (options.registerConditions ?? 'minimal')
    {
        case 'all':
            registerAllConditions(cf);
            break;
        case 'minimal':
            registerMinimalConditions(cf);
            break;
        case 'none':
            break;
    }

    // vs.valueHostFactory = unnecessary because uses ValueHostFactory with all ValueHostGenerators by default.

    const dtis = new DataTypeIdentifierService();
    vs.dataTypeIdentifierService = dtis;


    const dtfs = new DataTypeFormatterService();
    vs.dataTypeFormatterService = dtfs;
    if (options.registerFormatters)
        registerDataTypeFormatters(dtfs);

    const dtcs = new DataTypeConverterService();
    vs.dataTypeConverterService = dtcs;
    if (options.registerDataTypeConverters || options.registerDataTypeConverters === undefined)
        registerDataTypeConverters(dtcs);
    
    const dtcmps = new DataTypeComparerService();
    vs.dataTypeComparerService = dtcmps;
  

    const dtps = new DataTypeParserService();
    vs.dataTypeParserService = dtps;
    if (options.registerDataTypeParsers)
        registerDataTypeParsers(dtps);
    
    const ag = new DataTypeCheckGeneratorService();
    vs.dataTypeCheckGeneratorService = ag;

    vs.errorMessagesService = new ErrorMessagesService();
    vs.messageTokenResolverService = new MessageTokenResolverService();
    vs.tokenResolverService = new TokenResolverService();
    vs.valueHostConfigMergeService = new ValueHostConfigMergeService();
    vs.validatorConfigMergeService = new ValidatorConfigMergeService();

    return vs;
}

/**
 * Guides the creation of the JivsServices object.
 */
export interface TestingJivsServicesOptions {
    defaultCultureId?: string;   // defaults to en
    cultures?: Array<CultureIdWithFallback>;     // defaults en, en-US, es, es-MX, fr with some fallbacks
    loggerLevel?: LoggingLevel; // defaults to Error
    registerConditions?: 'minimal' | 'all' | 'none'; // defaults to minimal which gives only RequireText and DataTypeCheck. When all, all built-in are supplied
    registerTestingConditions?: boolean; // defaults to true
    registerFormatters?: boolean;   // defaults to false
    registerDataTypeConverters?: boolean; // defaults to true
    registerDataTypeParsers?: boolean; // defaults to false
    environment?: JivsEnvironment; // defaults to JivsEnvironment.DOM

}

/**
 * Adds the RequireText and DataTypeCheck conditions to the ConditionFactory.
 * @param cf 
 */
export function registerMinimalConditions(cf: ConditionFactory): void
{
    cf.register<DataTypeCheckConditionConfig>(
        ConditionType.DataTypeCheck, (config) => new DataTypeCheckCondition(config));
    cf.register<RequireTextConditionConfig>(
        ConditionType.RequireText, (config) => new RequireTextCondition(config));
}
/**
 * Adds all built-in conditions to the ConditionFactory.
 * @param cf 
 */
export function registerAllConditions(cf: IConditionFactory): void
{
    cf.register<DataTypeCheckConditionConfig>(
        ConditionType.DataTypeCheck, (config) => new DataTypeCheckCondition(config));
    cf.register<RequireTextConditionConfig>(
        ConditionType.RequireText, (config) => new RequireTextCondition(config));
  
    cf.register<RegExpConditionConfig>(
        ConditionType.RegExp, (config) => new RegExpCondition(config));
    cf.register<RangeConditionConfig>(
        ConditionType.Range, (config) => new RangeCondition(config));
    cf.register<EqualToConditionConfig>(
        ConditionType.EqualTo, (config) => new EqualToCondition(config));
    cf.register<NotEqualToConditionConfig>
        (ConditionType.NotEqualTo, (config) => new NotEqualToCondition(config));
    cf.register<GreaterThanConditionConfig>
        (ConditionType.GreaterThan, (config) => new GreaterThanCondition(config));
    cf.register<LessThanConditionConfig>
        (ConditionType.LessThan, (config) => new LessThanCondition(config));
    cf.register<GreaterThanOrEqualConditionConfig>
        (ConditionType.GreaterThanOrEqual, (config) => new GreaterThanOrEqualCondition(config));
    cf.register<LessThanOrEqualConditionConfig>
        (ConditionType.LessThanOrEqual, (config) => new LessThanOrEqualCondition(config));    
    
    cf.register<StringLengthConditionConfig>
        (ConditionType.StringLength, (config) => new StringLengthCondition(config));
    cf.register<AllMatchConditionConfig>
        (ConditionType.All, (config) => new AllMatchCondition(config));
    cf.register<AnyMatchConditionConfig>
        (ConditionType.Any, (config) => new AnyMatchCondition(config));
    cf.register<CountMatchesConditionConfig>
        (ConditionType.CountMatches, (config) => new CountMatchesCondition(config));
    cf.register<NotNullConditionConfig>(
        ConditionType.NotNull, (config) => new NotNullCondition(config));
    cf.register<PositiveConditionConfig>
        (ConditionType.Positive, (config) => new PositiveCondition(config));  
    cf.register<IntegerConditionConfig>
        (ConditionType.Integer, (config) => new IntegerCondition(config));
    cf.register<MaxDecimalsConditionConfig>
        (ConditionType.MaxDecimals, (config) => new MaxDecimalsCondition(config));
    cf.register<NotConditionConfig>
        (ConditionType.Not, (config) => new NotCondition(config));
    cf.register<WhenConditionConfig>
        (ConditionType.When, (config) => new WhenCondition(config));

}


/**
 * Provides a default set of cultures for testing: en, en-US, es, es-MX, fr.
 */
export function registerCultures(cs: ICultureService): void
{
    const cultures: Array<CultureIdWithFallback> = [
            {
                cultureId: 'en',
                fallbackCultureId: null    // when this is the default culture,
            },
            {
                cultureId: 'en-US',
                fallbackCultureId: 'en'
            },
            {
                cultureId: 'es',
                fallbackCultureId: 'en'
            },
            {
                cultureId: 'es-MX',
                fallbackCultureId: 'es'
            },
            {
                cultureId: 'fr',
                fallbackCultureId: 'en'
            }
    ];
    cultures.forEach((culture) => { cs.register(culture); });
}

/**
 * Adds all built-in formatters to the DataTypeFormatterService.
 * @param dtfs 
 */
export function registerDataTypeFormatters(dtfs: DataTypeFormatterService): void
{
    dtfs.register(new StringFormatter());
    dtfs.register(new NumberFormatter());     // options?: Intl.NumberFormatOptions
    dtfs.register(new IntegerFormatter());    // options?: Intl.NumberFormatOptions
    dtfs.register(new DateFormatter());       // options?: Intl.DateTimeFormatOptions
    dtfs.register(new CapitalizeStringFormatter());
    dtfs.register(new UppercaseStringFormatter());
    dtfs.register(new LowercaseStringFormatter());
    dtfs.register(new DateTimeFormatter());       // options?: Intl.DateTimeFormatOptions
    dtfs.register(new AbbrevDateFormatter());     // options?: Intl.DateTimeFormatOptions
    dtfs.register(new AbbrevDOWDateFormatter());  // options?: Intl.DateTimeFormatOptions
    dtfs.register(new LongDateFormatter());       // options?: Intl.DateTimeFormatOptions
    dtfs.register(new LongDOWDateFormatter());    // options?: Intl.DateTimeFormatOptions
    dtfs.register(new TimeofDayFormatter());      // options?: Intl.DateTimeFormatOptions
    dtfs.register(new TimeofDayHMSFormatter());   // options?: Intl.DateTimeFormatOptions
    dtfs.register(new CurrencyFormatter('USD'));  // set this to your currency code
    // defaultCurrencyCode: 'USD', options?: Intl.NumberFormatOptions, cultureToCurrencyCode? { 'en-US' : 'USD', 'es-SP': 'EUR' }

    dtfs.register(new PercentageFormatter());     // options?: Intl.NumberFormatOptions
    dtfs.register(new Percentage100Formatter());  // options?: Intl.NumberFormatOptions
    // NOTE: BooleanFormatter has its strings localized in JivsServices.ErrorMessagesService
    // connected to the TrueLabell10n and FalseLabell10n properties.
    dtfs.register(new BooleanFormatter(LookupKey.Boolean)); // "true" and "false"
   // Example of providing another set of labels for true/false by supplying a different lookup key
    dtfs.register(new BooleanFormatter(LookupKey.YesNoBoolean, 'yes', 'no'));     
}

/**
 * Adds all built-in DataTypeConverters to the DataTypeConverterService.
 * @param dtcs 
 */
export function registerDataTypeConverters(dtcs: DataTypeConverterService): void
{
    dtcs.register(new DateTimeConverter());         // Source = Date object, result = LookupKey.DateTime
    dtcs.register(new LocalDateOnlyConverter());    // Source = Date object, result = LookupKey.LocalDate
    dtcs.register(new TimeOfDayOnlyConverter());    // Source = Date object, result = LookupKey.TimeOfDay
    dtcs.register(new TimeOfDayHMSOnlyConverter()); // Source = Date object, result = LookupKey.TimeOfDayHMS

    // this takes any call where no LookupKey was supplied, in addition to LookupKey.Date.
    // As a result, it is placed after converters that are more specific.
    dtcs.register(new UTCDateOnlyConverter());      // Source = Date object, result = LookupKey.Date or no LookupKey

    // see \examples\ folder for numerous examples of custom DataTypeConverters.
    dtcs.register(new CaseInsensitiveStringConverter());    // Source = string, result = LookupKey.CaseInsensitive
    dtcs.register(new IntegerConverter());                  // Source = number, result = LookupKey.Integer
    dtcs.register(new NumericStringToNumberConverter());    // Source = string, result = LookupKey.Number or LookupKey.Integer

}

/**
 * Adds the CleanUpStringParser and NumberParser for en and en-US to the DataTypeParserService.
 * @param dtps 
 */
export function registerDataTypeParsers(dtps: IDataTypeParserService): void {

    // minimal support. Just handling String and Number lookup keys.
    // string trimming
    dtps.register(new CleanUpStringParser(LookupKey.String, { trim: true }));
    
    // any number in US format
    dtps.register(new NumberParser(['en', 'en-US'], {
        decimalSeparator: '.',
        negativeSymbol: '-'
    }));
    dtps.register(new CurrencyParser(['en', 'en-US'],
        {
            currencySymbol: '$',
            decimalSeparator: '.',
            thousandsSeparator: ',',
            negativeSymbol: '-'
        }));
}

export class TestingJivsServices extends JivsServices
{
    constructor(defaultCultureId: string = 'en')
    {
        super(defaultCultureId);
    }    
    override get loggingService(): TestingLoggingService
    {
        return super.loggingService as TestingLoggingService;
    }
    override set loggingService(value: TestingLoggingService)
    {
        super.loggingService = value;
    }
}