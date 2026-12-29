/**
 * Rules for the separate simulated payment form. Card data stays in this manager.
 */
import { valueHost } from '@plblum/jivs-builder/build/Builder/ValidatorBuilder';
import type { IFormConfigAdapter, IValueHostsManagerConfigBuilder } from '@plblum/jivs-builder/build/Interfaces/ManagerConfigBuilder';
import type { IAdaptModelRulesToForm } from '@plblum/jivs-builder/build/Interfaces/ValueHostRules';
import { ValueHostRulesBase } from '@plblum/jivs-builder/build/ValueHostRules/ValueHostRules';
import { LookupKey } from '@plblum/jivs-engine/build/DataTypes/LookupKeys';
import type { IJivsServices } from '@plblum/jivs-engine/build/Interfaces/JivsServices';
import { CreditCardLookupKey } from './CreditCardNumberDataType';
import { ExpiryLookupKey } from './ExpiryDataType';
import { ExpoWholeDollarFormatterKey } from './RegistrationModelRules';

//CAPTURE:payment-rules
// The card model sent to the simulated API. The amount is supplied separately.
export interface PaymentData
{
    cardNumber: string | null;
    expiry: Date | null;
    securityCode: string | null;
}

export class PaymentModelRules extends ValueHostRulesBase
{
    public constructor(services: IJivsServices)
    {
        super(services);
    }

    protected override configureRules(builder: IValueHostsManagerConfigBuilder): void
    {
        // The dialog updates this value before validation so the expiry rule uses the current month.
        builder.static('CurrentMonth', ExpiryLookupKey);

        // CreditCardLookupKey supplies the registered card data-type check.
        // The length range is an additional rule for this demo, not a universal card-network rule.
        builder.field('CardNumber', CreditCardLookupKey, {
            propertyName: 'cardNumber',
            label: 'Card number',
            nullable: true,
            initialValue: null
        }).requireText().stringLength(19, {
            minimum: 12,
            supportsDuringEdit: false,
            errorMessage: 'Enter 12 to 19 digits.',
            errorMessagel10n: 'Expo.Validation.CardLength'
        });

        // Expiry is a UTC Date for the first of the month; the current month is still valid.
        builder.field('Expiry', ExpiryLookupKey, {
            propertyName: 'expiry',
            label: 'Expiry',
            nullable: true,
            initialValue: null
        }).notNull({ errorMessage: 'Enter an expiry date.', errorMessagel10n: 'Expo.Validation.ExpiryRequired' })
            .greaterThanOrEqual(valueHost('CurrentMonth'), {
                errorMessage: 'The card has expired.',
                errorMessagel10n: 'Expo.Validation.ExpiredCard'
            });

        // Keep the security code as text so leading zeroes are preserved.
        builder.field('SecurityCode', LookupKey.String, {
            propertyName: 'securityCode',
            label: 'Security code',
            nullable: true,
            initialValue: null
        }).requireText().regExp(/^\d{3,4}$/, {
            errorMessage: 'Enter 3 or 4 digits.',
            errorMessagel10n: 'Expo.Validation.SecurityCode'
        });
    }
}
//ENDCAPTURE

//CAPTURE:payment-form-rules
// Extend the card model for this form without adding the displayed amount to PaymentData.
export class PaymentFormRules extends PaymentModelRules implements IAdaptModelRulesToForm
{
    public adaptToForm(adapter: IFormConfigAdapter): void
    {
        adapter.modify('CardNumber', { labell10n: 'Expo.Label.CardNumber' });
        adapter.modify('Expiry', { labell10n: 'Expo.Label.Expiry' });
        adapter.modify('SecurityCode', { labell10n: 'Expo.Label.SecurityCode' });
        // The dialog captures the order total here; the writer leaves it out of the card model.
        adapter.field('Amount', LookupKey.Currency, {
            formatterLookupKey: ExpoWholeDollarFormatterKey,
            writerRule: {
                when: 'always',
                then: 'skip'
            }
        });
    }
}
//ENDCAPTURE
