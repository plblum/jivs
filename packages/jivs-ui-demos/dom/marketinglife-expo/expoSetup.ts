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
import type { ValidationState } from '@plblum/jivs-engine/build/Interfaces/Validation';
import { DataTypeConverterService } from '@plblum/jivs-engine/build/Services/DataTypeConverterService';
import { ModelReader } from '@plblum/jivs-engine/build/ReaderWriter/Reader_classes';
import { FormInstaller } from '@plblum/jivs-dom/build/FormInstaller/FormInstaller';
import { FormPresentationBase, type FormPresentationBaseOptions } from '@plblum/jivs-dom/build/FormPresentations/FormPresentationBase';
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
import { ExpoFormRules, ExpoWholeDollarFormatterKey, registerExpoFormLabels } from './ExpoFormRules';
import { RegistrationData } from './RegistrationModelRules';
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
        Description: { 'en-US': 'A fictional tradeshow registration and order demo of Jivs features.', 'fr-US': 'Une démonstration des fonctionnalités de Jivs pour l’inscription et la commande à un salon fictif.', 'es-US': 'Una demostración de las funciones de Jivs para el registro y pedido de una feria ficticia.' },
        RegistrationTab: { 'en-US': 'Registration', 'fr-US': 'Inscription', 'es-US': 'Inscripción' },
        OrderTab: { 'en-US': 'Order', 'fr-US': 'Commande', 'es-US': 'Pedido' },
        Attendee: { 'en-US': 'Attendee', 'fr-US': 'Participant', 'es-US': 'Participante' },
        Company: { 'en-US': 'Company', 'fr-US': 'Entreprise', 'es-US': 'Empresa' },
        SelectBusinessType: { 'en-US': 'Select a business type', 'fr-US': 'Sélectionnez un type d’entreprise', 'es-US': 'Seleccione un tipo de empresa' },
        RetailSales: { 'en-US': 'Retail sales', 'fr-US': 'Vente au détail', 'es-US': 'Venta minorista' },
        Wholesaler: { 'en-US': 'Wholesaler', 'fr-US': 'Grossiste', 'es-US': 'Mayorista' },
        Distributor: { 'en-US': 'Distributor', 'fr-US': 'Distributeur', 'es-US': 'Distribuidor' },
        Producer: { 'en-US': 'Producer', 'fr-US': 'Producteur', 'es-US': 'Productor' },
        SelectRole: { 'en-US': 'Select a role', 'fr-US': 'Sélectionnez une fonction', 'es-US': 'Seleccione una función' },
        SeniorManagement: { 'en-US': 'Senior management', 'fr-US': 'Haute direction', 'es-US': 'Alta dirección' },
        Sales: { 'en-US': 'Sales / business development', 'fr-US': 'Ventes / développement commercial', 'es-US': 'Ventas / desarrollo comercial' },
        Marketing: { 'en-US': 'Marketing', 'fr-US': 'Marketing', 'es-US': 'Mercadotecnia' },
        Procurement: { 'en-US': 'Procurement / buying', 'fr-US': 'Approvisionnement / achats', 'es-US': 'Abastecimiento / compras' },
        Operations: { 'en-US': 'Operations', 'fr-US': 'Opérations', 'es-US': 'Operaciones' },
        ProductManagement: { 'en-US': 'Product / category management', 'fr-US': 'Gestion des produits / catégories', 'es-US': 'Gestión de productos / categorías' },
        Other: { 'en-US': 'Other', 'fr-US': 'Autre', 'es-US': 'Otro' },
        EventDays: { 'en-US': 'Event days', 'fr-US': 'Jours de l’événement', 'es-US': 'Días del evento' },
        DaysOffer: { 'en-US': '$2 off when you attend both days!', 'fr-US': 'Économisez 2 $ en participant aux deux jours !', 'es-US': '¡Ahorre $2 al asistir ambos días!' },
        RegistrationSubmitted: { 'en-US': 'Registration submitted', 'fr-US': 'Inscription soumise', 'es-US': 'Inscripción enviada' },
        ServerError: { 'en-US': 'Server error message', 'fr-US': 'Message d’erreur du serveur', 'es-US': 'Mensaje de error del servidor' },
        MakePayment: { 'en-US': 'Make a simulated payment', 'fr-US': 'Effectuer un paiement simulé', 'es-US': 'Realizar un pago simulado' },
        PaymentTitle: { 'en-US': 'Pay for your registration', 'fr-US': 'Payer votre inscription', 'es-US': 'Pagar su inscripción' },
        AmountDue: { 'en-US': 'Amount due:', 'fr-US': 'Montant à payer :', 'es-US': 'Importe a pagar:' },
        ExpiryFormat: { 'en-US': '(MM/YY or MM/YYYY)', 'fr-US': '(MM/AA ou MM/AAAA)', 'es-US': '(MM/AA o MM/AAAA)' },
        SubmitPayment: { 'en-US': 'Submit payment', 'fr-US': 'Soumettre le paiement', 'es-US': 'Enviar pago' },
        Cancel: { 'en-US': 'Cancel', 'fr-US': 'Annuler', 'es-US': 'Cancelar' },
        FormSections: { 'en-US': 'Expo form sections', 'fr-US': 'Sections du formulaire Expo', 'es-US': 'Secciones del formulario Expo' },
        OrderTotals: { 'en-US': 'Order totals', 'fr-US': 'Totaux de la commande', 'es-US': 'Totales del pedido' },
        PaymentStatus: { 'en-US': 'Payment status', 'fr-US': 'État du paiement', 'es-US': 'Estado del pago' },
        ShowValidationErrors: { 'en-US': 'Show validation errors', 'fr-US': 'Afficher les erreurs de validation', 'es-US': 'Mostrar errores de validación' },
        Unavailable: { 'en-US': 'n/a', 'fr-US': 'indisponible', 'es-US': 'no disponible' },
        PaymentPending: { 'en-US': 'Pending', 'fr-US': 'En attente', 'es-US': 'Pendiente' },
        PaymentApproved: { 'en-US': 'approved', 'fr-US': 'approuvé', 'es-US': 'aprobado' },
        CheckingCode: { 'en-US': 'Checking code...', 'fr-US': 'Vérification du code...', 'es-US': 'Verificando el código...' },
        DiscountApplied: { 'en-US': 'US$5 discount applied.', 'fr-US': 'Réduction de 5 $ US appliquée.', 'es-US': 'Se aplicó un descuento de US$5.' },
        DiscountUnsupported: { 'en-US': 'This discount code is not supported.', 'fr-US': 'Ce code de réduction n’est pas pris en charge.', 'es-US': 'Este código de descuento no es compatible.' },
        PaymentProcessing: { 'en-US': 'Processing simulated payment...', 'fr-US': 'Traitement du paiement simulé...', 'es-US': 'Procesando el pago simulado...' },
        AlreadyPaid: { 'en-US': 'You have already paid for this order.', 'fr-US': 'Vous avez déjà payé cette commande.', 'es-US': 'Ya ha pagado este pedido.' },
        SelectDayBeforePaying: { 'en-US': 'Select at least one day before paying.', 'fr-US': 'Sélectionnez au moins un jour avant de payer.', 'es-US': 'Seleccione al menos un día antes de pagar.' },
        SimulatedPaymentApproved: { 'en-US': 'Simulated payment approved.', 'fr-US': 'Paiement simulé approuvé.', 'es-US': 'Pago simulado aprobado.' },
        Submit: { 'en-US': 'Submit', 'fr-US': 'Soumettre', 'es-US': 'Enviar' },
        MoreSubmitOptions: { 'en-US': 'More submit options', 'fr-US': 'Autres options de soumission', 'es-US': 'Más opciones de envío' },
        SubmissionInProgress: { 'en-US': 'Another submission is already in progress.', 'fr-US': 'Une autre soumission est déjà en cours.', 'es-US': 'Ya hay otro envío en curso.' },
        SubmissionStopped: { 'en-US': 'Submission stopped before sending to the server.', 'fr-US': 'La soumission a été interrompue avant l’envoi au serveur.', 'es-US': 'El envío se detuvo antes de enviarse al servidor.' },
        CallingApi: { 'en-US': 'Calling the simulated API...', 'fr-US': 'Appel de l’API simulée...', 'es-US': 'Llamando a la API simulada...' },
        ApiAccepted: { 'en-US': 'The simulated API accepted the registration.', 'fr-US': 'L’API simulée a accepté l’inscription.', 'es-US': 'La API simulada aceptó la inscripción.' },
        RegistrationAccepted: { 'en-US': 'The simulated registration and order were accepted.', 'fr-US': 'L’inscription et la commande simulées ont été acceptées.', 'es-US': 'Se aceptaron la inscripción y el pedido simulados.' },
        ConfirmationTransaction: { 'en-US': 'Transaction ID: {transactionId}', 'fr-US': 'Numéro de transaction : {transactionId}', 'es-US': 'Identificador de transacción: {transactionId}' },
        ApiRejected: { 'en-US': 'The simulated API rejected the registration and sent validation issues to Jivs.', 'fr-US': 'L’API simulée a rejeté l’inscription et transmis les erreurs de validation à Jivs.', 'es-US': 'La API simulada rechazó la inscripción y envió errores de validación a Jivs.' },
        ApiErrorHttp: { 'en-US': 'The simulated API reported an operational error (HTTP {status}).', 'fr-US': 'L’API simulée a signalé une erreur de fonctionnement (HTTP {status}).', 'es-US': 'La API simulada informó un error de funcionamiento (HTTP {status}).' },
        ApiError: { 'en-US': 'The simulated API reported an operational error.', 'fr-US': 'L’API simulée a signalé une erreur de fonctionnement.', 'es-US': 'La API simulada informó un error de funcionamiento.' },
        UnknownSubmissionMode: { 'en-US': 'Unknown submission mode: {mode}.', 'fr-US': 'Mode de soumission inconnu : {mode}.', 'es-US': 'Modo de envío desconocido: {mode}.' }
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
    messages.registerErrorMessage(services.settings.submissionWorkflow.failureErrorCode, null, {
        '*': services.settings.submissionWorkflow.failureErrorMessage,
        'fr-US': 'Une erreur inattendue s’est produite. Veuillez réessayer plus tard.',
        'es-US': 'Se produjo un error inesperado. Inténtelo de nuevo más tarde.'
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

/** Keeps the demo's summary Info icon visible only while the summary has issues. */
class ExpoSummaryInfoPresentation extends FormPresentationBase<FormPresentationBaseOptions>
{
    protected override getGlobalOptions(): object | undefined
    {
        return undefined;
    }

    protected override applyCore(state: ValidationState): void
    {
        this.presentationElement.classList.toggle('jivs-has-issues', !!state.issuesFound?.length);
    }
}

//CAPTURE:loading-services
/** Application-wide Jivs services shared by every MarketingLife Expo manager. */
export let jivsServices: IJivsServices;

// Called during app startup to create the services, and assign 
// them to the jivsServices global (above)
export function createExpoJivsServices(): IJivsServices
{
    if (jivsServices)
        return jivsServices;

    // createJivsServices is a complete file you add to your app
    // allowing you to see and edit the default service configurations.
    const services = createJivsServices('en-US', JivsEnvironment.DOM);
    // We've separated registrations that are unique to this demo
    // amongst these functions. They could have been added to createJivsServices too.
    registerAdditionalExpoDataTypes(services);
    registerExpoFormLabels(services);
    registerExpoFormText(services);
    registerExpoValidationMessages(services);
    registerExpoPaymentServices(services);
    
    // configureJivsDom is another complete file you add to your app
    // allowing you to see and edit the default DOM configurations.
    configureJivsDom(services);
    // Again, we've separated registrations that are unique to this demo
    // but they could have been added to configureJivsDom as well.
    // The following is designed for the demo, and is atypical.
    // We wanted to show and hide the Info icon next to Validation Summary.
    // Just using a FormPresentationBase subclass and using
    // SimpleDom's data-role='submit' attribute on the Info icon 
    // lets it show and hide based on the validation state.
    services.domServices.formPresentationFactory.register('ExpoSummaryInfo', (element) =>
        new ExpoSummaryInfoPresentation(element));
    //CAPTURE:field-elements-indicators
    // Required indicators also show a checkmark when the user corrects a field
    services.domServices.options.requiredIndicator = {
        correctedClassEnabled: true
    };
    //ENDCAPTURE
    jivsServices = services;
    return jivsServices;
}
// Configures several data types we've added to the demo
export function registerAdditionalExpoDataTypes(services: IJivsServices): void
{
    registerExpoEmailAddress(services);
    registerExpoCurrencyFormatter(services);
    registerCountry(services);
    registerUSState(services);
}
// One of the many functions to wire up services.
// In this case, we've introduced a new data type for Email address.
// It registers a condition for validation, a data type check, 
// and error messages for the Email address field.
//CAPTURE:field-company-email
function registerExpoEmailAddress(services: IJivsServices): void
{
    // Provide a condition that uses a regular expression to validate email addresses
    // We've created it elsewhere as EmailAddressCondition.
    // Here we register it with the condition factory and 
    // use it for data type checking validation.
    services.conditionFactory.register<EmailAddressConditionConfig>(
        EmailAddressConditionType,
        (config) => new EmailAddressCondition(config));
    services.dataTypeCheckExtensionService.registerDataType(EmailAddressLookupKey, [
        { conditionType: EmailAddressConditionType }
    ]);
    // Provide a fallback to the String data type
    // which is used when the Email address data type was not registered
    // for a feature.
    services.lookupKeyFallbackService.register(EmailAddressLookupKey, LookupKey.String);
    
    // Register localized error messages for the Email address field
    // with the Message Library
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
    // Register a localized name for the Data type itself
    // to be displayed in place of the {DataType} token.
    services.errorMessagesService.registerDataTypeLabel(
        EmailAddressLookupKey, {
        '*': 'Email address',
        'fr-US': 'Adresse e-mail',
        'es-US': 'Dirección de correo electrónico'
    });
}
//ENDCAPTURE
//ENDCAPTURE

//CAPTURE:submission-manager-factory
/**
 * Creates and initializes the ValueHostsManager for the Expo registration and order form.
 * Then attaches the form elements to the manager, populates it with the model, and installs 
 * the object that handles your submission process.
 */
export function setupJivsForRegistrationForm(model: RegistrationData): ValueHostsManager
{
    const services = createExpoJivsServices();  // will only create it the first time called
    // Configure the rules for the Expo form and use it to create the ValueHostsManager
    const config = new ExpoFormRules(services).configure();
    config.containerIdentifier = '#expo-form';  // points to <form id="expo-form"> in the HTML
    const manager = new ValueHostsManager(config);

    // Attach the form elements to the manager using jivs-dom
    FormInstaller.install(manager, new SimpleDomElementCollector(),
        true, false, ['DiscountFromCode']); // keep DiscountFromCode enabled even though it has no editor.
    
    // Populate both the ValueHosts and editors with values from the model
    new ModelReader(manager, model).read(); // also finishes by running initial validation and executing any calculations

    // Install the Submitter
    manager.setSubmitter(new ExpoSubmitter(ExpoLookupStateInstance));    
    return manager;
}
//ENDCAPTURE
