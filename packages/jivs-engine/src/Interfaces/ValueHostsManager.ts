/**
 * ValueHostsManager is the central object for using this system.
 * It is where you describe the shape of your fields and their validation
 * through the Config classes.
 * Once setup, it has a list of ValueHost objects, one for each
 * config that was supplied. Those that are ValidatorsValueHostBases
 * contain validators.
 * 
 * ValueHostsManager's job is:
 * - Create and retain all ValueHosts.
 * - Provide access to all ValueHosts with its getValueHost() function.
 * - Retain InstanceState objects that reflects the states of all ValueHost instances.
 *   This system can operate in a stateless way, so long as you keep
 *   these objects and pass them back via the Configuration object.
 *   provide the latest InstanceState objects to you.
 * - Execute validation on demand to the consuming system, going
 *   through all eligible ValidatorsValueHostBases.
 * - Expose the validation state including a list of issues found
 * - Provide callbacks to notify the UI to take an action.
 * 
 * @module jivs-engine/ValueHostsManager/Types
 */


import { ValueHostName } from '../DataTypes/BasicTypes';
import { ValidateOptions, IssueFound, IssueType, ValidationState, IExternalIssuesConverter } from './Validation';
import { IValueHost, IValueHostCallbacks, ValueHostConfig, ValueHostInstanceState } from './ValueHost';

import {
    IValidatorsValueHost, IValidatorsValueHostCallbacks,
    toIValidatorsValueHostCallbacks
} from './ValidatorsValueHostBase';
import { IJivsServices } from './JivsServices';
import { IFieldValueHost, IFieldValueHostChangedCallback } from './FieldValueHost';
import { IValueHostResolver } from './ValueHostResolver';
import { ISubmission, ISubmitter } from './Submitter';


/**
 * Interface from which to implement a ValueHostsManager.
 */
export interface IValueHostsManager extends IValueHostResolver, IValueHostsManagerCallbacks {
    /**
     * Provides access to JivsServices (override IServices).
     */
    readonly services: IJivsServices; 

    /**
     * Behavioral settings for how ValueHostsManager should operate. Supplied by either the ValueHostsManagerConfig.behaviors or Builder.behaviors property.
     * 
     * Here are its options with their default values:
     * - activeCultureID = from CultureService.defaultCultureId
     * - disableFormattingOnValueChange = false, which turns off formatting when setTextValue() is used. Alternative, use 
     * `setTextValue("some text", { disableFormatter: true });` to selectively turn off formatting.
     * - disableParsingOnValueChange = false, which turns off parsing when setValue() is used. Alternative, use 
     * `setValue(value, { disableParser: true });` to selectively turn off parsing.
     */
    readonly behaviors: Behaviors;
    /**
     * Adds a ValueHostConfig for a ValueHost not previously added. 
     * Does not trigger any notifications.
     * Exception when the same ValueHostConfig.name already exists.
     * @param config 
     * Can use builder.static(), builder.calc() or any ValueConfigHost. 
     * (builder is the Builder API)
     * @param initialState - When not null, this state object is used instead of an initial state.
     * It overrides any state supplied by the ValueHostsManager constructor.
     * It will be run through ValueHostFactory.cleanupInstanceState() first.
     * When null, the state supplied in the ValueHostsManager constructor will be used if available.
     * When neither state was supplied, a default state is created.
     */
    addValueHost(config: ValueHostConfig, initialState: ValueHostInstanceState | null): IValueHost;    
    
    /**
     * Replaces a ValueHostConfig for an already added ValueHost. It does not merge.
     * If merging is required, use addOrMergeValueHost().
     * Does not trigger any notifications.
     * If the name isn't found, it will be added.
     * Any previous ValueHost and its config will be disposed.
     * Be sure to discard any reference to the ValueHost instance that you have.
     * @param config 
     * Can use builder.static(), builder.calc() or any ValueConfigHost. 
     * (builder is the Builder API)
     * @param initialState - When not null, this state object is used instead of an initial state.
     * It overrides any state supplied by the ValueHostsManager constructor.
     * It will be run through ValueHostFactory.cleanupInstanceState() first.
     */
    addOrUpdateValueHost(config: ValueHostConfig, initialState: ValueHostInstanceState | null): IValueHost;

