/**
 * Demo end-user guidance:
 * Purpose: installs the reusable split Submit control and runs Expo submission attempts.
 * Jivs-specific features: Submission, ApiSubmitterBase, business-model issues, and ModelWriter.
 * Key features: validates all groups and applies payment and discount-lookup gates normally,
 * while demo-only paths send the current model directly to the simulated server.
 */
import { IssueType, type IExternalIssuesConverter, type IssueFound } from '@plblum/jivs-engine/build/Interfaces/Validation';
import type { IValueHostsManager } from '@plblum/jivs-engine/build/Interfaces/ValueHostsManager';
import type { ISubmission } from '@plblum/jivs-engine/build/Interfaces/Submitter';
import { ModelWriter } from '@plblum/jivs-engine/build/ReaderWriter/Writer_classes';
import { ExternalIssuesConverterBase } from '@plblum/jivs-engine/build/Validation/ExternalIssuesConverterBase';
import { ApiSubmitterBase } from '@plblum/jivs-engine/build/Workflows/ApiSubmitterBase';
import { mountSplitSubmitControl } from '../../src/demo-submit';
import type { RegistrationData } from './RegistrationModelRules';
import type { ExpoLookupState } from './expoOrder';
import { submitExpoRegistration, type ExpoServerError } from './expoServer';
import type { ExpoText } from './expoText';

//CAPTURE:submission-submitter
// This submitter handles Expo-specific business rules after Jivs validates and resolves the model.
// It must be attached to the ValueHostsManager using its `setSubmitter` method before submission attempts are made.
export class ExpoSubmitter extends ApiSubmitterBase
{
    public constructor(private readonly lookupState: ExpoLookupState)
    {
        super();
    }

    // Check the discount lookup after Jivs validates and resolves the model.
    // Payment approval is already covered by the shared model rules.
    protected override async validateBusinessModelWorker(
        submission: ISubmission, model: object): Promise<unknown | null>
    {
        const issues: IssueFound[] = [];
        // We have supplied an object representing the current lookup state in the constructor
        // It helps determine whether the discount lookup is still pending or unresolved.
        const lookupIsUnresolved = Boolean(this.lookupState.currentText) &&
            (this.lookupState.status !== 'resolved' || this.lookupState.code !== this.lookupState.currentText);
        if (this.lookupState.status === 'rejected')
        {
            issues.push({
                valueHostName: 'DiscountCode',
                errorCode: 'ExpoDiscountLookupRejected',
                errorMessage: 'That is not a valid discount code.',
                summaryMessage: 'Discount code is unsupported.'
            });
        }
        else if (this.lookupState.status === 'pending' || lookupIsUnresolved)
        {
            issues.push({
                valueHostName: 'DiscountCode',
                errorCode: 'ExpoDiscountLookupPending',
                errorMessage: 'Wait for the discount-code lookup to finish before submitting.',
                summaryMessage: 'Discount-code lookup is not complete.'
            });
        }
        return issues.length ? issues : null;
    }

    protected override createBusinessIssueConverter(): IExternalIssuesConverter | null
    {
        // validateBusinessModelWorker already returns business issues in Jivs IssueFound form.
        // You supply an IExternalIssuesConverter if your API returns issues in a different format.
        return null;
    }

    // Extract the API's native error list; the response converter maps it to Jivs issues.
    protected override async resolveResponse(
        submission: ISubmission, response: Response): Promise<unknown[] | null>
    {
        if (response.status !== 200)
            throw new Error('The simulated server request failed.');
        const body: unknown = await response.json();
        if (!body || typeof body !== 'object' || Array.isArray(body) || !('success' in body))
            throw new Error('The simulated server returned a malformed response.');
        if (body.success === true)
        {
            if (Object.keys(body).some((key) => !['success', 'recordId'].includes(key)) ||
                !('recordId' in body) || typeof body.recordId !== 'string' || !body.recordId.trim())
                throw new Error('The simulated server returned a malformed response.');
            return null;
        }
        if (body.success !== false ||
            Object.keys(body).some((key) => !['success', 'errors'].includes(key)) ||
            !('errors' in body) || !Array.isArray(body.errors) || !body.errors.length)
            throw new Error('The simulated server returned a malformed response.');
        const errors: ExpoServerError[] = [];
        for (const error of body.errors as unknown[])
        {
            if (!isExpoServerError(error) ||
                (error.valueHostName && !this.valueHostsManager?.getValidatorsValueHost(error.valueHostName)))
                throw new Error('The simulated server returned a malformed response.');
            errors.push(error);
        }
        return errors;
    }

