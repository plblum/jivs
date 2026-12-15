import type { ISubmission } from '@plblum/jivs-engine/build/Interfaces/Submitter';
import { IssueType, type IExternalIssuesConverter, type IssueFound } from '@plblum/jivs-engine/build/Interfaces/Validation';
import { ExternalIssuesConverterBase } from '@plblum/jivs-engine/build/Validation/ExternalIssuesConverterBase';
import { ValueHostsManager } from '@plblum/jivs-engine/build/Validation/ValueHostsManager';
import { ApiSubmitterBase } from '@plblum/jivs-engine/build/Workflows/ApiSubmitterBase';
import { saveName, type ApiError, type NameModel } from './NameApi';

class ApiErrorsConverter extends ExternalIssuesConverterBase
{
    protected override toIssuesFound(errors: unknown): IssueFound[]
    {
        if (!Array.isArray(errors))
            throw new Error('The mock API returned invalid errors.');
        return errors.map((error: unknown) =>
        {
            if (typeof error !== 'object' || error === null || !('message' in error) ||
                typeof error.message !== 'string' || !('kind' in error) ||
                (error.kind !== 'validation' && error.kind !== 'failure') ||
                ('field' in error && typeof error.field !== 'string') ||
                ('code' in error && typeof error.code !== 'string'))
                throw new Error('The mock API returned an invalid error.');
            const apiError: ApiError = {
                message: error.message,
                kind: error.kind,
                field: 'field' in error && typeof error.field === 'string' ? error.field : undefined,
                code: 'code' in error && typeof error.code === 'string' ? error.code : undefined
            };
            return {
                valueHostName: apiError.field,
                // A matching validator code uses the client validator's message and behavior.
                errorCode: apiError.code,
                errorMessage: apiError.message,
                type: apiError.kind === 'failure' ? IssueType.Failure : IssueType.Validation
            };
        });
    }
}

export class NameSubmitter extends ApiSubmitterBase
{
    protected override validateBusinessModelWorker(): Promise<null>
    {
        return Promise.resolve(null);
    }

    protected override createBusinessIssueConverter(): IExternalIssuesConverter | null
    {
        return null;
    }

    protected override async resolveResponse(submission: ISubmission, response: unknown): Promise<unknown[] | null>
    {
        if (!(response instanceof Response) || !response.ok)
            throw new Error('The mock API request failed.');
        const body: unknown = await response.json();
        if (typeof body !== 'object' || body === null || !('errors' in body) || !Array.isArray(body.errors))
            throw new Error('The mock API returned an invalid response.');
        return body.errors.length ? body.errors : null;
    }

    protected override createResponseIssuesConverter(): IExternalIssuesConverter
    {
        return new ApiErrorsConverter();
    }
}

export async function submitName(manager: ValueHostsManager): Promise<boolean>
{
    const submission = manager.startSubmission<NameModel>();
    try
    {
        if (!submission.canProceed)
            return false;
        await submission.tryResolveValidatedModel();
        if (!submission.canProceed)
            return false;

        try
        {
            const response = await saveName(submission.model);
            await submission.applyResponse(response);
        }
        catch (error)
        {
            submission.applyError(error);
            return false;
        }
        return submission.canProceed;
    }
    finally
    {
        submission.finish();
    }
}
