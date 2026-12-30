/**
 * {@inheritDoc jivs-engine/Validation/ConcreteClasses!}
 * @module jivs-engine/Validation/Types
 */
import { ConditionEvaluateResult, ICondition, ConditionConfig } from './Conditions';
import { IssueFound, ValidateOptions, ValidationSeverity } from './Validation';
import { IGatherValueHostNames } from './ValueHost';
import { IMessageTokenSource } from './MessageTokenSource';
import { IValidatorsValueHost } from './ValidatorsValueHostBase';
import { IDisposable } from './General_Purpose';

/**
 * Represents a single validator for the value of an FieldValueHost.
 * It is stateless.
 * Basically you want to call validate() to get all of the results
 * of a validation, including ConditionEvaluateResult, error messages,
 * severity, and more.
 * That data ends up in the ValueHostsManager as part of its state,
 * allowing the system consumer to know how to deal with the data
 * of the ValueHost (save or not) and the UI to display the state.
 */
export interface IValidator extends IDisposable, IMessageTokenSource, IGatherValueHostNames {
    /**
     * Perform validation activity and provide the results including
     * whether there is an error (ConditionEvaluateResult), fully formatted
     * error messages, severity, and Condition type.
     * @param options - Provides guidance on which validators to include.
     * @returns Identifies the ConditionEvaluateResult.
     * If there were any NoMatch cases, they are in the IssuesFound array.
     */
    validate(options: ValidateOptions): ValidatorValidateResult | Promise<ValidatorValidateResult>;

    /**
     * Exposes the Condition behind the validator
     */
    condition: ICondition;

    /**
     * Whether condition is the child of a conditional wrapper rather than the
     * validator's top-level condition. Undefined means false. Validators that
     * unwrap a conditional wrapper should expose true so a FieldValueHost does
     * not mistake a conditional native-value check for its required guard.
     */
    readonly conditionWasUnwrapped?: boolean;

    /**
     * Provides the error code associated with this instance.
     * It uses ValidatorConfig.errorCode when assigned
     * and ConditionType when not assigned.
     */
    errorCode: string;

    /**
     * Gets the conditionType associated with the condition
     */
    conditionType: string;

    /**
     * Use to change the enabled option. It overrides the value from ValidatorConfig.enabled.
     * Use case: the list of validators on FieldValueHost might change while the form is active.
     * Add all possible cases to FieldValueHost and change their enabled flag here when needed.
     * Also remember that you can use the enabler property on 
     * ValidatorConfig to automatically determine if the validator
     * should run or not. Enabler may not be ideal in some cases though.
     * @param enabled 
     */
    setEnabled(enabled: boolean): void;    

    /**
     * Creates a validator-aligned IssueFound when the supplied issue has the same errorCode.
     * This does not execute validation logic.
     * Returns null when the issue does not align to this validator.
     * Returns a ValidatorValidateResult that can be stored in validator-owned state when it does.
     * @param externalIssueFound - The issue found that is being checked for alignment with this validator. 
     * @returns if null, it did not handle the ExternalIssueFound. If a ValidatorValidateResult,
     * it should be used in the ValueHost's state of validation.
     */
    tryValidatorSwap(externalIssueFound: IssueFound): ValidatorValidateResult | null;

}

export enum ValidatorType
{
    Validator = 'Validator',
    AsyncValidator = 'AsyncValidator'
}

/**
 * Just the data that is used to describe one validator assigned to a ValueHost.
 * It should not contain any supporting functions or services.
 * It should be generatable from JSON, and simply gets typed to ValidatorConfig.
 * This provides the backing data for each ValidatorInfo.
 * When placed into the ValidatorInfo, it is treated as immutable
 * and can be used as state in React.
 * The server side could in fact supply this object via JSON,
 * allowing the server's Model to dictate this. However, there are sometimes
 * cases a business rule is client side only (parser error converting "abc" to number)
 * and times when a business rule is server side only (looking for injection attacks
 * for the purpose of logging and blocking.)
 * 
 * NOTE: extensions of this interface can implement IDisposable knowing
 * that the Validator will call dispose() if supplied, during its own disposal.
 */
