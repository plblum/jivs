/**
 * COPIED FROM starter_code/create_JivsServices.ts for the MarketLife Expo demo.
 * This is intentionally local to this demo: other Expo or UI demos may use different
 * services, cultures, and registrations. Changes to this copy are not applied automatically.
 * Expo-specific edits are marked with "DEMO:".
 *
 * Demo end-user guidance:
 * Purpose: provides the complete JivsServices startup configuration for this demo.
 * Jivs-specific features: cultures, localized error messages, conditions, parsers, formatters,
 * converters, comparison support, builders, logging, lookup fallbacks, and data-type checks.
 * Key features: creates and wires one JivsServices instance; the rest of the Expo setup extends it
 * with custom data types and fixed US currency presentation.
 *
 * >> ADD THIS ENTIRE FILE TO YOUR APP. <<
 * 
 * It contains the createJivsServices() function which you will use to create and configure the JivsServices object.
 * It has extensive configuration options. Many have defaults.
 * 
 * Jivs is designed to be flexible and extensible, and much of that is done within the JivsServices object. 
 * You may add your own classes or replace existing ones that are registered with factory services.
 * 
 * Some configuration is always your responsibility:
 * - Cultures: You must register the cultures you will support and their fallbacks.
 * - ErrorMessagesService: You must provide text for error messages. This supplies both default and localized text.
 * 
 * The most common customizations are:
 * - Conditions: You may add your own conditions, which are used as validation rules.
 * - New data types take a lookup key and objects that may implement IDataTypeIdentifier, IDataTypeFormatter,
 *   IDataTypeConverter, IDataTypeComparer, and IDataTypeParser.
 *   See the [jivs-examples folder](..\packages\jivs-examples) for numerous examples of custom data types.
 * - LoggingService: Like any good service, Jivs outputs to logs. It defaults to using the Console, only showing errors. 
 * 
 * Valuable info:
 * - JivsServices is stateless. You can create a single instance for your entire multi-threaded app as it starts up if you like.
 * - Many services support lazy loading
 * 
 */
/* eslint-disable @typescript-eslint/no-confusing-void-expression */
/* eslint-disable @typescript-eslint/explicit-function-return-type */


import
    {
        AllMatchCondition,
        AllMatchConditionConfig,
        AnyMatchCondition,
        AnyMatchConditionConfig,
        CountMatchesCondition,
        CountMatchesConditionConfig,
        DataTypeCheckCondition,
        DataTypeCheckConditionConfig,
        IntegerCondition, IntegerConditionConfig,
        MaxDecimalsCondition, MaxDecimalsConditionConfig,
        NotNullCondition,
        NotNullConditionConfig,
        PositiveCondition, PositiveConditionConfig,
        RangeCondition,
        RangeConditionConfig,
        RegExpCondition,
        RegExpConditionConfig,
        RequireTextCondition,
        RequireTextConditionConfig,
        StringLengthCondition,
        StringLengthConditionConfig
} from '@plblum/jivs-engine/build/Conditions/ConcreteConditions';
import
{
    EqualToCondition, EqualToConditionConfig,
    GreaterThanOrEqualCondition, GreaterThanOrEqualConditionConfig,
    GreaterThanCondition, GreaterThanConditionConfig,
    LessThanOrEqualCondition, LessThanOrEqualConditionConfig,
    LessThanCondition, LessThanConditionConfig,
    NotEqualToCondition, NotEqualToConditionConfig
} from '@plblum/jivs-engine/build/Conditions/ComparisonCondition_classes';    
import { ConditionFactory } from '@plblum/jivs-engine/build/Conditions/ConditionFactory';
import { ConditionType } from '@plblum/jivs-engine/build/Conditions/ConditionTypes';
import { NotCondition, NotConditionConfig } from '@plblum/jivs-engine/build/Conditions/NotCondition';
import { WhenCondition, WhenConditionConfig } from '@plblum/jivs-engine/build/Conditions/WhenCondition';
import { IntegerDataTypeCheckExtension } from '@plblum/jivs-engine/build/DataTypes/DataTypeCheckExtensions';
import
    {
        CaseInsensitiveStringConverter, DateTimeConverter,
        IntegerConverter,
        LocalDateOnlyConverter,
        NumericStringToNumberConverter,
        TimeOfDayHMSOnlyConverter,
        TimeOfDayOnlyConverter,
        UTCDateOnlyConverter
    } from '@plblum/jivs-engine/build/DataTypes/DataTypeConverters';
import
    {
        AbbrevDateFormatter,
        AbbrevDOWDateFormatter,
        BooleanFormatter,
        CapitalizeStringFormatter,
        CurrencyFormatter,
        DateFormatter,
        DateTimeFormatter,
        IntegerFormatter,
        LongDateFormatter, LongDOWDateFormatter,
        LowercaseStringFormatter,
        NumberFormatter,
        Percentage100Formatter,
        PercentageFormatter,
        StringFormatter,
        TimeofDayFormatter, TimeofDayHMSFormatter,
        UppercaseStringFormatter
    } from '@plblum/jivs-engine/build/DataTypes/DataTypeFormatters';
import { DataTypeParserBase, DateTimeCultureInfo, NumberCultureInfo, DatePatternParserBase } from '@plblum/jivs-engine/build/DataTypes/DataTypeParserBase';
import
    {
        BooleanParser, CleanUpStringParser, CurrencyParser, EmptyStringIsFalseParser,
        NumberParser, Percentage100Parser, PercentageParser, ShortDatePatternParser
} from '@plblum/jivs-engine/build/DataTypes/DataTypeParsers';
import { DateTimeDataTypeIdentifier, TimeOfDayDataTypeIdentifier, LocalDateDataTypeIdentifier }
    from '@plblum/jivs-engine/build/DataTypes/DataTypeIdentifiers';
    
