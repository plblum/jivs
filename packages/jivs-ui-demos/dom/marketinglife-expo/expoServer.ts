/**
 * Demo end-user guidance:
 * Purpose: simulates the local server that receives the Expo registration and order.
 * Jivs-specific features: ModelReader, shared model rules, and ValueHostsManager validation.
 * Key features: validates native model values with the application-wide services and
 * returns server validation issues in a fetch-style response.
 */
import type { MessageText } from '@plblum/jivs-engine/build/Interfaces/TokenResolverService';
import { IssueType } from '@plblum/jivs-engine/build/Interfaces/Validation';
import { ModelReader } from '@plblum/jivs-engine/build/ReaderWriter/Reader_classes';
import { ValueHostsManager } from '@plblum/jivs-engine/build/Validation/ValueHostsManager';
import { RegistrationModelRules, type RegistrationData } from './RegistrationModelRules';
import { jivsServices } from './expoSetup';

//CAPTURE:submission-api-call
// A stand-in for a server request that validates the Expo registration and order.
// Normally you would expect to see a call with fetch() to send the registration data to a server.
// This function still returns a fetch-style Response object with server validation issues or other errors.
export async function submitExpoRegistration(
    model: RegistrationData, simulateFailure = false): Promise<Response>
{
    // Stand in for a request delay; this function does not make a network call or save data.
    await new Promise<void>((resolve) => window.setTimeout(resolve, 500));
    if (simulateFailure)
        return Response.json({ errors: [] }, { status: 500 });
    // create a Request with json of model and send it to the serverHandler
    const request = new Request('', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(model)
    });

    return await serverHandler(request);
}
//ENDCAPTURE

//CAPTURE:submission-server
// Emulates the server-side handling of an Expo registration submission.
// You will see the reuse of Jivs with the model described by RegistrationModelRules here.
// This is very similar to the idea of using Jivs in Node.js itself.
// However, we intend to return errors in the format of ExpoServerError[] within an ExpoServerResponse.
async function serverHandler(request: Request): Promise<Response>
{
    const rules = new RegistrationModelRules(jivsServices); // jivsServices is a global maintained by the server
    const manager = new ValueHostsManager(rules.configure());
    try
    {
        // The request contains native values, so ModelReader does not parse editor text again.
        const model: RegistrationData = await request.json();
        new ModelReader(manager, model).read();
        // Validate the model
        await manager.validate();

        // Business logic validation
        // The payment service is simulated; a real service would verify the transaction itself.
        if (!manager.doNotSave && model.transactionId &&
            !await verifyExpoTransaction(model.transactionId))
        {
            manager.addExternalIssueFound({
                valueHostName: 'TransactionId',
                errorMessage: 'The payment service could not verify the transaction ID.',
                errorCode: 'ExpoTransactionNotVerified',
                type: IssueType.Validation
            }, true);
        }

        if (!manager.doNotSave)
            await mockSaveToDatabase(model);
    /*
    // This is how we would code up for node.js...
            let payload = manager.toValidationPayload(null);
            return Response.json({
                jivsIssues: payload // in this demo, we use null to mean no errors
            });
    */
        // Include both shared-rule issues and any issue added by the payment check.
        // Pretend our errors were generated in the ExpoServerError format for the purposes of this demo.
        const errors: ExpoServerError[] = (manager.getIssuesFound() ?? []).map((issue) => ({
            field: issue.valueHostName,
            code: issue.errorCode,
            message: messageText(issue.errorMessage)
        }));

        return Response.json({ errors });
    }
    catch (error)
    {
        console.error('Simulated server failed.', error);
        let message = error instanceof Error ? error.message : String(error);
/*           
            // This is how we would code up for node.js...
            manager.addExternalIssueFound({
                errorMessage: message,
                errorCode: 'DatabaseError',
                type: IssueType.Failure
            }, false);
            let payload = manager.toValidationPayload(null);    // will contain the external issue found
            return Response.json({
                jivsIssues: payload
            });
*/         
        return Response.json({ errors: [{ message }] }, { status: 500 });
    }
    finally
    {
        manager.dispose();
    }
}

export interface ExpoServerError
{
    field?: string;
    code?: string;
    message: string;
}

export interface ExpoServerResponse
{
    errors: ExpoServerError[];
}

function messageText(message: MessageText): string
{
    return typeof message === 'string'
        ? message
        : message.map((part) => part.text ?? part.formatted ?? '').join('');
}

async function verifyExpoTransaction(transactionId: string): Promise<boolean>
{
    // This fake service checks a pattern, not an actual payment.
    await new Promise<void>((resolve) => setTimeout(resolve, 200));
    return /^DEMO[a-z0-9]{10}(?![\s\S])/.test(transactionId);
}

function mockSaveToDatabase(data: RegistrationData): Promise<void>
{
    // Simulate saving to a database with a delay.
    return new Promise((resolve) => setTimeout(resolve, 100));
}

//ENDCAPTURE