export interface ValidatorConfigBase
{
    /**
     * The ValidatorType used by the ValidatorFactory.
     * Leave it null or undefined to use the built-in Validator class.
     * Built in values:
     * - 'Validator' - the built-in Validator class.
     * - 'AsyncValidator' - the built-in AsyncValidator class.
     * Both are preregistered in ValidatorFactory.
     */
    validatorType: ValidatorType | string;
    /**
     * Provides the error code associated with this instance.
     * When unassigned, the Validator uses the ConditionType as the error code.
     */
    errorCode?: string;

    /**
     * When false, validation is never run. This supersedes the Enabler too.
     * Values:
     * - true/false obviously.
     * - undefined - tells the Validator to treat it as true. (Its value 
     *   will not be updated as we want this to be immutable while the Config
     *   is assigned to the host.)
     * - function - Provide a function that will return true or false, 
     *   given the Validator as a parameter.
     */
    enabled?: undefined | boolean | ((host: IValidator) => boolean);
    /**
     * Resolves the Severity for when the Condition evaluates as NoMatch.
     * Values:
     * - ValidationSeverity enum. Set to Severe by default for conditions with
     *   Category=Require and DataTypeCheck.
     * - Undefined - tells the Validator to treat it as Error.
     * - function - Provide a function that will return the ValidationSeverity, 
     *   given the Validator as a parameter.
     */
    severity?: undefined | ValidationSeverity | ((host: IValidator) => ValidationSeverity);

}

/**
 * Just the data that is used to describe one validator assigned to a ValueHost.
 * It should not contain any supporting functions or services.
 * It should be generatable from JSON, and simply gets typed to ValidatorConfig.
 * This provides the backing data for each ValidatorInfo.
 * When placed into the ValidatorInfo, it is treated as immutable
 * and can be used as state in React.
 * The server side could in fact supply this object via JSON,
 * allowing the server's Model to dictate this. However, there are sometimes
 * cases a business rule is client side only (parser error converting "abc" to number)
 * and times when a business rule is server side only (looking for injection attacks
 * for the purpose of logging and blocking.)
 * 
 * NOTE: extensions of this interface can implement IDisposable knowing
 * that the Validator will call dispose() if supplied, during its own disposal.
 */
export interface ValidatorConfig extends ValidatorConfigBase {

    
    // -----------------------
    // There are two ways to supply this validator's Condition.
    // 1. Pass a ConditionConfig and we'll create the correct Condition instance
    // registered with the JivsServices.ConditionFactory.
    // This is limited to Condition instances that implement IConditionCore<ConditionConfig>.
    // 2. Provide a function that will return the instance.
    // This is ideal for when the Condition does not implement IConditionCore<ConditionConfig>
    // such as your custom validation functions that hook back into your business logic.
    // -----------------------

    /** 
    * ConditionConfig that allows the ConditionFactory to provide the Condition.
    * Like all Configs in this system, this is expected to be immutable.
    * Only use this when ConditionCreator is null.
    */
    conditionConfig: ConditionConfig | null;

     
    /**
     * Use to create the Condition instance yourself, especially to support
     * implementations of ICondition that don't implement IConditionCore<ConditionConfig>.
     * Only use this when ConditionConfig is null.
     * @param requester
     * @returns 
     */
    conditionCreator?: ConditionCreatorHandler;

    /**
     * The error message "template" that will appear on screen when the condition is NoMatch.
     * It can use tokens, which are resolved with current data at the time of validation.
     * Tokens are resolved with Services.MessageTokenResolver.
     * 
     * It is one of three ways to provide the error message:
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
     * When undefined or null:
     * 1. If errorMessagel10n is provided, attempt to resolve the localized message using ErrorMessagesService.
     * 2. Uses what you configured with ErrorMessagesService.registerErrorMessage

     * When prefixed with '~~' ({@link jivs-engine/ValueHosts/Types/ValidatorsValueHostBase#ErrorMessageAsFallbackPrefix}):
     * 1. If errorMessagel10n is provided, attempt to resolve the localized message using ErrorMessagesService.
     * 2. Uses what you configured with ErrorMessagesService.registerErrorMessage
     * 3. The errorMessage text, without the prefix.
     */
    errorMessage?: undefined | null | string | ((host: IValidator) => string);

