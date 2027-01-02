/**
 * A ValueHost that supports field validation.
 * It is associated with the input field/element itself.
 * It provides:
 * - validate() function which returns Validation Results in the form of a list of IssuesFound.
 * - A list of Validators, each for a single validation rule and containing their own error messages
 * - An additional value that can be validated, the value directly from the Input, which is often
 *   quite different from the value intended to be stored in the Model/Entity.
 * @module jivs-engine/ValueHosts/ConcreteClasses/FieldValueHost
 */
import { deepEquals, valueForLog } from '../Utilities/Utilities';
import { ConditionCategory, ICondition } from '../Interfaces/Conditions';
import { ValidationSeverity, ValidationStatus } from '../Interfaces/Validation';
import { ValueHostType } from '../Interfaces/ValueHostFactory';
import { FieldValueHostConfig, FieldValueHostInstanceState, IFieldValueHost, FieldValueHostSetValueOptions, toIFieldValueHostCallbacks } from '../Interfaces/FieldValueHost';
import { ValueHostConfig } from '../Interfaces/ValueHost';
import { ValidatorsValueHostBase, ValidatorsValueHostBaseGenerator } from './ValidatorsValueHostBase';
import { LoggingLevel, LoggingCategory, LogOptions } from '../Interfaces/LoggingService';
import { IValidator, ValidatorConfig, ValidatorType } from '../Interfaces/Validator';
import { IValidatorsValueHost, toIValidatorsValueHost } from '../Interfaces/ValidatorsValueHostBase';
import { IValueHostsManager } from '../Interfaces/ValueHostsManager';
import { DataTypeResolution } from '../Interfaces/DataTypes';
import { ensureError } from '../Utilities/ErrorHandling';
import { ValueAdapterRule } from '../Interfaces/ValueAdapterService';
import { ValueHostName } from '../DataTypes/BasicTypes';
import { DataTypeCheckCondition } from '../Conditions/ConcreteConditions';
import { ConditionType } from '../Conditions/ConditionTypes';