    /**
     * Replaces a ValueHostConfig for an already added ValueHost.
     * It merges the new config with the existing one using the ValueHostConfigMergeService.
     * The goal is to protect important business logic settings while allowing the UI
     * to inject new property values where appropriate.
     * Does not trigger any notifications.
     * If the name isn't found, it will be added.
     * Any previous ValueHost and its config will be disposed.
     * Be sure to discard any reference to the ValueHost instance that you have.
     * @param config 
     * Can use builder.static(), builder.calc() or any ValueConfigHost. 
     * (builder is the Builder API)
     * @param initialState - When not null, this state object is used instead of an initial state.
     * It overrides any state supplied by the ValueHostsManager constructor.
     * It will be run through ValueHostFactory.cleanupInstanceState() first.
     */
    addOrMergeValueHost(config: ValueHostConfig, initialState: ValueHostInstanceState | null): IValueHost;    

    /**
     * Discards a ValueHost. 
     * Does not trigger any notifications.
     * @param valueHostName 
     */
    discardValueHost(valueHostName: ValueHostName): void;    

    /**
     * An actual enumerator function that returns a generator for all ValueHosts.
     * @param filter 
     */
    enumerateValueHosts(filter ?: (valueHost: IValueHost) => boolean): Generator<IValueHost>;

    /**
     * Retrieves the IValidatorsValueHost of the identified by valueHostName
     * @param valueHostName - Matches to the ValidatorsValueHostBaseConfig.name property
     * Returns the instance or null if not found or found a different type of value host.
     */
    getValidatorsValueHost(valueHostName: ValueHostName): IValidatorsValueHost | null;    

    /**
     * Retrieves the FieldValueHost of the identified by valueHostName
     * @param valueHostName - Matches to the FieldValueHostConfig.name property
     * Returns the instance or null if not found or found a different type of value host.
     */
    getFieldValueHost(valueHostName: ValueHostName): IFieldValueHost | null;

    /**
     * Retrieves the FieldValueHost identified by the element identifier.
     * Element Identifier is either from FieldValueHostConfig.elementIdentifier, setElementIdentifer(), or falls back to FieldValueHostConfig.name.
     * @param elementIdentifier - The unique element identifier associated with the FieldValueHost.
     * @returns The FieldValueHost instance or null if not found or found a different type of value host.
     */
    getFieldByElementIdentifier(elementIdentifier: string): IFieldValueHost | null;
    /**
     * Retrieves the FieldValueHost identified by the property name.
     * Property name is either from FieldValueHostConfig.propertyName or falls back to FieldValueHostConfig.name.
     * @param propertyName - The unique property name associated with the FieldValueHost.
     * @returns The FieldValueHost instance or null if not found or found a different type of value host.
     */
    getFieldByPropertyName(propertyName: string): IFieldValueHost | null;

    /**
     * Runs validation against all validatable ValueHosts, except those that do not
     * match the validation group supplied in options.
     * Before validation, clears external issues on matching hosts unless preliminary
     * is true. Field notifications for cleared issues occur before validation.
     * Updates this ValueHost's InstanceState and notifies parent if changes were made.
     * The Promise fulfills after participating host completions have been processed.
     * Unexpected errors and obsolete calls return a blocking state; an obsolete call
     * does not send its final manager notification. Custom validatable hosts must
     * protect their own results from independent revalidation or clearing while pending.
     * @param options - Provides guidance on which validators to include.
     * Recommend setting options.preliminary to true if invoking validate() prior to submitting
     * to avoid reporting required field errors prematurely.
     * @returns The ValidationState object, which packages several key
     * pieces of information: isValid, doNotSave, and issues found.
     */
    validate(options?: ValidateOptions): Promise<ValidationState>;
    /**
     * Changes the validation state to itself initial: NotAttempted
     * with no error messages.
     * Any in-progress manager validation becomes obsolete, even when a group
     * is specified or no host state changes.
     * @returns true when there was something cleared
     */
    clearValidation(options?: ValidateOptions): boolean;