import { LookupKey } from '@plblum/jivs-engine/build/DataTypes/LookupKeys';
import { CultureIdWithFallback, ICultureService } from '@plblum/jivs-engine/build/Interfaces/CultureService';
import { LoggingLevel } from '@plblum/jivs-engine/build/Interfaces/LoggingService';
import { ILookupKeyFallbackService } from '@plblum/jivs-engine/build/Interfaces/LookupKeyFallbackService';
import { IErrorMessagesService } from '@plblum/jivs-engine/build/Interfaces/ErrorMessagesService';
import { DataTypeCheckExtensionService } from '@plblum/jivs-engine/build/Services/DataTypeCheckExtensionService';
import { ValidatorConfigMergeService, ValueHostConfigMergeService } from '@plblum/jivs-engine/build/Services/ConfigMergeService';
import { ConsoleLoggingService } from '@plblum/jivs-engine/build/Services/ConsoleLoggingService';
import { DataTypeComparerService } from '@plblum/jivs-engine/build/Services/DataTypeComparerService';
import { DataTypeConverterService } from '@plblum/jivs-engine/build/Services/DataTypeConverterService';
import { DataTypeFormatterService } from '@plblum/jivs-engine/build/Services/DataTypeFormatterService';
import { DataTypeIdentifierService } from '@plblum/jivs-engine/build/Services/DataTypeIdentifierService';
import { DataTypeParserService } from '@plblum/jivs-engine/build/Services/DataTypeParserService';
import { IJivsServices, JivsEnvironment } from '@plblum/jivs-engine/build/Interfaces/JivsServices';
import { JivsServices } from '@plblum/jivs-engine/build/Services/JivsServices';
import { LookupKeyFallbackService } from '@plblum/jivs-engine/build/Services/LookupKeyFallbackService';
import { ServerToClientTokenResolverService } from '@plblum/jivs-engine/build/Services/ServerToClientTokenResolverService';
import { HtmlEncodedTokenResolverResolver } from '@plblum/jivs-engine/build/Services/HtmlEncodedTokenResolverResolver';
import { ErrorMessagesService } from '@plblum/jivs-engine/build/Services/ErrorMessagesService';
import { registerStandardValueHostGenerators, ValueHostFactory } from '@plblum/jivs-engine/build/ValueHosts/ValueHostFactory';

// If you need to omit the jivs-builder module later, comment out these next two lines.
import { BuildersFactoryInstaller } from '@plblum/jivs-builder/build/Services/BuildersFactoryInstaller';
new BuildersFactoryInstaller();  // install the buildersFactory service property on JivsServices
//

/**
 * Creates and configures the JivsServices object for your app.
 * JivsServices provides services and factories for dependency injection throughout the application.
 * It is intended to let you customize most of the features within your Jivs instance.
 * 
 * ## Services that you often have to setup
 * - `CultureService` - Identifies the ISO language-region names that your app supports.
 * - `ErrorMessagesService` - Supports localized strings for error messages, labels, and more. 
 * - `LoggingService` - Provides logging.
 * - `LookupKeyFallbackService` - When you create a new Lookup Key, update this to give it a fallback Lookup Key 
 *      that will deliver existing parsers and formatters to your Lookup Key. See [LookupKeyFallbackService](LookupKeyFallbackService.md).
 * - `ValueAdapterService` - Supports `ModelReader`, `DictionaryReader`, `FormReader`, and `ModelWriter` to adapt the value 
 *      between the external system and the ValueHost.
 * - `DataTypeCheckExtensionService`: Register your own Lookup Keys to have auto generated Data Type Check Validators.

 * ## Factories where its common to register objects
 * - `ConditionFactory` - Register your own `Condition` classes.
 * - `DataTypeParserService`: Register your own `DataTypeParsers`.
 * - `DataTypeFormatterService`: Register your own `DataTypeFormatters`.
 * - `DataTypeConverterService` - Register your own `DataTypeConverters`.
 * 
 * ## Less commonly modified factories
 * - `DataTypeIdentifierService`: Register your own DataTypeIdentifiers.
 * - `DataTypeComparerService`: Register your own DataTypeComparers.
 * 
 * When you write unit tests, you will use this too, but only if testing runtime app code.
 * If you are writing new classes for Jivs, like a parser or condition, consider
 * calling createJivsServicesForTesting() found in the Support/createJivsServicesForTesting.ts file.
 * It gives you a light starting place with options to bring in the services and factories you need for testing.
 * 
 * @param usage Sets up for the type of usage. 
 * 'client' is used by any UI oriented code. 
 * 'server' is intended for business logic layer itself.
 * When 'all', it is not usage specific.
 * @param defaultCultureId - The default CultureId (like 'en' and 'en-US') which is used for localization.
 * Override it on each ValueHostsManager with builder.behaviors.activeCultureId
 * or ValueHostsManager.behaviors.activeCultureId.
 * @returns 
 */
