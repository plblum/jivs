/**
 * Demo end-user guidance:
 * Purpose: starts the MarketingLife Expo page and reports setup or loading failures visibly.
 * Jivs-specific features: application-wide Jivs services, Demo Shell initialization, and visible
 * initialization status.
 * Key features: loads the separate demo content, creates the shared Jivs setup, and owns only
 * page startup and error reporting.
 */
import '@plblum/jivs-dom/assets/jivs-dom.css';
import 'tippy.js/dist/tippy.css';
import './expo.css';

import Prism from 'prismjs';
import { html_beautify } from 'js-beautify';
import { ValueHostsManager } from '@plblum/jivs-engine/build/Validation/ValueHostsManager';
import { extractCapturedTypeScript, loadDemoShell } from '../../src/demo-shell';
import { createExpoJivsServices, setupValueHostsManager } from './expoSetup';
import { installHomeStateBehavior, installRegistrationQuickFill } from './expoRegistration';
import { installExpoOrderBehavior } from './expoOrder';

// NOTE: the ?raw parameter is associated with Vite
// and tells Vite to import the file content as a raw string rather than executing it as a module.
import setupCode from './expoSetup.ts?raw';
import servicesCode from './createJivsServices.ts?raw';
import rulesCode from './RegistrationModelRules.ts?raw';
import formRulesCode from './ExpoFormRules.ts?raw';
import emailConditionCode from './EmailAddressDataType.ts?raw';
import pageCode from './expo.ts?raw';
import registrationCode from './expoRegistration.ts?raw';
import orderCode from './expoOrder.ts?raw';

function installRegistrationTabs(manager: ValueHostsManager, formArea: HTMLElement): void
{
    const tabs = Array.from(formArea.querySelectorAll<HTMLButtonElement>('[data-expo-tab]'));
    const panels = Array.from(formArea.querySelectorAll<HTMLElement>('[data-expo-panel]'));

    async function activateTab(tabName: 'registration' | 'order', fromKeyboard = false): Promise<void>
    {
        const currentTab = tabs.find((tab) => tab.getAttribute('aria-selected') === 'true');
        const currentName = currentTab?.dataset.expoTab;
        if (currentName === tabName)
            return;
        //CAPTURE:tab-groups
        if (currentName === 'registration' || currentName === 'order')
        {
            const state = await manager.validate({ group: currentName === 'registration' ? 'Contact' : 'Payment' });
            if (state.doNotSave || state.asyncProcessing)
                return;
        }
        //ENDCAPTURE

        for (const tab of tabs)
        {
            const selected = tab.dataset.expoTab === tabName;
            tab.setAttribute('aria-selected', String(selected));
            tab.tabIndex = selected ? 0 : -1;
        }
        for (const panel of panels)
            panel.hidden = panel.dataset.expoPanel !== tabName;
        const selectedTab = tabs.find((tab) => tab.dataset.expoTab === tabName);
        if (fromKeyboard)
            selectedTab?.focus();
    }

    for (const tab of tabs)
    {
        tab.addEventListener('click', () =>
        {
            const tabName = tab.dataset.expoTab;
            if (tabName === 'registration' || tabName === 'order')
                void activateTab(tabName);
        });
        tab.addEventListener('keydown', (event) =>
        {
            const index = tabs.indexOf(tab);
            if (event.key === 'ArrowRight' || event.key === 'ArrowLeft')
            {
                event.preventDefault();
                const direction = event.key === 'ArrowRight' ? 1 : -1;
                const nextIndex = (index + direction + tabs.length) % tabs.length;
                const tabName = tabs[nextIndex].dataset.expoTab;
                if (tabName === 'registration' || tabName === 'order')
                    void activateTab(tabName, true);
            }
        });
    }
}

function reportError(target: HTMLElement, error: unknown): void
{
    console.error(error);
    target.textContent = error instanceof Error ? error.message : String(error);
    target.setAttribute('role', 'alert');
}

