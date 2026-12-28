/**
 * Demo end-user guidance:
 * Purpose: configures the Jivs services and custom data types used by the MarketingLife Expo demo.
 * Jivs-specific features: culture registration, lookup-key fallbacks, parsers, formatters, conditions,
 * data-type checks, converter registration, and JivsDOM presentation setup.
 * Key features: creates one application-wide services instance, canonicalizes country and state input,
 * validates email and card data, parses expiry dates, and keeps USD formatting fixed in US style.
 */
import { RegExpConditionConfig } from '@plblum/jivs-engine/build/Conditions/ConcreteConditions';
import { ConditionType } from '@plblum/jivs-engine/build/Conditions/ConditionTypes';
import { CurrencyFormatter } from '@plblum/jivs-engine/build/DataTypes/DataTypeFormatters';
import { DataTypeParserBase } from '@plblum/jivs-engine/build/DataTypes/DataTypeParserBase';
import { LookupKey } from '@plblum/jivs-engine/build/DataTypes/LookupKeys';
import { DataTypeResolution } from '@plblum/jivs-engine/build/Interfaces/DataTypes';
import { IJivsServices, JivsEnvironment } from '@plblum/jivs-engine/build/Interfaces/JivsServices';
import { DataTypeConverterService } from '@plblum/jivs-engine/build/Services/DataTypeConverterService';
import { ModelReader } from '@plblum/jivs-engine/build/ReaderWriter/Reader_classes';
import { FormInstaller } from '@plblum/jivs-dom/build/FormInstaller/FormInstaller';
import { ValidationSummaryPresentation } from '@plblum/jivs-dom/build/FormPresentations/ValidationSummaryPresentation';
import { MessageFrame } from '@plblum/jivs-dom/build/Presentations_common/MessageFrame';
import { SimpleDomElementCollector } from '@plblum/jivs-dom/build/SimpleDom/SimpleDomElementCollector';
import { ValueHostsManager } from '@plblum/jivs-engine/build/Validation/ValueHostsManager';
import {
    EmailAddressCondition,
    type EmailAddressConditionConfig,
    EmailAddressConditionType,
    EmailAddressLookupKey
} from './EmailAddressDataType';
import {
    CreditCardNumberCondition,
    type CreditCardNumberConditionConfig,
    CreditCardNumberConditionType,
    CreditCardLookupKey,
    CreditCardNumberParser
} from './CreditCardNumberDataType';
import {
    ExpiryConverter,
    ExpiryFormatter,
    ExpiryLookupKey,
    ExpiryParser,
    invalidMonthErrorCode,
    invalidYearErrorCode
} from './ExpiryDataType';
import { StringMappingParser } from './StringMappingParser';
import { ExpoFormRules, registerExpoFormLabels } from './ExpoFormRules';
import { ExpoWholeDollarFormatterKey, RegistrationData } from './RegistrationModelRules';
import { configureJivsDom } from '../../src/jivs-setup/configureJivsDom';
import { createJivsServices } from './createJivsServices';
import { registerExpoPaymentPresentations } from './expoPaymentPresentations';
import { ExpoLookupStateInstance } from './expoOrder';
import { ExpoSubmitter } from './expoSubmission';

//CAPTURE:order-currency-formatter
/**
 * Expo uses fixed US currency presentation while text can switch between US English,
 * French, and Spanish. Changing the culture must not change native numeric values
 * or the amount formatter used for USD.
 */
export class ExpoUsdFormatter extends CurrencyFormatter
{
    public constructor()
    {
        super('USD', {
            style: 'currency',
            currency: 'USD',
            minimumFractionDigits: 0,
            maximumFractionDigits: 0
        });
    }

    // A separate lookup key lets fields choose this format without replacing the default Currency formatter.
    protected override get expectedLookupKeys(): string
    {
        return ExpoWholeDollarFormatterKey;
    }

    public override format(value: any, dataTypeLookupKey: string, cultureId: string): DataTypeResolution<string>
    {
        return super.format(value, dataTypeLookupKey, 'en-US');
    }
}

// Called by registerAdditionalExpoDataTypes during application startup.
function registerExpoCurrencyFormatter(services: IJivsServices): void
{
    services.dataTypeFormatterService.register(new ExpoUsdFormatter());
}
//ENDCAPTURE

//CAPTURE:field-home-country
export const countryMapping: string[][] = [
    ['United States', 'US', 'USA', 'United States of America'],
    ['Canada', 'CA'],
    ['Mexico', 'MX'],
    ['United Kingdom', 'GB', 'UK', 'Great Britain']
];
//ENDCAPTURE

