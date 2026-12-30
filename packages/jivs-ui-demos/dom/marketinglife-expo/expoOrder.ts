/**
 * Demo end-user guidance:
 * Purpose: connect the Expo Order tab to day selections, calculated totals,
 * and the simulated discount-code lookup.
 * Jivs-specific features: external issues, field validation, and stale async responses.
 * Key features: clears stale discounts immediately and ignores obsolete responses.
 */
import type { IValueHostsManager } from '@plblum/jivs-engine/build/Interfaces/ValueHostsManager';
import { ConditionType } from '@plblum/jivs-engine/build/Conditions/ConditionTypes';
import type { ExpoText } from './expoText';

/**
 * We maintain a global lookup state for the discount code to handle asynchronous responses correctly.
 * This object is attached to our Submitter, allowing its business logic to report errors related to the discount code lookup.
 */
export interface ExpoLookupState
{
    status: LookupStatus;
    code: string | null;
    currentText: string;
}

type LookupStatus = 'idle' | 'pending' | 'resolved' | 'rejected';

// The manager's Submitter and this tab behavior share the same application-level lookup state.
export const ExpoLookupStateInstance: ExpoLookupState = { status: 'idle', code: null, currentText: '' };

export function resetExpoLookupState(): void
{
    ExpoLookupStateInstance.status = 'idle';
    ExpoLookupStateInstance.code = null;
    ExpoLookupStateInstance.currentText = '';
}

//CAPTURE:discount-code-lookup
// The Discount Count field invokes a lookup for the discount code and updates the discount accordingly.
// It updates ExpoLookupStateInstance with the current text and status of the lookup.
// That process is asynchronous and may return after the user has edited the code again.
// So we have a state object globally defined in ExpoLookupStateInstance to track the current lookup.
// The DiscountCode editor triggers the lookup when its value changes.
export function installExpoOrderBehavior(manager: IValueHostsManager, formArea: HTMLElement, localizer: ExpoText): void
{
    const code = manager.getFieldValueHost('DiscountCode')!;
    const discount = manager.getFieldValueHost('DiscountFromCode')!;
    const codeEditor = formArea.querySelector<HTMLInputElement>('[data-field="DiscountCode"][data-jivs-role="editor"]')!;
    const statusText = formArea.querySelector<HTMLElement>('[data-expo-code-status]')!;

    const lookupState = ExpoLookupStateInstance;
    let lookupGeneration = 0;

    function clearStatusIssue(): void
    {
        manager.clearExternalIssuesFound({ group: 'Payment', skipCallback: true });
    }

    async function lookUpCode(text: string, generation: number): Promise<void>
    {
        if (text)
            text = text.trim();
        lookupState.status = 'pending';
        lookupState.code = text;
        lookupState.currentText = text;
        localizer.set(statusText, 'Expo.Text.CheckingCode', 'Checking code...');
        // DEMO: This delay and response stand in for an asynchronous API call.
        const response = await new Promise<{ success: true; value: number } |
            { success: false }>(function (resolve)
        {
            window.setTimeout(function ()
            {
                if (['EXPO5', 'LIFE5', 'SHOW5'].includes(text))
                    resolve({ success: true, value: 5 });
                else
                    resolve({ success: false });
            }, 600);
        });

        // Ignore a response if a later edit or lookup has made it stale.
        if (generation !== lookupGeneration || codeEditor.value.trim() !== text)
            return;

        if (response.success)
        {
            lookupState.status = 'resolved';
            lookupState.code = text;
            lookupState.currentText = text;
            discount.setValue(response.value);
            localizer.set(statusText, 'Expo.Text.DiscountApplied', 'US$5 discount applied.');
            clearStatusIssue();
        }
        else
        {
            lookupState.status = 'rejected';
            lookupState.code = text;
            lookupState.currentText = text;
            discount.setValue(0);
            localizer.set(statusText, 'Expo.Text.DiscountUnsupported', 'This discount code is not supported.');
            manager.addExternalIssueFound({
                valueHostName: 'DiscountCode',
                errorCode: ConditionType.RegExp,
                errorMessage: 'That is not a valid discount code.',
                summaryMessage: 'Discount code is unsupported.',
                doNotSave: true
            }, true);
        }
    }

    function handleCodeInput(): void
    {
        // An edit invalidates pending responses and removes the previous discount immediately.
        lookupGeneration++;
        lookupState.status = 'idle';
        lookupState.code = null;
        lookupState.currentText = codeEditor.value.trim();
        discount.setValue(0);
        clearStatusIssue();
        localizer.clear(statusText);
    }

    function handleCodeChange(): void
    {
        const text = codeEditor.value.trim();
        // Validate the local format before starting a lookup.
        code.validate({});
        if (!text)
        {
            lookupGeneration++;
            lookupState.status = 'idle';
            lookupState.code = null;
            lookupState.currentText = '';
            discount.setValue(0);
            clearStatusIssue();
            localizer.clear(statusText);
            return;
        }
        if (!code.isValid)
            return;
        if (lookupState.status !== 'idle' && lookupState.code === text)
            return;
        const generation = ++lookupGeneration;
        void lookUpCode(text, generation);
    }

    codeEditor.addEventListener('input', handleCodeInput);
    codeEditor.addEventListener('change', handleCodeChange);
}
//ENDCAPTURE
