/**
 * Demo end-user guidance:
 * Purpose: define the registration and order model and its UI-independent business rules.
 * Jivs-specific features: ValueHostRulesBase, fluent validators, validation groups,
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

//CAPTURE:rules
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
    paid?: number;
}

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
        // Null represents an initially empty field, allowing required conditions to evaluate.
        //CAPTURE:field-first-name
        builder.field('FirstName', LookupKey.String, {
            propertyName: 'firstName',
            group: 'Contact',
            initialValue: null
        })
            .requireText();
        //ENDCAPTURE
        //CAPTURE:field-last-name
        builder.field('LastName', LookupKey.String, {
            propertyName: 'lastName',
            group: 'Contact',
            initialValue: null
        })
            .requireText();
        //ENDCAPTURE
        //CAPTURE:field-job-title
        builder.field('JobTitle', LookupKey.String, {
            propertyName: 'jobTitle',
            group: 'Contact',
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
            group: 'Contact',
            initialValue: null
        })
            .requireText();
        //ENDCAPTURE
        //CAPTURE:field-home-state
        builder.field('HomeState', 'USState', {
            propertyName: 'homeState',
            group: 'Contact',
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
            group: 'Contact',
            initialValue: null
        })
            .requireText();
        //ENDCAPTURE
        //CAPTURE:field-company-email
        builder.field('CompanyEmail', EmailAddressLookupKey, {
            propertyName: 'companyEmail',
            group: 'Contact',
            initialValue: null
        })
            .requireText();
        //ENDCAPTURE
        //CAPTURE:field-business-type
        builder.field('BusinessType', LookupKey.String, {
            propertyName: 'businessType',
            group: 'Contact',
            initialValue: null
        })
            .requireText();
        //ENDCAPTURE
        //CAPTURE:field-role
        builder.field('Role', LookupKey.String, {
            propertyName: 'role',
            group: 'Contact',
            initialValue: null
        })
            .requireText();
        //ENDCAPTURE

        builder.static('DayPrice', LookupKey.Currency, {
            initialValue: 10
        });
        builder.static('TwoDayDiscountRate', LookupKey.Percentage, {
            initialValue: 0.10
        });
        builder.field('Day1', LookupKey.Boolean, {
            propertyName: 'day1',
            group: 'Payment',
            initialValue: true
        })
            .any((children) => {
                children.fieldValue('Day1').equalTo(true);
                children.fieldValue('Day2').equalTo(true);
            }, 'Select at least one day.');
        builder.field('Day2', LookupKey.Boolean, {
            propertyName: 'day2',
            group: 'Payment',
            initialValue: true
        });
        builder.field('DiscountFromCode', LookupKey.Currency, {
            propertyName: 'discountFromCode',
            group: 'Payment',
            initialValue: 0
        });
        builder.field('PaymentState', LookupKey.String, {
            propertyName: 'paymentState',
            group: 'Payment',
            initialValue: null
        })
            .requireText('Payment approval is required.', 'Payment approval is required.')
            .equalTo('approved', 'Payment approval is required.',
                'Payment approval is required.');
        builder.field('TransactionId', LookupKey.String, {
            propertyName: 'transactionId',
            group: 'Payment',
            initialValue: null
        })
            .when(
                (when) => when.any((children) => {
                    children.fieldValue('PaymentState').equalTo('approved');
                    children.fieldValue('PaymentState').equalTo('denied');
                }),
                (then) => then.parentValue().requireText(),
                'A transaction ID is required for a completed payment.'
            )
            .when(
                (when) => when.parentValue().requireText(),
                (then) => then.all((children) => {
                    // The comparison conditions are undetermined for null; requireText
                    // makes an absent payment state fail when an ID is present.
                    children.fieldValue('PaymentState').requireText();
                    children.any((states) => {
                        states.fieldValue('PaymentState').equalTo('approved');
                        states.fieldValue('PaymentState').equalTo('denied');
                    });
                }),
                'A transaction ID requires a completed payment.'
            );
        builder.field('Paid', LookupKey.Currency, {
            propertyName: 'paid',
            group: 'Payment'
        });

        // Configure calculated fields in dependency order so initialization can publish each result.
        builder.calc({
            name: 'AmountCalc',
            dataType: LookupKey.Number,
            calcFn: calculateAmount,
            dependencyValueHostNames: ['Day1', 'Day2', 'DayPrice']
        });
        builder.field('Amount', LookupKey.Currency, {
            propertyName: 'amount',
            group: 'Payment',
            calculation: {
                sourceValueHostName: 'AmountCalc'
            }
        });
        builder.calc({
            name: 'DiscountCalc',
            dataType: LookupKey.Number,
            calcFn: calculateDiscount,
            dependencyValueHostNames: [
                'Day1', 'Day2', 'Amount', 'TwoDayDiscountRate', 'DiscountFromCode'
            ]
        });
        builder.field('Discount', LookupKey.Currency, {
            propertyName: 'discount',
            group: 'Payment',
            calculation: {
                sourceValueHostName: 'DiscountCalc'
            }
        });
        builder.calc({
            name: 'TotalDueCalc',
            dataType: LookupKey.Number,
            calcFn: calculateTotalDue,
            dependencyValueHostNames: ['Day1', 'Day2', 'Amount', 'Discount']
        });
        builder.field('TotalDue', LookupKey.Currency, {
            propertyName: 'totalDue',
            group: 'Payment',
            calculation: {
                sourceValueHostName: 'TotalDueCalc',
                textForUndefined: 'n/a'
            }
        });
    }
}

/** Returns the selected days' full price, or undefined when an input is unavailable. */
export function calculateAmount(_calc: ICalcValueHost, manager: IValueHostsManager): number | undefined
{
    const day1 = manager.getValueHost('Day1')?.getValue();
    const day2 = manager.getValueHost('Day2')?.getValue();
    const price = manager.getValueHost('DayPrice')?.getValue();
    if (typeof day1 !== 'boolean' || typeof day2 !== 'boolean' ||
        typeof price !== 'number' || !Number.isFinite(price))
        return undefined;
    return (Number(day1) + Number(day2)) * price;
}

