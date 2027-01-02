/**
 * {@inheritDoc jivs-engine/ValueHosts/Types/ValueHost }
 * @module jivs-engine/ValueHosts/AbstractClasses/ValueHostBase
 */
import { ValueHostName as valueHostName } from '../DataTypes/BasicTypes';
import { ConditionEvaluateResult, ICondition } from '../Interfaces/Conditions';
import type { IDataTypeIdentifierService } from '../Interfaces/DataTypeIdentifierService';
import { toIDisposable } from '../Interfaces/General_Purpose';
import { LoggingLevel } from '../Interfaces/LoggingService';
import type { IValueHostsManager, StateContainer } from '../Interfaces/ValueHostsManager';
import type { IJivsServices } from '../Interfaces/JivsServices';
import { type IValueHost, type SetValueOptions, type ValueHostConfig, type ValueHostInstanceState, toIValueHostCallbacks, UndefinedValueSerializationDataType, ValidTypesForInstanceStateStorage } from '../Interfaces/ValueHost';
import { IValueHostGenerator } from '../Interfaces/ValueHostFactory';
import { assertNotNull, assertWeakRefExists, CodingError, ensureError } from '../Utilities/ErrorHandling';
import { LoggingFacade } from '../Utilities/LoggingFacade';
import { deepClone, deepEquals } from '../Utilities/Utilities';

/**
 * Standard implementation of IValueHost
 */
