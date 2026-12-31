/**
 * Demo end-user guidance:
 * Purpose: define the registration and order model and its UI-independent business rules.
 * Jivs-specific features: ValueHostRulesBase, fluent validators,
 * static values, and calculated FieldValueHosts.
 * Key features: shares registration, payment, and pricing rules between the form and
 * the simulated server. The discount code and card details do not belong to this model.
 */
import type { IValueHostsManagerConfigBuilder } from '@plblum/jivs-builder/build/Interfaces/ManagerConfigBuilder';
import { ValueHostRulesBase } from '@plblum/jivs-builder/build/ValueHostRules/ValueHostRules';
import { LookupKey } from '@plblum/jivs-engine/build/DataTypes/LookupKeys';
import type { ICalcValueHost } from '@plblum/jivs-engine/build/Interfaces/CalcValueHost';
import type { IJivsServices } from '@plblum/jivs-engine/build/Interfaces/JivsServices';
import type { IValueHostsManager } from '@plblum/jivs-engine/build/Interfaces/ValueHostsManager';
import { EmailAddressLookupKey } from './EmailAddressDataType';

//CAPTURE:order-currency-rules
export const ExpoWholeDollarFormatterKey = 'ExpoWholeDollarUSD';
//ENDCAPTURE

//CAPTURE:registrationdata
/** Registration and order data shared with the simulated server, with all amounts in USD. */
export interface RegistrationData
{
    firstName?: string | null;
    lastName?: string | null;
    jobTitle?: string | null;
    homeCountry?: string | null;
    homeState?: string | null;
    companyName?: string | null;
    companyEmail?: string | null;
    businessType?: string | null;
    role?: string | null;
    day1: boolean;
    day2: boolean;
    discountFromCode?: number;
    paymentState?: 'pending' | 'approved' | 'denied' | null;
    transactionId?: string | null;
    amount?: number;
    discount?: number;
    totalDue?: number;
    paid?: number | null;
}
//ENDCAPTURE
//CAPTURE:rules
/**
 * Builds rules that can be used without a DOM by both the form and simulated server.
 * The application must register Expo's custom data types with the shared services first.
 */
export class RegistrationModelRules extends ValueHostRulesBase
{
    public constructor(services: IJivsServices)
    {
        super(services);
    }