/**
 * A ValueHost for validation of a single field-like value. It is the most common ValueHost 
 * you will use because it works both with user input and with model properties to provide validation.
 *
 * On the client side, it supports editing widgets whose values are handled in text form.
 * On the server side, it supports model properties whose incoming values may also arrive
 * in text form before being resolved to their typed form.
 *
 * Because validation may need to evaluate either representation, an IFieldValueHost tracks:
 * - text value - the value exactly as supplied in text form
 * - typed value - the value in its native application form
 *
 * The text value may fail to resolve to the typed value. Conditions that inspect text,
 * such as RequiredCondition and RegExpCondition, can evaluate text during editing.
 * DataTypeCheckCondition and most other Conditions evaluate the typed value.
 *
 * When configuring the ValueHostsManager for a FieldValueHost, use the builder's field() method.
 * ```ts
 * builder.field("firstName", LookupKey.String);
 * builder.field("birthDate", LookupKey.Date, { label: 'Birth Date' });
 * builder.field("Badge number", LookupKey.String)
 *      .required()
 *      .regExp(/^\d{3}\-\d{2}-[A-D]{4}$/);
 * ```
 * 
 * If configuring directly from a Config object, use the ValueHostType.Field type and provide a list of ValidatorConfigs.
 * ```ts
 * const config: FieldValueHostConfig = <FieldValueHostConfig>{
 *    valueHostType: ValueHostType.Field,
 *    name: "firstName",
 *    dataType: LookupKey.String,
 * ...and more...
 * };
 * ```
*/
export class FieldValueHost<TConfig extends FieldValueHostConfig = FieldValueHostConfig,
    TState extends FieldValueHostInstanceState = FieldValueHostInstanceState,
    TOptions extends FieldValueHostSetValueOptions = FieldValueHostSetValueOptions>
    extends ValidatorsValueHostBase<TConfig, TState, TOptions>
    implements IFieldValueHost<TOptions> {
    constructor(valueHostsManager: IValueHostsManager, config: TConfig, state: TState) {
        super(valueHostsManager, config, state);
    }

    /**
     * Switches readonly on when the FieldValueHost is driven by a calculation.
     */
    public override get readOnly(): boolean
    {
        if (this.isCalculated)
            return true;
        return super.readOnly;
    }
    /**
     * Indicates whether the value of this FieldValueHost is calculated based on other values.
     * If true, the value is derived rather than directly set by the user or external source.
     */
    public get isCalculated(): boolean
    {
        return !!this.config.calculation?.sourceValueHostName;
    }

    /**
     * Called by setValue() to determine if a formatter is setup and the value is formattable.
     * If so, it determines the text value, and calls upon setValues() to handle it all.
     * Supports config.formatterLookupKey.
     * Also supports options.disableFormatter to skip formatting.
     * @param value 
     * @param options 
     * @returns When true, it used the formatter and finished with setValues. No further work is needed.
     * When false, setValue() should continue.
     */
    protected override tryFormatToText(value: any, options?: TOptions): boolean
    {
        /**
         * 
         * @param resolution 
         * @returns when true, it successfully sent
         */
        function sendResultAlong(resolution: DataTypeResolution<string>): boolean
        {
            if (resolution.errorDetails)
            {
                self.logger.message(LoggingLevel.Error, () => `Formatter reported error: ${ resolution.errorDetails!.errorMessage }`);
                return false;
            }

            self.logger.message(LoggingLevel.Debug, ()=> 'Formatter used. Switching to setValues()');
            self.setValues(value, resolution.value, options); 
            return true;
        }
        let self = this;
        // similar to tryParser.
        // if (value === undefined)
        //     return false;
        if (this.valueHostsManager.behaviors.disableFormattingOnValueChange === true)
        {
            this.logger.message(LoggingLevel.Debug, () => 'behaviors.disableFormattingOnValueChange=true');
            return false;
        }
        if (options?.disableFormatter)
        {
            this.logger.message(LoggingLevel.Debug, () => 'option.disableFormatter=true');
            return false;
        }
        if (this.config.formatterLookupKey === null)   // null means no formatter is configured. undefined means use the default formatter for the data type.
        {
            this.logger.message(LoggingLevel.Debug, () => 'config.formatterLookupKey=null');
            return false;
        }
        if (value === undefined)
        {
            // special case: value is undefined, skip formatting and treat text value as undefined too
            this.setValues(value, undefined, options);
            return true;
        }

        const dtfs = this.services.dataTypeFormatterService;
        if (dtfs.isActive())
        {
            const lookupKey = this.config.formatterLookupKey ?? this.getDataType() ?? null;
            if (lookupKey)
            {
                try
                {
                    this.logger.message(LoggingLevel.Debug, () => 'Attempt to format into text value');
                    const result = dtfs.format(value, lookupKey, this.valueHostsManager.behaviors.activeCultureId!);
                    return sendResultAlong(result);
                }
                catch (e) // the service threw
                {
                    const err = ensureError(e);
                    this.logger.error(err); // will throw if SevereErrorBase
                    throw e;
                }
            }
            this.logger.message(LoggingLevel.Debug, () => 'Did not format. No lookupKey supplied by config.formatterLookupKey or getDataType()');
        }
        return false;
    }

    //#region IFieldValueHost
    /**
     * Gets the current text value exactly as last provided.
     * This is the string representation before parsing into the typed value.
     * For example, a date field or posted form value is exposed as text, not as a Date.
     * The text is returned unchanged, with no trimming or other normalization applied.
     * Returns undefined in several cases. Undefined means "has no value":
     * - Field has yet to be assigned a value or was directly assigned undefined.
     * - The ValueHost is not enabled, including either enabled flag or enabler condition being false.
     */
    public getTextValue(): string | undefined
    {
        if (!this.isEnabled())
        {
            this.getValueWhenDisabledLog();
            return undefined;
        }
        return this.instanceState.textValue;
    }

    /**
     * Replaces the text value and if the parser is configured, also updates the typed value accordingly.
     *
     * Call when application code updates the text representation of the value.
     * On the client side, this is typically called from an onchange handler.
     * On the server side, this is used when incoming data provides text values
     * rather than native typed values.
     *
     * Common server-side examples include:
     * - posted form values
     * - query string values
     * - route values
     * - API or JSON payloads whose values are represented as strings
     *
     * The typed value may be set manually. Alternatively, configure a DataTypeParser through
     * TextValueOptionConfig.parserLookupKey to resolve it automatically. When configured,
     * setTextValue() will run the parser and set the typed value for you, including when
     * parsing fails.
     *
     * @param textValue - The text value to store exactly as supplied.
     * @param options
     *  - duringEdit - Set to true for an intermediate edit activity rather than a completed change.
     *    For example, on the client side this may be used for an HTMLInputElement.oninput event,
     *    where the user is still editing. In this mode, only validators intended for in-progress
     *    edits are used. Specifically, their Condition implements IEvaluateConditionDuringEdits,
     *    and IEvaluateConditionDuringEdits.evaluateDuringEdit() is used instead of
     *    ICondition.evaluate().
     *  - validate - Invoke validation after setting the text value.
     *  - reset - Clear validation state, unless validate = true, and set IsChanged to false.
     *  - disableParser - When true, do not use the DataTypeParser to resolve the typed value
     *    from the text value.
     *  - injectedError - If you handle parsing before calling setTextValue(), your parser may have returned
     *       an error. Assign this object to contain the error message and other info.
     *       Internally Jivs will provide a Validator with the error message to report the error.
     *       If setup, you can give it an errorCode. If not supplied, know that ErrorMessagesService will
     *       use the errorCode value of 'InjectedError' to localize the error message. 
     *       You can also provide a summaryMessage for use in a summary of validation errors.
     *  - skipValueChangedCallback - Skip the automatic callback setup through the OnValueChanged property.
     */
    public setTextValue(textValue: string | undefined, options?: TOptions): void {
        if (!options)
            options = {} as TOptions;

        this.logger.message(LoggingLevel.Debug, () => `setTextValue(${valueForLog(textValue)})`);        
        let oldEnabled = this.instanceState.enabled ?? true;
        if (!this.canChangeValueCheck(options))
            return;        
        let newEnabled = this.instanceState.enabled ?? true;

        // as a rule, if we enable the field via options.ensureEnabled, it also reflects a change
        // even if skipIfUnchanged is true.
        const oldValue: any = this.instanceState.textValue;
        let changed = !deepEquals(textValue, oldValue) || oldEnabled !== newEnabled;        
        if (!changed && options.skipIfUnchanged)
        {
            this.logger.message(LoggingLevel.Debug, () => `skipped because value is unchanged with skipIfUnchanged=true`);
            return;
        }
        if (this.tryParse(textValue, options))
        {
            this.tryReformatTextValue(textValue!, options);
            return; 
        }
        // If reset is requested, the value is brand new and needs to be treated as changed
        if (options.reset)
        {
            changed = true;
        }


        let valStateChanged = false;
        this.updateInstanceState((stateToUpdate) => {
            if (changed) {
                valStateChanged = (stateToUpdate.status !== ValidationStatus.NeedsValidation) || (stateToUpdate.corrected === true);
                this.setInstanceStateStatus(stateToUpdate, ValidationStatus.NeedsValidation);
                delete stateToUpdate.corrected;
                stateToUpdate.textValue = textValue;
            }
            this.additionalInstanceStateUpdatesOnSetValue(stateToUpdate, changed, options!);
            return stateToUpdate;
        }, this);
        this.processValidationOptions(options, valStateChanged); //NOTE: If validates or clears, results in a second updateInstanceState()
        this.notifyOthersOfChange(options);
        this.useOnTextValueChanged(changed, oldValue, options);
    }

    /**
     * Determines if parsing is setup and the value is parsable (must be a string). 
     * If so, it determines the native value, and calls upon setValues() to handle it all.
     * If the parser detects an error, the native value will be set to undefined
     * and options.injectedError gets set to the parser's reported error info.
     * Supports config.parserLookupKey.
     * 
     * @param textValue 
     * @param options - Set disableParser = true to prevent parsing. When duringEdit=true,
     * parsing is not supported and this function returns false.
     * @returns True used the parser and finished with setValues. No further work is needed.
     * False means the parser is not used, and setTextValue should continue.
     */
    protected tryParse(textValue: any, options: TOptions): boolean
    {
        function sendResultAlong(resolution: DataTypeResolution<any>): void
        {
            const nativeValue = resolution.value; // may be undefined which indicates a parser error
            if (resolution.errorDetails)
                options.injectedError = resolution.errorDetails;

            self.logger.log(LoggingLevel.Debug, (options) => {
                if (resolution.errorDetails)
                    return {
                        message: `Parser reported error and assigned the native value to undefined: ${resolution.errorDetails!.errorCode}`,
                        data: resolution
                    };
                return {
                    message: 'Parsed into native value',
                    data: resolution
                };
            });

            self.setValues(nativeValue, textValue, options);
        }
        const self = this;
        // not supported in duringEdit mode as we are focused
        // on validating the input value alone
        if (options.duringEdit === true)
            return false;

        if (typeof textValue === 'string')
        {
            if (this.valueHostsManager.behaviors.disableParsingOnValueChange === true)
            {
                this.logger.message(LoggingLevel.Debug, () => 'behaviors.disableParsingOnValueChange=true');
                return false;
            }
            if (options.disableParser === true)
            {
                this.logger.message(LoggingLevel.Debug, () => 'option.disableParser=true');
                return false;
            }
            if (this.config.parserLookupKey === null)   // null means no parser is configured. undefined means use the default parser for the data type.
            {
                this.logger.message(LoggingLevel.Debug, () => 'config.parserLookupKey=null');
                return false;
            }            
            const dtps = this.services.dataTypeParserService;
            if (dtps.isActive())
            {
                const lookupKey = this.config.parserLookupKey ?? this.getDataType() ?? null;
                if (lookupKey)
                {
                        
                    try
                    {
                        this.logger.message(LoggingLevel.Debug, () => 'Attempt to parse into native value');
                        const cultureId = this.services.cultureService.defaultCultureId;
                        const result = dtps.parse(textValue, lookupKey, cultureId);
                        sendResultAlong(result);
                        return true;
                    }
                    catch (e)
                    {
                        const err = ensureError(e);
                        this.logger.error(err);
                        throw e;
                    }
                }
                this.logger.message(LoggingLevel.Debug, () => 'Did not parse. No lookupKey supplied by config.parserLookupKey or getDataType()');
            }
        }
         
        return false;
    }

    /**
     * A hybrid of setTextValue and tryFormatToText. It is called by setTextValue() to attempt reformatting
     * the text value when the typed value changes.
     * It has several goals:
     * - If the native value can be formatted, its text value is updated
     * - If the onTextValueChanged callback is configured, it is invoked with the new text value.
     * @param originalText 
     * @param options 
     * @returns 
     */
    protected tryReformatTextValue(originalText: string, options: TOptions): boolean
    {
        let reformat = this.config.reformatTextValue ?? (this.valueHostsManager.behaviors.reformatTextValue === true ? true : false);
        if (reformat)
        {
            const nativeValue = this.instanceState.value;
            if (nativeValue === undefined || this.valueHostsManager.behaviors.disableFormattingOnValueChange === true ||
                options?.disableFormatter || this.config.formatterLookupKey === null)
            {
                this.logger.message(LoggingLevel.Debug, () => 'Reformatting skipped. Either nativeValue is undefined or formatting is disabled.');
                return false;
            }

            const dtfs = this.services.dataTypeFormatterService;
            if (dtfs.isActive())
            {
                const lookupKey = this.config.formatterLookupKey ?? this.getDataType() ?? null;
                if (lookupKey)
                {
                    try
                    {
                        this.logger.message(LoggingLevel.Debug, () => 'Attempt to format into text value');
                        const result = dtfs.format(nativeValue, lookupKey, this.valueHostsManager.behaviors.activeCultureId!);
                        if (!result.errorDetails)
                        {
                            let newTextValue = result.value;
                            const changed = !deepEquals(newTextValue, originalText);
                            if (changed)
                            {
                                this.logger.message(LoggingLevel.Debug, () => `Reformatting updated text value`);
                                // does not change validation state, because its part of a larger process that already has addressed that.
                                this.updateInstanceState((stateToUpdate) =>
                                {
                                    stateToUpdate.textValue = newTextValue;
                                    return stateToUpdate;
                                }, this);
                                this.useOnTextValueChanged(changed, originalText, options);
                            }
                            else
                                this.logger.message(LoggingLevel.Debug, () => `Reformatted text value is the same as original. No change.`);
                            return true;
                        }
                    }
                    catch (e) // the service threw
                    {
                        const err = ensureError(e);
                        this.logger.error(err); // will throw if SevereErrorBase
                        throw e;
                    }
                }
                this.logger.message(LoggingLevel.Debug, () => 'Reformatting skipped. No lookupKey supplied by config.formatterLookupKey or getDataType()');
            }
            return false;
        }
        return false;
    }

    /**
     * Replaces both the typed value and the text value at the same time,
     * and optionally invokes validation.
     * Use when application code resolves both values together so there is
     * a single state change and validation pass.
     *
     * Note: This function does not use the DataTypeParser feature because
     * the typed value has already been resolved by the caller.
     *
     * @param nativeValue - The typed value to store. Use undefined to indicate that the
     * typed value could not be resolved from the text value, such as when parsing
     * a date from text fails. All other values, including null and the empty string,
     * are treated as real data.
     * @param textValue - The text value to store exactly as supplied.
     * @param options -
     *    * validate - Invoke validation after setting the values.
     *    * reset - Clear validation state, unless validate = true, and set IsChanged to false.
     *    * injectedError - If you handle parsing or formatting before calling setValues(), 
     *          your parser or formatter may have returned an error. 
     *          Assign this object to contain the error message and other info.
     *          Internally Jivs will provide a Validator with the error message to report the error.
     *          If setup, you can give it an errorCode. If not supplied, know that ErrorMessagesService will
     *          use the errorCode value of 'InjectedError' to localize the error message. 
     *          You can also provide a summaryMessage for use in a summary of validation errors.

     *    * skipValueChangedCallback - Skip the automatic callback setup through the OnValueChanged property.
     */
    public setValues(nativeValue: any, textValue: string | undefined, options?: TOptions): void {
        options = options ?? {} as TOptions;
        this.logger.message(LoggingLevel.Debug, () => `setValues(${valueForLog(nativeValue)}, ${valueForLog(textValue)})`);        
        if (!this.canChangeValueCheck(options))
            return;        
        const oldNative: any = this.instanceState.value;
        let nativeChanged = !deepEquals(nativeValue, oldNative);
        const oldText = this.instanceState.textValue;
        let textChanged = !deepEquals(textValue, oldText);
        // If reset is requested, the values are considered brand new and need to be treated as changed
        if (options.reset)
        {
            nativeChanged = true;
            textChanged = true;
        }
        const changed = nativeChanged || textChanged;
        let valStateChanged = false;
        this.updateInstanceState((stateToUpdate) => {
            if (changed) {
                // effectively clear past validation
                valStateChanged = (stateToUpdate.status !== ValidationStatus.NeedsValidation) ||
                    (stateToUpdate.issuesFound != null) ||
                    (stateToUpdate.corrected === true);
                this.setInstanceStateStatus(stateToUpdate, ValidationStatus.NeedsValidation);
                delete stateToUpdate.corrected;
                stateToUpdate.issuesFound = null;

                stateToUpdate.value = nativeValue;
                stateToUpdate.textValue = textValue;
            }
            this.additionalInstanceStateUpdatesOnSetValue(stateToUpdate, changed, options!);

            return stateToUpdate;
        }, this);

        this.processValidationOptions(options, valStateChanged); //NOTE: If validates or clears, results in a second updateInstanceState()
        this.notifyOthersOfChange(options);
        this.useOnValueChanged(nativeChanged, oldNative, options);
        this.useOnTextValueChanged(textChanged, oldText, options);
    }
/**
 * Ensures options type change is available.
 * @param options 
 */
    public override setValueToUndefined(options?: TOptions): void
    {
        super.setValueToUndefined(options);
    }

    //#endregion IFieldValueHost
    /**
     * Generates an array of all Validators from ValueHostConfig.validatorConfigs.
     * @returns 
     */
    protected override generateValidators(): Array<IValidator> {

        const validators: Array<IValidator> = super.generateValidators();
        this.ensureDataTypeCheckConditions(validators);
        return this.orderValidators(validators);
    }

    /**
     * A DataTypeCheckCondition is always required. It is added if missing.
     * The Data Type may have additional constraints that need to be enforced through specific conditions
     * that are supplied by the DataTypeCheckExtensionService. They are added here.
     * Moves an existing guard to the front before sorting, so it remains ahead of
     * other DataTypeCheckCondition instances when the field orders its validators.
     * @param validators The array of validators to which data type check conditions may be added.
     * @returns True if any data type check conditions were added, false otherwise.
     */
    protected ensureDataTypeCheckConditions(validators: Array<IValidator>): boolean
    {
        function createValidator(condition: ICondition) : IValidator
        {
            const config: ValidatorConfig = {
                validatorType: ValidatorType.Validator,
                conditionCreator: (requester) => condition,
                conditionConfig: null,
                errorMessage: null, // expecting ErrorMessagesService to contribute based on ConditionType + DataTypeLookupKey
                severity: ValidationSeverity.Severe
            };
            const validator = self.services.validatorFactory.create(self, config);
            self.logger.log(LoggingLevel.Info, () =>
            {
                return {
                    message: `Added ${ condition.conditionType } Condition for Data Type Check`,
                    category: LoggingCategory.Result,
                    identity: self.getName(),
                    feature: 'ValueHost'
                };
            });                                
            return validator;
        }
        let created = false;
        const self = this;
        // if no DataTypeCheckCondition exists, we may need to create one along with any additional conditions from the extension service
        // if one is found, it belongs first so it sorts before the rest
        const pos = validators.findIndex(validator => this.isNativeValueGuard(validator));
        if (pos > 0) {
            const dtcValidator = validators.splice(pos, 1)[0];
            validators.unshift(dtcValidator);
        }
        else if (pos < 0)
        {
            // if no DataTypeCheckCondition exists, create a placeholder at the beginning
            const dtcCondition = new DataTypeCheckCondition({
                conditionType: ConditionType.DataTypeCheck,
                valueHostName: null
            });
            validators.unshift(createValidator(dtcCondition));
            created = true;
        }

        if (this.services.dataTypeCheckExtensionService.enabled) {
            const lookupKey = this.getDataType();
            if (lookupKey) {
                const dtcConditions = this.services.dataTypeCheckExtensionService.createConditions(this, lookupKey);
                dtcConditions.forEach((condition) =>
                {
                    validators.push(createValidator(condition));
                    created = true;
                });
            }
        }
        return created;
    }

    /**
     * Orders the native-value guard before Require validators, then leaves all other
     * validators in their normal category order. The injected-error validator is
     * inserted separately after ordering and remains first.
     * @param unordered - Validators to order.
     * @returns The ordered validators.
     */
    protected override orderValidators(unordered: Array<IValidator>): Array<IValidator> {
        const ordered = super.orderValidators(unordered);
        const guardIndex = ordered.findIndex(validator => this.isNativeValueGuard(validator));
        if (guardIndex > 0) {
            const guard = ordered.splice(guardIndex, 1)[0];
            ordered.unshift(guard);
        }
        return ordered;
    }

    /**
     * Determines whether a validator supplies the field's top-level native-value
     * guard. A DataTypeCheckCondition unwrapped from a conditional wrapper does not.
     * @param validator - The validator to inspect.
     * @returns True when the validator supplies the required guard.
     */
    protected isNativeValueGuard(validator: IValidator): boolean {
        return validator.condition instanceof DataTypeCheckCondition && !validator.conditionWasUnwrapped;
    }

    /**
     * Whether any generated validator has a Require-category condition.
     * This does not depend on the validator's enabled state.
     */
    public get required(): boolean {
        return this.validators().some(validator => validator.condition.category === ConditionCategory.Require);
    }


    /**
     * Returns the value from FieldValueHostConfig.parserLookupKey.
     */
    public getParserLookupKey(): string | null | undefined
    {
        return this.config.parserLookupKey;
    }

    /**
     * The actual property name on the model. If its the same as Config.name,
     * this can be undefined.
     * Helps mapping between model and valuehost.
     */
    public getPropertyName(): string
    {
        return this.config.propertyName ?? this.getName();
    }    
    /**
     * Supports external data Readers to get the rule for how to handle unassigned values in the external source.
     * Supported by ModelReader, DictionaryReader, FormReader and other subclasses of ValueRulesReaderBase
     * See {@link jivs-engine/ReaderWriter/Types} for details.
     */
    public getReaderRule(): ValueAdapterRule | undefined {
        return this.config.readerRule;
    }
    /**
     * Supports external data Writers to get the rule for how to handle the native value when writing to the external source.
     * Supported by ModelWriter and other subclasses of WriterBase.
     * See {@link jivs-engine/ReaderWriter/Types} for details.
     */
    public getWriterRule(): ValueAdapterRule | undefined {
        return this.config.writerRule;
    }

    /**
     * Identifies the input element in the UI that is associated with this FieldValueHost by either
     * the FieldValueHostConfig.elementIdentifier property or the ValueHost name.
     * This is useful for UI frameworks that need to bind the FieldValueHost to a specific input element.
     * @param template - Optional template to format the element identifier. If provided, the elementIdentifier will be inserted into the template.
     * The string must contain "{0}" as a placeholder for the elementIdentifier. 
     * 
     * The template strategy allows for dynamic generation of element identifiers based on the FieldValueHost's configuration or other context.
     * For example, if the template is "container_{0}_input" and the elementIdentifier is "firstName", the resulting identifier will be "container_firstName_input".
     * 
     * If no template is provided, the raw elementIdentifier will be returned as-is.
     * 
     * @returns The identifier of the input element associated with this FieldValueHost, 
     * formatted according to the provided template if applicable. 
     * It always returns a value, whether its based on the elementIdentifier or the ValueHost name.
     */
    public getElementIdentifier(template?: string): string
    {
        const elementIdentifier = this.instanceState.elementIdentifier ?? this.config.elementIdentifier;
        if (template && elementIdentifier) {
            return template.replace("{0}", elementIdentifier);
        }
        return elementIdentifier ?? this.getName();
    }

    /**
     * Sometimes the element identifier is not known at configuration time and is only known at runtime.
     * This method allows you to set it later, so that the FieldValueHost can be associated with the correct input element in the UI.
     * 
     * @param elementIdentifier - The identifier of the input element associated with this FieldValueHost. 
     * Can be null or undefined if no association is needed in which case getElementIdentifier will return getName().
     */
    public setElementIdentifier(elementIdentifier: string | null | undefined): void
    {
        // will write to the FieldValueHostState so that it is persisted across state updates.
        this.updateInstanceState((stateToUpdate) => {
            stateToUpdate.elementIdentifier = elementIdentifier;
            return stateToUpdate;
        }, this);
    }

    /**
     * Returns true if the FieldValueHostConfig.elementIdentifier is set or setElementIdentifier set it.
     * Use it to determine you need to use setElementIdentifier() when your plan is to assign it based on
     * the state of the HTML after configuration.
     */
    public hasElementIdentifier(): boolean
    {
        const elementIdentifier = this.instanceState.elementIdentifier ?? this.config.elementIdentifier;
        return elementIdentifier != null && elementIdentifier !== '';
    }

    //#region Calculations
    /**
     * Will attempt to calculate the value of the FieldValueHost based on its calculation configuration.
     * 
     * NOTE: Takes no action when the ValueHost is disabled.
     * @param options 
     * @param valueHostIdThatChanged - The identifier of the value host that triggered this calculation, 
     * if applicable. When supplied, it must be in this calculation's dependency chain.
     * When not supplied, the calculation will proceed regardless of which value host changed.
     * @returns True if the calculation handled this FieldValueHost value, false otherwise.
     * Not impacted on whether the calculation actually ran.
     */
    public calculate(options: TOptions, valueHostIdThatChanged?: ValueHostName): boolean
    {
        if (this.config.calculation && this.config.calculation.sourceValueHostName)
        {
            let sourceVHN = this.config.calculation.sourceValueHostName;
            // Implement the calculation logic here based on the source value host.
            // If the value is updated due to the calculation, return true.
            let sourceValueHost = this.valueHostsManager.getCalcValueHost(sourceVHN);
            if (sourceValueHost)
            {
                // If valueHostIdThatChanged is supplied, ensure it is in the dependency chain of the source value host.
                // If the dependency chain is unassigned, do not calculate because
                // we are looking to trigger only when the changed value host is part of the dependency chain.
                if (valueHostIdThatChanged)
                {
                    if (!sourceValueHost.dependencyValueHostNames ||
                        !sourceValueHost.dependencyValueHostNames.includes(valueHostIdThatChanged))
                        return true;
                }
                let localOptions = { ...options, overrideReadOnly: true };
                if (!this.canChangeValueCheck(localOptions))
                    return true;                
                let value = sourceValueHost.getValue(); // may return undefined, which is still a valid value
                this.setValue(value, localOptions);
            }
            else
            {
                this.logger!.log(LoggingLevel.Error, (options) =>
                {
                    let data = options?.includeData ? {
                        'valueHostName': sourceVHN
                    } : undefined;
                    return {
                        message: `Source value host '${ sourceVHN }' not found for calculation.`,
                        category: LoggingCategory.Configuration,
                        feature: 'ValueHost',
                        type: this,
                        identity: this.getName(),
                        data: data
                    };
                });
            }
            return true;
        }
        return false;
    }

    public override otherValueHostChangedNotification(valueHostIdThatChanged: ValueHostName, revalidate: boolean): void
    {
        // execute first to ensure validation in the next step has the right value
        this.calculate(<TOptions> { validate: revalidate }, valueHostIdThatChanged);
        super.otherValueHostChangedNotification(valueHostIdThatChanged, revalidate);
    }

    /**
     * Provides the text to display when the value of this FieldValueHost is undefined due to a calculation.
     * This can be used to show a placeholder or informative message in the UI.
     * @returns The text to display when the value is undefined due to a calculation.
     * Values come from FieldValueHostConfig.calculation.textForUndefined and 
     * FieldValueHostConfig.calculation.textForUndefinedl10n.
     * If not found with calculation properties, it returns the empty string.
     */
    public textForUndefinedCalculationValue(): string
    {
        if (this.config.calculation)
            return this.services.errorMessagesService.localize(
                this.valueHostsManager.behaviors.activeCultureId!,
                this.config.calculation.textForUndefinedl10n ?? null,
                this.config.calculation.textForUndefined ?? null
            ) ?? '';
        return '';
    }
    //#endregion Calculations

    /**
     * Invokes the ValueHostsManager.onTextValueChanged callback.
     * Never invokes when changed = false, or options.skipValueChangedCallback is true.
     * @param changed - Only invoked when true
     * @param oldValue - The previous text value, which can be a string, null, or undefined.
     * - string - The previous text value as a string.
     * - null which means we have no value assigned
     * - undefined which means we don't have any previous value available
     * @param options - The options provided to the setTextValue() method.
     */
    protected useOnTextValueChanged(changed: boolean, oldValue: string | null | undefined, options: TOptions): void
    {
        if (changed && (!options || !options.skipValueChangedCallback))
            toIFieldValueHostCallbacks(this.valueHostsManager)?.onTextValueChanged?.(this, oldValue);
    }        
    
    /**
     * Broadcasts the current state of the ValueHost to any listeners or managers that need to be aware of changes.
     * FieldValueHost uses this to report its textvalue through ValueHostsManager.onTextValueChanged
     * and validation state through ValueHostsManager.onValueHostValidationStateChanged.
     * Normally those events are fired at appropriate times.
     * However, when recreating ValueHostsManager with its state from a previous lifecycle,
     * that state does not cause the usual events to be fired automatically.
     * Calling broadcastState() ensures that the current state is communicated to all relevant listeners.
     * This mostly targets pages generated on the server side, like MVC.
     */
    public override broadcastState(validationState: boolean = true, values: boolean = true): void
    {
        super.broadcastState(validationState, values);
        // Notify listeners that the text value has potentially changed.
        if (values)
            this.useOnTextValueChanged(true, undefined, {} as TOptions);
    }    
}