export abstract class ValueHostBase<TConfig extends ValueHostConfig,
    TState extends ValueHostInstanceState,
    TOptions extends SetValueOptions = SetValueOptions>
    implements IValueHost<TOptions> {
    constructor(valueHostsManager: IValueHostsManager, config: TConfig, state: TState) {
        assertNotNull(valueHostsManager, 'valueHostsManager');
        assertNotNull(config, 'config');
        assertNotNull(state, 'state');
        this._valueHostsManager = new WeakRef<IValueHostsManager>(valueHostsManager);
        this.finalizeConfig(config);
        this._config = config;
        this._instanceState = this.deserializeInstanceState(state, valueHostsManager.services.dataTypeIdentifierService);
    }
    //#region IValueHostsManagerAccessor
    public get valueHostsManager(): IValueHostsManager {
        assertWeakRefExists(this._valueHostsManager, 'ValueHostManager disposed');
        return this._valueHostsManager.deref()!;
    }
    private readonly _valueHostsManager: WeakRef<IValueHostsManager>;

    //#endregion IValueHostsManagerAccessor

    protected finalizeConfig(config: TConfig): void {
        if (config.dataType && config.dataType.endsWith('?'))
        {
            if (config.nullable === false)
                throw new CodingError('Nullable type conflict');
            config.dataType = config.dataType.slice(0, -1);
            config.nullable = true;
        }
    }
    
    protected get services(): IJivsServices {
        return this.valueHostsManager.services;
    }
    /**
     * Always supplied by constructor. Treat it as immutable.
     * Expected to be changed only by the caller (business logic)
     * and at that time, it must replace this instance with 
     * a new one and a new Config instance.
     */
    protected get config(): TConfig {
        return this._config;
    }
    private readonly _config: TConfig;

    /**
     * Participates in releasing memory.
     * While not required, the idea is to be a more friendly participant in the ecosystem.
     * Note that once called, expect null reference errors to be thrown if any other functions
     * try to use them.
     */
    public dispose(): void {
        toIDisposable(this._config)?.dispose();
        (this._config as any) = undefined;
        this._instanceState = undefined!;
        (this._valueHostsManager as any) = undefined!;
        (this._logger as any) = undefined!;
    }

    /**
     * Provides an API for logging, sending entries to the loggingService.
     */
    protected get logger(): LoggingFacade
    {
        if (!this._logger)
            this._logger = new LoggingFacade(this.services.loggingService,
                'ValueHost', this, this.getName(), false);
        return this._logger;
    }
    private _logger: LoggingFacade | null = null;    


    //#region IValueHost
    /**
 * Gets the type of ValueHost. See ValueHostType enumeration for the possible values.
 */
    public getType(): string
    {
        return this.config.valueHostType ?? 'Unknown';
    }
    /**
     * Provides a unique name for this ValueHost.
     * Consuming systems use this name to locate the ValueHost
     * for which they will transfer a value, via ValueHostsManager.getValueHost(this name)
     */
    public getName(): valueHostName {
        return this.config.name;
    }

    /**
     * A user friendly name for this ValueHost, to be shown in tooltips, error messages,
     * etc found in this ValueHostConfig that have the {Label} token.
     * Localization should occur when setting up the ValueHostConfig.
     */
    public getLabel(): string {
        const label = (this.config.label ?? '') as string;
        const labell10n: string | null = (this.config.labell10n ?? null) as string | null;
        if (labell10n)
            return this.services.errorMessagesService.localize(this.valueHostsManager.behaviors.activeCultureId!, labell10n, label)!;
        return label;
    }

    /**
     * Gets the typed value in its native form,
     * ready for use by the caller without string conversion.
     * For example, a Date object or a number.
     * Returns undefined in several cases. Undefined means "has no value":
     * - Field has yet to be assigned a value or was directly assigned undefined.
     * - The ValueHost is not enabled, including either enabled flag or enabler condition being false.
     * - The text value was assigned, but parsing into the typed value failed.
     */
    public getValue(): any
    {
        if (!this.isEnabled()) {
            this.getValueWhenDisabledLog();
            return undefined;
        }
        return this.instanceState.value;
    }
    protected getValueWhenDisabledLog(): void {
        this.logger.message(LoggingLevel.Info, () => `ValueHost "${ this.getName() }" disabled. Value is undefined.`);
    }

    /**
    * Replaces the typed value and optionally validates in subclasses
    * that implement IValidatableValueHost. 
    * Call when the typed value was changed directly by consuming code.
    * @param value - The typed value to store. Use undefined to indicate that the
    * typed value could not be resolved from the text value, such as when parsing fails.
    * All other values, including null and the empty string, are treated as real data.
    * When undefined, IsChanged is still set to true unless options.Reset = true.
    * @param options -
    *    * validate - Invoke validation after setting the value.
    *    * Reset - Clear validation state, unless validate = true, and set IsChanged to false.
    *    * injectedError - If you handle parsing before calling setValue(), your parser may have returned
    *          an error. Assign this object to contain the error message and other info.
    *          Internally Jivs will provide a Validator with the error message to report the error.
    *          If setup, you can give it an errorCode. If not supplied, know that ErrorMessagesService will
    *          use the errorCode value of 'InjectedError' to localize the error message. 
    *          You can also provide a summaryMessage for use in a summary of validation errors.
    *    * SkipValueChangedCallback - Skips the automatic callback setup with the 
    *      OnValueChanged property.
    */
    public setValue(value: any, options?: TOptions): void {
        if (!options)
            options = {} as TOptions;
        this.logger.message(LoggingLevel.Debug, () => `setValue(${value})`);
        if (!this.canChangeValueCheck(options))
            return;
        
        const oldValue: any = this.instanceState.value;   // even undefined is supported
        // If reset is requested, the value is brand new and needs to be treated as changed
        let changed = !deepEquals(value, oldValue) || options.reset === true;
        this.updateInstanceState((stateToUpdate) => {
            if (changed) {
                stateToUpdate.value = value;
            }
            this.additionalInstanceStateUpdatesOnSetValue(stateToUpdate, changed, options!);
            return stateToUpdate;
        }, this);
        this.useOnValueChanged(changed, oldValue, options);
    }

    /**
     * For setValue functions to check for disabled before trying to change.
     */
    protected canChangeValueCheck(options: TOptions): boolean
    {
        if (this.readOnly && !options.overrideReadOnly)
        {
            this.logger.message(LoggingLevel.Info, () => `ValueHost "${ this.getName() }" read-only.`);
            return false;
        }
       
        if (!this.isEnabled())
        {
            if (options.ensureEnabled) {
                this.setEnabled(true);
                options.reset = true;   // forced
            }
            else if (!options.overrideDisabled)
            {
                this.logger.message(LoggingLevel.Warn, () => `ValueHost "${ this.getName() }" disabled. Value not changed`);
                return false;
            }
            else
                this.logger.message(LoggingLevel.Info, () => `overrideDisabled option on ValueHost "${ this.getName() }". Value changed`);
        }
        return true;
    }

    /**
     * Consuming system calls this when it attempts to resolve
     * the input field/element value but cannot. It identifies that the native value
     * is undefined.
     * Note this does not reset IsChanged to false without explicitly 
     * specifying options.Reset = true;
     * @param options - 
     * validate - Invoke validation after setting the value.
     * Reset - Clears validation (except when validate=true) and sets IsChanged to false.
     * injectedError - If you handle parsing before calling setValueToUndefined(), your parser may have returned
     *      an error. Assign this object to contain the error message and other info.
     *      Internally Jivs will provide a Validator with the error message to report the error.
     *      If setup, you can give it an errorCode. If not supplied, know that ErrorMessagesService will
     *      use the errorCode value of 'InjectedError' to localize the error message. 
     *      You can also provide a summaryMessage for use in a summary of validation errors.
     */
    public setValueToUndefined(options?: TOptions): void {
        this.setValue(undefined, options);
    }

    protected additionalInstanceStateUpdatesOnSetValue(stateToUpdate: TState, valueChanged: boolean, options: TOptions): void {
        if (options.reset)
        {
            stateToUpdate.baseChangeCounter = (stateToUpdate.changeCounter ?? 0) + 1;
            stateToUpdate.changeCounter = stateToUpdate.baseChangeCounter;
        }
        else if (valueChanged)
            stateToUpdate.changeCounter = (stateToUpdate.changeCounter ?? 0) + 1;
    }

    protected useOnValueChanged(changed: boolean, oldValue: any, options: TOptions): void {
        if (changed && (!options || !options.skipValueChangedCallback))
            toIValueHostCallbacks(this.valueHostsManager)?.onValueChanged?.(this, oldValue);
    }

    /**
     * A name of a data type used to lookup supporting services specific to the data type.
     * See the {@link jivs-engine/DataTypes/Types/LookupKey | LookupKey}. Some examples: "String", "Number", "Date", "DateTime", "MonthYear"
     */
    public getDataType(): string | null {
        return this.config.dataType ?? null;
    }
    /**
     * Provides a localized name for the data type when it needs to be shown to the user.
     * Since the ValueHostConfig.dataType is optional, this will end up returning the empty string,
     * unless the native value has been assigned and the DataTypeIdentifierService can figure out its lookupKey.
     */
    public getDataTypeLabel(): string {
        let dt = this.getDataType();
        if (!dt) {
            const value = this.getValue();
            if (value != null) { // null or undefined
                dt = this.services.dataTypeIdentifierService.identify(value);
            }
        }
        return dt ? (this.services.errorMessagesService.getDataTypeLabel(this.valueHostsManager.behaviors.activeCultureId!, dt)!) : '';
    }
    /**
     * Indicates whether the ValueHost can accept null as a valid value.
     * If true, the ValueHost allows null values.
     * If false, null is not considered a valid value.
     * Value comes from ValueHostConfig.nullable.
     * The DataTypeCheckCondition uses this flag to determine if null is an acceptable value for the ValueHost.
     */
    public get isNullable(): boolean {
        return this.config.nullable ?? false;
    }
    /**
     * Determines how the validation system sees the Value in terms of editing.
     * When true, it was changed. When false, it was not.
     * The setValue()/setTextValue()/setValues() functions are the only ones to change this flag.
     * They all set it to true automatically except set it to false when the option.Reset is true.
     * The ValueHost.validate() function may skip validation of an FieldValueHost when IsChanged is false,
     * depending on the options for validate. For example, calling validate immediately after loading
     * up the form, you want to avoid showing Category=Require validators. Those should appear only
     * if the user edits, or when the user attempts to submit.
     */
    public get isChanged(): boolean
    {
        let baseline = this.instanceState.baseChangeCounter ?? 0;
        return (this.instanceState.changeCounter ?? 0) - baseline > baseline;
    }
    /**
     * Returns the number of times the ValueHost's value has changed.
     * This counter increments with each change, providing a way to track modifications over time.
     * The isChanged flag is related, but also takes into account a base counter (isChanged = this.changeCounter - base > base)
     * and is updated by Validating with SetValueOptions.reset = true.
     */
    public get changeCounter(): number {
        return this.instanceState.changeCounter ?? 0;
    }

    /**
     * Indicates whether the ValueHost is read-only, which means that calls to setValue,
     * setValues, setTextValue, and similar functions will not modify the value.
     * They will simply log and stop without making any changes.
     * 
     * This property is usually not user driven. It reflects a condition of the ValueHost
     * which doesn't support modification of its value. This includes CalcValueHost
     * and FieldValueHost when its calculation option is setup.
     * 
     * It can be overridden in SetValueOptions with overrideReadOnly.
     * 
     * In the base class, it always returns false.
     */
    public get readOnly(): boolean {
        return false;
    }

    /**
     * Determines if the ValueHost is enabled for user interaction.
     * It is enabled unless you explicilty set it to false using
     * ValueHostConfig.initialEnabled : false, 
     * setup the EnablerCondition which determines when it is enabled,
     * or the ValueHost's own setEnabled() function.
     * 
     * When the ValueHost is disabled:
     * - Both getValue() and getTextValue() always return undefined.
     * - The setValue() and related functions will not change the value. However, they offer the overrideDisabled option
     *   to force the change.
     * - All validation is disabled and its ValidationStatus reports ValidationState.Disabled.
     */
    public isEnabled(): boolean
    {
        if (this.instanceState.enabled === false)
            return false;
        if (this._withinIsEnabled)
            throw new CodingError(`The Enabler condition for ValueHost '${ this.getName()}' cannot depend on that same ValueHost, either directly or through another ValueHost.`);
        this._withinIsEnabled = true;
        try
        {
            const enabler = this.getEnablerCondition();
            if (enabler)
            {
                try
                {
                    // NOTE: The result of the enabler does not change any state of the valueHost,
                    // unlike setEnabled(false) which clears validation.
                    const result = enabler.evaluate(this, this.valueHostsManager);
                    if (result === ConditionEvaluateResult.Match)
                        return true;
                    if (result === ConditionEvaluateResult.NoMatch)
                        return false;
                }
                catch (e) {
                    const err = ensureError(e);
                    this.logger.error(err);
                    throw err;
                }
            }

            // enablerCondition takes precedence over instanceState.enabled except when enabled is explicitly set to true, which takes the highest precedence. 
            // This allows the enabler condition to disable the ValueHost, but not to enable it when it would otherwise be disabled by initialEnabled or instanceState.enabled.
            if (this.instanceState.enabled === true)
                return true;

            if (!this.config.enablerConfig && this.config.initialEnabled !== undefined)
                return this.config.initialEnabled;
        
            return true;
        }
        finally
        {
            this._withinIsEnabled = false;
        }
    }
    private _withinIsEnabled: boolean = false;
    /**
     * 
     * @returns 
     */
    protected getEnablerCondition(): ICondition | null {
        if (this._enablerCondition === undefined)
            if (this.config.enablerConfig) {
                try {
                    this._enablerCondition = this.services.conditionFactory.create(this.config.enablerConfig!);
                }
                catch (e) {
                    const err = ensureError(e);                    
                    this.logger.error(err);
                    throw err;
                }
            }
            else
                this._enablerCondition = null;
        return this._enablerCondition;
    }
    private _enablerCondition: ICondition | null | undefined = undefined;

    /**
     * Sets the enabled state of the ValueHost.
     * When the ValueHost is disabled:
     * - Both getValue() and getTextValue() always return undefined.
     * - The setValue() and related functions will not change the value. However, they offer the overrideDisabled option
     *   to force the change.
     * - All validation is disabled and its ValidationStatus reports ValidationState.Disabled.
     * 
     * This value is part of the ValueHost's InstanceState, not the Config,
     * although the ValueHostConfig.initialEnabled is used when it is not set in the state.
     * @param enabled 
     */
    public setEnabled(enabled: boolean): void {
        this.logger.message(LoggingLevel.Debug, () => `setEnabled(${enabled})`);        
        this.updateInstanceState((stateToUpdate) => {
            stateToUpdate.enabled = enabled;
            return stateToUpdate;
        }, this);
    }
    /**
     * The initial enabled state of the ValueHost as specified in the configuration.
     * This configuration value is used when instance state has not set enabled and no enabler is configured.
     * When undefined, the ValueHost will use true unless overridden by an EnablerCondition
     * or setEnabled().
     * 
     * FormInstaller and Readers can explicitly change the enabled state if
     * this is undefined. It helps to set this explicitly on FieldValueHosts 
     * that do not have an editor in the form when using FormInstaller.
     */
    public get initialEnabled(): boolean | undefined {
        return this.config.initialEnabled;
    }

    //#endregion IValueHost

    //#region instancestate
    /**
     * Broadcasts the current state of the ValueHost to any listeners or managers that need to be aware of changes.
     * FieldValueHost uses this to report its textvalue through ValueHostsManager.onTextValueChanged
     * and validation state through ValueHostsManager.onValueHostValidationStateChanged.
     * Normally those events are fired at appropriate times.
     * However, when recreating ValueHostsManager with its state from a previous lifecycle,
     * that state does not cause the usual events to be fired automatically.
     * Calling broadcastState() ensures that the current state is communicated to all relevant listeners.
     * This mostly targets pages generated on the server side, like MVC.
     * @param validationState - Whether to broadcast the validation state.
     * @param values - Whether to broadcast the current values of the ValueHost.
     */
    public broadcastState(validationState: boolean = true, values: boolean = true): void
    {

    }
    
    /* 
     * Current state for the associated ValueHost.
     * Only ValueHostsManager owns the state. This instance is a reference
     * to the value in ValueHostsManager.
     * InstanceState is considered immutable. If it needs to change,
     * the ValueHostsManager must discard the current ValueHost instance
     * and create a new one. The InstanceState contained in the ValueHostsManager
     * must be supplied to the new ValueHost instance to restore the state.
    */
    protected get instanceState(): TState {
        return this._instanceState;
    }
    private _instanceState: TState;

    /**
     * Adds a separately prepared state to the container for JSON serialization.
     * The live state is not changed.
     */
    public _captureState(stateContainer: StateContainer): void
    {
        stateContainer.vh?.push(this.serializeInstanceState());
    }

    /**
     * Prepares a copy of the complete instance state for JSON serialization.
     * Object values use a registered DataTypeIdentifier, while undefined
     * values use the reserved serialization marker. Overrides may prepare
     * additional state properties but must not mutate live state or shared
     * nested objects.
     * @returns A state object ready to add to the captured state container.
     * @throws CodingError when the value cannot be captured.
     */
    protected serializeInstanceState(): TState {
        const state = { ...this.instanceState };
        delete state._sdt;
        const value: unknown = state.value;
        if (value === undefined) {
            state._sdt = UndefinedValueSerializationDataType;
        }
        else if (value !== null && typeof value === 'object') {
            const identifier = this.services.dataTypeIdentifierService.find(value);
            if (!identifier)
                throw new CodingError(`ValueHost "${this.getName()}" has no DataTypeIdentifier for its value.`);
            if (identifier.dataTypeLookupKey.toLowerCase() === UndefinedValueSerializationDataType)
                throw new CodingError(`ValueHost "${this.getName()}" uses the reserved DataTypeIdentifier key "${identifier.dataTypeLookupKey}".`);
            const serializedValue = identifier.serialize(value);
            if (serializedValue === undefined)
                throw new CodingError(`DataTypeIdentifier "${identifier.dataTypeLookupKey}" returned undefined for ValueHost "${this.getName()}".`);
            state.value = serializedValue;
            state._sdt = identifier.dataTypeLookupKey;
        }
        else if (typeof value === 'number' && !Number.isFinite(value)) {
            throw new CodingError(`ValueHost "${this.getName()}" cannot serialize a non-finite number.`);
        }
        else if (value !== null && typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
            throw new CodingError(`ValueHost "${this.getName()}" cannot serialize a value of type "${typeof value}".`);
        }
        return state;
    }

    /**
     * Restores a captured value before the supplied state becomes live.
     * Overrides may restore additional properties using their own markers,
     * but must only work with the supplied state and identifier service, not
     * other ValueHost members. This method runs during the base constructor.
     * Caller-owned state must not be modified.
     * @param state - The state supplied to the constructor.
     * @param identifierService - Resolves the identifier used during capture.
     * @returns The native state, without the base serialization marker.
     * @throws CodingError if the captured identifier is not registered.
     */
    protected deserializeInstanceState(state: TState, identifierService: IDataTypeIdentifierService): TState {
        if (state._sdt === undefined)
            return state;

        const restoredState = { ...state };
        if (state._sdt.toLowerCase() === UndefinedValueSerializationDataType) {
            restoredState.value = undefined;
        }
        else {
            const identifier = identifierService.findByLookupKey(state._sdt, true);
            if (!identifier)
                throw new CodingError(`No DataTypeIdentifier for captured key "${state._sdt}" on ValueHost "${state.name}".`);
            restoredState.value = identifier.deserialize(state.value);
        }
        delete restoredState._sdt;
        return restoredState;
    }

    /**
     * Use to change anything in ValueHostInstanceState without impacting the immutability 
     * of the current instance.
     * Your callback will be passed a cloned instance. Change any desired properties
     * and return that instance. It will become the new immutable value of
     * the InstanceState property.
     * If changes were made, the OnValueHostInstanceStateChanged event is fire.
     * @param updater 
     * @returns true when the state did change. false when it did not.
     */
    public updateInstanceState(updater: (stateToUpdate: TState) => TState,
        source: IValueHost): boolean {
        assertNotNull(updater, 'updater');
        const toUpdate = deepClone(this.instanceState);
        const updated = updater(toUpdate);
        if (!deepEquals(this.instanceState, updated)) {
            this._instanceState = updated;
            this.valueHostsManager.notifyValueHostInstanceStateChanged(source, updated);
            return true;
        }
        return false;
    }

    /**
     * Adds a custom entry into the ValueHost's state
     * or removes it when value = undefined.
     * @param key 
     * @param value - when undefined, it removes the value from the state
     */
    public saveIntoInstanceState(key: string, value: ValidTypesForInstanceStateStorage | undefined): void {
        this.updateInstanceState((stateToUpdate) => {
            if (!stateToUpdate.items)
                stateToUpdate.items = {};
            if (value !== undefined)
                stateToUpdate.items[key] = value;
            else
                delete stateToUpdate.items[key];
            return stateToUpdate;
        }, this);

    }
    /**
     * Use to retrieve a value from the state that was stored
     * with saveIntoInstanceState().
     * @param key 
     * @returns the stored value or undefined if nothing is stored.
     */
    public getFromInstanceState(key: string): ValidTypesForInstanceStateStorage | undefined {
        return this.instanceState.items ? this.instanceState.items[key] : undefined;
    }
}


