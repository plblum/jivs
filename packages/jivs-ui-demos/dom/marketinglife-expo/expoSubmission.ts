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
import { submitExpoRegistration, type ExpoServerError, type ExpoServerResponse } from './expoServer';

//CAPTURE:submission-submitter
// This submitter handles Expo-specific business rules after Jivs validates and resolves the model.
// It must be attached to the ValueHostsManager using its `setSubmitter` method before submission attempts are made.
export class ExpoSubmitter extends ApiSubmitterBase
{
    public constructor(private readonly lookupState: ExpoLookupState)
    {
        super();
    }

    // This demo has several business rules that must be checked after Jivs validates and resolves the model.
    // - Require payment approval
    // - Ensure discount lookup is resolved
    // Those that fail will create an IssueFound object for Jivs to show in the UI
    protected override async validateBusinessModelWorker(
        submission: ISubmission, model: object): Promise<unknown | null>
    {
        const registration = model as RegistrationData;
        const issues: IssueFound[] = [];
        // Require payment approval
        if (registration.paymentState !== 'approved')
        {
            issues.push({
                errorCode: 'ExpoPaymentRequired',
                errorMessage: 'Payment approval is required.',
                summaryMessage: 'Payment approval is required.'
            });
        }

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
        if (!response.ok)
            throw new Error('The simulated server request failed.');
        const body: unknown = await response.json();
        const serverResponse = body as ExpoServerResponse;
        return serverResponse.errors.length ? serverResponse.errors : null;
    }

    protected override createResponseIssuesConverter(): IExternalIssuesConverter
    {
        return new ExpoServerErrorsConverter();
    }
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
                valueHostName: error.field,
                errorCode: error.code,
                errorMessage: error.message,
                type: IssueType.Validation
            };
        });
    }
}
//ENDCAPTURE

//CAPTURE:submission-workflow
type ExpoSubmissionMode = 'normal' | 'bypass' | 'failure';

// This function is invoked by anything that needs to start a submission attempt.
// See the installExpoSubmission function for how this is wired into the UI.
async function submitExpoAttempt(manager: IValueHostsManager,
    mode: ExpoSubmissionMode,   // this is specific for purposes of the demo
    status: HTMLElement): Promise<void>
{
    // ValueHostsManager must be setup like this: manager.setSubmitter(new ExpoSubmitter(ExpoLookupStateInstance));
    // One ExpoSubmitter instance is shared by all attempts to submit
    // ensuring that only one submission is processed at a time.
    const submission = manager.startSubmission<RegistrationData>();
    try
    {
        if (!submission.canProceed)
        {
            status.textContent = 'Another submission is already in progress.';
            return;
        }

        if (mode === 'normal')
        {
            // This validates every group, resolves the model, and runs Expo's normal business gates.
            await submission.tryResolveValidatedModel();
            if (!submission.canProceed)
            {
                status.textContent = 'Submission stopped before sending to the server.';
                return;
            }
        }
        else
        {
            // Demo alternatives deliberately skip client submission validation and write current values.
            manager.clearExternalIssuesFound();
            const model: RegistrationData = { day1: false, day2: false };
            new ModelWriter(manager, model).write();
            submission.model = model;
        }

        // Make the API call (simulated in this demo)
        status.textContent = 'Calling the simulated API...';
        const response = await submitExpoRegistration(submission.model, mode === 'failure');
        // Jivs applies server validation issues before this code decides whether the attempt succeeded.
        await submission.applyResponse(response);
        status.textContent = submission.canProceed
            ? 'The simulated API accepted the registration.'
            : 'The simulated API rejected the registration and sent validation issues to Jivs.';
    }
    catch (error)
    {
        submission.applyError(error);
        status.textContent = 'The simulated API reported an operational error.';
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
export function installExpoSubmission(manager: IValueHostsManager, formArea: HTMLElement): void
{
    const form = formArea.querySelector<HTMLFormElement>('#expo-form')!;
    const submitHost = formArea.querySelector<HTMLElement>('[data-demo-split-submit]')!;
    const status = formArea.querySelector<HTMLElement>('[data-expo-submit-status]')!;

    // The shared shell control supplies the normal action and two immediate demo alternatives.
    mountSplitSubmitControl(submitHost, {
        alternatives: [
            { value: 'bypass', label: 'Bypass client validation' },
            { value: 'failure', label: 'Simulate server error' }
        ]
    });
    form.addEventListener('submit', (event) =>
    {
        event.preventDefault();
        const submitter = event.submitter;
        const mode = submitter instanceof HTMLButtonElement ? submitter.value : 'normal';
        if (mode !== 'normal' && mode !== 'bypass' && mode !== 'failure')
        {
            status.textContent = `Unknown submission mode: ${ mode }.`;
            return;
        }
        void submitExpoAttempt(manager, mode, status);
    });
}
//ENDCAPTURE