async function start(): Promise<void>
{
    const root = document.querySelector<HTMLElement>('#demo-root');
    if (!root)
        throw new Error('Demo shell root was not found.');

    try
    {
        // DEMO: Create the application-wide Jivs services once. Managers and rules added later
        // share this instance rather than creating or replacing data-type registrations.
        // 1. Calls createJivsServices() function
        // 2. retains the JivsServices instance on the global jivsServices
        // 3. Expands the default services and localized text
        createExpoJivsServices();

        const formArea = await loadDemoShell(root, new URL('./content.html', import.meta.url));
        const status = formArea.querySelector<HTMLElement>('[data-expo-status]');
        if (!status)
            throw new Error('The Expo content is missing its status element.');
        const registration = formArea.querySelector<HTMLElement>('[data-expo-panel="registration"]');
        const stateRow = registration?.querySelector<HTMLElement>('[data-jivs-role="container"][data-field="HomeState"]');
        const quickFill = registration?.querySelector<HTMLSelectElement>('[data-expo-registration-example]');
        const attendeeHtml = root.querySelector<HTMLElement>('[data-expo-attendee-html]');
        const order = formArea.querySelector<HTMLElement>('[data-expo-panel="order"]');
        const orderHtml = root.querySelector<HTMLElement>('[data-expo-order-html]');
        if (!registration || !stateRow || !quickFill || !attendeeHtml || !order || !orderHtml)
            throw new Error('The Expo registration markup or documentation is missing.');
        const example = registration.cloneNode(true) as HTMLElement;
        example.querySelectorAll('jivs-demo-hint').forEach((hint) => hint.remove());
        example.querySelector('[data-expo-quick-fill-control]')?.remove();
        attendeeHtml.textContent = html_beautify(example.outerHTML, { indent_size: 2, wrap_line_length: 100 });
        Prism.highlightElement(attendeeHtml);
        const orderExample = order.cloneNode(true) as HTMLElement;
        orderExample.querySelectorAll('jivs-demo-hint').forEach((hint) => hint.remove());
        orderExample.removeAttribute('hidden');
        orderHtml.textContent = html_beautify(orderExample.outerHTML, { indent_size: 2, wrap_line_length: 100 });
        Prism.highlightElement(orderHtml);
        const dayFields = orderExample.querySelector<HTMLElement>('.expo-order-days');
        const dayFieldsHtml = root.querySelector<HTMLElement>('[data-expo-day-html]');
        if (!dayFields || !dayFieldsHtml)
            throw new Error('The Expo event-day HTML example is missing.');
        dayFieldsHtml.textContent = html_beautify(dayFields.outerHTML, { indent_size: 2, wrap_line_length: 100 });
        Prism.highlightElement(dayFieldsHtml);
        const fields = [
            { name: 'FirstName', topic: 'field-first-name' },
            { name: 'LastName', topic: 'field-last-name' },
            { name: 'JobTitle', topic: 'field-job-title' },
            { name: 'HomeCountry', topic: 'field-home-country' },
            { name: 'HomeState', topic: 'field-home-state' },
            { name: 'CompanyName', topic: 'field-company-name' },
            { name: 'CompanyEmail', topic: 'field-company-email' },
            { name: 'BusinessType', topic: 'field-business-type' },
            { name: 'Role', topic: 'field-role' }
        ];
        for (const field of fields)
        {
            const container = example.querySelector<HTMLElement>(
                `[data-jivs-role="container"][data-field="${ field.name }"]`);
            const target = root.querySelector<HTMLElement>(`[data-expo-field-html="${ field.name }"]`);
            if (!container || !target)
                throw new Error(`The Expo field HTML example for ${ field.name } is missing.`);
            target.textContent = html_beautify(container.outerHTML, { indent_size: 2, wrap_line_length: 100 });
            Prism.highlightElement(target);
        }
        const discountContainer = orderExample.querySelector<HTMLElement>(
            '[data-jivs-role="container"][data-field="DiscountCode"]');
        const discountTarget = root.querySelector<HTMLElement>(
            '[data-expo-field-html="DiscountCode"]');
        if (!discountContainer || !discountTarget)
            throw new Error('The Expo discount-code field HTML example is missing.');
        discountTarget.textContent = html_beautify(discountContainer.outerHTML,
            { indent_size: 2, wrap_line_length: 100 });
        Prism.highlightElement(discountTarget);
        // DEMO: Set up the ValueHostsManager and attach the UI elements to Jivs via SimpleDom
        const manager = setupValueHostsManager();

        installHomeStateBehavior(manager, stateRow);
        installRegistrationQuickFill(manager, quickFill);
        installExpoOrderBehavior(manager, formArea);
        installRegistrationTabs(manager, formArea);

        const examples = [
            { selector: '[data-expo-loading-code]', source: setupCode, topic: 'loading' },
            { selector: '[data-expo-rules-code]', source: rulesCode, topic: 'rules' },
            { selector: '[data-expo-form-rules-code]', source: formRulesCode, topic: 'form-rules' },
            { selector: '[data-expo-form-labels-code]', source: formRulesCode, topic: 'form-labels' },
            { selector: '[data-expo-cultures-code]', source: servicesCode, topic: 'localization' },
            { selector: '[data-expo-messages-code]', source: setupCode, topic: 'localization' },
            ...fields.map((field) => ({
                selector: `[data-expo-field-rules="${ field.name }"]`, source: rulesCode, topic: field.topic
            })),
            ...fields.filter((field) => field.name === 'HomeCountry' || field.name === 'HomeState')
                .map((field) => ({
                    selector: `[data-expo-field-adaptation="${ field.name }"]`,
                    source: formRulesCode, topic: field.topic
                })),
            ...fields.filter((field) => ['HomeCountry', 'HomeState', 'CompanyEmail'].includes(field.name))
                .map((field) => ({
                    selector: `[data-expo-field-setup="${ field.name }"]`, source: setupCode, topic: field.topic
                })),
            { selector: '[data-expo-email-condition]', source: emailConditionCode, topic: 'field-company-email' },
            { selector: '[data-expo-state-visibility]', source: registrationCode, topic: 'field-state-visibility' },
            { selector: '[data-expo-registration-quick-fill]', source: registrationCode, topic: 'registration-quick-fill' },
            { selector: '[data-expo-day-rules]', source: rulesCode, topic: 'order-days' },
            { selector: '[data-expo-tab-validation]', source: pageCode, topic: 'tab-groups' },
            { selector: '[data-expo-discount-code-rules]', source: formRulesCode, topic: 'field-discount-code' },
            { selector: '[data-expo-discount-code-lookup]', source: orderCode, topic: 'discount-code-lookup' }
        ];
        for (const example of examples)
        {
            const element = root.querySelector<HTMLElement>(example.selector);
            const source = extractCapturedTypeScript(example.source, example.topic);
            if (!element || !source)
                throw new Error(`The Expo documentation example ${ example.selector } is missing.`);
            element.textContent = source;
            Prism.highlightElement(element);
        }

        status.textContent = 'MarketingLife Expo loaded.';
        status.setAttribute('role', 'status');
    }
    catch (error)
    {
        const message = document.createElement('p');
        root.replaceChildren(message);
        reportError(message, error);
    }
}

void start();
