/**
 * Resolves message tokens and prepares them for an output context.
 * @module jivs-engine/Services/Types/ITokenResolverService
 */

import { IMessageTokenSource } from './MessageTokenSource';
import { IServiceWithAccessor } from './Services';
import { IValidatorsValueHost } from './ValidatorsValueHostBase';
import { IValueHostsManager } from './ValueHostsManager';

/**
 * Literal message text or one formatted token replacement.
 * Both forms are unencoded; purpose is an internally supplied token class name.
 */
export type MessagePart = {
    /** Literal message text, without HTML encoding. */
    text?: string;
    /** Token value formatted for the active culture, without HTML encoding. */
    formatted?: string;
    /** Optional purpose used when presenting the token, such as "label". */
    purpose?: string;
};

/**
 * Unencoded message, either as a string or as literal and token parts.
 */
export type MessageText = string | MessagePart[];

/**
 * Resolves message tokens and prepares the result for an output context.
 * 
 * There are two phases to building an error message:
 * 1. Resolving tokens into structured message parts using resolveTokens.
 * 2. Preparing the message for output using prepareForOutput.
 * Both operate around the IssueFound.errorMessage and summaryMessage properties.
 * In phase 1, those properties have their tokens found and resolved. If tokens exist, they are replaced with structured message parts.
 * If they do not contain tokens, they remain as literal message text. The result of resolveTokens is intended to be
 * reassigned to the IssueFound.errorMessage or summaryMessage property as appropriate.
 * In phase 2, the structured message parts are converted into a final string suitable for the output context.
 * This step targets output situations like writing the message into the HTML document or other user-facing contexts.
 * 
 * Big picture of error message handling:
 * - Start with raw message strings and error codes, which may come from ValidatorConfig entries when using our validators
 *   and IssueFound objects when supplied through ValueHostsManager.addExternalIssuesFound.
 *   The tokens are supported within the raw strings.
 * - Use ErrorMessagesService to take raw message strings and error codes and revise them, using 
 *   the ErrorMessagesService library that maps error codes to message templates. It applies culture-specific formatting and localization as needed.
 *   The resulting string may still contain tokens that need to be resolved.
 * - Use resolveTokens to transform them into structured message parts if tokens are present,
 *   assigning their results to an IssueFound object.
 * All of that happens together in the validator and addExternalIssuesFound. Much later...
 * - Use prepareForOutput to convert structured message parts into a final string for display.
 */
export interface ITokenResolverService extends IServiceWithAccessor {
    /**
     * Resolve and format tokens, retaining their boundaries as message parts.
     * A message without tokens is returned as a string.
     * Message parts are already resolved, so they are returned as-is (same reference) without
     * resolving anything inside them.
     * @param message - Message template to resolve, or message parts that are returned unchanged.
     * @param valueHost - Provides stateful information to message token sources.
     * @param valueHostsManager - Provides services and active culture information.
     * @param hosts - Sources that supply token names and values.
     * @returns The resolved message text.
     */
    resolveTokens(
        message: MessageText,
        valueHost: IValidatorsValueHost,
        valueHostsManager: IValueHostsManager,
        ...hosts: IMessageTokenSource[]
    ): MessageText;

    /**
     * Assemble a message for this resolver's output context.
     * @param message - Unencoded message text or structured message parts.
     * @returns The prepared string for the output context.
     */
    prepareForOutput(message: MessageText): string;
}
