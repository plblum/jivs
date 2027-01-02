/**
 * @module jivs-engine/ValueHosts/Types/ValidatorsValueHostBase
 */
import { IValidator, ValidatorConfig, ValidatorConfigBase } from './Validator';
import {
    IValidatableValueHost, IValidatableValueHostCallbacks,
    ValidatableValueHostBaseConfig, ValidatableValueHostBaseInstanceState,
    ValidatableValueHostBaseSetValueOptions,
    toIValidatableValueHost, toIValidatableValueHostCallbacks
} from './ValidatableValueHostBase';
import { ValueHostConfig } from './ValueHost';
import { ValueHostType } from './ValueHostFactory';

/**
* Extends ValidatableValueHost to use the Validators class in support of validation.
*/
export interface IValidatorsValueHost<TOptions extends ValidatorsValueHostSetValueOptions = ValidatorsValueHostSetValueOptions>
    extends IValidatableValueHost<TOptions>  {

    /**
     * Gets an Validator already assigned to this ValidatorsValueHostBase.
     * @param errorCode - The errorCode value assigned to the Validator
     * that you want. Same as ConditionType unless you set the ValidatorConfig.errorCode property
     * @returns The Validator or null if the condition type does not match.
     */
    getValidator(errorCode: string): IValidator | null;

    /**
     * Determines if this ValidatorsValueHostBase has any asynchronous validators.
     * @returns True if there are async validators, false otherwise.
     */
    readonly hasAsyncValidators: boolean;

    /**
     * Returns the InjectedError supplied by the latest call to setTextValue() or setValues().
     * Its null when not supplied or has been cleared.
     */
    getInjectedError(): InjectedError | null;
    
    /**
     * Attaches the InjectedError to this ValidatorsValueHostBase. It will be used to create a Validator
     * to report the error. If you supply an errorCode, it will be used to localize the error message.
     * If not supplied, know that ErrorMessagesService will use the errorCode value of 'InjectedError'
     * to localize the error message. You can also provide a summaryMessage for use in a summary of validation errors.
     * 
     * Alternatively use the options.injectedError property when calling setTextValue() or setValues() 
     * to provide a way to inject.
     * @param injectedError 
     */
    setInjectedError(injectedError: InjectedError): void;

    /**
     * Clears the InjectedError from this ValidatorsValueHostBase. It will no longer be used to create a Validator
     * to report the error.
     */
    clearInjectedError(): void;
    
}
/**
 * Just the data that is used to describe this ValueHost.
 * It should not contain any supporting functions or services.
 * It should be generatable from JSON, and simply gets typed to ValidatorsValueHostBaseConfig.
 * This provides the backing data for each ValidatorsValueHostBase.
 * The server side could in fact supply this object via JSON,
 * allowing the server's Model to dictate this, except values are converted to their native forms
 * like a JSON date is a Date object.
 * However, there are sometimes
 * cases a business rule is client side only (parser error converting "abc" to number)
 * and times when a business rule is server side only (looking for injection attacks
 * for the purpose of logging and blocking.)
 */
export interface ValidatorsValueHostBaseConfig extends ValidatableValueHostBaseConfig {

    /**
     * How to validate based on the business rules.
     * These are used to create actual validator objects.
     * This array may need to host validators that are client-side only,
     * such as parser error converting "abc" to number.
     */
    validatorConfigs: Array<ValidatorConfigBase> | null;
}


/**
 * Determines if the given ValueHostConfig represents a ValidatableValueHost.
 * @param source 
 * @returns 
 */
export function isValidatableValueHostConfig(source: ValueHostConfig): boolean
{
    return source.valueHostType === ValueHostType.Field ||
        (source as ValidatorsValueHostBaseConfig).validatorConfigs !== undefined;
}

/**
 * Elements of ValidatorsValueHostBase that are stateful based on user interaction
 */
export interface ValidatorsValueHostBaseInstanceState extends ValidatableValueHostBaseInstanceState {
    /**
     * Async handler identities whose most recent authoritative result failed to resolve.
     * These failures block saving without creating displayed issues.
     */
    failedAsyncIdentities?: string[];

    /**
     * Supplied by options.injectedError when calling setValue() or setValues() to provide a way to inject.
     * If they use formatting or parsing, the injectedError will be set to the 
     * errorDetails from the DataTypeParser.
     */
    injectedError?: InjectedError;
}

export interface ValidatorsValueHostBaseSetValueOptions extends ValidatableValueHostBaseSetValueOptions
{
}


/**
 * Provides callback hooks for the consuming system to supply to IValidatorsValueHosts.
 */
export interface IValidatorsValueHostCallbacks extends IValidatableValueHostCallbacks {

}

/**
 * Additional options for setTextValue().
 */
export interface ValidatorsValueHostSetValueOptions extends ValidatableValueHostBaseSetValueOptions
{
    /**
     * Provides a way to inject non-condition related error information into the validation system.
     * Create this object with at least one of the properties. It will be used to create an IssueFound object
     * even though no condition is setup. The object supplies localization keys
     * so you can set up the error message and summary message for the current culture
     * in the ErrorMessagesService. The errorCode is used to identify the error in the consuming system.
     */
    injectedError?: InjectedError;
}