    /**
     * When true, the current state of validation does not know of any errors. 
     * However, there are other factors to consider: 
     * there may be warning issues found (in IssuesFound),
     * an async validator is still running,
     * validator evaluated as Undetermined.
     * So check doNotSaveValueHosts as the ultimate guide to saving.
     * When false, there is at least one validation error.
     */
    isValid: boolean;

    /**
     * Determines if a validator doesn't consider the ValueHost's value ready to save
     * based on the latest call to validate(). (It does not run validate().)
     * True when at least one ValueHost's ValidationStatus is 
     * Invalid or NeedsValidation
     */
    doNotSave: boolean;
    
    /**
     * When true, an async Validator is running
     */
    asyncProcessing?: boolean;

    /**
     * Returns the current validation state of the ValueHost.
     * Does not invoke the validate() method; it only returns the current state.
     * @param options - Provides guidance on which validators to include.
     * Recommend setting options.preliminary to true if invoking validate() prior to submitting
     * to avoid reporting required field errors prematurely.
     * @returns The current ValidationState object. Its value is calculated to get all of its properties.
     */
    currentValidationState(options?: ValidateOptions | null): ValidationState;
    
    /**
     * For a list of external errors, meaning the developer's own code
     * determines there is an error and supplies a list of them here.
     * These will survive through clearValidation() and validate() since they are not generated by validators, 
     * but they will be cleared by clearExternalIssuesFound().
     * 
     * Invokes the onValueHostValidationStateChanged callback unless skipCallback is true.
    
     * When Business Logic gathers data from the UI, it runs its own final validation.
     * If its own business rule has been violated or there is another issue, 
     * it should be passed here where it becomes exposed to 
     * the Validation Summary (getIssuesFound) and optionally for an individual ValueHostName,
     * by specifying that valueHostName in ValueHostName.
     * Each time its called, all previous external errors are abandoned.
     * @param errors - A list of external errors to show or null to indicate no errors.
     * @param options - Only considers the skipCallback option.
     * @param determinedLocally - when true, your app's code figured out this issue and the error will be
     * revised by the next local validation. When false, for everything else. Allows post validation errors
     * generated by a server to avoid blocking the next attempt to save. Internally sets IssueFound.doNotSave to 
     * this value.
     * @returns when true, the validation snapshot has changed.
     */
    addExternalIssuesFound(errors: Array<IssueFound> | null, determinedLocally: boolean, options?: ValidateOptions): boolean;


    /**
     * Alternative way to add external issues using an external issue converter.
     * When your issues are in another format, create an IExternalIssueConverter to transform them into IssueFound instances.
     * and pass your format into the externalErrors parameter and supply that converter.
     * @param externalErrors The external errors to be converted into internal issues.
     * @param externalIssueConverter The converter used to transform external errors into IssueFound instances.
     * @param determinedLocally When true, your app's code figured out this issue and the error will be revised by the next local validation. When false, for everything else. Allows post validation errors generated by a server to avoid blocking the next attempt to save.
     * @param options Only considers the skipCallback option.
     */
    addExternalIssuesFound(externalErrors: string | unknown[] | object,
        externalIssueConverter: IExternalIssuesConverter,
        determinedLocally: boolean, options?: ValidateOptions): boolean;   
    
    /**
     * For a single external issuefound, meaning the developer's own code
     * determines there is an error and supplies it here.
     * These will survive through clearValidation() and validate() since they are not generated by validators, 
     * but they will be cleared by clearExternalIssuesFound().
     * Invokes the onValueHostValidationStateChanged callback unless skipCallback is true.

     * @param error - The IssueFound to add to the list of external IssuesFound.
     * @param options - Only considers the skipCallback option.
     * @param determinedLocally - when true, your app's code figured out this issue and the error will be
     * revised by the next local validation. When false, for everything else. Allows post validation errors
     * generated by a server to avoid blocking the next attempt to save. Internally sets IssueFound.doNotSave to 
     * this value.
     * @returns when true, the validation snapshot has changed.
     */
    addExternalIssueFound(error: IssueFound, determinedLocally: boolean, options?: ValidateOptions): boolean;
    