/** Combines the two-day and code discounts, or returns zero when no days are selected. */
export function calculateDiscount(_calc: ICalcValueHost, manager: IValueHostsManager): number | undefined
{
    const day1 = manager.getValueHost('Day1')?.getValue();
    const day2 = manager.getValueHost('Day2')?.getValue();
    const amount = manager.getValueHost('Amount')?.getValue();
    const rate = manager.getValueHost('TwoDayDiscountRate')?.getValue();
    const codeDiscount = manager.getValueHost('DiscountFromCode')?.getValue();
    if (typeof day1 !== 'boolean' || typeof day2 !== 'boolean' ||
        typeof amount !== 'number' || !Number.isFinite(amount) ||
        typeof rate !== 'number' || !Number.isFinite(rate) ||
        typeof codeDiscount !== 'number' || !Number.isFinite(codeDiscount))
        return undefined;
    if (!day1 && !day2)
        return 0;
    return (day1 && day2 ? amount * rate : 0) + codeDiscount;
}

/** Returns the discounted total, or undefined when no day is selected or an input is unavailable. */
export function calculateTotalDue(_calc: ICalcValueHost, manager: IValueHostsManager): number | undefined
{
    const day1 = manager.getValueHost('Day1')?.getValue();
    const day2 = manager.getValueHost('Day2')?.getValue();
    const amount = manager.getValueHost('Amount')?.getValue();
    const discount = manager.getValueHost('Discount')?.getValue();
    if (typeof day1 !== 'boolean' || typeof day2 !== 'boolean' || (!day1 && !day2) ||
        typeof amount !== 'number' || !Number.isFinite(amount) ||
        typeof discount !== 'number' || !Number.isFinite(discount))
        return undefined;
    return amount - discount;
}
//ENDCAPTURE