/**
 * Determines if the object implements IValidatorsValueHostCallbacks.
 * @param source 
 * @returns source typecasted to IValidatorsValueHostCallbacks if appropriate or null if not.
 */
export function toIValidatorsValueHostCallbacks(source: any): IValidatorsValueHostCallbacks | null
{
    if (toIValidatableValueHostCallbacks(source))
    {
        return source as IValidatorsValueHostCallbacks;
    }
    return null;
}

/**
 * Determines if the object implements IValidatorsValueHost.
 * @param source 
 * @returns source typecasted to IValidatorsValueHost if appropriate or null if not.
 */
export function toIValidatorsValueHost(source: any): IValidatorsValueHost | null
{
    if (toIValidatableValueHost(source))
    {
        const test = source as IValidatorsValueHost;    
        // some select members of IValidatorsValueHost
        if (test.getValidator !== undefined &&
            test.getInjectedError !== undefined &&
            test.setInjectedError !== undefined &&
            test.clearInjectedError !== undefined   
        )
            return test;
    }
    return null;
}

//#region InjectedErrors

/**
 * Provides a way to inject non-condition related error information into the validation system.
 * This object gets assigned to ValidatableValueHostSetValueOptions.injectedError 
 * or with ValidatableValueHostBase.setInjectedError() and is used by the Validator 
 * to create an IssueFound that is added to the ValueHost's state.
 * 
 * ValidatableValueHostBase.validate() detects it in ValueHost's state and creates a new Validator instance.
 * It still supports localization following the same rules as ValidatorConfig.errorMessagel10n 
 * and ValidatorConfig.summaryMessagel10n.
 */
export interface InjectedError
{
    /**
     * The error message text to display. It is one of three ways to provide the error message:
     * 1. Directly as a string assigned to errorMessage.
     * 2. Through a localization key assigned to errorMessagel10n.
     * 3. When left null, the ErrorMessagesService supplies what you configured with:
     *     ```
     *     ErrorMessagesService.registerErrorMessage(errorCode, datatype, { various culture-specific error messages });
     *     ```
     * Since there are several approaches, the resolution order is important to understand.
     * 
     * When assigned:
     * 1. If errorMessagel10n is provided, attempt to resolve the localized message using ErrorMessagesService.
     * 2. Use errorMessage
     * 
     * When null:
     * 1. If errorMessagel10n is provided, attempt to resolve the localized message using ErrorMessagesService.
     * 2. Uses what you configured with ErrorMessagesService.registerErrorMessage

     * When prefixed with '~~' ({@link jivs-engine/Validation/Types!ErrorMessageAsFallbackPrefix}):
     * 1. If errorMessagel10n is provided, attempt to resolve the localized message using ErrorMessagesService.
     * 2. Uses what you configured with ErrorMessagesService.registerErrorMessage
     * 3. The errorMessage text, without the prefix.
     */
    errorMessage: string | null;
    /**
     * Optional ErrorMessagesService key for your own message. 
     * The key is setup using ErrorMessagesService.register().
     * Leave it unset if you have no key; errorMessage then determines what is used.
     * Leave both errorMessage and errorMessagel10n unset to use the localization setup with 
     * ErrorMessagesService.registerErrorMessage.
     */
    errorMessagel10n?: string;
    /**
     * The message for the Validation Summary. It is one of four ways to provide the error message:
     * 1. Directly as a string assigned to summaryMessage.
     * 2. Through a localization key assigned to summaryMessagel10n.
     * 3. When left undefined, the ErrorMessagesService supplies what you configured with:
     *     ```
     *     ErrorMessagesService.registerSummaryMessage(errorCode, datatype, { various culture-specific error messages });
     *     ```
     * 4. It will use the same value as the resolved error message if not supplied.
     * 
     * Supports the use of the prefix defined by {@link jivs-engine/Validation/Types!ErrorMessageAsFallbackPrefix}.
     */
    summaryMessage?: string;
    /**
     * Optional ErrorMessagesService key for your own summarymessage. 
     * The key is setup using ErrorMessagesService.register().
     * Leave it unset if you have no key; summaryMessage then determines what is used.
     * Leave both summaryMessage and summaryMessagel10n unset to use the localization setup with 
     * ErrorMessagesService.registerSummaryMessage.
     */
    summaryMessagel10n?: string;
    /**
     * When unassigned, the error code uses the InjectedErrorValidatorErrorCode constant ('InjectedError').
     * Its value is used with lookups in the ErrorMessagesService.
     */
    errorCode?: string;
}

/**
 * Assigned to the errorCode property of IssueFound when the error was generated from an InjectedError
 * unless the InjectedError.errorCode is assigned, in which case that value is used.
 */
export const InjectedErrorValidatorErrorCode = 'InjectedError';
//#endregion InjectedErrors