    protected override createResponseIssuesConverter(): IExternalIssuesConverter
    {
        return new ExpoServerErrorsConverter();
    }
}

function isExpoServerError(error: unknown): error is ExpoServerError
{
    if (!error || typeof error !== 'object' || Array.isArray(error) ||
        !('message' in error) || typeof error.message !== 'string' || !error.message.trim())
        return false;
    if (Object.keys(error).some((key) => !['valueHostName', 'code', 'message'].includes(key)))
        return false;
    return (!('valueHostName' in error) ||
            (typeof error.valueHostName === 'string' && !!error.valueHostName.trim())) &&
        (!('code' in error) || (typeof error.code === 'string' && !!error.code.trim()));
}

/**
 * Converts server-side errors from the Expo API into Jivs IssueFound objects.
 * ExpoServerError -> IssueFound
 */
class ExpoServerErrorsConverter extends ExternalIssuesConverterBase
{
    protected override toIssuesFound(errors: Array<ExpoServerError>): IssueFound[]
    {
        return errors.map((error: ExpoServerError) =>
        {
            return {
                valueHostName: error.valueHostName,
                errorCode: error.code,
                errorMessage: error.message,
                type: IssueType.Validation
            };
        });
    }
}
//ENDCAPTURE

//CAPTURE:submission-workflow
type ExpoSubmissionMode = 'normal' | 'bypass' | 'payment' | 'input' | 'database';

// This function is invoked by anything that needs to start a submission attempt.
// See the installExpoSubmission function for how this is wired into the UI.
async function submitExpoAttempt(manager: IValueHostsManager,
    mode: ExpoSubmissionMode,   // this is specific for purposes of the demo
    status: HTMLElement,
    confirmation: HTMLElement,
    serverError: HTMLElement,
    text: ExpoText): Promise<void>
{
    serverError.hidden = true;
    confirmation.hidden = true;
    text.clear(confirmation.querySelector<HTMLElement>('[data-expo-submit-confirmation-message]')!);
    text.clear(confirmation.querySelector<HTMLElement>('[data-expo-submit-confirmation-id]')!);
    confirmation.querySelector<HTMLElement>('[data-expo-submit-confirmation-id]')!.hidden = true;

    // ValueHostsManager must be setup like this: manager.setSubmitter(new ExpoSubmitter(ExpoLookupStateInstance));
    // One ExpoSubmitter instance is shared by all attempts to submit
    // ensuring that only one submission is processed at a time.
    const submission = manager.startSubmission<RegistrationData>();
    let response: Response | undefined;
    try
    {
        if (!submission.canProceed)
        {
            text.set(status, 'Expo.Text.SubmissionInProgress', 'Another submission is already in progress.');
            return;
        }

        if (mode !== 'bypass')
        {
            // This validates every group, resolves the model, and runs Expo's normal business gates.
            await submission.tryResolveValidatedModel();
            if (!submission.canProceed)
            {
                text.set(status, 'Expo.Text.SubmissionStopped', 'Submission stopped before sending to the server.');
                return;
            }
        }
        else
        {
            // This demo alternative deliberately skips client submission validation and writes current values.
            manager.clearExternalIssuesFound();
            const model: RegistrationData = { day1: false, day2: false };
            new ModelWriter(manager, model).write();
            submission.model = model;
        }

        // Demo only: alter the outgoing model to provoke a server response. The form is unchanged.
        if (mode === 'payment')    // The payment service rejects IDs that do not start with "DEMO".
            submission.model.transactionId = submission.model.transactionId?.replace(/^DEMO/, 'TEST');
        else if (mode === 'input')  // Send a string where the model expects a number.
            submission.model.discountFromCode = 'abc' as unknown as number;
        else if (mode === 'database')   // This company name makes the simulated database fail.
            submission.model.companyName = 'BAD';

        // Make the API call (simulated in this demo)
        text.set(status, 'Expo.Text.CallingApi', 'Calling the simulated API...');
        response = await submitExpoRegistration(submission.model);
        // Jivs applies server validation issues before this code decides whether the attempt succeeded.
        await submission.applyResponse(response);
        if (submission.canProceed)
        {
            text.set(status, 'Expo.Text.ApiAccepted', 'The simulated API accepted the registration.');
            text.set(confirmation.querySelector<HTMLElement>('[data-expo-submit-confirmation-message]')!,
                'Expo.Text.RegistrationAccepted', 'The simulated registration and order were accepted.');
            const transactionId = submission.model.transactionId;
            if (typeof transactionId === 'string' && transactionId)
            {
                const idElement = confirmation.querySelector<HTMLElement>(
                    '[data-expo-submit-confirmation-id]')!;
                text.set(idElement, 'Expo.Text.ConfirmationTransaction', 'Transaction ID: {transactionId}', { transactionId });
                idElement.hidden = false;
            }
            confirmation.hidden = false;
        }
        else
        {
            text.set(status, 'Expo.Text.ApiRejected',
                'The simulated API rejected the registration and sent validation issues to Jivs.');
        }
    }
    catch (error)
    {
        submission.applyError(error);
        // The status code is shown for the demo, to distinguish the simulated failures.
        if (response && !response.ok)
            text.set(status, 'Expo.Text.ApiErrorHttp', 'The simulated API reported an operational error (HTTP {status}).',
                { status: String(response.status) });
        else
            text.set(status, 'Expo.Text.ApiError', 'The simulated API reported an operational error.');
        // Demo only: reveal the server's message. A real application should not show it to the user.
        if (response && !response.ok)
        {
            const body = await response.clone().json() as { errors: ExpoServerError[] };
            serverError.querySelector<HTMLElement>(
                '[data-expo-submit-server-error-message]')!.textContent =
                body.errors.map((item) => item.message).join(' ');
            serverError.hidden = false;
        }
    }
    finally
    {
        submission.finish();
    }
}
//ENDCAPTURE

