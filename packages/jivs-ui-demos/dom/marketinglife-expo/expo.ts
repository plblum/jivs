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
import { createExpoJivsServices, setupJivsForRegistrationForm } from './expoSetup';
import { createEmptyRegistrationData } from './RegistrationModelRules';
import { installHomeStateBehavior, installRegistrationQuickFill } from './expoRegistration';
import { installExpoOrderBehavior, resetExpoLookupState } from './expoOrder';
import { installExpoPayment } from './expoPayment';
import { installExpoSubmission } from './expoSubmission';
import { ExpoText } from './expoText';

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
import paymentCode from './expoPayment.ts?raw';
import paymentRulesCode from './PaymentModelRules.ts?raw';
import paymentPresentationsCode from './expoPaymentPresentations.ts?raw';
import paymentSubmissionCode from './expoPaymentSubmission.ts?raw';
import submissionCode from './expoSubmission.ts?raw';
import serverCode from './expoServer.ts?raw';
import jivsDomSetupCode from '../../src/jivs-setup/configureJivsDom.ts?raw';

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
            const state = await manager.validate({ group: currentName === 'registration' ? 'Contact' : 'Order' });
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

function installExpoCultureSwitch(
    mainManager: ValueHostsManager,
    paymentManager: ValueHostsManager,
    formArea: HTMLElement,
    text: ExpoText
): void
{
    const buttons = Array.from(formArea.querySelectorAll<HTMLButtonElement>('[data-expo-culture]'));
    const status = formArea.querySelector<HTMLElement>('[data-expo-culture-status]');
    if (!status)
        throw new Error('The Expo culture status element is missing.');

    for (const button of buttons)
    {
        button.addEventListener('click', function ()
        {
            const cultureId = button.dataset.expoCulture;
            if (!cultureId)
                throw new Error('The Expo culture button is missing its culture identifier.');

            cultureChanged(mainManager, paymentManager, cultureId);
            text.refresh();

            for (const item of buttons)
                item.setAttribute('aria-pressed', String(item === button));
            text.set(status, 'Expo.Text.CultureChanged', 'Demo culture changed to {culture}.', { culture: cultureId });
        });
    }
}

