/**
 * Demo end-user guidance:
 * Purpose: adapt the shared registration and order rules for the Expo form.
 * Jivs-specific features: IAdaptModelRulesToForm, validation groups, localized ValueHost labels,
 * a ValueHost enabler, and a form-only field excluded from model output.
 * Key features: retains the shared business rules while adding form configuration.
 */
import type { IFormConfigAdapter } from '@plblum/jivs-builder/build/Interfaces/ManagerConfigBuilder';
import type { IAdaptModelRulesToForm } from '@plblum/jivs-builder/build/Interfaces/ValueHostRules';
import type { AllMatchConditionConfig } from '@plblum/jivs-engine/build/Conditions/ConcreteConditions';
import type { EqualToConditionConfig } from '@plblum/jivs-engine/build/Conditions/ComparisonCondition_classes';
import { ConditionType } from '@plblum/jivs-engine/build/Conditions/ConditionTypes';
import { LookupKey } from '@plblum/jivs-engine/build/DataTypes/LookupKeys';
import { ConditionEvaluateResult } from '@plblum/jivs-engine/build/Interfaces/Conditions';
import type { IJivsServices } from '@plblum/jivs-engine/build/Interfaces/JivsServices';
import { RegistrationModelRules } from './RegistrationModelRules';
import { nullable } from '@plblum/jivs-engine/build/ValueHosts/ValueHostBase';

//CAPTURE:order-currency-rules
export const ExpoWholeDollarFormatterKey = 'ExpoWholeDollarUSD';
//ENDCAPTURE

//CAPTURE:form-labels
const formLabels = {
    //CAPTURE:localization-label-entry
    FirstName: { 'en-US': 'First name', 'fr-US': 'Prénom', 'es-US': 'Nombre' },
    //ENDCAPTURE
    LastName: { 'en-US': 'Last name', 'fr-US': 'Nom de famille', 'es-US': 'Apellido' },
    JobTitle: { 'en-US': 'Job title', 'fr-US': 'Fonction', 'es-US': 'Cargo' },
    HomeCountry: { 'en-US': 'Home country', 'fr-US': 'Pays de résidence', 'es-US': 'País de residencia' },
    HomeState: { 'en-US': 'Home state', 'fr-US': 'État de résidence', 'es-US': 'Estado de residencia' },
    CompanyName: { 'en-US': 'Company name', 'fr-US': 'Nom de l’entreprise', 'es-US': 'Nombre de la empresa' },
    CompanyEmail: { 'en-US': 'Company email', 'fr-US': 'E-mail professionnel', 'es-US': 'Correo electrónico de la empresa' },
    BusinessType: { 'en-US': 'Business type', 'fr-US': 'Type d’entreprise', 'es-US': 'Tipo de empresa' },
    Role: { 'en-US': 'Role', 'fr-US': 'Rôle', 'es-US': 'Función' },
    Day1: { 'en-US': 'Day 1', 'fr-US': 'Jour 1', 'es-US': 'Día 1' },
    Day2: { 'en-US': 'Day 2', 'fr-US': 'Jour 2', 'es-US': 'Día 2' },
    DiscountCode: { 'en-US': 'Discount code', 'fr-US': 'Code de réduction', 'es-US': 'Código de descuento' },
    DiscountFromCode: { 'en-US': 'Code discount', 'fr-US': 'Réduction du code', 'es-US': 'Descuento del código' },
    Amount: { 'en-US': 'Amount', 'fr-US': 'Montant', 'es-US': 'Importe' },
    Discount: { 'en-US': 'Discount', 'fr-US': 'Réduction', 'es-US': 'Descuento' },
    TotalDue: { 'en-US': 'Total due', 'fr-US': 'Total à payer', 'es-US': 'Total a pagar' },
    PaymentState: { 'en-US': 'Payment', 'fr-US': 'Paiement', 'es-US': 'Pago' },
    TransactionId: { 'en-US': 'Transaction ID', 'fr-US': 'Numéro de transaction', 'es-US': 'Identificador de transacción' },
    Paid: { 'en-US': 'Paid', 'fr-US': 'Montant payé', 'es-US': 'Importe pagado' },
    CardNumber: { 'en-US': 'Card number', 'fr-US': 'Numéro de carte', 'es-US': 'Número de tarjeta' },
    Expiry: { 'en-US': 'Expiry', 'fr-US': 'Expiration', 'es-US': 'Vencimiento' },
    SecurityCode: { 'en-US': 'Security code', 'fr-US': 'Code de sécurité', 'es-US': 'Código de seguridad' }
};