//CAPTURE:field-home-state
export const stateCodes = [
    'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA',
    'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'LA', 'KY', 'MA', 'MD',
    'ME', 'MI', 'MN', 'MS', 'MO', 'MT', 'NC', 'ND', 'NE', 'NH',
    'NJ', 'NM', 'NV', 'NY', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
    'SD', 'TN', 'TX', 'UT', 'VA', 'VT', 'WA', 'WI', 'WV', 'WY'
];
//ENDCAPTURE

//CAPTURE:field-home-country|field-home-state
function canonicalPattern(values: string[]): RegExp
{
    const escaped = values.map((value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return new RegExp(`^(?:${ escaped.join('|') })?(?![\\s\\S])`);
}
//ENDCAPTURE

//CAPTURE:field-home-country
function registerCountry(services: IJivsServices): void
{
    // MarketLife aliases are cleaned and canonicalized before business validation.
    services.lookupKeyFallbackService.register('Country', LookupKey.String);
    services.dataTypeParserService.register(new StringMappingParser('Country', {
        mapping: countryMapping,
        errorMessage: 'Enter a supported country.'
    }));
    const check: RegExpConditionConfig = {
        conditionType: ConditionType.RegExp,
        valueHostName: null,    // inherit it from the containing ValueHost
        expression: canonicalPattern(countryMapping.map((group) => group[0])),
        supportsDuringEdit: false
    };
    services.dataTypeCheckExtensionService.registerDataType('Country', [check]);
    //CAPTURE:localization
    const messages = {
        '*': 'Enter a supported country.',
        'fr-US': 'Saisissez un pays pris en charge.',
        'es-US': 'Ingrese un país admitido.'
    };
    services.errorMessagesService.registerErrorMessage(ConditionType.RegExp, 'Country', messages);
    // Parser errors use their own localization keys rather than the validator's error code.
    services.errorMessagesService.register(`${ DataTypeParserBase.ParserErrorCode }_Country_l10n`, messages);
    //ENDCAPTURE
}
//ENDCAPTURE

//CAPTURE:field-home-state
function registerUSState(services: IJivsServices): void
{
    services.lookupKeyFallbackService.register('USState', LookupKey.String);
    services.dataTypeParserService.register(new StringMappingParser('USState', {
        mapping: stateCodes.map((code) => [code]),
        errorMessage: 'Enter a valid US state code.'
    }));
    const check: RegExpConditionConfig = {
        conditionType: ConditionType.RegExp,
        valueHostName: null,    // inherit it from the containing ValueHost
        expression: canonicalPattern(stateCodes),
        supportsDuringEdit: false
    };
    services.dataTypeCheckExtensionService.registerDataType('USState', [check]);
    const messages = {
        '*': 'Enter a valid US state code.',
        'fr-US': 'Saisissez un code d’état américain valide.',
        'es-US': 'Ingrese un código válido de estado de EE. UU.'
    };
    services.errorMessagesService.registerErrorMessage(ConditionType.RegExp, 'USState', messages);
    services.errorMessagesService.register(`${ DataTypeParserBase.ParserErrorCode }_USState_l10n`, messages);
}
//ENDCAPTURE

//CAPTURE:field-company-email
function registerExpoEmailAddress(services: IJivsServices): void
{
    services.lookupKeyFallbackService.register(EmailAddressLookupKey, LookupKey.String);
    services.conditionFactory.register<EmailAddressConditionConfig>(
        EmailAddressConditionType,
        (config) => new EmailAddressCondition(config));
    services.dataTypeCheckExtensionService.registerDataType(EmailAddressLookupKey, [
        { conditionType: EmailAddressConditionType }
    ]);
    services.errorMessagesService.registerErrorMessage(
        EmailAddressConditionType, EmailAddressLookupKey, {
            '*': 'Enter a valid email address.',
            'fr-US': 'Saisissez une adresse e-mail valide.',
            'es-US': 'Ingrese una dirección de correo electrónico válida.'
        });
    services.errorMessagesService.registerSummaryMessage(
        EmailAddressConditionType, EmailAddressLookupKey, {
            '*': '{Label} must be a valid email address.',
            'fr-US': '{Label} doit être une adresse e-mail valide.',
            'es-US': '{Label} debe ser una dirección de correo electrónico válida.'
        });
}
//ENDCAPTURE

//CAPTURE:payment-services
// Add the card parser, Luhn condition, automatic data-type check, and their messages.
function registerExpoCreditCardNumber(services: IJivsServices): void
{
    services.lookupKeyFallbackService.register(CreditCardLookupKey, LookupKey.String);
    services.conditionFactory.register<CreditCardNumberConditionConfig>(
        CreditCardNumberConditionType,
        (config) => new CreditCardNumberCondition(config));
    services.dataTypeParserService.register(new CreditCardNumberParser(CreditCardLookupKey));
    services.dataTypeCheckExtensionService.registerDataType(CreditCardLookupKey, [
        { conditionType: CreditCardNumberConditionType }
    ]);
    const messages = {
        '*': 'Enter a valid card number.',
        'fr-US': 'Saisissez un numéro de carte valide.',
        'es-US': 'Ingrese un número de tarjeta válido.'
    };
    services.errorMessagesService.registerErrorMessage(
        CreditCardNumberConditionType, CreditCardLookupKey, messages);
    services.errorMessagesService.register(
        `${ DataTypeParserBase.ParserErrorCode }_${ CreditCardLookupKey }_l10n`, messages);
}

// Add the month/year converter, parser, formatter, and their messages.
function registerExpoExpiry(services: IJivsServices): void
{
    services.lookupKeyFallbackService.register(ExpiryLookupKey, LookupKey.Date);
    (services.dataTypeConverterService as DataTypeConverterService).register(new ExpiryConverter());
    services.dataTypeParserService.register(new ExpiryParser(
        ExpiryLookupKey,
        ['en-US', 'fr-US', 'es-US'],
        { order: 'my', separator: '/' }
    ));
    services.dataTypeFormatterService.register(new ExpiryFormatter());
    services.errorMessagesService.register(`${ DataTypeParserBase.ParserErrorCode }_${ ExpiryLookupKey }_l10n`, {
        '*': 'Enter a month and year.',
        'fr-US': 'Saisissez un mois et une année.',
        'es-US': 'Ingrese un mes y un año.'
    });
    services.errorMessagesService.register(`${ invalidMonthErrorCode }_${ ExpiryLookupKey }_l10n`, {
        '*': 'Enter a valid month.',
        'fr-US': 'Saisissez un mois valide.',
        'es-US': 'Ingrese un mes válido.'
    });
    services.errorMessagesService.register(`${ invalidYearErrorCode }_${ ExpiryLookupKey }_l10n`, {
        '*': 'Enter a valid year.',
        'fr-US': 'Saisissez une année valide.',
        'es-US': 'Ingrese un año válido.'
    });
    services.errorMessagesService.registerSummaryMessage(invalidMonthErrorCode, null, {
        '*': '{Label} has an invalid month.',
        'fr-US': 'Le mois de {Label} est invalide.',
        'es-US': 'El mes de {Label} no es válido.'
    });
    services.errorMessagesService.registerSummaryMessage(invalidYearErrorCode, null, {
        '*': '{Label} has an invalid year.',
        'fr-US': 'L’année de {Label} est invalide.',
        'es-US': 'El año de {Label} no es válido.'
    });
}

// Called once at startup, after the shared DOM services are configured.
export function registerExpoPaymentServices(services: IJivsServices): void
{
    registerExpoCreditCardNumber(services);
    registerExpoExpiry(services);
    registerExpoPaymentPresentations(services);
}
//ENDCAPTURE

//CAPTURE:loading
export function registerAdditionalExpoDataTypes(services: IJivsServices): void
{
    registerCountry(services);
    registerUSState(services);
    registerExpoEmailAddress(services);
    registerExpoCurrencyFormatter(services);
}

/** Application-wide Jivs services shared by every MarketingLife Expo manager. */
export let jivsServices: IJivsServices;

export function createExpoJivsServices(): IJivsServices
{
    if (jivsServices)
        return jivsServices;

    const services = createJivsServices('en-US', JivsEnvironment.DOM);
    registerAdditionalExpoDataTypes(services);
    registerExpoFormLabels(services);
    configureJivsDom(services);
    registerExpoPaymentServices(services);
    services.domServices.formPresentationFactory.register('ExpoValidationSummary', (element) =>
        new ValidationSummaryPresentation(element, new MessageFrame({ useSummaryMessages: true }), {}));
    jivsServices = services;
    return jivsServices;
}

//CAPTURE:submission-manager-factory
/**
 * Creates and initializes the main Expo registration and order manager.
 * Call createExpoJivsServices() first so rules and DOM presentations use the shared setup.
 */
export function setupValueHostsManager(model: RegistrationData): ValueHostsManager
{
    if (!jivsServices)
        throw new Error('Expo Jivs services must be created before the main manager.');
    // Configure the rules for the Expo form and use it to create the ValueHostsManager
    const config = new ExpoFormRules(jivsServices).configure();
    config.containerIdentifier = '#expo-form';
    const manager = new ValueHostsManager(config);

    // Attach the form elements to the manager using jivs-dom
    FormInstaller.install(manager, new SimpleDomElementCollector(),
        true, false, ['DiscountFromCode']); // NOTE: The array contains fields that have no editor but will be used.
    
    // Populate both the ValueHosts and editors with values from the model
    new ModelReader(manager, model).read(); // also finishes by running initial validation and executing any calculations

    // Install the Submitter
    manager.setSubmitter(new ExpoSubmitter(ExpoLookupStateInstance));    
    return manager;
}
//ENDCAPTURE
//ENDCAPTURE