export function createJivsServices(defaultCultureId: string,
    environment: JivsEnvironment = JivsEnvironment.DOM): IJivsServices
{
    let services = new JivsServices(defaultCultureId);
    services.settings.environment = environment;

    // --- LoggingService -----------------------------------    
    // If you want both the ConsoleLoggingService and another, create the other
    // and pass it as the second parameter of ConsoleLoggingService.
    services.loggingService = new ConsoleLoggingService(LoggingLevel.Error);
    
    // --- CultureServices ----------------------------
    registerCultures(services.cultureService);    // define cultures that you support and their fallbacks

    // --- ErrorMessagesService
    services.errorMessagesService = createErrorMessagesService();
    
    // --- ConditionFactory ---------------------------
    services.conditionFactory = createConditionFactory();

    // --- DataTypeParserService -------------------------------------
    // Plenty to configure here. See function below.
    let dtps = new DataTypeParserService();
    services.dataTypeParserService = dtps;
    registerDataTypeParsers(dtps);
    
    // --- DataTypeFormatterService -------------------------------------
    // Plenty to configure here. See function below.
    let dtfs = new DataTypeFormatterService();
    services.dataTypeFormatterService = dtfs;
    registerDataTypeFormatters(dtfs);

    // --- DataTypeConverterService -------------------------------------
    // Plenty to configure here. See function below.
    let dtcs = new DataTypeConverterService();
    services.dataTypeConverterService = dtcs;
    registerDataTypeConverters(dtcs);
    
    // --- DataTypeComparerService -------------------------------------
    // Plenty to configure here. See function below.
    let dtcmps = new DataTypeComparerService();
    services.dataTypeComparerService = dtcmps;
    registerDataTypeComparers(dtcmps);    

    // --- DataTypeCheckExtensionService -------------------------------------
    // Plenty to configure here. See function below.
    let dtcg = new DataTypeCheckExtensionService();
    services.dataTypeCheckExtensionService = dtcg;
    registerDataTypeCheckExtensions(dtcg);

    // --- DataTypeIdentifierService -------------------------------------
    // Plenty to configure here. See function below.
    let dtis = new DataTypeIdentifierService();
    services.dataTypeIdentifierService = dtis;
    registerDataTypeIdentifiers(dtis);


    // --- TokenResolverService -------------------------
    // There are 3 possible implementations of TokenResolverService:
    // 1. ServerToClientTokenResolverService - when running on the server that
    //    passes its data up to the client. Leaves tokens intact for client-side resolution.
    // 2. HtmlEncodedTokenResolverResolver - when running in an HTML environment 
    //    to prevent XSS attacks. Encodes tokens as HTML entities.
    // 3. TokenResolverService - For server or non-HTML environments
    //    where you want tokens to be resolved.
    services.tokenResolverService = environment === JivsEnvironment.Server
        ? new ServerToClientTokenResolverService() // Server sending issues to client verbatim
        : new HtmlEncodedTokenResolverResolver(); // html encoded token resolution

    // --- ConfigMergeServices for ValueHostConfig and ValidatorConfig -------
    createConfigMergeServices(services);

    // --- LookupKeyFallbackService -------------------------
    // Modify this only when you introduce new lookup keys for data types
    // whose underlying data type is the same as an already known lookup key.
    services.lookupKeyFallbackService = createLookupKeyFallbackService();


    // --- ValueHostFactory ---------------------------
    let vhf = new ValueHostFactory();
    registerStandardValueHostGenerators(vhf);
    services.valueHostFactory = vhf;

    // --- BuildersFactory -------------------------------------------
/*  // Adding custom conditions to ValidatorBuilder and ConditionBuilder
    let bf = vs.buildersFactory;
    bf.setValidatorBuilderCreator((parentConfig: FieldValueHostConfig) => {
        return new YourValidatorBuilder(vs, parentConfig);
    });
    bf.setConditionBuilderCreator((parentBuilder: IBuilderConfigHost<object>, completed?: CompleteConfigBuilderHandler<any>) => {
        return new YourConditionBuilder(parentBuilder, completed);
    });
*/

    return services;



    /**
     * Cultures that you want to localize. 
     * -> Create an array of CultureIdWithFallback objects in registerCultures()
     */
    //CAPTURE:localization
    function registerCultures(cs: ICultureService): void
    {
        // DEMO: Expo registers text cultures that keep their US region, with explicit fallbacks.
        let cultures: Array<CultureIdWithFallback> = [
            { cultureId: 'en', fallbackCultureId: null },
            { cultureId: 'en-US', fallbackCultureId: 'en' },
            { cultureId: 'fr', fallbackCultureId: 'en' },
            { cultureId: 'fr-US', fallbackCultureId: 'fr' },
            { cultureId: 'es', fallbackCultureId: 'en' },
            { cultureId: 'es-US', fallbackCultureId: 'es' }
        ];
        cultures.forEach((culture) => cs.register(culture));
    }
    //ENDCAPTURE

    function createErrorMessagesService(): IErrorMessagesService
    {
        let service = new ErrorMessagesService();
        service.lazyLoad = (tls) =>
        {

            // Validator error messages can use these instead of having to be setup on individual ValidatorConfigs.
            // So long as you don't supply a value to the ValidatorConfig.errorMessage property, it will
            // create a lookup key using this pattern, and see if the ErrorMessagesService has a value for it.
            // EM-ErrorCode-DataTypeLookupKey - using LookupKeyFallbackService to find a match, so LookupKey.Currency will fallback to LookupKey.Number if needed.
            // and a fallback:
            // EM-ErrorCode
            // Similar for summaryMessage, only with SEM- prefix:
            // SEM-ErrorCode-DataTypeLookupKey - using LookupKeyFallbackService to find a match, so LookupKey.Currency will fallback to LookupKey.Number if needed.
            // SEM-ErrorCode
            // The term "ErrorCode" is usually the ConditionType on the Condition, but can be overridden 
            // on ValidatorConfig.errorCode. 
            // 
            // This becomes important for auto-generating the "Data type check" validators, a step that the UI developer
            // would normally have to inject into the list of validators from business logic.
            // Guidance: Remember that error messages need to be easily understood and help the user fix the input.
            // 
            //!!!ALERT: This is a partial list of ConditionTypes and possible DataTypeLookupKeys
            //CAPTURE:form-elements-messages
            service.registerErrorMessage(ConditionType.RequireText, null, {
                '*': 'Requires a value.',
                'fr-US': 'Une valeur est requise.',
                'es-US': 'Se requiere un valor.'
            });
            service.registerSummaryMessage(ConditionType.RequireText, null, {
                '*': '{Label} requires a value.',
                'fr-US': 'Valeur requise pour {Label}.',
                'es-US': 'Se requiere un valor para {Label}.'
            });
            //ENDCAPTURE

            // For all DataTypes that didn't match to those with a specified lookup key
            service.registerErrorMessage(ConditionType.DataTypeCheck, null, {
                '*': 'Invalid value. Expects {DataType}.',   // this is a fallback for when all datatypelookup keys have failed. Its very unhelpful for dates and other culture specific strong patterns. That's why we need data type specific versions.
                'fr-US': 'Valeur invalide. Valeur attendue : {DataType}.',
                'es-US': 'Valor no válido. Se esperaba {DataType}.'
            });
            service.registerSummaryMessage(ConditionType.DataTypeCheck, null, {
                '*': '{Label} has an invalid value. Expects {DataType}.',
                'fr-US': '{Label} contient une valeur invalide. Valeur attendue : {DataType}.',
                'es-US': '{Label} tiene un valor no válido. Se esperaba {DataType}.'
            });

            // LookupKey.Number and all unspecified that fall back using LookupKeyFallbackService (Currency, Percentage, etc)
            service.registerErrorMessage(ConditionType.DataTypeCheck, LookupKey.Number, {
                '*': 'Invalid value. Enter a number.',
                'fr-US': 'Valeur invalide. Saisissez un nombre.',
                'es-US': 'Valor no válido. Ingrese un número.'
            });
            service.registerSummaryMessage(ConditionType.DataTypeCheck, LookupKey.Number, {
                '*': '{Label} has an invalid value. Enter a number.',
                'fr-US': '{Label} contient une valeur invalide. Saisissez un nombre.',
                'es-US': '{Label} tiene un valor no válido. Ingrese un número.'
            });

            // LookupKey.Integer and all unspecified that fall back using LookupKeyFallbackService (PositiveInt, etc)
            service.registerErrorMessage(ConditionType.DataTypeCheck, LookupKey.Integer, {
                '*': 'Invalid value. Enter an integer.',
                'fr-US': 'Valeur invalide. Saisissez un nombre entier.',
                'es-US': 'Valor no válido. Ingrese un número entero.'
            });
            service.registerSummaryMessage(ConditionType.DataTypeCheck, LookupKey.Integer, {
                '*': '{Label} has an invalid value. Enter an integer.',
                'fr-US': '{Label} contient une valeur invalide. Saisissez un nombre entier.',
                'es-US': '{Label} tiene un valor no válido. Ingrese un número entero.'
            });

            // LookupKey.Date and all unspecified that fall back using LookupKeyFallbackService (ShortDate, etc)
            service.registerErrorMessage(ConditionType.DataTypeCheck, LookupKey.Date, {
                '*': 'Invalid value. Enter a date.',
                'en-US': 'Invalid value. Enter a date in this format: MM/DD/YYYY',
                'en-GB': 'Invalid value. Enter a date in this format: DD/MM/YYYY',
                'fr-US': 'Valeur invalide. Saisissez une date.',
                'es-US': 'Valor no válido. Ingrese una fecha.'
            });
            service.registerSummaryMessage(ConditionType.DataTypeCheck, LookupKey.Date, {
                '*': '{Label} has an invalid value. Enter a date.',
                'en-US': '{Label} has an invalid value. Enter a date in this format: MM/DD/YYYY',
                'en-GB': '{Label} has an invalid value. Enter a date in this format: DD/MM/YYYY',
                'fr-US': '{Label} contient une valeur invalide. Saisissez une date.',
                'es-US': '{Label} tiene un valor no válido. Ingrese una fecha.'
            });
            service.registerErrorMessage(ConditionType.DataTypeCheck, LookupKey.AbbrevDate, {
                '*': 'Invalid value. Enter a date.',
                'en-US': 'Invalid value. Enter a date in this format: Month DD, YYYY where month names are 3 letters',
                'en-GB': 'Invalid value. Enter a date in this format: DD Month YYYY where month names are 3 letters'
            });
            service.registerSummaryMessage(ConditionType.DataTypeCheck, LookupKey.AbbrevDate, {
                '*': '{Label} has an invalid value. Enter a date.',
                'en-US': '{Label} has an invalid value. Enter a date in this format: Month DD, YYYY where month names are 3 letters',
                'en-GB': '{Label} has an invalid value. Enter a date in this format: DD Month YYYY where month names are 3 letters'
            });

            // --- for Parser error messages, like "Invalid value. Enter a number."
            // Parser errors are actually validation errors. So they use the same error message registration mechanism as other validation errors.
            // When FieldValueHosts.validate notices that a parser has registered an error with the injectedErrors feature
            // built into setValue/setTextValue, it will use the errorCode and ValueHost.dataType to find a localized error message.

            // For all DataTypes that didn't match to those with a specified lookup key
            service.registerErrorMessage(DataTypeParserBase.ParserErrorCode, null, {
                '*': 'Invalid value. Expects {DataType}',
                'fr-US': 'Valeur invalide. Valeur attendue : {DataType}.',
                'es-US': 'Valor no válido. Se esperaba {DataType}.'
            });
            service.registerSummaryMessage(DataTypeParserBase.ParserErrorCode, null, {
                '*': '{Label} has an invalid value.  Expects {DataType}',
                'fr-US': '{Label} contient une valeur invalide. Valeur attendue : {DataType}.',
                'es-US': '{Label} tiene un valor no válido. Se esperaba {DataType}.'
            });
            // LookupKey.Date and all unspecified that fall back using LookupKeyFallbackService (ShortDate, etc)
            service.registerErrorMessage(DataTypeParserBase.ParserErrorCode, LookupKey.Date, {
                '*': 'Invalid value. Enter a date.',
                'fr-US': 'Valeur invalide. Saisissez une date.',
                'es-US': 'Valor no válido. Ingrese una fecha.'
            });
            service.registerSummaryMessage(DataTypeParserBase.ParserErrorCode, LookupKey.Date, {
                '*': '{Label} has an invalid value. Enter a date.',
                'fr-US': '{Label} contient une valeur invalide. Saisissez une date.',
                'es-US': '{Label} tiene un valor no válido. Ingrese una fecha.'
            });
            // LookupKey.Number and all unspecified that fall back using LookupKeyFallbackService (Currency, Percentage, etc)
            service.registerErrorMessage(DataTypeParserBase.ParserErrorCode, LookupKey.Number, {
                '*': 'Invalid value. Enter a number.',
                'fr-US': 'Valeur invalide. Saisissez un nombre.',
                'es-US': 'Valor no válido. Ingrese un número.'
            });
            service.registerSummaryMessage(DataTypeParserBase.ParserErrorCode, LookupKey.Number, {
                '*': '{Label} has an invalid value. Enter a number.',
                'fr-US': '{Label} contient une valeur invalide. Saisissez un nombre.',
                'es-US': '{Label} tiene un valor no válido. Ingrese un número.'
            });
            // it looked like a date, but not a real date
            service.registerErrorMessage(DatePatternParserBase.invalidDateErrorCode, LookupKey.Date, {
                '*': 'Invalid date.',
                'fr-US': 'Date invalide.',
                'es-US': 'Fecha no válida.'
            });
            service.registerSummaryMessage(DatePatternParserBase.invalidDateErrorCode, LookupKey.Date, {
                '*': '{Label} has an invalid date.',
                'fr-US': '{Label} contient une date invalide.',
                'es-US': '{Label} tiene una fecha no válida.'
            });

            // --- for the {DataType} token in error messages
            // Currently formatted so it works in "Enter {DataType}", by including a leading word, like "a date", "an integer", etc.
            service.registerDataTypeLabel(LookupKey.String, {
                '*': 'text',
                'en': 'text',
                'fr-US': 'du texte',
                'es': 'un texto'
            });
            service.registerDataTypeLabel(LookupKey.Date, {
                '*': 'a date',
                'en': 'a date',
                'fr-US': 'une date',
                'es': 'una fecha'
            });
            service.registerDataTypeLabel(LookupKey.DateTime, {
                '*': 'a date and time',
                'en': 'a date and time',
                'fr-US': 'une date et une heure',
                'es': 'una fecha y una hora'
            });
            service.registerDataTypeLabel(LookupKey.Number, {
                '*': 'a number',
                'en': 'a number',
                'fr-US': 'un nombre',
                'es': 'un número'
            });
            service.registerDataTypeLabel(LookupKey.Integer, {
                '*': 'an integer number',
                'en': 'an integer number',
                'fr-US': 'un nombre entier',
                'es': 'un número entero'
            });
            service.registerDataTypeLabel(LookupKey.Boolean, {
                '*': 'a boolean value',
                'en': 'a yes-or-no value',
                'es': 'un valor booleano'
            });

            // the following is specific to ErrorMessagesService class
            // and simply an example of working with it.
            // Feel free to replace this code in supporting your own
            // IErrorMessagesService implementation.
            // Here we provide localized text for "true", "false", "yes", and "no",
            // all used by the BooleanFormatter.
            service.register('TRUE', {
                '*': 'true',
                'en': 'true',
                'es': 'verdadero'
            });
            service.register('FALSE', {
                '*': 'false',
                'en': 'false',
                'es': 'falso'
            });
            service.register('YES', {
                '*': 'yes',
                'en': 'yes',
                'es': 'sí'
            });
            service.register('NO', {
                '*': 'no',
                'en': 'no',
                'es': 'no'
            });
            // when using the token {Value} and it has no associated value, this message will be used.
            service.register('NoValueForToken', {
                '*': '[NO VALUE]',
                'en': '[NO VALUE]',
                'es': '[SIN VALOR]'
            });

        };

        return service;

    }

    function createConditionFactory(): ConditionFactory
    {
        let cf = new ConditionFactory();
        registerConditions(cf);
        return cf;
    }
    function registerConditions(cf: ConditionFactory): void
    {
        // Register the desired conditions, including adding your own
        cf.register<DataTypeCheckConditionConfig>(
            ConditionType.DataTypeCheck, (config) => new DataTypeCheckCondition(config));
        cf.register<RequireTextConditionConfig>(
            ConditionType.RequireText, (config) => new RequireTextCondition(config));
        cf.register<RegExpConditionConfig>(
            ConditionType.RegExp, (config) => new RegExpCondition(config));
        cf.register<RangeConditionConfig>(
            ConditionType.Range, (config) => new RangeCondition(config));
        cf.register<WhenConditionConfig>(
            ConditionType.When, (config) => new WhenCondition(config));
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

        // Lazy load anything that is infrequently used.
        // Feel free to move conditions into and out of this as needed.
        cf.lazyLoad = (factory) =>
        {

            cf.register<NotConditionConfig>
                (ConditionType.Not, (config) => new NotCondition(config));

            cf.register<CountMatchesConditionConfig>
                (ConditionType.CountMatches, (config) => new CountMatchesCondition(config));
            cf.register<NotNullConditionConfig>(
                ConditionType.NotNull, (config) => new NotNullCondition(config));
            // aliases for users who don't deal well with boolean logic can relate
            cf.register<AllMatchConditionConfig>
                (ConditionType.All, (config) => new AllMatchCondition(config));
            cf.register<AnyMatchConditionConfig>
                (ConditionType.Any, (config) => new AnyMatchCondition(config));

            cf.register<PositiveConditionConfig>
                (ConditionType.Positive, (config) => new PositiveCondition(config));
            cf.register<IntegerConditionConfig>
                (ConditionType.Integer, (config) => new IntegerCondition(config));
            cf.register<MaxDecimalsConditionConfig>
                (ConditionType.MaxDecimals, (config) => new MaxDecimalsCondition(config));


        };
    }


    /**
     *  Give native types their Lookup Keys. 
     *  -> Use classes that implement IDataTypeIdentifier in register()
     * 
     * See see \examples\ComparingCustomDataTypeAsNumber and ComparingCustomDataTypeAsDate examples of custom DataTypeIdentifiers
     * @param dtis 
     */
    function registerDataTypeIdentifiers(dtis: DataTypeIdentifierService): void
    {
        /* These are pre-installed into DataTypeIdentifierService as they are core functionality
        dtis.register(new NumberDataTypeIdentifier());
        dtis.register(new StringDataTypeIdentifier());
        dtis.register(new BooleanDataTypeIdentifier());
        dtis.register(new DateDataTypeIdentifier());
        */
        // See see \examples\ComparingCustomDataTypeAsNumber and ComparingCustomDataTypeAsDate examples of custom DataTypeIdentifiers    
        // this supports lazyload if you want it

        dtis.lazyLoad = (service) =>
        {
            // by this point, the pre-installed core DataTypeIdentifiers have already been registered
            // these 3 must be registered after DateDataTypeIdentifier to ensure correct identification of date and time values
            dtis.register(new DateTimeDataTypeIdentifier());
            dtis.register(new TimeOfDayDataTypeIdentifier());
            dtis.register(new LocalDateDataTypeIdentifier());
        }
    }

    /**
     * Give data types their formatters for the tokens you use within error messages,
     * like: "The value {Value} is above {Maximum}".
     * These are localized, and should support the cultures you identified earlier.
     *   -> Use classes that implement IDataTypeFormatter in register()
     * @param dtfs 
     */
    function registerDataTypeFormatters(dtfs: DataTypeFormatterService): void
    {
        // NOTE: Lazy loads here, but its optional, and you can register some before attaching the callback
        // for cases that you know will be needed early on.
        dtfs.lazyLoad = (service) =>
        {
            // Register DataTypeFormatters the app will use, including adding your own

            // Most of these can be modified through their constructor.
            // - Those that use the Intl library for localization let you pass options
            //   supported by Intl.NumberFormat or Intl.DateFormat.
            // - The Boolean and YesNo let you supply a list of cultures and their
            //   language specific values for "TrueLabel" and "FalseLabel"
            dtfs.register(new StringFormatter());
            dtfs.register(new NumberFormatter());     // options?: Intl.NumberFormatOptions
            dtfs.register(new IntegerFormatter());    // options?: Intl.NumberFormatOptions
            dtfs.register(new DateFormatter());       // options?: Intl.DateTimeFormatOptions

            // less used - consider commenting out until you know they are needed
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
        };
    }

    /**
     * Give data types ways to convert their values.
     * Usually these convert their values to a number, string, or Date object.
     * Conditions compare two values automatically when they are number, string, or Date object.
     *    -> Use classes that implement IDataTypeConverter in register()
     * see \examples\ folder for numerous examples of custom DataTypeConverters.
     * @param dtcs 
     */
    function registerDataTypeConverters(dtcs: DataTypeConverterService): void
    {
        // NOTE: Lazy loads here, but its optional, and you can register some before attaching the callback
        // for cases that you know will be needed early on.
        dtcs.lazyLoad = (service) =>
        {
            // Register DataTypeConverters the app will use, including adding your own.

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
        };
    }

    /**
     * Give your custom objects the ability to compare to each other.
     * Jivs already handles numbers and strings with its defaultComparer().
     * 
     * This is a special case where using an IDataTypeConverter isn't enough.
     * We've provided a comparer for Booleans, because we wanted them to have
     * comparison results of Equal or NotEqual (instead of default Equal, Lessthan, GreaterThan)
     * -> Use classes that implement IDataTypeComparer in register()
     * @param dtcs 
     */
    function registerDataTypeComparers(dtcs: DataTypeComparerService): void
    {
        /* These are pre-installed into DataTypeIdentifierService as they are core functionality
            dtcs.register(new BooleanDataTypeComparer());
        */
        // this supports the lazyLoad model:
        /*
        dtcs.lazyLoad = (service)=>{
        // dtcs.register()
        }
        */
    }
    /**
     * Give data types their parsers, for use with FieldValueHosts.
     * This is useful both in the browser and service side.
     * Browser: an input's onchanged event.
     * Server: a form's inputs are posted back as strings.
     * 
     * When you call FieldValueHost.setTextValue("value"), it uses a parser to
     * convert the string into the native value, available from valueHost.getValue().
     * If parsing fails, it records an InjectedError with the ValueHost, resulting in validation to report that error.
     * 
     * Parsers are localized, and should support the cultures you identified earlier.
     * 
     *   -> Use classes that implement IDataTypeParser in register()
     * @param dtps 
     */
    function registerDataTypeParsers(dtps: DataTypeParserService): void
    {
        dtps.enabled = true;
        // NOTE: Lazy loads here, but its optional, and you can register some before attaching the callback
        // for cases that you know will be needed early on.
        dtps.lazyLoad = (service) =>
        {

            // Register DataTypeParsers the app will use, including adding your own
            // The order registered is the order used for matching lookup keys.


            // This registratation ensures that every string trims lead and trailing spaces...
            dtps.register(new CleanUpStringParser(LookupKey.String, { trim: true }));

            // CleanUpStringParser has many useful options to cleanup strings.
            // You might have specialized lookup keys for strong patterned strings,
            // like a phone number or postal code that need strings cleaned up from
            // within the user's formatted entry, such as converting "(203) 300-4000"
            // into the pattern [3 digit]-[3 digit]-[4 digit] pattern ("203-300-4000") 
            // expected when you store it.
            // You will still need validators to reject the final text when it is not the expected pattern.
            /*
            dtps.register(new CleanUpStringParser('USPhoneNumber', {
                trim: true,
                compressWhitespace: true,
                replaceWhitespace: '-',
                stripTheseCharacters: '().'
            }));
            */

            // --- The following sections are culture sensitive.
            // Example data is provided for:
            // 'en-US', 'en-CA', 'en-GB', 'en-MX', 'en'
            // 'es-ES', 'es-MX', 'es'
            // 'fr-FR', 'fr-CA', 'fr'
            // 'de-DE', 'de'
            // Rework each section to accomodate the cultures your app uses.


            // --- Numbers -------------------

            // culture specific number rules
            // 'US', 'GB, 'CA', 'MX'
            let enUSNumbers: NumberCultureInfo = {
                decimalSeparator: '.',
                negativeSymbol: '-',
                thousandsSeparator: ',',
                currencySymbol: '$',
                percentSymbol: '%'
            };
            let enGBNumbers: NumberCultureInfo = { ...enUSNumbers, currencySymbol: '£' };
            let enCANumbers: NumberCultureInfo = { ...enUSNumbers, currencySymbol: '$' };

            // 'FR', 'CA'
            let frFRNumbers: NumberCultureInfo = {
                decimalSeparator: ',',
                negativeSymbol: '-',
                thousandsSeparator: ' ',
                currencySymbol: '€',
                percentSymbol: '%'
            };
            let frCANumbers: NumberCultureInfo = { ...frFRNumbers, currencySymbol: '$' };

            // Spanish and German: 'ES', 'DE'
            let esESNumbers: NumberCultureInfo = {
                decimalSeparator: ',',
                negativeSymbol: '-',
                thousandsSeparator: '.',
                currencySymbol: '€',
                percentSymbol: '%'
            };

            function registerNumbersFor(cultureIDs: Array<string>, cultureInfo: NumberCultureInfo): void
            {
                // for LookupKey.Number
                dtps.register(new NumberParser(cultureIDs, cultureInfo));
                // for LookupKey.Currency
                dtps.register(new CurrencyParser(cultureIDs, cultureInfo));
                // for LookupKey.Percentage
                dtps.register(new PercentageParser(cultureIDs, cultureInfo));
                // for LookupKey.Percentage100
                dtps.register(new Percentage100Parser(cultureIDs, cultureInfo));
            }

            registerNumbersFor(['en-US', 'en-MX', 'es-MX', 'en'], enUSNumbers);
            registerNumbersFor(['en-CA'], enCANumbers);
            registerNumbersFor(['en-GB'], enGBNumbers);
            registerNumbersFor(['fr-FR', 'fr'], frFRNumbers);
            registerNumbersFor(['fr-CA'], frCANumbers);
            registerNumbersFor(['es-ES', 'de-DE', 'es', 'de'], esESNumbers);

            // --- DateTimes ------
            // 'US'
            let enUSDateTimes: DateTimeCultureInfo = {
                order: 'mdy',
                shortDateSeparator: '/',
                twoDigitYearBreak: 29
            };

            // 'CA'
            let enCADateTimes: DateTimeCultureInfo =
            {
                order: 'ymd',
                shortDateSeparator: '/',
                twoDigitYearBreak: 29
            };
            // most others
            let enGBDateTimes: DateTimeCultureInfo =
            {
                order: 'dmy',
                shortDateSeparator: '/',
                twoDigitYearBreak: 29
            };

            let usingUTCForDates = true;    // set to false if using local time for dates
            function registerDateTimesFor(cultureIDs: Array<string>, cultureInfo: DateTimeCultureInfo): void
            {
                dtps.register(new ShortDatePatternParser(LookupKey.Date, cultureIDs, cultureInfo, usingUTCForDates));
                dtps.register(new ShortDatePatternParser(LookupKey.ShortDate, cultureIDs, cultureInfo, usingUTCForDates));
            }

            registerDateTimesFor(['en-US', 'es-US'], enUSDateTimes);
            registerDateTimesFor(['en-CA'], enCADateTimes);
            registerDateTimesFor(['en-GB', 'fr-FR', 'fr-CA', 'es-MX', 'es-ES', 'de-DE'], enGBDateTimes);

            // --- booleans -----------
            // If you post back form input of type='checkbox', it needs the boolean parser.
            // The value varies, but is always a non-empty string.
            // EmptyStringIsFalseParser handles that special case, but you must supply a lookup key.
            dtps.register(new EmptyStringIsFalseParser('NEEDS A LOOKUP KEY'));

            // There is a BooleanParser that can handle a list of strings for both true and false.
            // This is a sample configuration.

            // all text is case insensitive matching
            let coreTrueValues = ['1', 'true', 't'];
            let coreFalseValues = ['0', 'false', 'f', ''];
            let enExtraTrueValues = ['yes'];
            let enExtraFalseValues = ['no'];
            let esExtraTrueValues = ['sí', 'verdadero'];
            let esExtraFalseValues = ['no', 'falso'];
            let frExtraTrueValues = ['oui', 'vrai'];
            let frExtraFalseValues = ['non', 'faux'];
            let deExtraTrueValues = ['ja', 'wahr'];
            let deExtraFalseValues = ['nein', 'falsch'];
            dtps.register(new BooleanParser(['en', 'en-US', 'en-CA', 'en-GB'],
                {
                    trueValues: coreTrueValues.concat(enExtraTrueValues),
                    falseValues: coreFalseValues.concat(enExtraFalseValues)
                }));
            dtps.register(new BooleanParser(['es', 'es-US', 'es-ES', 'es-MX'],
                {
                    trueValues: coreTrueValues.concat(esExtraTrueValues),
                    falseValues: coreFalseValues.concat(esExtraFalseValues)
                }));
            dtps.register(new BooleanParser(['fr', 'fr-FR', 'fr-CA'],
                {
                    trueValues: coreTrueValues.concat(frExtraTrueValues),
                    falseValues: coreFalseValues.concat(frExtraFalseValues)
                }));
            dtps.register(new BooleanParser(['de', 'de-DE'],
                {
                    trueValues: coreTrueValues.concat(deExtraTrueValues),
                    falseValues: coreFalseValues.concat(deExtraFalseValues)
                }));
        };
    }

    /**
     * Automatically generate the conditions for Data Type Check Validators.
     * 
     * By default, all data types will create a validator using the DataTypeCheckCondition, which simply
     * reports an error when the native value is undefined.
     * 
     * As you create Lookup Keys, consider registering them with the 
     * DataTypeCheckExtensionService when the DataTypeCheckCondition 
     * alone will not cover your requirements.
     * 
     * Typical use cases:
     * - The native value is a string with a strong pattern. 
     * - The native value is a string that has a fixed list of possible values, such as an Enumerated Type. 
     * - Need additional conditions to provide additional limits on the native value,
     *   such as a string length limit.
     * @param ag 
     */
    function registerDataTypeCheckExtensions(ag: DataTypeCheckExtensionService): void
    {
        ag.lazyLoad = (service) =>
        {

            ag.register(new IntegerDataTypeCheckExtension());
/* Example: Email using a regular expression
            ag.registerDataType('Email', 
                /^([\w\.!#\$%\-+.'_]+@[A-Za-z0-9\-]+(\.[A-Za-z0-9\-]{2,})+)/i);
*/
/* Example: Enumerated Type with string values
            ag.registerDataType('PhoneType', 
                ['Landline', 'Mobile', 'Satellite']);
*/
/* Example: Positive Number:
            ag.registerDataType('PosNum', 
                <PositiveConditionConfig>{
                    conditionType: ConditionType.Positive
                }     
            ); 
*/
/* Example: Positive Integer:
            ag.registerDataType('PosNum', 
                <IntegerConditionConfig> {
                    conditionType: ConditionType.Integer
                },
                <PositiveConditionConfig>{
                    conditionType: ConditionType.Positive
                }     
            ); 
*/            
        };
    }

    /**
     * Service for creating a relationship between a lookup key and another
     * that is the base data type it is built around.
     * For example, LookupKey.Integer uses a number as the base data type.
     * So it has a relationship with LookupKey.Number.
     * This service keeps these relationships. The DataTypeFormatterService and DataTypeParserService
     * consume this as they try to find the best fitting Formatter or Parser.
     * 
     * Suppose that your FieldValueHost has its datatype="PositiveInteger".
     * Initially DataTypeFormatterService and DataTypeParserService look for a Formatter
     * or Parser whose LookupKey is "PositiveInteger". If not found, we don't want to 
     * force the user to either create a new class or register a map with "PositiveInteger"
     * and a suitable class: NumberFormatter or NumberParser.
     * 
     * As a result, the user should register each NEW lookupkey they create if it has a
     * natural base data type.
     * 
     * Jivs will automatically register its own built-in LookupKeys (see LookupKeys.ts)
     * @returns 
     */
    function createLookupKeyFallbackService(): ILookupKeyFallbackService
    {
        let service = new LookupKeyFallbackService();
        /*
            // example. Suppose you introduced "PositiveInteger" lookup key.
            // If you don't also create a DataTypeFormatter or DataTypeParser for it,
            // this code will allow it to use the built-in ones for "Integer" lookup key.
            service.register('PositiveInteger', LookupKey.Integer);
        */
        return service;
    }

    function createConfigMergeServices(vs: JivsServices): void
    {

        // --- ValueHostConfigMergeService ----------------------
        // Customize the process that merges the ValueHostConfig created by the business logic layer
        // with the one from the UI layer. Keeps the UI from overwriting properties that the business logic layer dictates.
        vs.valueHostConfigMergeService = new ValueHostConfigMergeService();

        // Each property of a ValueHostConfig and its subclass will get replaced
        // except name, valueHostType, and validatorConfigs (the array object itself, not the objects within)
        // If you feel that business logic should retain control over a property,
        // do this:
        // vs.valueHostConfigMergeService.setPropertyConflictRule('propertyName', 'rule');

        // The rule can be one of these, or a function to let you handle it: 
        // 'nochange', 'replace', 'replaceExceptNull', 'replaceOrDelete', 'delete'.

        // That function can return one of those rule strings or an actual value.
        // Here's how we used the function to change the value of 'valueHostType' from
        // 'Property' to 'Field' in the default configuration:
        // vs.valueHostConfigMergeService.setPropertyConflictRule('valueHostType', 
        //     (source: ValueHostConfig, destination: ValueHostConfig, propertyName: string, identity: MergeIdentity) => {
        //         if (source.valueHostType === ValueHostType.Field && destination.valueHostType === ValueHostType.Property)
        //             return { useValue: ValueHostType.Field };
        //         return { useAction: 'nochange' };
        //     });


        // --- ValidatorConfigMergeService ----------------------
        // Customize the process that merges the ValidatorConfig created by the business logic layer
        // with the one from the UI layer. Keeps the UI from overwriting business logic conditions
        // and other properties that the business logic layer dictates.
        vs.validatorConfigMergeService = new ValidatorConfigMergeService();

        // The setPropertyConfigRule feature is also available here and works the same.
        // Its pre-configured to block direct easily replacing the conditionConfig property,
        // because that is considered the domain of the business logic.
        // However, it is common to want to combine the business logic condition with one for the UI.
        // Configure it with a function by calling setConditionConflictRule().

        // Here it converts NotNullCondition to RequiredTextCondition (which has built-in NotNull features),
        // Makes all RegExpConditions from the business logic become children of AllCondition,
        // together with the source Condition.
        // Leaves all of the rest unchanged.
        // vs.validatorConfigMergeService.setConditionConflictRule('conditionConfig',
        //     (source: ValidatorConfig, destination: ValidatorConfig, identity: MergeIdentity) => {
        //         // upscale NotNull to RequireText
        //         if (identity.errorCode === ConditionType.NotNull)
        //             return { useValue: { ...destination, conditionType: ConditionType.RequireText } };
        //         if (identity.errorCode === ConditionType.RegExp)
        //             return { useAction: 'all' }; // AllCondition with source and destination as children
        //         return { useAction: 'nochange' };
        // });

        // One final tool is the identifyHandler property. It runs a function that decides of the source ValidatorConfig
        // is a match to on in the destination. The default function matches the errorCode property.
        // You may have a special case and can set it up like this:
        // vs.validatorConfigMergeService.identifyHandler = (validatorSrc: ValidatorConfig,
        //     validatorsInDest: Array<ValidatorConfig>, identity: MergeIdentity) => {
        //     // take some action to match validatorSrc against the array, returning the destination ValidatorConfig
        //     // or null if not found.  
        //     // Otherwise, call our default handler:
        //     return vs.validatorConfigMergeService.identifyValidatorConflict(validatorSrc, validatorsInDest, identity);
        // };
    }    
}