    /**
     * Discards all external errors previously set with addExternalIssuesFound.
     * @param options - Only considers the skipCallback and retainFailureIssues option.
     * @returns when true, the validation snapshot has changed.
     */
    clearExternalIssuesFound(options?: ValidateOptions): boolean;

    /**
     * Lists all issues found (error messages and supporting info) for a single FieldValueHost.
     * @returns An array of issues found. 
     * When null, there are no issues and the data is valid. If there are issues, when all
     * have severity = warning, the data is also valid. Anything else means invalid data.
     * Each contains:
     * - name - The name for the ValueHost that contains this error. Use to hook up a click in the summary
     *   that scrolls the associated input field/element into view and sets focus.
     * - errorCode - Identifies the validator supplying the issue.
     * - severity - Helps style the error. Expect Severe, Error, and Warning levels.
     * - errorMessage - Fully prepared, tokens replaced and formatting rules applied
     * - summaryMessage - The message suited for a Validation Summary widget.
     */
    getIssuesForField(valueHostName: ValueHostName): Array<IssueFound> | null;

    /**
     * A list of all issues from all ValidatorsValueHostBases optionally for a given group.
     * Use with a Validation Summary widget and when validating the Model itself.
     * @param group - Omit or null to ignore groups. Otherwise this will match to ValidatorsValueHostBases with 
     * the same group (case insensitive match).
     * @returns An array of details of issues found. 
     * When null, there are no issues and the data is valid. If there are issues, when all
     * have severity = warning, the data is also valid. Anything else means invalid data.
     * Each contains:
     * - name - The name for the ValueHost that contains this error. Use to hook up a click in the summary
     *   that scrolls the associated input field/element into view and sets focus.
     * - errorCode - Identifies the validator supplying the issue.
     * - severity - Helps style the error. Expect Severe, Error, and Warning levels.
     * - errorMessage - Fully prepared, tokens replaced and formatting rules applied. 
     * - summaryMessage - The message suited for a Validation Summary widget.
     */
    getIssuesFound(group?: string): Array<IssueFound> | null;

    /**
     * Returns the highest-ranked type among the manager's current issues.
     * IllegalInput ranks above Failure, which ranks above Validation; an issue
     * with no type ranks as Validation. This does not run validation.
     * Group filtering follows getIssuesFound(), including its handling of external issues.
     * @param group - Optional validation group used to retrieve the issues.
     * @returns The highest-ranked issue type, or undefined when there are no issues.
     */
    getRankedIssueType(group?: string): IssueType | undefined;

    /**
     * Server-side: package validation results for transfer to the client as a string.
     * The client can pass that string to fromValidationPayload to restore issue state.
     * The consumer can then transfer this string to the client and use fromValidationPayload to restore the state of validation.
     * The internals are not intended for use by the consumer.
     * Combines validator-generated IssuesFound with user-supplied external IssueFound.
     * @param externalIssues - Errors from business logic, external validators, etc.
     * @returns Package ready for HTTP/API response
     */
    toValidationPayload(externalIssues: Array<IssueFound> | null): string;

    /**
     * Client-side: restore transferred IssueFound state from toValidationPayload().
     * Imported issues are routed through addExternalIssueFound().
     * Issues may align to validator-owned state by errorCode during import.
     * If they align, the validator's IssueFound shape is used instead of the imported one, 
     * allowing the UI to use the validator's errorMessage with tokens replaced.
     * If they do not align, the imported IssueFound is used as-is, but with doNotSave=false 
     * to allow the next validation attempt to clear it.
     * @param payload - Validation data from server
    * @returns true if state changed
    */
    fromValidationPayload(payload: string): boolean;
    //#region state management