    /**
     * Optional ErrorMessagesService key for your own message. 
     * The key is setup using ErrorMessagesService.register().
     * Leave it unset if you have no key; errorMessage then determines what is used.
     * Leave both errorMessage and errorMessagel10n unset to use the localization setup with 
     * ErrorMessagesService.registerErrorMessage.
     */
    errorMessagel10n?: string | null | undefined;
    /**
     * Variation of the errorMessage intended to be displayed in a Validation Summary area.
     * A summary is usually not near the field with the error. 
     * As a result, it helps to shape the message differently, usually by including
     * the Label token. "{Label} is required."
     * 
     * It is one of four ways to provide the error message:
     * 1. Directly as a string assigned to summaryMessage.
     * 2. Through a localization key assigned to summaryMessagel10n.
     * 3. When left undefined or null, the ErrorMessagesService supplies what you configured with:
     *     ```
     *     ErrorMessagesService.registerSummaryMessage(errorCode, datatype, { various culture-specific error messages });
     *     ```
     * 4. It will use the same value as the resolved error message if not supplied.
     * 
     * Supports the use of the prefix defined by {@link ErrorMessageAsFallbackPrefix}.
     */
    summaryMessage?: undefined | null | string | ((host: IValidator) => string);

    /**
     * Optional ErrorMessagesService key for your own summarymessage. 
     * The key is setup using ErrorMessagesService.register().
     * Leave it unset if you have no key; summaryMessage then determines what is used.
     * Leave both summaryMessage and summaryMessagel10n unset to use the localization setup with 
     * ErrorMessagesService.registerSummaryMessage.
     */
    summaryMessagel10n?: string | null | undefined;
}

/**
 * Prefix that turns {@link ValidatorConfig.errorMessage} or {@link ValidatorConfig.summaryMessage}
 * from an override into a fallback. Without it, the text you supply takes precedence over the
 * default messages registered with ErrorMessagesService.
 *
 * A prefixed errorMessage is resolved in this order:
 * 1. The errorMessagel10n entry, if that key is supplied and found.
 * 2. The default registered for the errorCode and data type: `EM-<errorCode>-<dataTypeLookupKey>`.
 * 3. The default registered for the errorCode: `EM-<errorCode>`.
 * 4. The errorMessage text, without the prefix.
 *
 * A prefixed summaryMessage follows the same order, using summaryMessagel10n and `SEM-` keys.
 *
 * Parsers use this so their built-in messages appear only when the application has not registered one.
 * @example
 * errorMessage: ErrorMessageAsFallbackPrefix + 'Expecting a date'
 */
export const ErrorMessageAsFallbackPrefix = '~~';

/**
 * Function definition used with ValidatorConfig.conditionCreator.
 */
export type ConditionCreatorHandler = (requester: ValidatorConfig) => ICondition | null;

/**
 * Result of the validate() function.
 */
export interface ValidatorValidateResult {
    /**
     * The result of validate()
     */
    conditionEvaluateResult: ConditionEvaluateResult;

    /**
     * Assigned with issue details when an issue is found.
     * Null when no issue is found.
     */
    issueFound: IssueFound | null;

    /**
     * Indicates whether the validation could not be completed due to an error or failed external operation.
     * Typically used by async validators to indicate that the handler function had an exception
     * or a failed external operation, such as an API call.
     * When assigned, it makes the overall ValueHostsManager doNotSave = true, blocking further processing.
     */
    failedToResolve?: Error;

    /**
     * When true, validate() bailed before evaluation due to Enabled or Enabler
     */
    skipped?: boolean;
}

/**
 * Factory for generating Validator.
 * Most apps will use the standard Validator class.
 * This interface targets unit testing with mocks.
 */
export interface IValidatorFactory {
    create(valueHost: IValidatorsValueHost, config: ValidatorConfigBase): IValidator;
    canCreate(config: ValidatorConfigBase): boolean;
}

export type ValidatorCreatorHandler = (valueHost: IValidatorsValueHost, config: ValidatorConfigBase) => IValidator;
