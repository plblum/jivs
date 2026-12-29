/**
 * Demo end-user guidance:
 * Purpose: simulates the local server that receives the Expo registration and order.
 * Jivs-specific features: ModelReader, shared model rules, and ValueHostsManager validation.
 * Key features: validates native model values with the application-wide services and
 * returns server validation issues in a fetch-style response.
 */
import type { MessageText } from '@plblum/jivs-engine/build/Interfaces/TokenResolverService';
import { IssueType, type IssueFound } from '@plblum/jivs-engine/build/Interfaces/Validation';
import { ModelReader } from '@plblum/jivs-engine/build/ReaderWriter/Reader_classes';
import { ValueHostsManager } from '@plblum/jivs-engine/build/Validation/ValueHostsManager';
import { ModelValidatorsValueHostName } from '@plblum/jivs-engine/build/ValueHosts/ModelValidatorsValueHost';
import { RegistrationModelRules, type RegistrationData } from './RegistrationModelRules';
import { jivsServices } from './expoSetup';

//CAPTURE:submission-api-call
// A stand-in for a server request that validates the Expo registration and order.
// Normally you would expect to see a call with fetch() to send the registration data to a server.
// This function still returns a fetch-style Response object with server validation issues or other errors.
export async function submitExpoRegistration(model: RegistrationData): Promise<Response>
{
    // Stand in for a request delay; this function does not make a network call or save data.
    await new Promise<void>((resolve) => window.setTimeout(resolve, 500));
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
// However, we are emulating a standard set of operations you would write without Jivs.
// So you would replace Jivs with your own validation and business logic as needed.
// The response uses an Expo-specific contract rather than a Jivs validation payload.
async function serverHandler(request: Request): Promise<Response>
{
    const rules = new RegistrationModelRules(jivsServices); // jivsServices is a global maintained by the server
    const manager = new ValueHostsManager(rules.configure());
    try
    {
        // 1. Establish the model from the incoming request.
        const model: RegistrationData = await request.json();

        // Place that model's data into Jivs
        new ModelReader(manager, model).read();

        // 2. Validate the model
        const validation = await manager.validate();

        if (validation.doNotSave)
        {
            return generateResponseWithErrors(validation.issuesFound);
        }
        // 3. Perform business-specific checks if required.

        // For demo: we double-check the transaction ID with the payment service.
        // Emulating another external service check in verifyExpoTransaction.
        if (model.transactionId && !await verifyExpoTransaction(model.transactionId))
        {
            manager.addExternalIssueFound({
                valueHostName: 'TransactionId',
                errorMessage: 'The payment service could not verify the transaction ID.',
                errorCode: 'ExpoTransactionNotVerified',
                type: IssueType.Validation
            }, true);
            // Include the new issue rather than the earlier validation snapshot.
            return generateResponseWithErrors(manager.getIssuesFound());
        }

        // 4. Save the model to the database or other persistent storage.
        const databaseResult = await mockSaveToDatabase(model);
        if (!databaseResult.success)
        {
            // For demo, report the error into Jivs.
            manager.addExternalIssueFound({
                errorMessage: databaseResult.errorMessage ?? 'Database operation failed.',
                errorCode: databaseResult.errorCode?.toString() ?? 'DatabaseOperationFailed',
                type: IssueType.Failure
            }, true);
            return generateResponseWithErrors(manager.getIssuesFound());
        }

        // 5. Return a successful response
        return Response.json({ success: true, recordId: databaseResult.recordId! } satisfies ExpoServerResponse);
    }
    catch (error)
    {
        // 6. Handle unexpected server errors.
        console.error('Simulated server failed.', error);
        const message = error instanceof Error ? error.message : String(error);
        return Response.json({ success: false, errors: [{ message }] }, { status: 500 });
    }
    finally
    {
        manager.dispose();
    }
}

// Convert Jivs issues into the application's response format.
function generateResponseWithErrors(issues: IssueFound[] | null): Response
{
    const errors: ExpoServerError[] = (issues ?? []).map((issue) => ({
        valueHostName: issue.valueHostName === ModelValidatorsValueHostName
            ? undefined : issue.valueHostName ?? undefined,
        code: issue.errorCode,
        message: messageText(issue.errorMessage)
    }));
    let status = 200;  // OK. Validation errors the user can correct
    if (issues?.some((issue) => issue.type === IssueType.Failure))
        status = 500;  // INTERNAL_SERVER_ERROR
    else if (issues?.some((issue) => issue.type === IssueType.IllegalInput))
        status = 400;  // BAD_REQUEST. The request holds data that a valid client never sends
    return Response.json({ success: false, errors: errors } satisfies ExpoServerResponse, { status: status });
}

// Jivs retains messages in MessageText which can be either a string or an array of parts containing text or formatted content.
// Our application needs plain text messages, so we convert MessageText into a string.
function messageText(message: MessageText): string
{
    return typeof message === 'string'
        ? message
        : message.map((part) => part.text ?? part.formatted ?? '').join('');
}

// Emulates verifying an Expo transaction with a fake service.
// Returns true if the transaction ID matches the expected demo pattern, false otherwise.
async function verifyExpoTransaction(transactionId: string): Promise<boolean>
{
    // This fake service checks a pattern, not an actual payment.
    await new Promise<void>((resolve) => setTimeout(resolve, 200));
    return /^DEMO[a-z0-9]{10}(?![\s\S])/.test(transactionId);
}

// Emulates saving registration data to a database with a fake service.
// Returns a simulated database operation response.
function mockSaveToDatabase(model: RegistrationData): Promise<DatabaseOperationResponse>
{
    // Simulate saving to a database and returning a record identifier.
    // To simulate a database operation failure, pass model.companyName as 'BAD'.
    const response: DatabaseOperationResponse = model.companyName === 'BAD'
        ? { success: false, errorMessage: 'Cannot access the database server', errorCode: 20 }
        : { success: true, recordId: `EXPO-${ Date.now().toString(36) }` };
    return new Promise((resolve) => setTimeout(() => resolve(response), 100));
}

export interface ExpoServerError
{
    valueHostName?: string;
    code?: string;
    message: string;
}

export type ExpoServerResponse =
    | { success: true; recordId: string; }
    | { success: false; errors: ExpoServerError[]; };

export interface DatabaseOperationResponse
{
    success: boolean;
    recordId?: string;
    errorMessage?: string;
    errorCode?: number;
}


//ENDCAPTURE
