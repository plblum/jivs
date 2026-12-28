/**
 * Interfaces built around the concept of data validation.
 * @module jivs-engine/Validation/Types
 */
import { ValueHostName } from '../DataTypes/BasicTypes';
import { IPendingContext } from './AsyncValidator';
import { IValueHostsManager } from './ValueHostsManager';
import { MessageText } from './TokenResolverService';

/**
 * Parameter for the validate() function on Validatable ValueHosts and ValueHostsManager.
 * It provides additional guidance on how to get the validators involved.
 */
export interface ValidateOptions
{
    /**
     * Group validation name, a tool to group Validatable ValueHosts with a specific submit command when validating.
     * Use when there is more than one group of Validatable ValueHosts to be validated together.
     * For example, the ValueHostsManager handles two forms at once. Give
     * the ValidatableValueHostConfig.group a name for each form. Then make their submit command
     * pass in the same group name.
     * When Group is undefined or "*", validate() does not check group names. All Validatable ValueHosts 
     * within the ValueHostsManager are validated.
     * When assigned, only Validatable ValueHosts with a matching group name (case insensitive) will be involved.
     */
    group?: string;

    /**
     * Set to true when running a validation prior to a submit activity.
     * Typically set to true just after loading the form to report any errors already present.
     * During this phase, the Category=Require validator is not checked as the user doesn't need
     * the noise complaining about missing input when they haven't had a chance to address it.
     * When undefined, it is the same as false.
     */
    preliminary?: boolean;
    /**
     * Set to true when handling an intermediate change activity, such as a keystroke
     * changed a textbox but the user remains in the textbox. For example, on the 
     * HTMLInputElement.oninput event.
     * This will involve only validators that make sense during such an edit.
     * Specifically their Condition implements IEvaluateConditionDuringEdits.
     * The IEvaluateConditionDuringEdits.evaluateDuringEdit() function is used
     * instead of ICondition.evaluate().
     * When undefined, it is the same as false.
     */
    duringEdit?: boolean;
    /**
     * If you have setup a onValidationStateChanged or onValueHostValidationStateChanged callback,
     * you may not want it to fire when you expressly call validate().
     * In that case, set this to true.
     */
    skipCallback?: boolean;

    /**
     * A series of rapid validation calls can be debounced to avoid excessive processing.
     * The feature can be disabled by setting this to true.
     * When enabled, debounce timing is set with ValueHostsManager.notifyValidationStateChangedDelay.
     */
    disableValidationStateChangedDelay?: boolean;

    /**
     * When true, the validation is considered at the model level rather than at the individual field level.
     * It is automatically assigned by a call to ValueHostsManager.validate().
     * It is generally not set by consumers directly.
     * If undefined or false, the validation is considered at the individual field level.
     */
    isModelLevel?: boolean;

    /**
     * When clearing existing external IssuesFound, setting this to true will retain failure issues instead of removing them.
     * Use this when your UI wants to show operational failures even after clearing other issues.
     * If undefined or false, failure issues will be removed when clearing existing external IssuesFound.
     */
    retainFailureIssues?: boolean;
}

/**
 * Result of the validate() function that will be saved in ValidatableValueHostInstanceState
 */
export interface StatefulValueHostValidateResult {
    /**
     * The state of validation for this ValueHost.
     */
    status: ValidationStatus;

    /**
     * The issues that were found.
     */
    issuesFound: Array<IssueFound> | null;

    /**
     * Set to true when the user has fixed all invalid validators.
     * Undefined or false otherwise, including if the status changes after this point.
     * Validation runs with pending Promises do not set this flag, even after they settle.
     */
    corrected?: boolean;
}
/**
 * Result of the validate() function.
 */
export interface ValueHostValidateResult extends StatefulValueHostValidateResult {
    /**
     * Participating AsyncValidator contexts whose operations are still pending.
     * Custom Promise-returning validators do not have a context.
     */
    pending?: Array<IPendingContext> | null;
    /**
     * Completions for this host validation run, including custom validators.
     * Each settles after the host has processed the validator's outcome.
     * Copy this list to wait for the run; it remains available after settlement.
     */
    completions?: Array<Promise<void>> | null;
}

/**
 * The state of validation for this ValidatableValueHost.
 * It combines what has happened to the ValueHost's values
 * with the result from validation and influences the behavior
 * of the next attempt to validate.
 */
export enum ValidationStatus {
    /**
     * Indicates that validate() has yet to be attempted
     * Once attempted, it will always be one of the other results
     */
    NotAttempted,
    /**
     * Indicates that either native value or text value was changed
     * but has yet to be validated.
     */
    NeedsValidation,
    /**
     * Validation was not run, including when the Validator.severity is Off.
     */
    Undetermined,

    /**
     * Validation completed with all Conditions evaluating as Match
     */
    Valid,
    /**
     * Validation completed with at least one Condition evaluating as NoMatch
     */
    Invalid,