    /**
     * Get the current state of the ValueHostsManager as a string.
     * It packages state in StateContainer and converts to JSON for transfer.
     * Typically used with the page generated on the server after a round-trip.
     * Object values are serialized using registered DataTypeIdentifiers.
     * Register compatible identifiers when capturing and restoring the state.
     * @returns The JSON string representing the current state of the ValueHostsManager.
     */
    captureState(): string;
    /**
     * Broadcasts the current state of both ValueHostsManager and ValueHosts
     * to any listeners that need to be aware of changes.
     * FieldValueHost uses this to report its textvalue through ValueHostsManager.onTextValueChanged
     * and validation state through ValueHostsManager.onValueHostValidationStateChanged.
     * ValueHostsManager reports its own ValidationState through onValidationStateChanged.
     * Normally those events are fired at appropriate times.
     * However, when recreating ValueHostsManager with its state from a previous lifecycle,
     * that state does not cause the usual events to be fired automatically.
     * Calling broadcastState() ensures that the current state is communicated to all relevant listeners.
     * This mostly targets pages generated on the server side, like MVC.
     * @param validationState - When true, broadcast the current validation state.
     * @param values - When true, broadcast the current values of the ValueHosts.
     */
    broadcastState(validationState?: boolean, values?: boolean): void

    /**
     * ValueHosts that validate should try to fire onValidationStateChanged, even though they also 
     * fire onValueHostValidationStateChanged. This allows systems that observe validation changes 
     * at the valueHostsManager level to know.
     * This function is optionally debounced with a delay in ms coming from
     * ValueHostsManager.notifyValidationStateChangedDelay
     * @param validationState
     * @param options
     */
    notifyValidationStateChanged(validationState: ValidationState | null, options?: ValidateOptions): void;   
    
    
    /**
     * Upon changing the value of a ValueHost, other ValueHosts need to know. 
     * They may have Conditions that take the changed ValueHost into account and
     * will want to revalidate or set up a state to force revalidation.
     * This goes through those ValueHosts and notifies them.
     */
    notifyOtherValueHostsOfValueChange(valueHostIdThatChanged: ValueHostName, revalidate: boolean): void;
    
    /**
     * Report that a ValueHost had its instance state changed.
     * @param valueHost 
     * @param instanceState 
     */
    notifyValueHostInstanceStateChanged(valueHost: IValueHost, instanceState: ValueHostInstanceState): void;   
    
    /**
     * Recommended call after initializing values to take on some wrap up operations.
     * - Perform preliminary validation (validate({preliminary: true}))
     * - Have any FieldValueHosts.isCalculated = true get calculated.
     * These actions will always invoke any setup callbacks, such as reporting a value changed
     * due to calculation or validation state changed.
     */
    valuesInitialized(): void;
    //#endregion

    /**
     * Gets a CSS selector identifying the DOM container for this ValueHostsManager.
     * It was previously setup through the ValueHostsManagerConfig.containerIdentifier property 
     * or the builder's containerIdentifier property.
     * If this returns undefined, jivs-dom will default to using the `form` element as the container.
     * However, expect an error reminding you to provide a more specific containerIdentifier
     * if the query finds more than one or zero matches.
     */
    getContainerIdentifier(): string | undefined;

    /**
     * Metadata allows storing arbitrary key-value pairs associated with the ValueHostsManager instance.
     * 
     * Retrieve the metadata item associated with the given key. Returns undefined if the key does not exist.
     * @param key The key of the metadata item to retrieve.
     * @returns
     */
    getMetadata(key: string): unknown | undefined;

    /**
     * Metadata allows storing and retrieving arbitrary key-value pairs associated with the ValueHostsManager instance.
     * Store or discard a metadata item associated with the given key. 
     * If the value is undefined, the metadata item is discarded.
     * @param key The key of the metadata to store or discard
     * @param value The value to store or if undefined, discard.
     */
    setMetadata(key: string, value: unknown | undefined): void;
//#region Submitter support
    /**
     * Establish a Submitter to handle the submission workflow.
     * Each ValueHostsManager can have only one, set through this method
     * as you create the ValueHostsManager instance.
     * When needed, use startSubmission() to create a new submission attempt
     * which will interact with your submitter.
     * Throws if one is already attached or if
     * the submitter is attached to another manager.
     */
    setSubmitter(submitter: ISubmitter): void;