    protected override configureRules(builder: IValueHostsManagerConfigBuilder): void
    {
        // Nullable fields use null for an empty value; required validators still enforce their rules.
        //CAPTURE:field-first-name
        builder.field('FirstName', LookupKey.String, {
            propertyName: 'firstName',
            nullable: true,
            initialValue: null
        })
            .requireText();
        //ENDCAPTURE
        //CAPTURE:field-last-name
        builder.field('LastName', LookupKey.String, {
            propertyName: 'lastName',
            nullable: true,
            initialValue: null
        })
            .requireText();
        //ENDCAPTURE
        //CAPTURE:field-job-title
        builder.field('JobTitle', LookupKey.String, {
            propertyName: 'jobTitle',
            nullable: true,
            initialValue: null
        })
            .when(
                (when) => when.fieldValue('Role').equalTo('Senior management'),
                (then) => then.parentValue().requireText()
            );
        //ENDCAPTURE
        //CAPTURE:field-home-country
        builder.field('HomeCountry', 'Country', {
            propertyName: 'homeCountry',
            nullable: true,
            initialValue: null
        })
            .requireText();
        //ENDCAPTURE
        //CAPTURE:field-home-state
        builder.field('HomeState', 'USState', {
            propertyName: 'homeState',
            nullable: true,
            initialValue: null
        })
            .when(
                (when) => when.fieldValue('HomeCountry').equalTo('United States'),
                (then) => then.parentValue().requireText()
            );
        //ENDCAPTURE
        //CAPTURE:field-company-name
        builder.field('CompanyName', LookupKey.String, {
            propertyName: 'companyName',
            nullable: true,
            initialValue: null
        })
            .requireText();
        //ENDCAPTURE
        //CAPTURE:field-company-email
        builder.field('CompanyEmail', EmailAddressLookupKey, {
            propertyName: 'companyEmail',
            nullable: true,
            initialValue: null
        })
            .requireText();
        //ENDCAPTURE
        //CAPTURE:field-business-type
        builder.field('BusinessType', LookupKey.String, {
            propertyName: 'businessType',
            nullable: true,
            initialValue: null
        })
            .requireText();
        //ENDCAPTURE
        //CAPTURE:field-role
        builder.field('Role', LookupKey.String, {
            propertyName: 'role',
            nullable: true,
            initialValue: null
        })
            .requireText();
        //ENDCAPTURE

        //CAPTURE:field-order-amount
        // A static ValueHost supplies a shared input to the amount calculation.
        builder.static('DayPrice', LookupKey.Currency, {
            initialValue: 10
        });
        //ENDCAPTURE
        //CAPTURE:field-order-discount
        // Store the two-day offer as a reusable calculation input.
        builder.static('TwoDayDiscountRate', LookupKey.Percentage, {
            initialValue: 0.10
        });
        //ENDCAPTURE
        //CAPTURE:order-days
        // Day 1 owns the rule, which succeeds when either checkbox is selected.
        builder.field('Day1', LookupKey.Boolean, {
            propertyName: 'day1',
            initialValue: true
        })
            .any((children) => {
                children.fieldValue('Day1').equalTo(true);
                children.fieldValue('Day2').equalTo(true);
            }, {
                errorMessage: 'Select at least one day.',
                errorMessagel10n: 'Expo.Validation.Days'
            });
        builder.field('Day2', LookupKey.Boolean, {
            propertyName: 'day2',
            initialValue: true
        });
        //ENDCAPTURE
        //CAPTURE:field-order-discount
        // The lookup writes its result here; the entered code stays in the form.
        builder.field('DiscountFromCode', LookupKey.Currency, {
            propertyName: 'discountFromCode',
            formatterLookupKey: ExpoWholeDollarFormatterKey,
            initialValue: 0
        });
        //ENDCAPTURE
        //CAPTURE:field-order-payment-state
        // The application updates this field when the simulated payment completes.
        builder.field('PaymentState', LookupKey.String, {
            propertyName: 'paymentState',
            nullable: true,
            initialValue: null
        })
            .requireText({
                errorMessage: 'Payment approval is required.',
                errorMessagel10n: 'Expo.Validation.PaymentApproval',
                summaryMessage: 'Payment approval is required.',
                summaryMessagel10n: 'Expo.Validation.PaymentApproval'
            })
            .equalTo('approved', {
                errorMessage: 'Payment approval is required.',
                errorMessagel10n: 'Expo.Validation.PaymentApproval',
                summaryMessage: 'Payment approval is required.',
                summaryMessagel10n: 'Expo.Validation.PaymentApproval'
            });
        //ENDCAPTURE
        //CAPTURE:field-order-transaction-id
        // An ID is optional, but a supplied ID must have the expected format.
        builder.field('TransactionId', LookupKey.String, {
            propertyName: 'transactionId',
            nullable: true,
            initialValue: null
        })
            .regExp(/^(?:[A-Z]{4}[a-z0-9]{10})?(?![\s\S])/, {
                errorMessage: 'Invalid transaction ID.',
                errorMessagel10n: 'Expo.Validation.TransactionId'
            });
        //ENDCAPTURE
        //CAPTURE:field-order-paid
        // Paid records the amount charged rather than tracking subsequent calculations.
        builder.field('Paid', LookupKey.Currency, {
            propertyName: 'paid',
            formatterLookupKey: ExpoWholeDollarFormatterKey,
            nullable: true,
            initialValue: null
        });
        //ENDCAPTURE

        // Configure calculated fields in dependency order so initialization can publish each result.
        //CAPTURE:field-order-amount
        // Recalculate when either selected day or the static price changes.
        builder.calc({
            name: 'AmountCalc',
            dataType: LookupKey.Number,
            calcFn: calculateAmount,
            dependencyValueHostNames: ['Day1', 'Day2', 'DayPrice']
        });
        //CAPTURE:order-currency-rules
        // Keep the native currency value while selecting the registered whole-dollar formatter.
        builder.field('Amount', LookupKey.Currency, {
            propertyName: 'amount',
            formatterLookupKey: ExpoWholeDollarFormatterKey,
            calculation: {
                sourceValueHostName: 'AmountCalc'
            }
        });
        //ENDCAPTURE
        //ENDCAPTURE
        //CAPTURE:field-order-discount
        // Combine the two-day offer and the lookup result whenever their inputs change.
        builder.calc({
            name: 'DiscountCalc',
            dataType: LookupKey.Number,
            calcFn: calculateDiscount,
            dependencyValueHostNames: [
                'Day1', 'Day2', 'Amount', 'TwoDayDiscountRate', 'DiscountFromCode'
            ]
        });
        // Publish the calculated native value through a formatted Currency FieldValueHost.
        builder.field('Discount', LookupKey.Currency, {
            propertyName: 'discount',
            formatterLookupKey: ExpoWholeDollarFormatterKey,
            calculation: {
                sourceValueHostName: 'DiscountCalc'
            }
        });
        //ENDCAPTURE
        //CAPTURE:field-order-total
        // Derive the total from the selected days, amount, and discount.
        builder.calc({
            name: 'TotalDueCalc',
            dataType: LookupKey.Number,
            calcFn: calculateTotalDue,
            dependencyValueHostNames: ['Day1', 'Day2', 'Amount', 'Discount']
        });
        // Show n/a when the calculation has no value, such as when no day is selected.
        builder.field('TotalDue', LookupKey.Currency, {
            propertyName: 'totalDue',
            formatterLookupKey: ExpoWholeDollarFormatterKey,
            calculation: {
                sourceValueHostName: 'TotalDueCalc',
                textForUndefined: 'n/a',
                textForUndefinedl10n: 'Expo.Text.Unavailable'
            }
        });
        //ENDCAPTURE
    }
}

