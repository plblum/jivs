/**
 * Demo end-user guidance:
 * Purpose: connect registration-specific behavior to the Expo form.
 * Jivs-specific features: ValueHost change callbacks, enabler conditions, value reset, and ModelReader.
 * Key features: keeps the state row in sync with the country and loads demo registration examples.
 */
import type { IValueHostsManager } from '@plblum/jivs-engine/build/Interfaces/ValueHostsManager';
import { ModelReader } from '@plblum/jivs-engine/build/ReaderWriter/Reader_classes';
import type { RegistrationData } from './RegistrationModelRules';

//CAPTURE:field-state-visibility
export function installHomeStateBehavior(manager: IValueHostsManager, stateRow: HTMLElement): void
{
    const state = manager.getFieldValueHost('HomeState');
    if (!state || !manager.getFieldValueHost('HomeCountry'))
        throw new Error('The Expo home country or state field was not found.');

    const updateHomeState = (): void =>
    {
        stateRow.hidden = !state.isEnabled();
        if (stateRow.hidden)
            state.setValue(null, { overrideDisabled: true, reset: true });
    };

    const previousValueChanged = manager.onValueChanged;
    manager.onValueChanged = function (valueHost, oldValue)
    {
        previousValueChanged?.call(this, valueHost, oldValue);
        if (valueHost.getName() === 'HomeCountry')
            updateHomeState();
    };
    updateHomeState();
}
//ENDCAPTURE

//CAPTURE:registration-quick-fill
function loadRegistrationExample(name: string, manager: IValueHostsManager): void
{
    const example = registrationExamples[name];
    new ModelReader(manager, example, {
        filter: (valueHost) => registrationValueHosts.has(valueHost.getName())
    }).read();
}

type RegistrationExample = Pick<RegistrationData,
    'firstName' | 'lastName' | 'jobTitle' | 'homeCountry' | 'homeState' |
    'companyName' | 'companyEmail' | 'businessType' | 'role'>;

const registrationExamples: Record<string, RegistrationExample> = {
    us: {
        firstName: 'Alex',
        lastName: 'Rivera',
        jobTitle: 'Sales manager',
        homeCountry: 'United States',
        homeState: 'CA',
        companyName: 'Sunrise Market',
        companyEmail: 'alex@example.com',
        businessType: 'Retail sales',
        role: 'Sales / business development'
    },
    canada: {
        firstName: 'Morgan',
        lastName: 'Chen',
        jobTitle: 'Marketing specialist',
        homeCountry: 'Canada',
        homeState: null,
        companyName: 'Northstar Foods',
        companyEmail: 'morgan@example.com',
        businessType: 'Producer',
        role: 'Marketing'
    },
    invalidEmail: {
        firstName: 'Morgan',
        lastName: 'Chen',
        jobTitle: 'Marketing specialist',
        homeCountry: 'Canada',
        homeState: null,
        companyName: 'Northstar Foods',
        companyEmail: 'not-an-email',
        businessType: 'Producer',
        role: 'Marketing'
    },
    missingJobTitle: {
        firstName: 'Alex',
        lastName: 'Rivera',
        jobTitle: null,
        homeCountry: 'United States',
        homeState: 'CA',
        companyName: 'Sunrise Market',
        companyEmail: 'alex@example.com',
        businessType: 'Retail sales',
        role: 'Senior management'
    }
};

const registrationValueHosts = new Set([
    'FirstName', 'LastName', 'JobTitle', 'HomeCountry', 'HomeState',
    'CompanyName', 'CompanyEmail', 'BusinessType', 'Role'
]);

export function installRegistrationQuickFill(manager: IValueHostsManager, select: HTMLSelectElement): void
{
    select.addEventListener('change', () =>
    {
        const name = select.value;
        select.value = '';
        if (!Object.hasOwn(registrationExamples, name))
            throw new Error(`Unknown Expo registration example: ${ name }`);

        loadRegistrationExample(name, manager);
    });
}
//ENDCAPTURE
