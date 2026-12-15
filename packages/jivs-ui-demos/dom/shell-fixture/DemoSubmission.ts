import { ModelWriter } from '@plblum/jivs-engine/build/ReaderWriter/Writer_classes';
import { ValueHostsManager } from '@plblum/jivs-engine/build/Validation/ValueHostsManager';
import { saveName, type NameModel } from './NameApi';

export async function submitWithoutClientValidation(manager: ValueHostsManager, simulateFailure: boolean): Promise<boolean>
{
    const submission = manager.startSubmission<NameModel>();
    try
    {
        if (!submission.canProceed)
            return false;
        const model: NameModel = {};
        new ModelWriter(manager, model).write();
        submission.model = model;
        manager.clearExternalIssuesFound();
        try
        {
            const response = await saveName(model, simulateFailure);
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
