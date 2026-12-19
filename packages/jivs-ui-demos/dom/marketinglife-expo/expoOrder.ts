/**
 * Demo end-user guidance:
 * Purpose: connect the Expo Order tab to day selections, calculated totals,
 * and the simulated discount-code lookup.
 * Jivs-specific features: external issues, field validation, and stale async responses.
 * Key features: clears stale discounts immediately and ignores obsolete responses.
 */
import type { IValueHostsManager } from '@plblum/jivs-engine/build/Interfaces/ValueHostsManager';
import { ConditionType } from '@plblum/jivs-engine/build/Conditions/ConditionTypes';

type LookupStatus = 'idle' | 'pending' | 'resolved' | 'rejected';

export interface ExpoLookupState
{
    status: LookupStatus;
    code: string | null;
}

//CAPTURE:discount-code-lookup
export function installExpoOrderBehavior(manager: IValueHostsManager, formArea: HTMLElement): ExpoLookupState
{
    const targets = {
        code: manager.getFieldValueHost('DiscountCode'),
        discount: manager.getFieldValueHost('DiscountFromCode'),
        codeEditor: formArea.querySelector<HTMLInputElement>('[data-field="DiscountCode"][data-jivs-role="editor"]'),
        statusText: formArea.querySelector<HTMLElement>('[data-expo-code-status]')
    };
    if (!targets.code || !targets.discount || !targets.codeEditor || !targets.statusText)
        throw new Error('The Expo discount-code markup or ValueHosts are missing.');
    const { code, discount, codeEditor, statusText } = targets;

    const lookupState: ExpoLookupState = { status: 'idle', code: null };
    let lookupGeneration = 0;

    function clearStatusIssue(): void
    {
        manager.clearExternalIssuesFound({ group: 'Payment', skipCallback: true });
    }

    function setStatus(text: string): void
    {
        statusText.textContent = text;
    }

    async function lookUpCode(text: string, generation: number): Promise<void>
    {
        lookupState.status = 'pending';
        lookupState.code = text;
        setStatus('Checking code...');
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

        if (generation !== lookupGeneration || codeEditor.value !== text)
            return;

        if (response.success)
        {
            lookupState.status = 'resolved';
            lookupState.code = text;
            discount.setValue(response.value);
            setStatus('US$5 discount applied.');
            clearStatusIssue();
        }
        else
        {
            lookupState.status = 'rejected';
            lookupState.code = text;
            discount.setValue(0);
            setStatus('This discount code is not supported.');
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
        lookupGeneration++;
        lookupState.status = 'idle';
        lookupState.code = null;
        discount.setValue(0);
        clearStatusIssue();
        setStatus('');
    }

    function handleCodeChange(): void
    {
        const text = codeEditor.value.trim();
        code.validate({});
        if (!text)
        {
            lookupGeneration++;
            lookupState.status = 'idle';
            lookupState.code = null;
            discount.setValue(0);
            clearStatusIssue();
            setStatus('');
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

    return lookupState;
}
//ENDCAPTURE
