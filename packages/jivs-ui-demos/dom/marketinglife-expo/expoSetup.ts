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
import { processorDeclined, processorFailure } from './expoPaymentSubmission';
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

function registerExpoFormText(services: IJivsServices): void
{
    const text = {
        RegistrationTab: { 'en-US': 'Registration', 'fr-US': 'Inscription', 'es-US': 'Inscripción' },
        OrderTab: { 'en-US': 'Order', 'fr-US': 'Commande', 'es-US': 'Pedido' },
        Attendee: { 'en-US': 'Attendee', 'fr-US': 'Participant', 'es-US': 'Participante' },
        Company: { 'en-US': 'Company', 'fr-US': 'Entreprise', 'es-US': 'Empresa' },
        MakePayment: { 'en-US': 'Make a simulated payment', 'fr-US': 'Effectuer un paiement simulé', 'es-US': 'Realizar un pago simulado' },
        PaymentTitle: { 'en-US': 'Pay for your registration', 'fr-US': 'Payer votre inscription', 'es-US': 'Pagar su inscripción' },
        AmountDue: { 'en-US': 'Amount due:', 'fr-US': 'Montant à payer :', 'es-US': 'Importe a pagar:' },
        ExpiryFormat: { 'en-US': '(MM/YY or MM/YYYY)', 'fr-US': '(MM/AA ou MM/AAAA)', 'es-US': '(MM/AA o MM/AAAA)' },
        SubmitPayment: { 'en-US': 'Submit payment', 'fr-US': 'Soumettre le paiement', 'es-US': 'Enviar pago' },
        Cancel: { 'en-US': 'Cancel', 'fr-US': 'Annuler', 'es-US': 'Cancelar' }
    };
    for (const [name, translations] of Object.entries(text))
        services.errorMessagesService.register(`Expo.Text.${ name }`, {
            '*': translations['en-US'],
            ...translations
        });
}

function registerExpoValidationMessages(services: IJivsServices): void
{
    const messages = services.errorMessagesService;
    const dataTypeLabels = {
        [LookupKey.Currency]: { '*': 'a currency amount', 'fr-US': 'un montant', 'es-US': 'un importe' },
        [LookupKey.Boolean]: { '*': 'a boolean value', 'fr-US': 'une valeur booléenne', 'es-US': 'un valor booleano' },
        Country: { '*': 'a country', 'fr-US': 'un pays', 'es-US': 'un país' },
        USState: { '*': 'a US state', 'fr-US': 'un État américain', 'es-US': 'un estado de EE. UU.' },
        [EmailAddressLookupKey]: { '*': 'an email address', 'fr-US': 'une adresse e-mail', 'es-US': 'un correo electrónico' },
        [CreditCardLookupKey]: { '*': 'a card number', 'fr-US': 'un numéro de carte', 'es-US': 'un número de tarjeta' },
        [ExpiryLookupKey]: { '*': 'an expiry date', 'fr-US': 'une date d’expiration', 'es-US': 'una fecha de vencimiento' }
    };
    for (const [key, translations] of Object.entries(dataTypeLabels))
        messages.registerDataTypeLabel(key, translations);
    messages.register('Expo.Validation.Days', {
        '*': 'Select at least one day.',
        'fr-US': 'Sélectionnez au moins un jour.',
        'es-US': 'Seleccione al menos un día.'
    });
    messages.register('Expo.Validation.PaymentApproval', {
        '*': 'Payment approval is required.',
        'fr-US': 'Le paiement doit être approuvé.',
        'es-US': 'Se requiere la aprobación del pago.'
    });
    messages.register('Expo.Validation.TransactionId', {
        '*': 'Invalid transaction ID.',
        'fr-US': 'Numéro de transaction invalide.',
        'es-US': 'Identificador de transacción no válido.'
    });
    messages.register('Expo.Validation.DiscountCode', {
        '*': 'That is not a valid discount code.',
        'fr-US': 'Ce code de réduction est invalide.',
        'es-US': 'Ese código de descuento no es válido.'
    });
    messages.register('Expo.Validation.CardLength', {
        '*': 'Enter 12 to 19 digits.',
        'fr-US': 'Saisissez entre 12 et 19 chiffres.',
        'es-US': 'Ingrese entre 12 y 19 dígitos.'
    });
    messages.register('Expo.Validation.ExpiryRequired', {
        '*': 'Enter an expiry date.',
        'fr-US': 'Saisissez une date d’expiration.',
        'es-US': 'Ingrese una fecha de vencimiento.'
    });
    messages.register('Expo.Validation.ExpiredCard', {
        '*': 'The card has expired.',
        'fr-US': 'La carte a expiré.',
        'es-US': 'La tarjeta ha vencido.'
    });
    messages.register('Expo.Validation.SecurityCode', {
        '*': 'Enter 3 or 4 digits.',
        'fr-US': 'Saisissez 3 ou 4 chiffres.',
        'es-US': 'Ingrese 3 o 4 dígitos.'
    });
    messages.register('Expo.Validation.FixErrors', {
        '*': 'Please fix the errors',
        'fr-US': 'Veuillez corriger les erreurs',
        'es-US': 'Corrija los errores'
    });
    messages.registerErrorMessage('ExpoDiscountLookupPending', null, {
        '*': 'Wait for the discount-code lookup to finish before submitting.',
        'fr-US': 'Attendez la fin de la vérification du code de réduction avant de soumettre.',
        'es-US': 'Espere a que termine la verificación del código de descuento antes de enviar.'
    });
    messages.registerSummaryMessage('ExpoDiscountLookupPending', null, {
        '*': 'Discount-code lookup is not complete.',
        'fr-US': 'La vérification du code de réduction est en cours.',
        'es-US': 'La verificación del código de descuento no ha terminado.'
    });
    messages.registerErrorMessage('ExpoDiscountLookupRejected', null, {
        '*': 'That is not a valid discount code.',
        'fr-US': 'Ce code de réduction est invalide.',
        'es-US': 'Ese código de descuento no es válido.'
    });
    messages.registerSummaryMessage('ExpoDiscountLookupRejected', null, {
        '*': 'Discount code is unsupported.',
        'fr-US': 'Ce code de réduction n’est pas pris en charge.',
        'es-US': 'Este código de descuento no es compatible.'
    });
    messages.registerErrorMessage('ExpoTransactionNotVerified', null, {
        '*': 'The payment service could not verify the transaction ID.',
        'fr-US': 'Le service de paiement n’a pas pu vérifier le numéro de transaction.',
        'es-US': 'El servicio de pago no pudo verificar el identificador de transacción.'
    });
    messages.registerErrorMessage(processorDeclined, null, {
        '*': 'The simulated payment was declined.',
        'fr-US': 'Le paiement simulé a été refusé.',
        'es-US': 'Se rechazó el pago simulado.'
    });
    messages.registerErrorMessage(processorFailure, null, {
        '*': 'The simulated payment could not be completed. Try again.',
        'fr-US': 'Le paiement simulé n’a pas pu être effectué. Réessayez.',
        'es-US': 'No se pudo completar el pago simulado. Inténtelo de nuevo.'
    });
}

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
        mapping: countryMapping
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
        '*': 'We only support registrations from these countries: US, CA, MX, and UK.',
        'fr-US': 'Nous acceptons uniquement les inscriptions en provenance des pays suivants : US, CA, MX et UK.',
        'es-US': 'Solo aceptamos inscripciones de los siguientes países: US, CA, MX y UK.'
    };
    services.errorMessagesService.registerErrorMessage(ConditionType.RegExp, 'Country', messages);
    services.errorMessagesService.registerSummaryMessage(ConditionType.RegExp, 'Country', messages);
    services.errorMessagesService.registerErrorMessage(DataTypeParserBase.ParserErrorCode, 'Country', messages);    
    services.errorMessagesService.registerSummaryMessage(DataTypeParserBase.ParserErrorCode, 'Country', messages);
    //ENDCAPTURE
}
//ENDCAPTURE