/**
 * Determines if the object implements IFieldValueHost.
 * @param source 
 * @returns source typecasted to IFieldValueHost if appropriate or null if not.
 */
export function toIFieldValueHost(source: any): IFieldValueHost | null {
    if (source instanceof FieldValueHost)
        return source as IFieldValueHost;

    if (toIValidatorsValueHost(source) &&
        hasIFieldValueHostSpecificMembers(source)) {
        return source as IFieldValueHost;
    }
    return null;
}
/**
 *  Returns true when it finds members introduced on IFieldValueHost.
 * @param source 
 * @returns 
 */
export function hasIFieldValueHostSpecificMembers(source: IValidatorsValueHost): boolean
{
    const test = source as IFieldValueHost;
    return (test.getTextValue !== undefined &&
        test.setTextValue !== undefined &&
        test.setValues !== undefined &&
        test.getParserLookupKey !== undefined &&
        test.getInjectedError !== undefined);
}

export class FieldValueHostGenerator extends ValidatorsValueHostBaseGenerator {
    public canCreate(config: ValueHostConfig): boolean {
        if (config.valueHostType != null)    // null/undefined
            return config.valueHostType === ValueHostType.Field;

        if ((config as FieldValueHostConfig).validatorConfigs === undefined)
            return false;
        return true;
    }
    public create(valueHostsManager: IValueHostsManager, config: FieldValueHostConfig, state: FieldValueHostInstanceState): IFieldValueHost {
        return new FieldValueHost(valueHostsManager, config, state);
    }

    public override createInstanceState(config: FieldValueHostConfig): FieldValueHostInstanceState {
        const state = super.createInstanceState(config);

        return {
            ...state,
            textValue: undefined
        };
    }
}
