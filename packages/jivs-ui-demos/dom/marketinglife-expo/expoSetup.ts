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
import { registerExpoFormLabels } from './ExpoFormRules';
import { configureJivsDom } from '../../src/jivs-setup/configureJivsDom';
import { createJivsServices } from './createJivsServices';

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

    public override format(value: any, dataTypeLookupKey: string, cultureId: string): DataTypeResolution<string>
    {
        return this.formatNumber(value, 'en-US', {
            style: 'currency',
            currency: 'USD',
            minimumFractionDigits: 0,
            maximumFractionDigits: 0
        });
    }
}

export const countryMapping: string[][] = [
    ['United States', 'US', 'USA', 'United States of America'],
    ['Canada', 'CA'],
    ['Mexico', 'MX'],
    ['United Kingdom', 'GB', 'UK', 'Great Britain']
];

export const stateCodes = [
    'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA',
    'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'LA', 'KY', 'MA', 'MD',
    'ME', 'MI', 'MN', 'MS', 'MO', 'MT', 'NC', 'ND', 'NE', 'NH',
    'NJ', 'NM', 'NV', 'NY', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
    'SD', 'TN', 'TX', 'UT', 'VA', 'VT', 'WA', 'WI', 'WV', 'WY'
];

function canonicalPattern(values: string[]): RegExp
{
    const escaped = values.map((value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return new RegExp(`^(?:${ escaped.join('|') })?(?![\\s\\S])`);
}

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
    services.dataTypeCheckGeneratorService.registerLookupKey('Country', [check]);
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
    services.dataTypeCheckGeneratorService.registerLookupKey('USState', [check]);
    const messages = {
        '*': 'Enter a valid US state code.',
        'fr-US': 'Saisissez un code d’état américain valide.',
        'es-US': 'Ingrese un código válido de estado de EE. UU.'
    };
    services.errorMessagesService.registerErrorMessage(ConditionType.RegExp, 'USState', messages);
    services.errorMessagesService.register(`${ DataTypeParserBase.ParserErrorCode }_USState_l10n`, messages);
}

function registerExpoEmailAddress(services: IJivsServices): void
{
    services.lookupKeyFallbackService.register(EmailAddressLookupKey, LookupKey.String);
    services.conditionFactory.register<EmailAddressConditionConfig>(
        EmailAddressConditionType,
        (config) => new EmailAddressCondition(config));
    services.dataTypeCheckGeneratorService.registerLookupKey(EmailAddressLookupKey, [
        { conditionType: EmailAddressConditionType }
    ]);
    services.errorMessagesService.registerErrorMessage(
        EmailAddressConditionType, EmailAddressLookupKey, {
            '*': 'Enter a valid email address.',
            'fr-US': 'Saisissez une adresse e-mail valide.',
            'es-US': 'Ingrese una dirección de correo electrónico válida.'
        });
}

function registerExpoCreditCardNumber(services: IJivsServices): void
{
    services.lookupKeyFallbackService.register(CreditCardNumberConditionType, LookupKey.String);
    services.conditionFactory.register<CreditCardNumberConditionConfig>(
        CreditCardNumberConditionType,
        (config) => new CreditCardNumberCondition(config));
    services.dataTypeParserService.register(new CreditCardNumberParser(CreditCardNumberConditionType));
    services.dataTypeCheckGeneratorService.registerLookupKey(CreditCardNumberConditionType, [
        { conditionType: CreditCardNumberConditionType }
    ]);
    const messages = {
        '*': 'Enter a valid card number.',
        'fr-US': 'Saisissez un numéro de carte valide.',
        'es-US': 'Ingrese un número de tarjeta válido.'
    };
    services.errorMessagesService.registerErrorMessage(
        CreditCardNumberConditionType, CreditCardNumberConditionType, messages);
    services.errorMessagesService.register(
        `${ DataTypeParserBase.ParserErrorCode }_${ CreditCardNumberConditionType }_l10n`, messages);
}

function registerExpoExpiry(services: IJivsServices): void
{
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

//CAPTURE:loading
export function registerAdditionalExpoDataTypes(services: IJivsServices): void
{
    registerCountry(services);
    registerUSState(services);
    registerExpoEmailAddress(services);
    registerExpoCreditCardNumber(services);
    registerExpoExpiry(services);
    services.dataTypeFormatterService.register(new ExpoUsdFormatter());
}

/** Application-wide Jivs services shared by every MarketingLife Expo manager. */
export let jivsServices: IJivsServices;

export function createExpoServices(): IJivsServices
{
    if (jivsServices)
        return jivsServices;

    const services = createJivsServices('en-US', JivsEnvironment.DOM);
    registerAdditionalExpoDataTypes(services);
    registerExpoFormLabels(services);
    configureJivsDom(services);
    jivsServices = services;
    return jivsServices;
}
//ENDCAPTURE