    /**
     * Starts a submission workflow, using the attached submitter.
     * This function expects to be called by multiple submission attempts
     * because the user may request multiple submissions in succession, 
     * especially while previous submissions are still being processed asynchronously.
     * Only the first active one is useful. Yet, subsequent calls will still create new attempts 
     * that will have their doNotSave flag set accordingly. In that case,
     * do not proceed with the save operation.
     * Throws when no submitter has been attached.
     * 
     * ```ts
     * const submission = vhm.startSubmission<Person, AppContext>(context);
     * try {
     *     if (!submission.canProceed)
     *         return;
     *     await submission.tryResolveValidatedModel();
     *     if (!submission.canProceed) {
     *         // The attempt already released any guard it acquired.
     *         return;
     *     }
     * 
     *     const response = await savePerson(submission.model); // app specific function
     *     await submission.applyResponse(response);
     *     if (submission.canProceed)
     *         showSaved(submission.model);    // app specific function
     * }
     * catch (error) {
     *     submission.applyError(error);
     * }
     * finally {
     *     submission.finish();
     * }
     * ```
     */
    startSubmission<TModel, TContext = undefined>(context?: TContext): ISubmission<TModel, TContext>;    
    //#endregion
}

/**
 * Stateful values from the instance of ValueHostsManager.
 * This is expected to be retained by the creator of ValueHostsManager
 * so the hosting HTML can be regenerated and a new ValueHostsManager
 * is created with the retained state.
 * In a SPA, it may not be necessary to handle states like that.
 * The SPA may keep an instance of ValueHostsManager for the duration needed.
 * Each entry in ValueHostInstanceStates must have a companion in ValueHosts and ValueHostConfigs.
 */
export interface ValueHostsManagerInstanceState {
    /**
     * Mostly here to provide a way to detect a change in the state quickly.
     * This value starts at 0 and is incremented each time ValueHostsManager
     * stores a changed state.
     */
    stateChangeCounter?: number;
}

/**
 * Provides the configuration for the ValueHostsManager constructor
 */
export interface ValueHostsManagerConfig
{

    /**
     * Services that are needed by ValueHostsManager
     */
    services: IJivsServices;

    /**
     * Initial list of ValueHostConfigs. Here's where all of the action is!
     * Each ValueHostConfig describes one ValueHost (which is info about one value in your app),
     * plus its validation rules.
     * If rules need to be changed later, either create a new instance of ValueHostsManager
     * or use its addValueHost, addOrUpdateValueHost, discardValueHost methods.
     */
    valueHostConfigs: Array<ValueHostConfig>;    

    /**
     * Behavioral settings for how ValueHostsManager should operate. Here are its options with their default values:
     * - activeCultureID = from CultureService.defaultCultureId
     * - disableFormattingOnValueChange = false, which means when a value changes, it is formatted and the formatted value is set.
     * - disableParsingOnValueChange = false, which means when a text value changes, it is parsed and the parsed value is set.
     * 
     * These properties can be set in the ValueHostsManagerConfig.behaviors or Builder.behaviors property. 
     * It is also available in the ValueHostsManager.behaviors property.
     */
    behaviors?: Behaviors;

    /**
     * A CSS selector identifying the DOM container for this ValueHostsManager.
     * Multiple managers on a page can each use a different form or region.
     *
     * When using jivs-dom or jivs-simpledom, an empty or omitted identifier defaults
     * to `form`. The selector must match exactly one element; otherwise an error is thrown.
     *
     * Set this property when the page has no form element or has multiple form elements.
     * For example, use `'#formId'` to select a form by its id.
     * Set it on ValueHostsManagerConfig or on the builder's containerIdentifier property.
     */
    containerIdentifier?: string;

    /**
     * The state previously captured by ValueHostsManager.captureState(). 
     * This property is used to restore the state of the ValueHostsManager when it is constructed.
     * Its value is expected to be a JSON string previously returned by ValueHostsManager.captureState() with no changes.
     * Typically used with the page generated on the server after a round-trip.
     */
    capturedState?: string;
}

export type ValidationStateChangedHandler
    = (valueHostsManager: IValueHostsManager, validationState: ValidationState) => void;

export type ValueHostsManagerConfigChangedHandler
    = (valueHostsManager: IValueHostsManager, valueHostConfigs: Array<ValueHostConfig>) => void;
 
/**
 * Provides callback hooks for the consuming system to supply to ValueHostsManager.
 */