//CAPTURE:submission-ui
// Connects the UI's submit button to the Expo submission logic.
// Effectively it has our Submit button call the `submitExpoAttempt` function with the appropriate mode and status element.
export function installExpoSubmission(manager: IValueHostsManager, formArea: HTMLElement, text: ExpoText): void
{
    const form = formArea.querySelector<HTMLFormElement>('#expo-form')!;
    const submitHost = formArea.querySelector<HTMLElement>('[data-demo-split-submit]')!;
    const status = formArea.querySelector<HTMLElement>('[data-expo-submit-status]')!;
    const confirmation = formArea.querySelector<HTMLElement>(
        '[data-expo-submit-confirmation]')!;
    const serverError = formArea.querySelector<HTMLElement>(
        '[data-expo-submit-server-error]')!;

    // The shared shell control supplies the normal action and the immediate demo alternatives.
    const control = mountSplitSubmitControl(submitHost, {
        alternatives: [
            { value: 'bypass', label: 'Bypass client validation' },
            { value: 'payment', label: 'Simulate payment server rejection (validation error)' },
            { value: 'input', label: 'Simulate illegal input (HTTP 400)' },
            { value: 'database', label: 'Simulate database error (HTTP 500)' }
        ]
    });
    const labels = [
        { value: 'normal', key: 'Submit', fallback: 'Submit' },
        { value: 'bypass', key: 'SubmitBypass', fallback: 'Bypass client validation' },
        { value: 'payment', key: 'SubmitPaymentRejection', fallback: 'Simulate payment server rejection (validation error)' },
        { value: 'input', key: 'SubmitIllegalInput', fallback: 'Simulate illegal input (HTTP 400)' },
        { value: 'database', key: 'SubmitDatabaseError', fallback: 'Simulate database error (HTTP 500)' }
    ];
    for (const label of labels)
    {
        const button = control.element.querySelector<HTMLButtonElement>(`button[value="${ label.value }"]`);
        if (!button)
            throw new Error(`The Expo submit option ${ label.value } is missing.`);
        text.set(button, `Expo.Text.${ label.key }`, label.fallback);
    }
    const summary = control.details.querySelector<HTMLElement>('summary');
    if (!summary)
        throw new Error('The Expo submit options summary is missing.');
    text.setAttribute(summary, 'aria-label', 'Expo.Text.MoreSubmitOptions', 'More submit options');
    form.addEventListener('submit', (event) =>
    {
        event.preventDefault();
        const submitter = event.submitter;
        const mode = submitter instanceof HTMLButtonElement ? submitter.value : 'normal';
        if (mode !== 'normal' && mode !== 'bypass' && mode !== 'payment' &&
            mode !== 'input' && mode !== 'database')
        {
            text.set(status, 'Expo.Text.UnknownSubmissionMode', 'Unknown submission mode: {mode}.', { mode });
            return;
        }
        void submitExpoAttempt(manager, mode, status, confirmation, serverError, text);
    });
}
//ENDCAPTURE