//CAPTURE:localization-switch
// This demo's language buttons each have a Culture ID in their data-expo-culture attribute.
// The UI code that intercepts clicks eventually uses this to ensure that both ValueHostsManagers switch to the selected culture.
function cultureChanged(mainManager: ValueHostsManager, paymentManager: ValueHostsManager, cultureId: string): void
{
    const managers = [mainManager, paymentManager];
    if (managers.every((manager) => manager.behaviors.activeCultureId === cultureId))
        return;
    for (const manager of managers)
    {
        manager.behaviors.activeCultureId = cultureId;
        manager.services.domServices
            .getElementRegistry(manager)
            .cultureChanged();
    }
}
//ENDCAPTURE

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
        const registration = formArea.querySelector<HTMLElement>('[data-expo-panel="registration"]');
        const stateRow = registration?.querySelector<HTMLElement>('[data-jivs-role="container"][data-field="HomeState"]');
        const quickFill = formArea.querySelector<HTMLSelectElement>('[data-expo-registration-example]');
        const attendeeHtml = root.querySelector<HTMLElement>('[data-expo-registration-html]');
        const summary = formArea.querySelector<HTMLElement>(
            '[data-jivs-role="summary"][data-jivs-presentation="ExpoValidationSummary"]');
        const formElementsSummaryHtml = root.querySelector<HTMLElement>('[data-expo-form-elements-summary-html]');
        const summaryHtml = root.querySelector<HTMLElement>('[data-expo-registration-summary-html]');
        const orderSummaryHtml = root.querySelector<HTMLElement>('[data-expo-order-summary-html]');
        const order = formArea.querySelector<HTMLElement>('[data-expo-panel="order"]');
        const orderHtml = root.querySelector<HTMLElement>('[data-expo-order-html]');
        if (!registration || !stateRow || !quickFill || !attendeeHtml || !summary || !formElementsSummaryHtml ||
            !summaryHtml || !orderSummaryHtml || !order || !orderHtml)
            throw new Error('The Expo registration markup or documentation is missing.');
        for (const target of [formElementsSummaryHtml, summaryHtml, orderSummaryHtml])
        {
            target.textContent = html_beautify(summary.outerHTML, { indent_size: 2, wrap_line_length: 100 });
            Prism.highlightElement(target);
        }
        const example = registration.cloneNode(true) as HTMLElement;
        example.querySelectorAll('jivs-demo-hint').forEach((hint) => hint.remove());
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
        const paymentAmount = formArea.querySelector<HTMLElement>('[data-expo-payment-amount]');
        const paymentAmountHtml = root.querySelector<HTMLElement>('[data-expo-payment-amount-html]');
        if (!paymentAmount || !paymentAmountHtml)
            throw new Error('The Expo payment amount HTML example is missing.');
        paymentAmountHtml.textContent = html_beautify(paymentAmount.outerHTML, { indent_size: 2, wrap_line_length: 100 });
        Prism.highlightElement(paymentAmountHtml);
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
        const elementExample = example.querySelector<HTMLElement>(
            '[data-jivs-role="container"][data-field="CompanyEmail"]');
        const elementHtml = root.querySelector<HTMLElement>('[data-expo-element-html]');
        if (!elementExample || !elementHtml)
            throw new Error('The Expo field elements HTML example is missing.');
        elementHtml.textContent = html_beautify(elementExample.outerHTML, { indent_size: 2, wrap_line_length: 100 });
        Prism.highlightElement(elementHtml);
        const elementLabel = elementExample.querySelector<HTMLElement>('label');
        const elementLabelHtml = root.querySelector<HTMLElement>('[data-expo-element-label-html]');
        if (!elementLabel || !elementLabelHtml)
            throw new Error('The Expo field elements label example is missing.');
        elementLabelHtml.textContent = html_beautify(elementLabel.outerHTML, { indent_size: 2, wrap_line_length: 100 });
        Prism.highlightElement(elementLabelHtml);
        const labelExample = example.querySelector<HTMLElement>('label[data-field="FirstName"]');
        const labelHtml = root.querySelector<HTMLElement>('[data-expo-localization-label-html]');
        if (!labelExample || !labelHtml)
            throw new Error('The Expo localization label HTML example is missing.');
        labelHtml.textContent = html_beautify(labelExample.outerHTML, { indent_size: 2, wrap_line_length: 100 });
        Prism.highlightElement(labelHtml);
        const discountContainer = orderExample.querySelector<HTMLElement>(
            '[data-jivs-role="container"][data-field="DiscountCode"]');
        const discountTarget = root.querySelector<HTMLElement>(
            '[data-expo-field-html="DiscountCode"]');
        if (!discountContainer || !discountTarget)
            throw new Error('The Expo discount-code field HTML example is missing.');
        discountTarget.textContent = html_beautify(discountContainer.outerHTML,
            { indent_size: 2, wrap_line_length: 100 });
        Prism.highlightElement(discountTarget);
        const orderFields = [
            { name: 'Amount', topic: 'field-order-amount' },
            { name: 'Discount', topic: 'field-order-discount' },
            { name: 'TotalDue', topic: 'field-order-total' },
            { name: 'PaymentState', topic: 'field-order-payment-state' },
            { name: 'Paid', topic: 'field-order-paid' },
            { name: 'TransactionId', topic: 'field-order-transaction-id' }
        ];
        for (const field of orderFields)
        {
            const editor = orderExample.querySelector<HTMLElement>(
                `[data-jivs-role="editor"][data-field="${ field.name }"]`);
            const container = editor?.closest<HTMLElement>('.expo-amount, .expo-payment-status-item');
            const target = root.querySelector<HTMLElement>(`[data-expo-order-field-html="${ field.name }"]`);
            if (!container || !target)
                throw new Error(`The Expo order field HTML example for ${ field.name } is missing.`);
            target.textContent = html_beautify(container.outerHTML, { indent_size: 2, wrap_line_length: 100 });
            Prism.highlightElement(target);
        }
        // DEMO: Set up the ValueHostsManager and attach the UI elements to Jivs via SimpleDom
        resetExpoLookupState();
        
        const manager = setupJivsForRegistrationForm(createEmptyRegistrationData());
        const text = new ExpoText(manager);
        const localizedAttributes = [
            { selector: '.expo-language-switcher', key: 'DemoLanguage', fallback: 'Demo language' },
            { selector: '[data-expo-culture="en-US"]', key: 'English', fallback: 'English' },
            { selector: '[data-expo-culture="fr-US"]', key: 'French', fallback: 'French' },
            { selector: '[data-expo-culture="es-US"]', key: 'Spanish', fallback: 'Spanish' },
            { selector: '.expo-tab-list', key: 'FormSections', fallback: 'Expo form sections' },
            { selector: '.expo-order-amounts', key: 'OrderTotals', fallback: 'Order totals' },
            { selector: '.expo-payment-status', key: 'PaymentStatus', fallback: 'Payment status' }
        ];
        for (const item of localizedAttributes)
        {
            const element = formArea.querySelector<HTMLElement>(item.selector);
            if (!element)
                throw new Error(`The Expo element ${ item.selector } is missing.`);
            text.setAttribute(element, 'aria-label', `Expo.Text.${ item.key }`, item.fallback);
        }
        const paymentStateText = formArea.querySelector<HTMLElement>(
            '[data-jivs-role="editor"][data-field="PaymentState"]');
        if (!paymentStateText)
            throw new Error('The Expo payment state display is missing.');
        text.set(paymentStateText, 'Expo.Text.PaymentPending', 'Pending');

        installHomeStateBehavior(manager, stateRow);
        installRegistrationQuickFill(manager, quickFill);
        installExpoOrderBehavior(manager, formArea, text);
        //CAPTURE:payment-order-link
        // Install the separate payment dialog and supply the callback it invokes on approval.
        // manager is the main order manager, not the dialog's payment manager.
        const paymentManager = installExpoPayment(manager, formArea, text, function (approval)
        {
            // Card data remains in the dialog; only the approved transaction and amount reach the order.
            const paymentState = manager.getFieldValueHost('PaymentState')!;
            const transactionId = manager.getFieldValueHost('TransactionId')!;
            const paid = manager.getFieldValueHost('Paid')!;
            const paymentStatus = formArea.querySelector<HTMLElement>('[data-expo-payment-open-status]')!;
            // Store the amount actually sent to the processor, even if the order changes later.
            paymentState.setValue('approved');
            text.set(paymentStateText, 'Expo.Text.PaymentApproved', 'approved');
            paid.setValue(approval.amount);
            transactionId.setValue(approval.transactionId, { validate: true });
            // Lock the editors, not their ValueHosts, so validation and model output remain available.
            for (const name of ['Day1', 'Day2', 'DiscountCode'])
                formArea.querySelector<HTMLInputElement>(`[data-jivs-role="editor"][data-field="${ name }"]`)!.disabled = true;
            text.set(paymentStatus, 'Expo.Text.SimulatedPaymentApproved', 'Simulated payment approved.');
        });
        //ENDCAPTURE
        for (const element of formArea.querySelectorAll<HTMLElement>('[data-jivs-role="error"]'))
            text.setAttribute(element, 'aria-label', 'Expo.Text.ShowValidationErrors', 'Show validation errors');
        installExpoCultureSwitch(manager, paymentManager, formArea, text);
        installRegistrationTabs(manager, formArea);
        installExpoSubmission(manager, formArea, text);

        const examples = [
            { selector: '[data-expo-loading-services-code]', source: setupCode, topic: 'loading-services' },
            { selector: '[data-expo-loading-manager-code]', source: setupCode, topic: 'submission-manager-factory' },
            { selector: '[data-expo-registrationdata-code]', source: rulesCode, topic: 'registrationdata' },
            { selector: '[data-expo-rules-code]', source: rulesCode, topic: 'rules' },
            { selector: '[data-expo-form-rules-code]', source: formRulesCode, topic: 'form-rules' },
            { selector: '[data-expo-form-labels-code]', source: formRulesCode, topic: 'form-labels' },
            { selector: '[data-expo-cultures-code]', source: servicesCode, topic: 'localization' },
            { selector: '[data-expo-messages-code]', source: setupCode, topic: 'localization' },
            { selector: '[data-expo-culture-switch-code]', source: pageCode, topic: 'localization-switch' },
            { selector: '[data-expo-localization-label-rules]', source: formRulesCode, topic: 'field-first-name' },
            { selector: '[data-expo-localization-label-entry]', source: formRulesCode, topic: 'localization-label-entry' },
            { selector: '[data-expo-localization-label-registration]', source: formRulesCode, topic: 'localization-label-registration' },
            ...fields.map((field) => ({
                selector: `[data-expo-field-rules="${ field.name }"]`, source: rulesCode, topic: field.topic
            })),
            ...fields.map((field) => ({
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
            { selector: '[data-expo-day-adaptation]', source: formRulesCode, topic: 'order-days' },
            ...orderFields.map((field) => ({
                selector: `[data-expo-order-field-rules="${ field.name }"]`, source: rulesCode, topic: field.topic
            })),
            ...orderFields.map((field) => ({
                selector: `[data-expo-order-field-adaptation="${ field.name }"]`, source: formRulesCode, topic: field.topic
            })),
            ...orderFields.filter((field) => ['PaymentState', 'Paid', 'TransactionId'].includes(field.name))
                .map((field) => ({
                    selector: `[data-expo-order-field-update="${ field.name }"]`, source: pageCode, topic: 'payment-order-link'
                })),
            { selector: '[data-expo-element-label-rules]', source: formRulesCode, topic: 'field-company-email' },
            { selector: '[data-expo-default-presentations]', source: jivsDomSetupCode, topic: 'field-elements-default-presentations' },
            { selector: '[data-expo-indicators]', source: setupCode, topic: 'field-elements-indicators' },
            { selector: '[data-expo-jivs-dom]', source: jivsDomSetupCode, topic: 'services-jivs-dom' },
            { selector: '[data-expo-jivs-dom-option]', source: jivsDomSetupCode, topic: 'services-jivs-dom-option' },
            { selector: '[data-expo-jivs-dom-presentation]', source: setupCode, topic: 'services-jivs-dom-presentation' },
            { selector: '[data-expo-form-elements-presentation]', source: setupCode, topic: 'services-jivs-dom-presentation' },
            { selector: '[data-expo-form-elements-messages]', source: servicesCode, topic: 'form-elements-messages' },
            { selector: '[data-expo-jivs-dom-editor]', source: jivsDomSetupCode, topic: 'services-jivs-dom-editor' },
            { selector: '[data-expo-currency-formatter]', source: setupCode, topic: 'order-currency-formatter' },
            { selector: '[data-expo-currency-rules]', source: formRulesCode, topic: 'order-currency-rules' },
            { selector: '[data-expo-tab-validation]', source: pageCode, topic: 'tab-groups' },
            { selector: '[data-expo-discount-code-rules]', source: formRulesCode, topic: 'field-discount-code' },
            { selector: '[data-expo-discount-code-lookup]', source: orderCode, topic: 'discount-code-lookup' },
            { selector: '[data-expo-payment-rules]', source: paymentRulesCode, topic: 'payment-rules' },
            { selector: '[data-expo-payment-form-rules]', source: paymentRulesCode, topic: 'payment-form-rules' },
            { selector: '[data-expo-payment-services]', source: setupCode, topic: 'payment-services' },
            { selector: '[data-expo-payment-summary]', source: paymentPresentationsCode, topic: 'payment-summary' },
            { selector: '[data-expo-payment-transaction-models]', source: paymentSubmissionCode, topic: 'payment-transaction-models' },
            { selector: '[data-expo-payment-submission]', source: paymentSubmissionCode, topic: 'payment-submission' },
            { selector: '[data-expo-payment-dialog-code]', source: paymentCode, topic: 'payment-dialog' },
            { selector: '[data-expo-payment-order-link]', source: pageCode, topic: 'payment-order-link' },
            { selector: '[data-expo-order-payment-code]', source: pageCode, topic: 'payment-order-link' },
            { selector: '[data-expo-submission-workflow]', source: submissionCode, topic: 'submission-workflow' },
            { selector: '[data-expo-submission-api-call]', source: serverCode, topic: 'submission-api-call' },
            { selector: '[data-expo-submission-submitter]', source: submissionCode, topic: 'submission-submitter' },
            { selector: '[data-expo-submission-server]', source: serverCode, topic: 'submission-server' },
            { selector: '[data-expo-submission-manager-factory]', source: setupCode, topic: 'submission-manager-factory' },
            { selector: '[data-expo-submission-ui]', source: submissionCode, topic: 'submission-ui' }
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

    }
    catch (error)
    {
        const message = document.createElement('p');
        root.replaceChildren(message);
        reportError(message, error);
    }
}

void start();