export interface IValueHostsManagerCallbacks
    extends IValueHostCallbacks,
    IValidatorsValueHostCallbacks,
    IFieldValueHostChangedCallback
{

    /**
     * Use this when caching the configuration for a later creation of ValueHostsManager.
     * 
     * Called when the configuration of ValueHosts has been changed, by these members
     * of ValueHostsManager: addValueHost, addOrUpdateValueHost, addOrMergeValueHost,
     * discardValueHost.
     * The supplied object is a clone so modifications will not impact the ValueHostsManager.
     * 
     * Note that where a ValueHostConfig has a property that references a function,
     * you will have to retain that reference in some way to reuse it.
     * In particular, ValidatorConfig.conditionCreator.
     */
    onConfigChanged?: ValueHostsManagerConfigChangedHandler | null;

    /**
     * Called when the state of validation has changed on a ValidatableValueHost.
     * That includes validate(), clearValidation(), addExternalIssuesFound(), 
     * clearExternalIssuesFound() and a few edge cases.
     * Supplies the current ValidationState to the callback.
     * Examples: Use to notify the Validation Summary widget(s) to refresh.
     * Use to change the disabled state of the submit button based on validity.
     * See also onValueHostValidationStateChanged for a similar callback from
     * individual ValueHosts.
     */
    onValidationStateChanged?: ValidationStateChangedHandler | null;


    /**
     * Provides a debounce delay for onValidationStateChanged notifications. The delay is in milliseconds.
     * 
     * onValidationStateChanged runs after each valueHost.validate() call, even though onValueHostValidationStateChanged also runs.
     * Some features need to know about the general change to the validation state, not just
     * on the individual field. So they expect onValidationStateChanged to run after valueHost.validate() runs.
     * A call by ValueHostsManager.validate() will validate a list of valueHosts, and
     * all of them will try to invoke onValidationStateChanged. That's too many in a short period.
     * This debounces them so ValueHostsManager.validated() generally has one call.
     * 
     * Leave undefined to use the default of defaultNotifyValidationStateChangedDelay.
     * Set to 0 to disable the debounce.
     */
    notifyValidationStateChangedDelay?: number;        
}

export const DefaultNotifyValidationStateChangedDelay = 100;

/**
 * Behaviors for how operations in ValueHostsManager should be performed. These are not required to be supplied.
 * They are here to allow the consuming system to change the behavior of ValueHostsManager.
 * The default behaviors are:
 * - activeCultureID = undefined, which means use the default culture from CultureService.defaultCultureId
 * - disableFormattingOnValueChange = false, which means when a value changes, it is formatted and the formatted value is set.
 * - disableParsingOnValueChange = false, which means when a text value changes, it is parsed and the parsed value is set.
 * 
 * These properties can be set in the ValueHostsManagerConfig.behaviors or Builder.behaviors property. 
 * It is also available in the ValueHostsManager.behaviors property.
 */
export interface Behaviors
{
    /**
     * The Culture Identifier, like 'en' or 'en-GB', that is used to format and parse values.
     * When not supplied, the default culture is used which is from CultureService.defaultCultureId.
     */
    activeCultureId?: string;
    /**
     * FieldValueHosts.setValue() function can format the native value into a string and set it
     * as the text value. If the ValueHostsManager.onTextValueChanged callback is supplied, it will be invoked with the formatted value,
     * letting your UI also refresh the text value. 
     * When true, the value is not formatted and the raw value is set.
     * When false, when a value changes, it is formatted and the formatted value is set.
     * 
     * If you want to selectively control formatting, leave this true and leverage the FieldValueHostConfig.formatterLookupKey property as follows:
     * - Turn off formatting: formattingLookupKey = null
     * - Leave on formatting: formattingLookupKey = undefined or any other string value. When undefined, the lookupKey used is from the dataType of the ValueHost.
     */
    disableFormattingOnValueChange?: boolean;
    /**
     * FieldValueHosts.setTextValue() function can parse the text value into a native value and set it
     * as the value. If the ValueHostsManager.onValueChanged callback is supplied, it will be invoked with the parsed value.
     * When true, the text value is not parsed and the raw text value is set.
     * When false, when a text value changes, it is parsed and the parsed value is set.
     * 
     * If you want to selectively control parsing, leave this true and leverage the FieldValueHostConfig.parserLookupKey property as follows:
     * - Turn off parsing: parserLookupKey = null
     * - Leave on parsing: parserLookupKey = undefined or any other string value. When undefined, the lookupKey used is from the dataType of the ValueHost.
     */
    disableParsingOnValueChange?: boolean;