export abstract class ValueHostBaseGenerator implements IValueHostGenerator {
    public abstract canCreate(config: ValueHostConfig): boolean;

    public abstract create(valueHostsManager: IValueHostsManager, config: ValueHostConfig, state: ValueHostInstanceState): IValueHost;

    /**
     * Looking for changes to the ValidationConfigs to impact IssuesFound.
     * If IssuesFound did change, fix ValidationStatus for when Invalid to 
     * review IssuesFound in case it is only a Warning, which makes ValidationStatus Valid.
     * @param state 
     * @param config 
     */
    public abstract cleanupInstanceState(state: ValueHostInstanceState, config: ValueHostConfig): void;
    public createInstanceState(config: ValueHostConfig): ValueHostInstanceState {
        return {
            name: config.name,
            value: config.initialValue
        };
    }

}

/**
 * Supports the configuration process. In order to assign a data type,
 * you supply its name. If you append a '?' at the end, it marks the data type as nullable,
 * which means it sets ValueHostConfig.nullable for you.
 * This function is intended to make readable and clear the intention of marking a data type as nullable.
 * ```ts
 * builder.field('exampleField', nullable(LookupKey.String));
 * // results in ValueHostConfig.dataType = 'String' and ValueHostConfig.nullable = true
 * ```
 * The '?' is stripped out from ValueHostConfig.dataType as the ValueHost is created.
 * @param dataType - the data type string to make nullable
 * @returns 
 */
export function nullable(dataType: string): string
{
    assertNotNull(dataType, 'dataType');
    if (!dataType.endsWith('?'))
        return dataType + '?';
    return dataType;
}