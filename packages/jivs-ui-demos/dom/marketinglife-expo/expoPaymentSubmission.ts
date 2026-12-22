/**
 * Submits the payment model through Jivs and a simulated payment API.
 * The API uses fake data and never sends card details to a server.
 */
import type { ISubmission } from '@plblum/jivs-engine/build/Interfaces/Submitter';
import { IssueType, type IExternalIssuesConverter, type IssueFound } from '@plblum/jivs-engine/build/Interfaces/Validation';
import { ExternalIssuesConverterBase } from '@plblum/jivs-engine/build/Validation/ExternalIssuesConverterBase';
import { ValueHostsManager } from '@plblum/jivs-engine/build/Validation/ValueHostsManager';
import { ApiSubmitterBase } from '@plblum/jivs-engine/build/Workflows/ApiSubmitterBase';
import type { PaymentData } from './PaymentModelRules';

export const processorDeclined = 'ExpoPaymentDeclined';
export const processorFailure = 'ExpoPaymentFailure';

//CAPTURE:payment-transaction-models
// Only an approved transaction is returned to the order; card details stay in the dialog.
export interface PaymentApproval
{
    transactionId: string;
    amount: number;
}

type PaymentResponse = { approved: true; transactionId: string } | { approved: false };
//ENDCAPTURE

//CAPTURE:payment-submission
// Start a Jivs Submission for this payment. It validates and builds the model, while
// the application calls the API and asks the Submitter to process the response.
export async function submitPayment(manager: ValueHostsManager, amount: number): Promise<PaymentApproval | null>
{
    // A Submission owns the guard against overlapping attempts on this manager.
    const submission = manager.startSubmission<PaymentData>();
    try
    {
        if (!submission.canProceed)
            return null;
        // Validate the fields and build the model; do not call the API if preparation fails.
        await submission.tryResolveValidatedModel();
        if (!submission.canProceed)
            return null;

        try
        {
            const response = await payByCard(submission.model, amount);
            // Let the Submitter report response issues before deciding whether to update the order.
            await submission.applyResponse(response);
            if (submission.canProceed && response.approved)
                return { transactionId: response.transactionId, amount };
            return null;
        }
        catch (error)
        {
            console.error('Simulated payment failed.', error);
            // Convert an operational failure into the payment summary's retryable message.
            submission.applyError(error);
            return null;
        }
    }
    finally
    {
        // Release the guard on success, decline, failure, or a blocked attempt.
        submission.finish();
    }
}

// DEMO: This async function represents the payment API. It never contacts a server.
// The caller passes a validated card model and the amount captured when the dialog opened.
async function payByCard(model: PaymentData, amount: number): Promise<PaymentResponse>
{
    if (!model.cardNumber)
        throw new Error('The payment card number is missing.');
    await new Promise<void>((resolve) => window.setTimeout(resolve, 3000));
    return model.cardNumber === '4000000000000002'
        ? { approved: false }
        : { approved: true, transactionId: `DEMO${ Date.now().toString(36).padStart(10, '0').slice(-10) }` };
}

// ApiSubmitterBase prepares the model and applies the response. This subclass tells
// Jivs how this API reports a decline and how to turn operational errors into issues.
export class PaymentSubmitter extends ApiSubmitterBase
{
    // Field rules cover this model; there is no separate business-model validation.
    protected override validateBusinessModelWorker(): Promise<null>
    {
        return Promise.resolve(null);
    }

    protected override createBusinessIssueConverter(): null
    {
        return null;
    }

    protected override async resolveResponse(_submission: ISubmission, response: PaymentResponse): Promise<IssueFound[] | null>
    {
        // A decline becomes a model-level issue; approval has no issues.
        if (response.approved === false)
            return [{ errorCode: processorDeclined, errorMessage: 'The simulated payment was declined.' }];
        if (response.approved === true && response.transactionId?.trim())
            return null;
        throw new Error('The simulated payment response is invalid.');
    }

    // resolveResponse already returns IssueFound objects, so no response converter is needed.
    protected override createResponseIssuesConverter(): null
    {
        return null;
    }

    protected override createErrorIssueConverter(): IExternalIssuesConverter
    {
        return new PaymentFailureConverter();
    }
}

// Submitter.applyError uses this converter for API or response failures.
// It supplies a user-friendly processor issue without exposing the underlying error.
class PaymentFailureConverter extends ExternalIssuesConverterBase
{
    protected override toIssuesFound(): IssueFound[]
    {
        // Stop the current submission while leaving the button available for a new attempt.
        return [{
            errorCode: processorFailure,
            errorMessage: 'The simulated payment could not be completed. Try again.',
            type: IssueType.Failure,
            doNotSave: false
        }];
    }
}
//ENDCAPTURE
