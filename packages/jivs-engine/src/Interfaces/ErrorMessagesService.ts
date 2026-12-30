/**
 * @inheritDoc IErrorMessagesService
 * @module jivs-engine/Services/Types/IErrorMessagesService
 */

import { IServiceWithFallback } from './Services';

/**
 * Supports the `errorMessage` and `summaryMessage` properties of `Validators` in two ways:
 *    - It provides a reusable library of default strings, avoiding the need to configure 
 *        the same messages on every `Validator`.
 *    - It provides localized versions of those strings and of text used to replace tokens within them.
 * 
 * There are two text values associated with localization:
 * - A lookup key. A short code that maps to the actual string for each culture.
 * - Fallback text. The text supplied when the lookup key does not have
 *   anything to offer for the given culture.
 * 
 * Big picture of error message handling:
 * - Start with raw message strings and error codes, which may come from ValidatorConfig entries when using our validators
 *   and IssueFound objects when supplied through ValueHostsManager.addExternalIssuesFound.
 *   The tokens are supported within the raw strings.
 * - Use ErrorMessagesService to take raw message strings and error codes and revise them, using 
 *   the ErrorMessagesService library that maps error codes to message templates. It applies culture-specific formatting and localization as needed.
 *   The resulting string may still contain tokens that need to be resolved.
 * - Use ITokenResolverService.resolveTokens to transform them into structured message parts if tokens are present,
 *   assigning their results to an IssueFound object.
 * All of that happens together in the validator and addExternalIssuesFound. Much later...
 * - Use ITokenResolverService.prepareForOutput to convert structured message parts into a final string for display.
 */
export interface IErrorMessagesService extends IServiceWithFallback<IErrorMessagesService>
{
    /**
     * Returns the localized version of the text for the given culture.
     * If nothing is matched, it returns the fallback text.
     * @param cultureIdToMatch - The cultureID.
     * @param l10nKey - Localization key, which is the text that identifies which word,
     * phrase, or other block of text is requested. If null or '', no localization is requested.
     * @param fallback - Used when there was no match for the culture.
     * Only supply '' if you are sure that registered data will always supply a value.
     * @returns The localized text or the fallback text.
     */
    localize(cultureIdToMatch: string, l10nKey: string | null, fallback: string | null): string | null;

    /**
     * Localizes the given text with additional details.
     * See localize() for more information.
     * @param cultureIdToMatch - The culture ID to match for localization.
     * @param l10nKey - The localization key.
     * @param fallback - The fallback text to use if localization fails.
     * @returns An object containing the localized text, localization result, requested culture ID, and actual culture ID.
     */
    localizeWithDetails(cultureIdToMatch: string, l10nKey: string | null, fallback: string | null):
        LocalizedDetailsResult;

    /**
     * Attempts to get the localized error message for the ErrorCode and optional DataTypeLookupKey
     * If dataTypeLookupKey is supplied and no match is found it uses the lookupKeyFallbackService until it finds
     * a match. If that fails, it creates the localization key from 'EM-' + ErrorCode.
     * @param errorCode - same as ConditionType unless you set the ValidatorConfig.errorCode property
     * @param dataTypeLookupKey 
     * @returns The error message or null if not available.
     */
    getErrorMessage(cultureIdToMatch: string, errorCode: string, dataTypeLookupKey: string | null): string | null;

    /**
     * Attempts to get the localized Summary error message for the ErrorCode and optional DataTypeLookupKey
     * If dataTypeLookupKey is supplied and no match is found it uses the lookupKeyFallbackService until it finds
     * a match. If that fails, it creates the localization key from 'SEM-' + ErrorCode.
     * @param errorCode - same as ConditionType unless you set the ValidatorConfig.errorCode property 
     * @param dataTypeLookupKey 
     * @returns The Summary error message or null if not available.
     */
    getSummaryMessage(cultureIdToMatch: string, errorCode: string, dataTypeLookupKey: string | null): string | null;

    /**
     * Attempts to get the localized label for a data type lookup key to be used in {DataType} token of error messages.
     * It uses LookupKeyFallbackService to attempt to find the localized text for the given data type lookup key.
     * @param dataTypeLookupKey 
     * @returns The name or null if not available.
     */
    getDataTypeLabel(cultureIdToMatch: string, dataTypeLookupKey: string): string | null;

    /**
     * Registers a lookup key with the culture specific text.
     * Replaces an already registered entry with the same l10nKey.
     * @param l10nKey - Localization key, which is the text that identifies which word,
     * phrase, or other block of text is requested.
     * @param cultureToText - keys are language codes from cultureId, like 'en'.
     * values are the actual text to output.
     */
    register(l10nKey: string, cultureToText: CultureToText): void;

    /**
     * Utility to add an error message for a validator.
     * The localization key (l10ntext) will use this pattern:
     * 'EM-' + ErrorCode + '-' + DataTypeLookupKey
     * 'EM-' + ErrorCode   // this is a fallback
     * @param errorCode - same as ConditionType unless you set the ValidatorConfig.errorCode property
     * @param dataTypeLookupKey - optional. 
     * @param cultureToText 
     */
    registerErrorMessage(errorCode: string, dataTypeLookupKey: string | null, cultureToText: CultureToText): void;
    
    /**
     * Utility to add a summary error message for a validator
     * The localization key (l10ntext) will use this pattern:
     * 'SEM-' + ErrorCode + '-' + DataTypeLookupKey
     * 'SEM-' + ErrorCode   // this is a fallback
     * @param errorCode - same as ConditionType unless you set the ValidatorConfig.errorCode property
     * @param dataTypeLookupKey - optional. 
     * @param cultureToText 
     */
    registerSummaryMessage(errorCode: string, dataTypeLookupKey: string | null, cultureToText: CultureToText): void;

    /**
     * Utility to add text representation of a data type associating it with its 
     * dataTypeLookupKey. The text is used with the {DataType} token in error messages.
     * The localization key (l10ntext) will use this pattern:
     * 'DTLK-' + DataTypeLookupKey
     * @param dataTypeLookupKey
     * @param cultureToText 
     */
    registerDataTypeLabel(dataTypeLookupKey: string, cultureToText: CultureToText): void;    

}


/**
 * Example:
 * {
 *   "*": "hello",  // optional and provides a universal default
 *   "en": "hello",
 *   "sp": "hola"
 * }
 */
export type CultureToText =
{
    [cultureId: string]: string;
}

/**
 * Represents the result of the localizeWithDetails function.
 */
export interface LocalizedDetailsResult {
    /**
     * The localized text. Undefined if the text was not found
     * and there is no fallback.
     */
    text?: string;

    /**
     * The result of the localization operation.
     * Possible values are:
     * - 'localized': The text was successfully localized.
     * - 'fallback': The text returned is the fallback text.
     * - 'notFound': The text was not found in any culture and there is no fallback.
     */
    result: 'localized' | 'fallback' | 'notFound';

    /**
     * The ID of the culture that was requested for localization.
     */
    requestedCultureId: string;

    /**
     * The ID of the actual culture used for localization.
     * This property is optional and may not be present in all cases.
     */
    actualCultureId?: string;
}
export interface LocalizedDetailsResult
{
    text?: string;
    result: 'localized' | 'fallback' | 'notFound';
    requestedCultureId: string;
    actualCultureId?: string;
};