//CAPTURE:field-order-amount
/** Returns the selected days' full price, or undefined when an input is unavailable. */
export function calculateAmount(_calc: ICalcValueHost, manager: IValueHostsManager): number | undefined
{
    const day1 = manager.getValueHost('Day1')!.getValue() as boolean;
    const day2 = manager.getValueHost('Day2')!.getValue() as boolean;
    const price = manager.getValueHost('DayPrice')!.getValue() as number;
    if (isNaN(price))
        return undefined;
    return (Number(day1) + Number(day2)) * price;
}
//ENDCAPTURE

//CAPTURE:field-order-discount
/** Combines the two-day and code discounts, or returns zero when no days are selected. */
export function calculateDiscount(_calc: ICalcValueHost, manager: IValueHostsManager): number | undefined
{
    const day1 = manager.getValueHost('Day1')!.getValue() as boolean;
    const day2 = manager.getValueHost('Day2')!.getValue() as boolean;
    const amount = manager.getValueHost('Amount')!.getValue() as number;
    const rate = manager.getValueHost('TwoDayDiscountRate')!.getValue() as number;
    const codeDiscount = manager.getValueHost('DiscountFromCode')!.getValue() as number;
    if (isNaN(amount) || isNaN(rate) || isNaN(codeDiscount))
        return undefined;
    if (!day1 && !day2)
        return 0;
    return (day1 && day2 ? amount * rate : 0) + codeDiscount;
}
//ENDCAPTURE

//CAPTURE:field-order-total
/** Returns the discounted total, never below zero, or undefined when an input is unavailable. */
export function calculateTotalDue(_calc: ICalcValueHost, manager: IValueHostsManager): number | undefined
{
    const day1 = manager.getValueHost('Day1')!.getValue() as boolean;
    const day2 = manager.getValueHost('Day2')!.getValue() as boolean;
    const amount = manager.getValueHost('Amount')!.getValue() as number;
    const discount = manager.getValueHost('Discount')!.getValue() as number;
    if ((!day1 && !day2) || isNaN(amount) || isNaN(discount))
        return undefined;
    return Math.max(0, amount - discount);
}
//ENDCAPTURE
//ENDCAPTURE
export function createEmptyRegistrationData(): RegistrationData
{
    return {
        firstName: undefined,
        lastName: undefined,
        day1: true,
        day2: true,
        amount: undefined,
        discount: undefined,
        businessType: undefined,
        companyEmail: undefined,
        companyName: undefined,
        discountFromCode: undefined,
        homeCountry: undefined,
        homeState: undefined,
        jobTitle: undefined,
        paid: undefined,
        paymentState: undefined,
        role: undefined,
        totalDue: undefined,
        transactionId: undefined
    };
}