/** Register the form's labels before creating a manager that uses ExpoFormRules. */
//CAPTURE:localization-label-registration
export function registerExpoFormLabels(services: IJivsServices): void
{
    for (const [name, translations] of Object.entries(formLabels))
        services.errorMessagesService.register(`Expo.Label.${ name }`, {
            '*': translations['en-US'],
            ...translations
        });
}
//ENDCAPTURE
//ENDCAPTURE

//CAPTURE:form-rules
/** Adds form-specific configuration without changing the shared model rules. */
export class ExpoFormRules extends RegistrationModelRules implements IAdaptModelRulesToForm
{
    public adaptToForm(adapter: IFormConfigAdapter): void
    {
        //CAPTURE:field-first-name
        adapter.modify('FirstName', {
            group: 'Contact',
            label: formLabels.FirstName['en-US'],
            labell10n: 'Expo.Label.FirstName'
        });
        //ENDCAPTURE
        //CAPTURE:field-last-name
        adapter.modify('LastName', {
            group: 'Contact',
            label: formLabels.LastName['en-US'],
            labell10n: 'Expo.Label.LastName'
        });
        //ENDCAPTURE
        //CAPTURE:field-job-title
        adapter.modify('JobTitle', {
            group: 'Contact',
            label: formLabels.JobTitle['en-US'],
            labell10n: 'Expo.Label.JobTitle'
        });
        //ENDCAPTURE
        //CAPTURE:field-home-country
        adapter.modify('HomeCountry', {
            group: 'Contact',
            label: formLabels.HomeCountry['en-US'],
            labell10n: 'Expo.Label.HomeCountry',
            parserLookupKey: 'Country',
            formatterLookupKey: LookupKey.String,
            reformatTextValue: true
        });
        //ENDCAPTURE

        //CAPTURE:field-home-state
        const isUS: EqualToConditionConfig = {
            conditionType: ConditionType.EqualTo,
            valueHostName: 'HomeCountry',
            secondValue: 'United States'
        };
        // An unknown country must disable the state field, not leave the enabler undetermined.
        const stateEnabler: AllMatchConditionConfig = {
            conditionType: ConditionType.All,
            conditionConfigs: [isUS],
            treatUndeterminedAs: ConditionEvaluateResult.NoMatch
        };
        adapter.modify('HomeState', {
            group: 'Contact',
            label: formLabels.HomeState['en-US'],
            labell10n: 'Expo.Label.HomeState',
            parserLookupKey: 'USState',
            formatterLookupKey: LookupKey.Uppercase,
            reformatTextValue: true
        }).whenToEnable((when) => when.conditionConfig(stateEnabler));
        //ENDCAPTURE

        //CAPTURE:field-company-name
        adapter.modify('CompanyName', {
            group: 'Contact',
            label: formLabels.CompanyName['en-US'],
            labell10n: 'Expo.Label.CompanyName'
        });
        //ENDCAPTURE
        //CAPTURE:field-company-email
        adapter.modify('CompanyEmail', {
            group: 'Contact',
            label: formLabels.CompanyEmail['en-US'],
            labell10n: 'Expo.Label.CompanyEmail'
        });
        //ENDCAPTURE
        //CAPTURE:field-business-type
        adapter.modify('BusinessType', {
            group: 'Contact',
            label: formLabels.BusinessType['en-US'],
            labell10n: 'Expo.Label.BusinessType'
        });
        //ENDCAPTURE
        //CAPTURE:field-role
        adapter.modify('Role', {
            group: 'Contact',
            label: formLabels.Role['en-US'],
            labell10n: 'Expo.Label.Role'
        });
        //ENDCAPTURE
        //CAPTURE:order-days
        adapter.modify('Day1', {
            group: 'Payment',
            label: formLabels.Day1['en-US'],
            labell10n: 'Expo.Label.Day1',
            initialValue: true
        }).validator(ConditionType.Any, {
            errorMessage: 'Select at least one day.',
            errorMessagel10n: 'Expo.Validation.Days'
        });
        adapter.modify('Day2', {
            group: 'Payment',
            label: formLabels.Day2['en-US'],
            labell10n: 'Expo.Label.Day2',
            initialValue: true
        });
        //ENDCAPTURE
        adapter.modify('DiscountFromCode', {
            group: 'Payment',
            label: formLabels.DiscountFromCode['en-US'],
            labell10n: 'Expo.Label.DiscountFromCode',
            formatterLookupKey: ExpoWholeDollarFormatterKey            
        });
        //CAPTURE:field-order-amount
        //CAPTURE:order-currency-rules
        // Keep the native currency value while selecting the registered whole-dollar formatter.
        adapter.modify('Amount', {
            group: 'Payment',
            label: formLabels.Amount['en-US'],
            labell10n: 'Expo.Label.Amount',
            formatterLookupKey: ExpoWholeDollarFormatterKey
        });
        //ENDCAPTURE
        //ENDCAPTURE
        //CAPTURE:field-order-discount
        adapter.modify('Discount', {
            group: 'Payment',
            label: formLabels.Discount['en-US'],
            labell10n: 'Expo.Label.Discount',
            formatterLookupKey: ExpoWholeDollarFormatterKey
        });
        //ENDCAPTURE
        //CAPTURE:field-order-total
        // Show n/a when the calculation has no value, such as when no day is selected.
        // The calculation object is replaced as a whole, so it repeats the model's source.
        adapter.modify('TotalDue', {
            group: 'Payment',
            label: formLabels.TotalDue['en-US'],
            labell10n: 'Expo.Label.TotalDue',
            formatterLookupKey: ExpoWholeDollarFormatterKey,
            calculation: {
                sourceValueHostName: 'TotalDueCalc',
                textForUndefined: 'n/a',
                textForUndefinedl10n: 'Expo.Text.Unavailable'
            }
        });
        //ENDCAPTURE
        //CAPTURE:field-order-paid
        adapter.modify('Paid', {
            group: 'Payment',
            label: formLabels.Paid['en-US'],
            labell10n: 'Expo.Label.Paid',
            formatterLookupKey: ExpoWholeDollarFormatterKey
        });
        //ENDCAPTURE
        //CAPTURE:field-order-payment-state
        adapter.modify('PaymentState', {
            label: formLabels.PaymentState['en-US'],
            labell10n: 'Expo.Label.PaymentState'
        }).validator(ConditionType.RequireText, {
            errorMessage: 'Payment approval is required.',
            errorMessagel10n: 'Expo.Validation.PaymentApproval',
            summaryMessage: 'Payment approval is required.',
            summaryMessagel10n: 'Expo.Validation.PaymentApproval'
        });
        adapter.modify('PaymentState').validator(ConditionType.EqualTo, {
            errorMessage: 'Payment approval is required.',
            errorMessagel10n: 'Expo.Validation.PaymentApproval',
            summaryMessage: 'Payment approval is required.',
            summaryMessagel10n: 'Expo.Validation.PaymentApproval'
        });
        //ENDCAPTURE

        //CAPTURE:field-order-transaction-id
        adapter.modify('TransactionId', {
            group: 'Payment',
            label: formLabels.TransactionId['en-US'],
            labell10n: 'Expo.Label.TransactionId'
        }).validator(ConditionType.RegExp, {
            errorMessage: 'Invalid transaction ID.',
            errorMessagel10n: 'Expo.Validation.TransactionId'
        });
        //ENDCAPTURE

        //CAPTURE:field-discount-code
        adapter.field('DiscountCode', nullable(LookupKey.String), {
            label: formLabels.DiscountCode['en-US'],
            labell10n: 'Expo.Label.DiscountCode',
            group: 'Payment',
            initialValue: null,
            writerRule: {
                when: 'always',
                then: 'skip'
            }
        }).regExp(/^[A-Z0-9]{0,6}(?![\s\S])/, {
            errorMessage: 'That is not a valid discount code.',
            errorMessagel10n: 'Expo.Validation.DiscountCode'
        });
        //ENDCAPTURE
    }
}
//ENDCAPTURE