    /**
     * The default for FieldValueHostConfig.reformatTextValue when it is not assigned. 
     * See {@link jivs-engine/ValueHosts/Types/FieldValueHost!FieldValueHostConfig} for details.
     * It is used by setTextValue() to determine if the text value should be reformatted when the value changes.
     * When true, the text value is reformatted.
     * If left unassigned, it defaults to false. You must opt-in for this feature. It is not the default behavior.
     */
    reformatTextValue?: boolean;
}
export function createBehaviors(services: IJivsServices): Behaviors
{
    return {
        activeCultureId: services.cultureService.defaultCultureId,
        disableFormattingOnValueChange: false,
        disableParsingOnValueChange: false
    };
}

/**
 * ValueHostsManager retains its state through a string containing this object in JSON format.
 * It is generated by ValueHostsManager.captureState() and restored through the constructor 
 * using ValueHostsManagerConfig.capturedState.
 */
export interface StateContainer
{
    jivs_state: 'internal',
    /**
     * The InstanceState for the ValueHostsManager itself.
     */
    vhm: ValueHostsManagerInstanceState;
    /**
     * The state for each ValueHost. The array may not have the same states for all the ValueHostConfigs
     * you are supplying. It will create defaults for those missing and discard those no longer in use.
     */
    vh: Array<ValueHostInstanceState>;

    behaviors?: Behaviors;
}

/**
 * Determines if the object implements IValueHostsManager.
 * @param source 
 * @returns source typecasted to IValueHostsManager if appropriate or null if not.
 */
export function toIValueHostsManager(source: any): IValueHostsManager | null
{
    if (source && typeof source === 'object') {
        const test = source as IValueHostsManager;
        if (
            test.getValueHost !== undefined &&
            test.services !== undefined &&
            test.addValueHost !== undefined &&
            test.addOrUpdateValueHost !== undefined &&
            test.getFieldValueHost !== undefined &&
            test.validate !== undefined &&
            test.clearValidation !== undefined &&
            test.isValid !== undefined &&
            test.doNotSave !== undefined &&
            test.getIssuesFound !== undefined
        )
            return test;
    }
    return null;
}


/**
 * Determines if the object implements IValueHostsManagerCallbacks.
 * @param source 
 * @returns source typecasted to IValueHostsManagerCallbacks if appropriate or null if not.
 */
export function toIValueHostsManagerCallbacks(source: any): IValueHostsManagerCallbacks | null
{
    if (toIValidatorsValueHostCallbacks(source))
    {
        const test = source as IValueHostsManagerCallbacks;     
        if (test.onValidationStateChanged !== undefined &&
            test.onConfigChanged !== undefined)
            return test;
    }
    return null;
}

/**
 * Allows classes to expose their reference to an IValueHostsManager
 * (which is usually the ValueHostsManager).
 */
export interface IValueHostsManagerAccessor
{
    readonly valueHostsManager: IValueHostsManager;
}

/**
 * Determines if the object implements IValueHostsManagerAccessor.
 * @param source 
 * @returns source typecasted to IValueHostsManagerAccessor if appropriate or null if not.
 */
export function toIValueHostsManagerAccessor(source: any): IValueHostsManagerAccessor | null
{
    if (source && typeof source === 'object') {
        const test = source as IValueHostsManagerAccessor;     
        if (test.valueHostsManager !== undefined)
            return test;
    }
    return null;
}

export interface IChangeTracker
{
    /**
     * Determines if any of the tracked value hosts have changed since they were captured.
     * @returns True if any of the tracked value hosts have changed since they were captured; otherwise, false.
     */    
    inputChanged(): boolean;
    /**
     * Updates the captured state of the tracked value hosts to their current state.
     */
    refresh(): void;
    dispose(): void;
}