/**
 * Converts thrown errors into user-friendly validation issues.
 * 
 * @module jivs-engine/Validation/ConcreteClasses/ErrorIssuesConverter
 */
import { IssueFound } from '../Interfaces/Validation';
import { IValueHostsManager } from '../Interfaces/ValueHostsManager';
import { ExternalIssuesConverterBase } from './ExternalIssuesConverterBase';

/**
 * Converts errors into IssueFound objects for validation purposes.
 * It supports thrown Error objects and anything else captured by a try-catch block.
 * The default implementation assumes that all data supplied represents a single error
 * and results in a single IssueFound.
 * 
 * It replaces the actual error's message and information with a more user-friendly message
 * to avoid confusing or alarming the user with technical details or exposing internal implementation details.
 * 
 * Setup the actual message and error code for the generated IssueFound in:
 * JivsServices.settings.submissionWorkflow.failureErrorCode and failureErrorMessage.
 * 
 * The actual message will be localized if setup in ErrorMessagesService and 
 * HTML encoded if the environment is not the server.
 */
export class ErrorIssuesConverter extends ExternalIssuesConverterBase
{
    protected override toIssuesFound(externalError: string | unknown | object, valueHostsManager: IValueHostsManager): Array<IssueFound>
    {
        let settings = valueHostsManager.services.settings.submissionWorkflow;
        return [{
            errorCode: settings.failureErrorCode,
            errorMessage: settings.failureErrorMessage
        }];
    }

}