    /**
     * ValueHost is disabled, thus so is validation.
     */
    Disabled,

    /**
     * Validation could not complete because an async validator failed to resolve.
     */
    Failed
}


/**
 * Determines how a Validator will behave when a Condition evaluates as NoMatch.
 * It may show error messages, prevent further evaluation of conditions
 * on the same ValueHost, and block saving.
 */
export enum ValidationSeverity {
    /**
     * The result isn't enough to block saving. For example,
     * "Person is under age 18. Please confirm with Parent."
     */
    Warning,
    /**
     * The result will block saving.
     * Validation process will continue to the next validator
     * in the ValidatableValueHost.Validators list.
     */
    Error,
    /**
     * The result will block saving.
     * Validation process will stop, leaving remaining validators set to 'ValidationStatus.Undetermined'.
     * Its best to put these early in the list of ValidatableValueHost.Validators.
     * It is the default for validators with Category = Require and DataTypeCheck 
     * (RequireTextCondition and DataTypeCheckCondition).
     * - RequireTextCondition - If you don't have any data to evaluate, none of the remaining validators serve a purpose.
     * - DataTypeCheckCondition - If the native value is incompatible with its data type,
     * later validators may not be able to evaluate it safely.
     */
    Severe
}

/**
 * Snapshot of the results of validate() when there are errors/warnings ("Issues")
 */
export interface IssueFound
{
    /**
     * Most issues are validation based. However, you can add them due to operational failures
     * and any types of exceptions thrown.
     * Set this to IssueType.Failure for operational failures and exceptions.
     * For example, network and server errors.
     * Leave it undefined or assign to IssueType.Validation for validation issues.
     * Use IssueType.IllegalInput when an issue identifies an incompatible native value
     * or another form of illegal input determined by the application.
     * 
     * Some use-cases for IssueType.Failure:
     * - To show an operational failure to the user through the UI.
     * - If you don't use the Validation Summary normally, install it and filter
     *   by type === IssueType.Failure to appear only when there are operational failures
     *   allowing for a consistent way to communicate issues with the user through Issue Found objects.
     * - Use the retainFailureIssues option to keep failure issues even when 
     *   clearing other external issues, allowing the failure issues to persist.
     * When reporting operational failures, its unwise to show detailed technical information to the user,
     * as its details may confuse or overwhelm the user, and expose sensitive information.
     * Instead, provide one or more user-friendly messages that express there is a problem 
     * like 'An unexpected error occurred. Please try again later.'
     */
    type?: IssueType,

    /**
     * Containing ValueHostName.
     * If used internally, it should be the same as the ValueHostName of the ValueHost that generated it.
     * If the developer is supplying it externally, it should be the ValueHostName of the ValueHost they want to associate the error with
     * or left null or empty to associated with the ModelValidatorsValueHost
     */
    valueHostName?: ValueHostName;
    /**
     * Identifies the issue type.
     * Error code is either what was supplied on ValidatorConfig.errorCode
     * or Condition.ConditionType.
     * Used to align an external or imported IssueFound with a validator's IssueFound shape.
     * Internally generated IssueFounds must always supply it based on ValidatorConfig.errorCode
     * or Condition.ConditionType.
     * If the developer is supplying it externally, it can be null/undefined and the system will generate one.
     * In doing so, the developer opts out of validator alignment.
     */
    errorCode?: string;

    /**
     * Determines how a Validator will behave when a Condition evaluates as NoMatch.
     * It may show error messages, prevent further evaluation of conditions
     * on the same ValueHost, and block saving.
     * When unassigned, it uses ValidationSeverity.Error.
    */
    severity?: ValidationSeverity;

    /**
     * The error message stored for the input field or element.
     * The text is unencoded and contains no output markup. It may be a literal
     * string or structured message parts with resolved token boundaries.
     */
    errorMessage: MessageText;
    /**
     * The error message stored for a validation summary. It often contains a
     * user-friendly ValueHost name because it is shown away from the input.
     * The text is unencoded and contains no output markup.
     * If null/undefined, summary viewer should use errorMessage.
     */
    summaryMessage?: MessageText;

    /**
     * Determines if this IssueFound contributes to ValidationState.doNotSave.
     * ValidationState.doNotSave becomes true for at least one IssueFound with doNotSave true.
     * (It becomes true for other reasons too.)
     * Internal validation should always set this to true unless the Severity is warning.
     * External validation should set this to true if the error was determined by the client app's code and 
     * thus likely to be revised by the next local validation.
     * Set to false when the error was determined by other factors such as the server, which allows the error message to be shown to the user
     * without blocking the next attempt to save, which is important when the user can only clear the error after the next call to the server.
     * Defaults to true when undefined.
     */
    doNotSave?: boolean;

