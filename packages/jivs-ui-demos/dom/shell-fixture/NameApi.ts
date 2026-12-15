import { JivsEnvironment } from '@plblum/jivs-engine/build/Interfaces/JivsServices';
import type { MessageText } from '@plblum/jivs-engine/build/Interfaces/TokenResolverService';
import { ValidationRunOutcome } from '@plblum/jivs-engine/build/Interfaces/Validation';
import { ModelReader } from '@plblum/jivs-engine/build/ReaderWriter/Reader_classes';
import { ValueHostsManager } from '@plblum/jivs-engine/build/Validation/ValueHostsManager';
import { createJivsServices } from '../../src/jivs-setup/create_JivsServices';
import { NameRules } from './NameRules';

export interface NameModel
{
    firstName?: string;
    lastName?: string;
}

export interface ApiError
{
    field?: string;
    code?: string;
    message: string;
    kind: 'validation' | 'failure';
}

function messageText(message: MessageText): string
{
    return typeof message === 'string'
        ? message
        : message.map((part) => part.text ?? part.formatted ?? '').join('');
}

export async function saveName(model: NameModel, simulateFailure = false): Promise<Response>
{
    if (simulateFailure)
        return Response.json({ errors: [{ kind: 'failure', message: 'Failed to save. Please try again.' }] });

    // Jivs here stands in for the application's own server-side validation.
    const services = createJivsServices('en-US', JivsEnvironment.Server);
    const manager = new ValueHostsManager(new NameRules(services).configure());
    try
    {
        new ModelReader(manager, model).read();
        const result = await manager.validate();
        if (result.runOutcome !== ValidationRunOutcome.Completed)
            throw new Error('Mock server validation did not complete.');
        const errors: ApiError[] = (result.issuesFound ?? []).map((issue) => ({
            field: issue.valueHostName,
            code: issue.errorCode,
            message: messageText(issue.errorMessage),
            kind: 'validation'
        }));
        if (result.doNotSave && errors.length === 0)
            throw new Error('Mock server validation blocked submission without an issue.');
        return Response.json({ errors });
    }
    finally
    {
        manager.dispose();
    }
}
