/**
 * Connects a separate Jivs manager to the simulated payment dialog.
 * The approval result is passed to the caller to update the order.
 */
import type { IValueHostsManager } from '@plblum/jivs-engine/build/Interfaces/ValueHostsManager';
import { ModelReader } from '@plblum/jivs-engine/build/ReaderWriter/Reader_classes';
import { ValueHostsManager } from '@plblum/jivs-engine/build/Validation/ValueHostsManager';
import { FormInstaller } from '@plblum/jivs-dom/build/FormInstaller/FormInstaller';
import { SimpleDomElementCollector } from '@plblum/jivs-dom/build/SimpleDom/SimpleDomElementCollector';
import { jivsServices } from './expoSetup';
import { PaymentFormRules, type PaymentData } from './PaymentModelRules';
import { PaymentSubmitter, processorFailure, submitPayment, type PaymentApproval } from './expoPaymentSubmission';
import type { ExpoText } from './expoText';

//CAPTURE:payment-dialog
// Give the dialog its own manager and submitter while sharing the application's services.
function createPaymentManager(): ValueHostsManager
{
    // Disable the rules cache before assigning this form's container identifier.
    const config = new PaymentFormRules(jivsServices).configure({ disableCache: true });
    config.containerIdentifier = '#expo-payment-form';
    const manager = new ValueHostsManager(config);
    manager.setSubmitter(new PaymentSubmitter());
    FormInstaller.install(manager, new SimpleDomElementCollector());
    manager.valuesInitialized();
    return manager;
}
//ENDCAPTURE

function paymentExample(name: string): PaymentData
{
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth();
    switch (name)
    {
        case 'approved':
            return { cardNumber: '4242424242424242', expiry: new Date(Date.UTC(year + 2, month, 1)), securityCode: '123' };
        case 'declined':
            return { cardNumber: '4000000000000002', expiry: new Date(Date.UTC(year + 2, month, 1)), securityCode: '123' };
        case 'invalidCard':
            return { cardNumber: '4242424242424243', expiry: new Date(Date.UTC(year + 2, month, 1)), securityCode: '123' };
        case 'expired':
            return { cardNumber: '4242424242424242', expiry: new Date(Date.UTC(year, month - 1, 1)), securityCode: '123' };
        default:
            throw new Error(`Unknown Expo payment example: ${ name }`);
    }
}

//CAPTURE:payment-dialog
// Connect the Order action to a separate payment manager and its modal form.
// Capture the order total when opening, then return an approved transaction through onApproved.
export function installExpoPayment(
    orderManager: IValueHostsManager,
    formArea: HTMLElement,
    text: ExpoText,
    onApproved: (approval: PaymentApproval) => void
): ValueHostsManager
{
    const dialog = formArea.querySelector<HTMLDialogElement>('#expo-payment-dialog')!;
    const form = formArea.querySelector<HTMLFormElement>('#expo-payment-form')!;
    const open = formArea.querySelector<HTMLButtonElement>('[data-expo-payment-open]')!;
    const submit = formArea.querySelector<HTMLButtonElement>('[data-expo-payment-submit]')!;
    const cancel = formArea.querySelector<HTMLButtonElement>('[data-expo-payment-cancel]')!;
    const buttons = formArea.querySelector<HTMLFieldSetElement>('[data-expo-payment-buttons]')!;
    const example = formArea.querySelector<HTMLSelectElement>('[data-expo-payment-example]')!;
    const status = formArea.querySelector<HTMLElement>('[data-expo-payment-processing]')!;
    const orderStatus = formArea.querySelector<HTMLElement>('[data-expo-payment-open-status]')!;
    const transactionId = orderManager.getFieldValueHost('TransactionId')!;

    const manager = createPaymentManager();
    const currentMonth = manager.getValueHost('CurrentMonth')!;
    const amount = manager.getFieldValueHost('Amount')!;

    let processing = false;

    function updateCurrentMonth(): void
    {
        const now = new Date();
        currentMonth.setValue(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)));
    }

    function clearProcessorIssues(): void
    {
        manager.clearExternalIssuesFound();
    }

    function setProcessing(value: boolean): void
    {
        // Prevent edits and dismissal while the simulated request is in flight.
        processing = value;
        buttons.disabled = value;
        example.disabled = value;
        for (const input of form.querySelectorAll<HTMLInputElement>('input'))
            input.readOnly = value;
        if (value)
            text.set(status, 'Expo.Text.PaymentProcessing', 'Processing simulated payment...');
        else
            text.clear(status);
        if (value)
            status.focus();
        else if (dialog.open)
            submit.focus();
    }

    function clearForm(): void
    {
        // Do not retain card data or old validation and processor messages after closing.
        for (const name of ['CardNumber', 'Expiry', 'SecurityCode'])
            manager.getFieldValueHost(name)!.setValue(null, { reset: true });
        manager.clearValidation();
        clearProcessorIssues();
        example.value = '';
        text.clear(status);
    }

    function closeDialog(): void
    {
        clearForm();
        dialog.close();
    }

    open.addEventListener('click', function ()
    {
        // A completed payment cannot be repeated; capture the current total for this transaction.
        const existingId = transactionId.getValue();
        if (typeof existingId === 'string' && existingId.trim())
        {
            window.alert(text.localize('Expo.Text.AlreadyPaid', 'You have already paid for this order.'));
            return;
        }
        const total = orderManager.getValueHost('TotalDue')!.getValue();
        if (typeof total !== 'number' || !Number.isFinite(total))
        {
            text.set(orderStatus, 'Expo.Text.SelectDayBeforePaying', 'Select at least one day before paying.');
            return;
        }
        text.clear(orderStatus);
        // Set the form-only ValueHost; its formatter and placeholder display the captured total.
        amount.setValue(total);
        updateCurrentMonth();
        dialog.showModal();
    });

    form.addEventListener('input', clearProcessorIssues);
    example.addEventListener('change', function ()
    {
        const name = example.value;
        example.value = '';
        clearProcessorIssues();
        updateCurrentMonth();
        // Demo-only quick fill reads card values, leaving the captured amount unchanged.
        new ModelReader(manager, paymentExample(name), {
            filter: (field) => field.getName() !== 'Amount'
        }).read();
    });
    cancel.addEventListener('click', closeDialog);
    dialog.addEventListener('cancel', function (event)
    {
        event.preventDefault();
        if (!processing)
            closeDialog();
    });
    document.addEventListener('keydown', function (event)
    {
        if (dialog.open && event.key === 'Escape')
        {
            event.preventDefault();
            if (!processing)
                closeDialog();
        }
    }, true);
    form.addEventListener('submit', function (event)
    {
        event.preventDefault();
        if (!processing)
            void processPayment();
    });

    async function processPayment(): Promise<void>
    {
        setProcessing(true);
        try
        {
            clearProcessorIssues();
            updateCurrentMonth();
            // Only approval updates the order; decline or failure leaves the dialog open for retry.
            const approval = await submitPayment(manager, amount.getValue());
            if (approval)
            {
                onApproved(approval);
                closeDialog();
            }
        }
        catch (error)
        {
            console.error('Simulated payment failed.', error);
            manager.addExternalIssueFound({
                errorCode: processorFailure,
                errorMessage: 'The simulated payment could not be completed. Try again.'
            }, false);
        }
        finally
        {
            setProcessing(false);
        }
    }
        return manager;
}
//ENDCAPTURE