//CAPTURE:field-home-state
function registerUSState(services: IJivsServices): void
{
    services.lookupKeyFallbackService.register('USState', LookupKey.String);
    services.dataTypeParserService.register(new StringMappingParser('USState', {
        mapping: stateCodes.map((code) => [code]),
        errorMessage: '~~Enter a valid US state code.'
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
    services.errorMessagesService.registerSummaryMessage(ConditionType.RegExp, 'USState', messages);
    services.errorMessagesService.registerErrorMessage(DataTypeParserBase.ParserErrorCode, 'USState', messages);
    services.errorMessagesService.registerSummaryMessage(DataTypeParserBase.ParserErrorCode, 'USState', messages);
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
    services.errorMessagesService.registerSummaryMessage(
        CreditCardNumberConditionType, CreditCardLookupKey, messages);
    services.errorMessagesService.registerErrorMessage(
        DataTypeParserBase.ParserErrorCode, CreditCardLookupKey, messages);
    services.errorMessagesService.registerSummaryMessage(
        DataTypeParserBase.ParserErrorCode, CreditCardLookupKey, messages);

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
    services.errorMessagesService.registerErrorMessage(DataTypeParserBase.ParserErrorCode, ExpiryLookupKey, {
        '*': 'Enter a month and year.',
        'fr-US': 'Saisissez un mois et une année.',
        'es-US': 'Ingrese un mes y un año.'
    });
    services.errorMessagesService.registerSummaryMessage(DataTypeParserBase.ParserErrorCode, ExpiryLookupKey, {
        '*': 'Enter a month and year.',
        'fr-US': 'Saisissez un mois et une année.',
        'es-US': 'Ingrese un mes y un año.'
    });
    services.errorMessagesService.registerErrorMessage(invalidMonthErrorCode, ExpiryLookupKey, {
        '*': 'Enter a valid month.',
        'fr-US': 'Saisissez un mois valide.',
        'es-US': 'Ingrese un mes válido.'
    });
    services.errorMessagesService.registerErrorMessage(invalidYearErrorCode, ExpiryLookupKey, {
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
    registerExpoFormText(services);
    registerExpoValidationMessages(services);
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
