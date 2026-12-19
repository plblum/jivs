/**
 * Demo end-user guidance:
 * Purpose: adapt the shared registration and order rules for the Expo form.
 * Jivs-specific features: IAdaptModelRulesToForm, localized ValueHost labels,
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

//CAPTURE:form-labels
const formLabels = {
    FirstName: { 'en-US': 'First name', 'fr-US': 'Prénom', 'es-US': 'Nombre' },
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
    Paid: { 'en-US': 'Paid', 'fr-US': 'Montant payé', 'es-US': 'Importe pagado' }
};

type FormLabelName = keyof typeof formLabels;

function formLabel(name: FormLabelName): { label: string; labell10n: string }
{
    return { label: formLabels[name]['en-US'], labell10n: `Expo.Label.${ name }` };
}

/** Register the form's labels before creating a manager that uses ExpoFormRules. */
export function registerExpoFormLabels(services: IJivsServices): void
{
    for (const [name, translations] of Object.entries(formLabels))
        services.errorMessagesService.register(`Expo.Label.${ name }`, {
            '*': translations['en-US'],
            ...translations
        });
}
//ENDCAPTURE

//CAPTURE:form-rules
/** Adds form-specific configuration without changing the shared model rules. */
export class ExpoFormRules extends RegistrationModelRules implements IAdaptModelRulesToForm
{
    public adaptToForm(adapter: IFormConfigAdapter): void
    {
        adapter.modify('FirstName', formLabel('FirstName'));
        adapter.modify('LastName', formLabel('LastName'));
        adapter.modify('JobTitle', formLabel('JobTitle'));
        //CAPTURE:field-home-country
        adapter.modify('HomeCountry', {
            ...formLabel('HomeCountry'),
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
            ...formLabel('HomeState'),
            parserLookupKey: 'USState',
            formatterLookupKey: LookupKey.Uppercase,
            reformatTextValue: true
        }).whenToEnable((when) => when.conditionConfig(stateEnabler));
        //ENDCAPTURE

        adapter.modify('CompanyName', formLabel('CompanyName'));
        adapter.modify('CompanyEmail', formLabel('CompanyEmail'));
        adapter.modify('BusinessType', formLabel('BusinessType'));
        adapter.modify('Role', formLabel('Role'));
        adapter.modify('Day1', formLabel('Day1'));
        adapter.modify('Day2', formLabel('Day2'));
        adapter.modify('DiscountFromCode', formLabel('DiscountFromCode'));
        adapter.modify('Amount', formLabel('Amount'));
        adapter.modify('Discount', formLabel('Discount'));
        adapter.modify('TotalDue', formLabel('TotalDue'));
        adapter.modify('Paid', formLabel('Paid'));

        // Keep these actionable form messages even when the adapter favors service messages.
        adapter.modify('PaymentState', formLabel('PaymentState'))
            .validator(ConditionType.RequireText, 'Payment approval is required.', 'Payment approval is required.');
        adapter.modify('TransactionId', formLabel('TransactionId'))
            .validator(ConditionType.RequireText, 'A transaction ID is required for a completed payment.',
                'A transaction ID is required for a completed payment.');

        adapter.field('DiscountCode', LookupKey.String, {
            ...formLabel('DiscountCode'),
            group: 'Payment',
            initialValue: null,
            writerRule: {
                when: 'always',
                then: 'skip'
            }
        }).regExp(/^[A-Z0-9]{0,6}(?![\s\S])/, 'That is not a valid discount code.');
    }
}
//ENDCAPTURE