    /**
     * Used only by AsyncValidators to preserve their own handlerIdentity property because the
     * errorCode will not likely match the handlerIdentity, and some systems need to align
     * issues by their handlerIdentity rather than the errorCode.
     */
    asyncIdentity?: string;
}


/**
 * Packages key values of the state of validation to be returned
 * by both ValueHostsManager and ValidatorsValueHostBase to represent
 * their current validation state.
 */
export interface ValidationStateCommon
{
    /**
     * When true, there is nothing known to block validation. However, there are other factors
     * to consider: there may be warning issues found or an async validator is still running. 
     * So check doNotSave as the ultimate guide to saving.
     * When false, there is at least one validation error.
     */
    isValid: boolean;
    /**
     * Determines if a validator doesn't consider the ValueHost's value ready to save
     * based on the latest call to validate(). (It does not run validate().)
     * True when ValidationStatus is Invalid or NeedsValidation
     * on individual validators.
     */
    doNotSave: boolean;

    /**
     * All issues current found (except ValueHosts not matching the validation group which are excluded.)
     * Includes issues found by addExternalIssuesFound too.
     * If none, it is null
     */
    issuesFound: Array<IssueFound> | null;

    /**
     * When true, an async Validator is running
     */
    asyncProcessing: boolean;

    /**
     * The validation group this state belongs to. It can be used to categorize or filter validation results.
     * It is usually undefined/null if no specific validation group is being used.
     */
    group?: string;
}

/**
 * Packages key values of the state of validation to be returned
 * by validate() and in the onValidationStateChanged callback.
 * The same values are also available directly on ValueHostsManager.
 */
export interface ValidationState extends ValidationStateCommon
{
    /**
     * Highest-ranked type among the issues in this state, or undefined when there
     * are no issues. The order is IllegalInput, Failure, then Validation; an issue
     * with no type ranks as Validation. The ranking includes external issues and
     * follows the same group filtering as issuesFound.
     *
     * This describes the issues in the snapshot, not whether validation completed
     * or all fields were evaluated. Check runOutcome and doNotSave separately.
     */
    rankedIssueType?: IssueType;

    /**
     * Only supplied by the ValueHostsManager.validate() run as it has to handle
     * async issues and failures. Expect this to be assigned by validate()
     * and left undefined for other creators of ValidationState.
     * 
     * It guides the submission workflow which has to expect different outcomes 
     * and handle them appropriately:
     * - Completed - the manager run completed normally; check doNotSave and issuesFound.
     * - Failed - stop and address the operational issues before proceeding.
     * - Obsolete - a new validation run should be initiated, wait for it
     *   unless a count limit is reached. Expect this is due to the user editing
     *   and submitting frequently.
     * - FailedAndObsolete - the validation run both failed and became obsolete.
     */
    runOutcome?: ValidationRunOutcome;
}

/**
 * Represents the type of an issue found during validation or operational checks.
 * Use IssueType.Validation for validation-related issues.
 * Use IssueType.Failure for operational failures and exceptions.
 * Use IssueType.IllegalInput for input identified as illegal by a condition or application.
 */
export enum IssueType
{
    /**
     * Validation-related issues.
     */
    Validation = 'Validation',
    /**
     * Operational failures and exceptions.
     */
    Failure = 'Failure',
    /**
     * Input rejected as outside its native-value contract or otherwise identified
     * as illegal by the application. The application decides how to respond.
     * Example usage: HTTP response with status code 400 for bad request.
     */
    IllegalInput = 'IllegalInput'
}

/**
 * Used in ValidationState to support an async environment
 * where starting a validation run may not immediately complete, 
 * and in fact may become obsolete before completion, 
 * and the outcome needs to be tracked asynchronously.
 * The ValueHostsManager.validate() function resolves this value.
 */
export enum ValidationRunOutcome
{
    /**
     * The manager run completed normally. Validator failures handled within validation
     * may still be reflected in the remaining validation state and issues found.
     */
    Completed,
    /**
     * The manager observed an unexpected failure during the validation run.
     */
    Failed,
    /**
     * The validation run became obsolete before its result could be used, for example
     * because inputs changed or another validation started.
     */
    Obsolete,
    /**
     * The validation run both failed and became obsolete.
     */
    FailedAndObsolete
}

/**
 * API for converting external issues into internal IssueFound representations.
 * Jivs does not offer any concrete implementations as this is intended to be provided by the consumer of the API.
 * Start with the abstract implementation ExternalIssuesConverterBase to build your own converter.
 * ValueHostsManager addExternalIssuesFound offers a way to register external issues using this converter.
 */
export interface IExternalIssuesConverter
{
    /**
     * Converts external errors into internal IssueFound representations.
     * @param externalErrors The external errors to be converted into internal issues.
     * @param valueHostsManager The instance of ValueHostsManager used to register the converted issues.
     */
    convert(
        externalErrors: string | unknown[] | object,
        valueHostsManager: IValueHostsManager
    ): IssueFound[];
}