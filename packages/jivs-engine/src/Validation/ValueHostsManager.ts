/**
 * ValueHostsManager is the central object for using this system.
 * It is where you describe the shape of your fields and their validation rules.
 * Its methods provide validation and the results of validation.
 * @module jivs-engine/ValueHostsManager/ConcreteClasses
 */
import { ValueHostName } from '../DataTypes/BasicTypes';
import { AsyncValidatorConfig, isAsyncValidatorConfig } from '../Interfaces/AsyncValidator';
import { ICalcValueHost } from '../Interfaces/CalcValueHost';
import { FieldValueHostSetValueOptions, IFieldValueHost, TextValueChangedHandler } from '../Interfaces/FieldValueHost';
import { toIDisposable } from '../Interfaces/General_Purpose';
import { IJivsServices } from '../Interfaces/JivsServices';
import { LoggingLevel } from '../Interfaces/LoggingService';
import { IStaticValueHost } from '../Interfaces/StaticValueHost';
import type { IValidatableValueHost, ValidatableValueHostBaseConfig, ValueHostValidationStateChangedHandler } from '../Interfaces/ValidatableValueHostBase';
import { type IssueFound, type ValidateOptions, ValidationRunOutcome, ValidationState, ValidationStatus } from '../Interfaces/Validation';
import { IValidatorsValueHost, ValidatorsValueHostBaseConfig, toIValidatorsValueHost } from '../Interfaces/ValidatorsValueHostBase';
import { IValueHost, ValueChangedHandler, ValueHostConfig, ValueHostInstanceState } from '../Interfaces/ValueHost';
import { IValueHostAccessor } from '../Interfaces/ValueHostAccessor';
import
    {
        type IValueHostsManager,
        type IValueHostsManagerCallbacks,
        type ValidationStateChangedHandler,
        type ValueHostsManagerConfig,
        type ValueHostsManagerInstanceState,
        Behaviors, createBehaviors,
        DefaultNotifyValidationStateChangedDelay,
        StateContainer,
        ValueHostsManagerConfigChangedHandler
    } from '../Interfaces/ValueHostsManager';
import { Debouncer } from '../Utilities/Debounce';
import { assertNotNull, CodingError, ensureError } from '../Utilities/ErrorHandling';
import { LoggingFacade } from '../Utilities/LoggingFacade';
import { deepClone, deepEquals, groupsMatch, preserveReferenceOnClone } from '../Utilities/Utilities';
import { toICalcValueHost } from '../ValueHosts/CalcValueHost';
import { toIFieldValueHost } from '../ValueHosts/FieldValueHost';
import { ModelValidatorsValueHostName, ModelValidatorsValueHostType } from '../ValueHosts/ModelValidatorsValueHost';
import { toIStaticValueHost } from '../ValueHosts/StaticValueHost';
import { ValidatableValueHostBase } from '../ValueHosts/ValidatableValueHostBase';
import { ValidatorsValueHostBase } from '../ValueHosts/ValidatorsValueHostBase';
import { ValueHostAccessor } from '../ValueHosts/ValueHostAccessor';

/** Captures the identity and value version of an input used by a manager run. */
interface ManagerValidationInput {
    name: ValueHostName;
    host: IValueHost;
    changeCounter: number;
}

/** Records the manager run and the inputs and built-in host runs it must still own. */
interface ManagerValidationRun {
    generation: number;
    inputs: ManagerValidationInput[];
    participatingHosts: Set<IValidatableValueHost>;
    hosts: Array<{ host: { readonly validationGeneration: number }; generation: number }>;
}

/**
 * ValueHostsManager is the central object for using this system.
 * It is where you describe the shape of your fields and their validation rules.
 * Once setup, it keeps a list of ValueHost objects that represent the elements of your model
 * or form, even if they don't need validation.
 * 
 * Configs are interfaces you use with plain objects to fashion them into 
 * ValueHostsManager's configuration. ValueHostConfig describes a ValueHost.
 * FieldValueHostConfig describes an FieldValueHost (which supports validation).
 * An FieldValueHost takes ValidatorConfigs to fashion its list of Validators.
 * An Validator takes various ConditionConfigs to fashion the specific 
 * validation rule.
 * 
 * ValueHostsManager's constructor takes a single parameter, but its a potent one:
 * it's Configuration object (type=ValueHostsManagerConfig). By the time you 
 * create the ValueHostsManager, you have provided all of those configs to
 * the Configuration object. It also supplies the JivsServices object,
 * state data, and callbacks. See the constructor's documentation for a sample of 
 * the Configuration object.
 * 
 * We recommend using your business logic to host the validation rules.
 * For that, you will need code that translates those rules into ValidatorConfigs.
 * Try to keep validation rules separate from your UI's code.
 * 
 * All Configs are considered immutable. If you need to make a change, you can
 * create a new instance of ValueHostsManager, or call its addValueHost, addOrUpdateValueHost,
 * or discardValueHost methods to keep the existing instance.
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
 * Notice that this class does not know anything about consuming system.
 * As a result depends on the consuming system to transfer values between
 * the UI and the ValueHosts. Auxillary Jivs libraries may handle this.
 */

export class ValueHostsManager<TState extends ValueHostsManagerInstanceState = ValueHostsManagerInstanceState>
    implements IValueHostsManager {
    /**
     * Constructor
     * @param config - Provides ValueHostsManager with numerous configuration settings.
     * It is just a simple object that you may initialize like this:
     * @example
     * ```ts
     * {
     *   behaviors: Behaviors;
     *   services: IJivsServices;
     *   valueHostConfigs: [
     *     // see elsewhere for details on ValueHostConfigs as they are the heavy lifting in this system.
     *     // Just know that you need one object for each value that you want to connect
     *     // to the ValueHostsManager
     *      ],
     *   capturedState?: string,
     * }
     * ```
     */
    constructor(config: ValueHostsManagerConfig) {
        assertNotNull(config, 'config');
        assertNotNull(config.services, 'services');
        // NOTE: We don't keep the original instance of Config to avoid letting the caller edit it while in use.
        // let savedServices = config.services;
        // config.services = null as any; // to ignore during DeepClone
        // let internalConfig = deepClone(config) as ValueHostsManagerConfig;
        // config.services = savedServices;
        // internalConfig.services = savedServices;

        // this._config = internalConfig;
        const internalConfig = this._config = ValueHostsManager.safeConfigClone(config);
        let behaviors = createBehaviors(this._config.services);
        if (!this._config.behaviors)
        {
            this._config.behaviors = behaviors;
        }
        else 
            this._config.behaviors = { ...behaviors, ...this._config.behaviors };

        this.restoreState(internalConfig);

        const configs = internalConfig.valueHostConfigs ?? [];

        for (const item of configs) {
            this.addValueHost(item as ValueHostConfig, null);   // will get its instance state from _lastValueHostInstanceStates
        }
    }

    public static safeConfigClone(config: ValueHostsManagerConfig): ValueHostsManagerConfig {
        // NOTE: We don't keep the original instance of Config to avoid letting the caller edit it while in use.
    //    const savedServices = config.services;
        preserveReferenceOnClone(config.services);
    //    config.services = null as any; // to ignore during DeepClone
        const internalConfig = deepClone(config) as ValueHostsManagerConfig;
    //    config.services = savedServices;
    //    internalConfig.services = savedServices;
        return internalConfig;
    }

    private restoreState(internalConfig: ValueHostsManagerConfig): void {
        let stateContainer: StateContainer = internalConfig.capturedState ? JSON.parse(internalConfig.capturedState) : null;

        this._instanceState = stateContainer?.vhm as TState ?? {};
        if (typeof this._instanceState.stateChangeCounter !== 'number')
            this._instanceState.stateChangeCounter = 0;
        // There may be valuehostinstancesstates that do not have an associated ValueHostConfig.
        // This allows for calling addValueHost manually later and the new ValueHost will
        // get attached to its instance state.
        if (stateContainer?.vh)
            stateContainer.vh.forEach((vhState) =>
                this._lastValueHostInstanceStates.set(vhState.name, vhState));
        if (stateContainer?.behaviors)
            // stateful data merges after supplied behaviors to ensure that any persisted behaviors take precedence.
            this._config.behaviors = { ...this._config.behaviors, ...stateContainer.behaviors};
    }

    /**
     * If the user needs to abandon this instance, they should use this to 
     * clean up active resources (like timers)
     */
    public dispose(): void {
        this._validationGeneration++;
        // Keep the logger available to validation calls that finish after disposal.
        this.logger;
        this._disposed = true;
        this.valueHosts.forEach((vh) => { vh.dispose(); });
        this.valueHosts.clear();
        (this._valueHosts as any) = undefined;

        this.valueHostConfigs.forEach((vhConfig) => toIDisposable(vhConfig)?.dispose());
        this.valueHostConfigs.clear();
        (this._valueHostConfigs as any) = undefined;

        toIDisposable(this._config)?.dispose();
        (this._config as any) = undefined;

        this._instanceState = undefined!;
        (this._lastValueHostInstanceStates as any) = undefined;

        this._vh?.dispose();
        this._vh = undefined;
        if (this._debounceVHValidated)
            this._debounceVHValidated.dispose();
        this._debounceVHValidated = null;
        this._onConfigChanged = null;
        this._onValueHostValidationStateChanged = null;
        this._onTextValueChanged = null;
        this._onValidationStateChanged = null;
        this._onValueChanged = null;

    }
    /**
     * Provides an API for logging, sending entries to the loggingService.
     */
    protected get logger(): LoggingFacade {
        if (!this._logger)
            this._logger = new LoggingFacade(this.services.loggingService,
                'Manager', this, null, false);
        return this._logger;
    }
    private _logger: LoggingFacade | null = null;
    private _disposed = false;
    // New manager runs, configuration changes, clearValidation, and disposal
    // invalidate earlier manager runs without waiting for their async work.
    private _validationGeneration = 0;

    protected get config(): ValueHostsManagerConfig {
        return this._config;
    }
    private readonly _config: ValueHostsManagerConfig;

    /**
     * Access to the JivsServices.
     */
    public get services(): IJivsServices {
        return this._config.services!;
    }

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
    public get behaviors(): Behaviors
    {
        return this._config.behaviors!; // assigned in constructor when missing
    }    
    /**
     * ValueHosts for all ValueHostConfigs.
     * Always replace a ValueHost when the associated Config or InstanceState are changed.
     */
    protected get valueHosts(): Map<string, IValueHost> {
        return this._valueHosts;
    }
    /**
     * This is the only place we expect to find strong references to ValueHosts
     * within a Manager. Use WeakRef elsewhere to point to the same instances.
     */
    private readonly _valueHosts: Map<string, IValueHost> = new Map<string, IValueHost>();

    /**
     * Provides a way to enumerate through existing ValueHosts.
     * @returns A generator that yields a tuple of [valueHostName, IValueHost]
     */
    public *enumerateValueHosts(filter?: (valueHost: IValueHost) => boolean): Generator<IValueHost> {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        for (const [name, vh] of this.valueHosts) {
            if (filter && !filter(vh))
                continue;
            yield vh;
        }
    }

    /**
     * ValueHostConfigs supplied by the caller (business logic).
     * Always replace a ValueHost when its Config changes.
     */
    protected get valueHostConfigs(): Map<string, ValueHostConfig> {
        return this._valueHostConfigs;
    }
    private readonly _valueHostConfigs: Map<string, ValueHostConfig> = new Map<string, ValueHostConfig>();

    /**
     * ValueHostInstanceStates and more.
     * A copy of this is expected to be retained (redux/localstorage/etc)
     * by the caller to support recreating the ValueHostsManager in a stateless situation.
     */
    protected get instanceState(): TState {
        return this._instanceState;
    }
    private _instanceState!: TState;

    /**
     * Value retained from the constructor to share with calls to addValueHost,
     * giving new ValueHost instances their last state.
     * Updated by onValueHostInstanceStateChanged so that calls to updateValueHost
     * and mergeValueHost will start with the last state, because both
     * calls discard the value host info for that name before creating it fresh.
     */
    private readonly _lastValueHostInstanceStates: Map<string, ValueHostInstanceState> = new Map<string, ValueHostInstanceState>();

    /**
     * Use to change anything in ValueHostsManagerInstanceState without impacting the immutability 
     * of the current instance.
     * Your callback will be passed a cloned instance. Change any desired properties
     * and return that instance. It will become the new immutable value of
     * the instanceState property.
     * @param updater - Your function to change and return a state instance.
     * @returns true when the state did change. false when it did not.
     */
    public updateInstanceState(updater: (stateToUpdate: TState) => TState): boolean {
        assertNotNull(updater, 'updater');
        const toUpdate = deepClone(this.instanceState);
        const updated = updater(toUpdate);
        if (!deepEquals(this.instanceState, updated)) {
            updated.stateChangeCounter = typeof updated.stateChangeCounter === 'number' ? updated.stateChangeCounter + 1 : 0;
            this._instanceState = updated;
            return true;
        }
        return false;
    }

    /**
     * Get the current state of the ValueHostsManager as a string.
     * It packages state in StateContainer and converts to JSON for transfer.
     * Typically used with the page generated on the server after a round-trip.
     * @returns The JSON string representing the current state of the ValueHostsManager.
     */
    public captureState(): string
    {
        const stateContainer: StateContainer = {
            jivs_state: 'internal',
            vhm: this._instanceState,
            vh: [],
            behaviors: this._config.behaviors
        };
        for (const [name, vh] of this.valueHosts)
        {
            vh._captureState(stateContainer);
        }

        return JSON.stringify(stateContainer);
    }

    /**
     * Adds a ValueHostConfig for a ValueHost not previously added. 
     * Does not trigger any notifications.
     * Exception when the same ValueHostConfig.name already exists.
     * @param config - a clone of this instance will be retained.
     * Can use builder.static(), builder.calc() or any ValueConfigHost. 
     * (builder is the Builder API)
     * @param initialState - When not null, this state object is used instead of an initial state.
     * It overrides any state supplied by the ValueHostsManager constructor.
     * It will be run through ValueHostFactory.cleanupInstanceState() first.
     * When null, the state supplied in the ValueHostsManager constructor will be used if available.
     * When neither state was supplied, a default state is created.
     */
    public addValueHost(config: ValueHostConfig,
        initialState: ValueHostInstanceState | null): IValueHost {
        assertNotNull(config, 'config');
        this.logger.message(LoggingLevel.Debug, () => `addValueHost(${config.name})`);

        if (!this.valueHostConfigs.has(config.name)) {
            if (initialState) // need to lock in the initial state for a later update
                this._lastValueHostInstanceStates.set(initialState.name, initialState);
            return this.applyConfig(config, initialState);
        }

        throw new CodingError(`Property ${config.name} already assigned.`);
    }
    /**
     * Replaces a ValueHostConfig for an already added ValueHost. It does not merge.
     * If merging is required, use the ValueHostConfigMergeService first.
     * Does not trigger any notifications.
     * If the name isn't found, it will be added.
     * Any previous ValueHost and its config will be disposed.
     * Be sure to discard any reference to the ValueHost instance that you have.
     * @param config - a clone of this instance will be retained.
     * Can use builder.static(), builder.calc() or any ValueConfigHost. 
     * (builder is the Builder API)
     * @param initialState - When not null, this state object is used instead of an initial state.
     * It overrides any state supplied by the ValueHostsManager constructor.
     * It will be run through ValueHostFactory.cleanupInstanceState() first.
     */
    public addOrUpdateValueHost(config: ValueHostConfig, initialState: ValueHostInstanceState | null): IValueHost {
        assertNotNull(config, 'config');

        if (this.valueHostConfigs.has(config.name)) {
            this.logger.message(LoggingLevel.Debug, () => `addOrUpdateValueHost(${config.name})`);
            return this.applyConfig(config, initialState);
        }
        return this.addValueHost(config, initialState);
    }
    /**
     * Replaces a ValueHostConfig for an already added ValueHost.
     * It merges the new config with the existing one using the ValueHostConfigMergeService.
     * The goal is to protect important business logic settings while allowing the UI
     * to inject new property values where appropriate.
     * Does not trigger any notifications.
     * If the name isn't found, it will be added.
     * Any previous ValueHost and its config will be disposed.
     * Be sure to discard any reference to the ValueHost instance that you have.
     * @param config - a clone of this instance will be retained.
     * Can use builder.static(), builder.calc() or any ValueConfigHost. 
     * (builder is the Builder API)
     * @param initialState - When not null, this state object is used instead of an initial state.
     * It overrides any state supplied by the ValueHostsManager constructor.
     * It will be run through ValueHostFactory.cleanupInstanceState() first.
     */
    public addOrMergeValueHost(config: ValueHostConfig, initialState: ValueHostInstanceState | null): IValueHost {
        assertNotNull(config, 'config');

        if (this.valueHostConfigs.has(config.name)) {
            const destinations: Array<ValueHostConfig> = [];
            this.valueHostConfigs.forEach((vhConfig) => destinations.push(vhConfig));
            const vhcms = this.services.valueHostConfigMergeService;
            let destinationToMerge = vhcms.identifyValueHostConflict(config, destinations);
            if (destinationToMerge) {
                destinationToMerge = deepClone(destinationToMerge) as ValueHostConfig; // don't want to let merge change the config already in use.
                vhcms.merge(config, destinationToMerge);
                return this.applyConfig(destinationToMerge, initialState);
            }
            else // defensive. Should always find destinationToMerge if it was in _valueHostConfigs
                /* istanbul ignore next */
                return this.applyConfig(config, initialState);
        }
        return this.addValueHost(config, initialState);
    }
    /**
     * Discards a ValueHost. 
     * Does not trigger any notifications.
     * @param valueHostName 
     */
    public discardValueHost(valueHostName: ValueHostName): void {
        assertNotNull(valueHostName, 'valueHostName');
        if (this.valueHostConfigs.has(valueHostName)) {
            this._validationGeneration++;
            this.valueHosts.get(valueHostName)!.dispose();  // this also calls valueHostConfigs.dispose if setup
            this.valueHosts.delete(valueHostName);

            toIDisposable(this.valueHostConfigs.get(valueHostName))?.dispose();
            this.valueHostConfigs.delete(valueHostName);

            this._lastValueHostInstanceStates.delete(valueHostName);

            this.invalidateValidationStateCache();
            this.invokeOnConfigChanged();
        }
    }
    /**
     * Creates the IValueHost based on the config and ensures
     * ValueHostsManager has correct and corresponding instances of ValueHost,
     * ValueHostConfig and ValueHostInstanceState.
     * Any previous ValueHost and its config will be disposed.
     * @param config - a clone of this instance will be retained
     * @param initialState - When not null, this ValueHost state object is used instead of an initial state.
     * It overrides any state supplied by the ValueHostsManager constructor.
     * It will be run through ValueHostFactory.cleanupInstanceState() first.
     * @returns 
     */
    protected applyConfig(config: ValueHostConfig, initialState: ValueHostInstanceState | null): IValueHost {
        this._validationGeneration++;
        config = deepClone(config); // our own private copy
        const factory = this.services.valueHostFactory; // functions in here throw exceptions if config is unsupported
        let state: ValueHostInstanceState | undefined = undefined;
        let existingState = initialState;
        const defaultState = factory.createInstanceState(config);

        if (!existingState)
            existingState = this._lastValueHostInstanceStates.get(config.name) ?? null;
        if (existingState) {
            const cleanedState = deepClone(existingState) as ValueHostInstanceState;  // clone to allow changes during Cleanup
            factory.cleanupInstanceState(cleanedState, config);
            // User may have supplied the state without
            // all of the properties we normally use.
            // Ensure all properties defined by createInstanceState() exist, even if their value is undefined
            // so that we have consistency. 
            state = { ...defaultState, ...cleanedState };
        }
        else
            state = defaultState;
        this.discardValueHost(config.name);

        const vh = factory.create(this, config, state);

        this.valueHosts.set(config.name, vh);
        this.valueHostConfigs.set(config.name, config);
        this.invalidateValidationStateCache();
        this.invokeOnConfigChanged();
        return vh;
    }
    /**
     * Executes the onConfigChanged callback if it is setup.
     * Sends cloned copies of all ValueHostConfigs.
     */
    protected invokeOnConfigChanged(): void {
        if (this.onConfigChanged) {
            const valueHostConfigs: Array<ValueHostConfig> = [];
            this.valueHostConfigs.forEach((vhConfig) => valueHostConfigs.push(deepClone(vhConfig)));

            this.onConfigChanged(this, valueHostConfigs);
        }
    }
    /**
     * Retrieves the ValueHost associated with valueHostName
     * @param valueHostName - Matches to the IValueHost.name property
     * Returns the instance or null if not found.
     */
    public getValueHost(valueHostName: ValueHostName): IValueHost | null {
        return this.valueHosts.get(valueHostName) ?? null;
    }

    /**
     * Retrieves the StaticValueHost of the identified by valueHostName
     * @param valueHostName - Matches to the IStaticValueHost.name property
     * Returns the instance or null if not found or found a non-field valuehost.
     */
    public getStaticValueHost(valueHostName: ValueHostName): IStaticValueHost | null {
        return toIStaticValueHost(this.getValueHost(valueHostName));
    }
    /**
     * Retrieves the CalcValueHost of the identified by valueHostName
     * @param valueHostName - Matches to the ICalcValueHost.name property
     * Returns the instance or null if not found or found a non-field valuehost.
     */
    public getCalcValueHost(valueHostName: ValueHostName): ICalcValueHost | null {
        return toICalcValueHost(this.getValueHost(valueHostName));
    }
    //FYI: other getValueHosts are built around validation and declared in IValueHostsManager

    /**
     * Alternative to getValueHost that returns strongly typed valuehosts 
     * in a shortened syntax. Always throws exceptions if the value host requested
     * is unknown or not the expected type.
     */
    public get vh(): IValueHostAccessor {
        if (!this._vh)
            this._vh = new ValueHostAccessor(this);
        return this._vh;
    }
    private _vh: IValueHostAccessor | undefined;

    /**
     * Upon changing the value of a ValueHost, other ValueHosts need to know. 
     * They may have Conditions that take the changed ValueHost into account and
     * will want to revalidate or set up a state to force revalidation.
     * This goes through those ValueHosts and notifies them.
     */
    public notifyOtherValueHostsOfValueChange(valueHostIdThatChanged: ValueHostName, revalidate: boolean): void {
        this.logger.message(LoggingLevel.Debug, () => `notifyOtherValueHostsOfValueChange on ${valueHostIdThatChanged}`);
        for (const ivh of this.validatableValueHost())
            if (ivh.getName() !== valueHostIdThatChanged)
                ivh.otherValueHostChangedNotification(valueHostIdThatChanged, revalidate);
    }

    /**
     * Report that a ValueHost had its instance state changed.
     * Invokes onValueHostInstanceStateChanged if setup.
     * @param valueHost 
     * @param instanceState 
     */
    public notifyValueHostInstanceStateChanged(valueHost: IValueHost, instanceState: ValueHostInstanceState): void {
        this._lastValueHostInstanceStates.set(instanceState.name, instanceState);
        this.invalidateValidationStateCache();
    }

    /**
     * Recommended call after initializing values to take on some wrap up operations.
     * - Perform preliminary validation (validate({preliminary: true}))
     * - Have any FieldValueHosts.isCalculated = true get calculated.
     * These actions will always invoke any setup callbacks, such as reporting a value changed
     * due to calculation or validation state changed.
     */
    public valuesInitialized(): void
    {
        // always calculate prior to validate
        for (let ivh of this.enumerateValueHosts((vh) => !!toIFieldValueHost(vh)))
        {
            let fvh = ivh as IFieldValueHost;
            if (fvh && fvh.isCalculated)
                fvh.calculate(<FieldValueHostSetValueOptions> {
                    validate: false,
                    suppressNotifications: true,
                    reset: true
                });
        }        
        this.validate({ preliminary: true });

    }

    protected * validatableValueHost(): Generator<IValidatableValueHost> {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        for (const [name, vh] of this.valueHosts) {
            if (vh instanceof ValidatableValueHostBase)
                yield vh;
        }
    }

    //#region IValueHostsManagerCallbacks
    protected resolveCallback<T>(callback: T | null | undefined, name: string): T | null {
        if (callback) {
            this.logger.message(LoggingLevel.Debug, () => name);
            return callback;
        }
        return null;
    }
    /**
     * Called when the configuration of ValueHosts has been changed by these members
     * of ValueHostsManager: addValueHost, addOrUpdateValueHost, addOrMergeValueHost,
     * discardValueHost.
     * The supplied object is a clone so modifications will not impact the ValueHostsManager.
     */
    public get onConfigChanged(): ValueHostsManagerConfigChangedHandler | null {

        return this.resolveCallback<ValueHostsManagerConfigChangedHandler>(this._onConfigChanged, 'onConfigChanged');
    }
    public set onConfigChanged(callback: ValueHostsManagerConfigChangedHandler | null) {
        this._onConfigChanged = callback;
    }
    private _onConfigChanged: ValueHostsManagerConfigChangedHandler | null = null;

    /**
     * Called when the ValueHost's Value property has changed.
     * If setup, you can prevent it from being fired with the options parameter of setValue()
     * to avoid round trips where you already know the details.
     * You can setup the same callback on individual ValueHosts.
     * Here, it aggregates all ValueHost notifications.
     */
    public get onValueChanged(): ValueChangedHandler | null {
        return this.resolveCallback<ValueChangedHandler>(this._onValueChanged, 'onValueChanged');
    }
    public set onValueChanged(callback: ValueChangedHandler | null) {
        this._onValueChanged = callback;
    }
    private _onValueChanged: ValueChangedHandler | null = null;


    /**
     * Called when the FieldValueHost's text value has changed.
     * If setup, you can prevent it from being fired with the options parameter of setValue()
     * to avoid round trips where you already know the details.
     * You can setup the same callback on individual FieldValueHosts.
     * Here, it aggregates all FieldValueHost notifications.
     */
    public get onTextValueChanged(): TextValueChangedHandler | null {
        return this.resolveCallback<TextValueChangedHandler>(this._onTextValueChanged, 'onTextValueChanged');
    }
    public set onTextValueChanged(callback: TextValueChangedHandler | null) {
        this._onTextValueChanged = callback;
    }
    private _onTextValueChanged: TextValueChangedHandler | null = null;

    //#endregion IValueHostsManagerCallbacks
    /**
     * Retrieves the ValidatorsValueHostBase of the identified by valueHostName
     * @param valueHostName - Matches to the ValidatorsValueHostBaseConfig.name property
     * Returns the instance or null if not found or found a different type of value host.
     */
    public getValidatorsValueHost(valueHostName: ValueHostName): IValidatorsValueHost | null {
        return toIValidatorsValueHost(this.getValueHost(valueHostName));
    }
    /**
     * Retrieves the FieldValueHost of the identified by valueHostName
     * @param valueHostName - Matches to the IFieldValueHost.name property
     * Returns the instance or null if not found or found a non-field valuehost.
     */
    public getFieldValueHost(valueHostName: ValueHostName): IFieldValueHost | null {
        return toIFieldValueHost(this.getValueHost(valueHostName));
    }
    /**
     * Retrieves the FieldValueHost identified by the element identifier.
     * Element Identifier is either from FieldValueHostConfig.elementIdentifier, setElementIdentifer(), or falls back to FieldValueHostConfig.name.
     * @param elementIdentifier - The unique element identifier associated with the FieldValueHost.
     * The comparison is case-insensitive.
     * @returns The FieldValueHost instance or null if not found or found a different type of value host.
     */
    public getFieldByElementIdentifier(elementIdentifier: string): IFieldValueHost | null
    {
        if (elementIdentifier === '' || elementIdentifier === null)
        {
            return null;
        }
        elementIdentifier = elementIdentifier.toLowerCase();
        const generator = this.enumerateValueHosts();
        for (let vh of generator)
        {
            let fieldVh = toIFieldValueHost(vh);
            if (fieldVh && (fieldVh.getElementIdentifier()?.toLowerCase() === elementIdentifier)) {
                return fieldVh;
            }
        }
        return null;
    }
    /**
     * Retrieves the FieldValueHost identified by the property name.
     * Property name is either from FieldValueHostConfig.propertyName or falls back to FieldValueHostConfig.name.
     * @param propertyName - The unique property name associated with the FieldValueHost.
     * @returns The FieldValueHost instance or null if not found or found a different type of value host.
     */
    public getFieldByPropertyName(propertyName: string): IFieldValueHost | null {
        const generator = this.enumerateValueHosts();
        for (let vh of generator) {
            let fieldVh = toIFieldValueHost(vh);
            if (fieldVh && (fieldVh.getPropertyName() === propertyName)) {
                return fieldVh;
            }
        }
        return null;
    }

    /**
     * Runs validation against all validatable ValueHosts, except those that do not
     * match the validation group supplied in options.
     * Before validation, clears external issues on matching hosts unless preliminary
     * is true. Field notifications for cleared issues occur before validation.
     * Each host updates its own state and may notify the UI as validation progresses.
     * The Promise fulfills after all collected host completions have been processed,
     * followed by a final manager notification unless callbacks are skipped.
     * When no completions are collected, that notification occurs synchronously,
     * before the caller observes the Promise result.
     * Unexpected errors and obsolete calls return a blocking state; an obsolete call
     * detected before notification does not send its final manager notification.
     * A callback can itself make the run obsolete, in which case the already-delivered
     * notification cannot be withdrawn and the Promise resolves with a blocking state.
     * Rejected host completions are logged by the manager, even if a host also logged them.
     * Custom validatable hosts must protect their own results from independent
     * revalidation or clearing while pending.
     * @param options - Provides guidance on which validators to include.
     * @returns A Promise of the final ValidationState, including isValid, doNotSave,
     * and issues found. A current run also supplies its snapshot to onValidationStateChanged.
     * The returned ValidationState always includes the runOutcome property,
     * which is not set by functions getting ValidationState.
     */
    public async validate(options?: ValidateOptions): Promise<ValidationState> {
        // Do not change the caller's options; validators need to know this is a model-level run.
        const hostOptions: ValidateOptions = { ...options, isModelLevel: true };
        const logger = this.logger;
        if (this._disposed) {
            logger.error(new Error('ValueHostsManager has been disposed'));
            return this.blockingValidationState(ValidationRunOutcome.Failed, hostOptions);
        }
        const generation = ++this._validationGeneration;
        const completions: Promise<void>[] = [];
        let run: ManagerValidationRun | undefined;
        let failed = false;
        let obsolete = false;

        try
        {
            run = this.beginValidationRun(generation, hostOptions);
            if (!hostOptions.preliminary) {
                const clearedHosts: IValidatableValueHost[] = [];
                const clearOptions = { ...hostOptions, skipCallback: true };
                for (const vh of this.validatableValueHost()) {
                    if (!this.isValidationRunCurrent(run))
                        break;
                    if (vh.clearExternalIssuesFound(clearOptions))
                        clearedHosts.push(vh);
                }
                if (!hostOptions.skipCallback) {
                    for (const vh of clearedHosts) {
                        if (!this.isValidationRunCurrent(run))
                            break;
                        this.onValueHostValidationStateChanged?.(vh, vh.currentValidationState);
                    }
                }
            }
            for (const vh of this.validatableValueHost()) {
                // A host or callback may have changed an input or started a newer run.
                if (!this.isValidationRunCurrent(run))
                    break;
                // Preliminary validation leaves previously attempted hosts alone.
                if (hostOptions.preliminary &&
                    vh.validationStatus !== ValidationStatus.NotAttempted &&
                    vh.validationStatus !== ValidationStatus.NeedsValidation)
                    continue;

                // Built-in validator hosts expose a generation that detects independent
                // revalidation and clearing even when the input value did not change.
                const validatorHost = run.participatingHosts.has(vh) && vh instanceof ValidatorsValueHostBase ? vh : null;
                const previousGeneration = validatorHost?.validationGeneration;
                const result = vh.validate(hostOptions);
                if (result?.completions)
                    completions.push(...result.completions);
                if (validatorHost && previousGeneration !== undefined) {
                    const currentGeneration = validatorHost.validationGeneration;
                    // This call can advance the host at most once; a greater change
                    // means a callback or validator started a newer run.
                    if (currentGeneration > previousGeneration + 1) {
                        obsolete = true;
                        break;
                    }
                    run.hosts.push({ host: validatorHost, generation: currentGeneration });
                }
            }
        }
        catch (error) {
            failed = true;
            logger.error(ensureError(error));
        }

        // Completions include the host's processing of each result, not just the
        // validator Promise. Wait for all collected work even after a failure.
        // Avoid awaiting an empty list to preserve synchronous notification timing.
        if (completions.length) {
            const settled = await Promise.allSettled(completions);
            for (const item of settled) {
                if (item.status === 'rejected') {
                    failed = true;
                    logger.error(ensureError(item.reason));
                }
            }
        }

        try {
            // An obsolete run must not publish its snapshot as the final result.
            if (obsolete || this._disposed || generation !== this._validationGeneration ||
                (run && !this.isValidationRunCurrent(run))) {
                logger.message(LoggingLevel.Info, () => 'Validation did not complete for the current inputs');
                return this.blockingValidationState(
                    failed ? ValidationRunOutcome.FailedAndObsolete : ValidationRunOutcome.Obsolete,
                    hostOptions);
            }
            let snapshot: ValidationState;
            try
            {
                if (failed)
                    snapshot = this.blockingValidationState(ValidationRunOutcome.Failed, hostOptions);
                else
                    snapshot = { ...this.createValidationState(hostOptions), runOutcome: ValidationRunOutcome.Completed };
            }
            catch (error) {
                failed = true;
                logger.error(ensureError(error));
                snapshot = this.blockingValidationState(ValidationRunOutcome.Failed, hostOptions);
            }
            // Building the snapshot can invoke application code and start a newer run.
            // Discard the cached snapshot if it no longer belongs to this run.
            if (this._disposed || generation !== this._validationGeneration ||
                (run && !this.isValidationRunCurrent(run))) {
                if (!this._disposed)
                    this.invalidateValidationStateCache();
                logger.message(LoggingLevel.Info, () => 'Validation became obsolete while creating its snapshot');
                return this.blockingValidationState(
                    failed ? ValidationRunOutcome.FailedAndObsolete : ValidationRunOutcome.Obsolete,
                    hostOptions);
            }
            // Deliver the final notification immediately, replacing any queued debounce.
            this.notifyValidationStateChanged(snapshot, { ...hostOptions, disableValidationStateChangedDelay: true });
            // The notification callback can also change the inputs or start another run.
            if (this._disposed || generation !== this._validationGeneration ||
                (run && !this.isValidationRunCurrent(run))) {
                logger.message(LoggingLevel.Info, () => 'Validation became obsolete during notification');
                return this.blockingValidationState(
                    failed ? ValidationRunOutcome.FailedAndObsolete : ValidationRunOutcome.Obsolete, hostOptions);
            }
            return snapshot;
        }
        catch (error) {
            logger.error(ensureError(error));
            const snapshot = this.blockingValidationState(ValidationRunOutcome.Failed, hostOptions);
            let becameObsolete = obsolete || this._disposed || generation !== this._validationGeneration;
            if (!becameObsolete && run) {
                try {
                    becameObsolete = !this.isValidationRunCurrent(run);
                }
                catch (freshnessError) {
                    logger.error(ensureError(freshnessError));
                }
            }
            return becameObsolete ? { ...snapshot, runOutcome: ValidationRunOutcome.FailedAndObsolete } : snapshot;
        }
    }

    /**
     * Captures group-matching hosts and declared async dependencies before validation
     * starts. Dependency hosts are tracked by identity and change counter, including
     * dependencies outside the requested group. Values are not read here: eagerly
     * calculating them could itself change the application state.
     */
    private beginValidationRun(generation: number, options: ValidateOptions): ManagerValidationRun {
        const inputs = new Map<ValueHostName, ManagerValidationInput>();
        const participatingHosts = new Set<IValidatableValueHost>();
        const addInput = (host: IValueHost): void => {
            const name = host.getName();
            if (!inputs.has(name))
                inputs.set(name, { name, host, changeCounter: host.changeCounter });
        };
        for (const host of this.validatableValueHost()) {
            if (!host.groupCheck(options, false))
                continue;
            addInput(host);
            participatingHosts.add(host);
            // Async validators do not participate in preliminary or during-edit runs.
            if (options.preliminary || options.duringEdit)
                continue;
            const config = this.valueHostConfigs.get(host.getName()) as ValidatableValueHostBaseConfig | undefined;
            const validatorConfigs = (config as ValidatorsValueHostBaseConfig | undefined)?.validatorConfigs;
            for (const validatorConfig of validatorConfigs ?? []) {
                if (!isAsyncValidatorConfig(validatorConfig))
                    continue;
                const asyncConfig = validatorConfig as AsyncValidatorConfig;
                if (options.isModelLevel && asyncConfig.skipOnModelLevelValidation)
                    continue;
                for (const name of asyncConfig.dependencyValueHostNames ?? []) {
                    const dependency = this.getValueHost(name);
                    // The validator reports missing dependencies if it actually runs.
                    if (!dependency)
                        continue;
                    addInput(dependency);
                }
            }
        }
        return { generation, inputs: [...inputs.values()], participatingHosts, hosts: [] };
    }

    /**
     * Checks manager ownership, input identity/value versions, and the generations
     * of built-in validator hosts already visited. Custom hosts must guard their
     * own independent revalidation or clearing while their completions are pending.
     */
    private isValidationRunCurrent(run: ManagerValidationRun): boolean {
        if (this._disposed || run.generation !== this._validationGeneration)
            return false;
        return run.inputs.every(input => {
            const current = this.getValueHost(input.name);
            return current === input.host && current.changeCounter === input.changeCounter;
        }) && run.hosts.every(record => record.host.validationGeneration === record.generation);
    }

    /**
     * Returns a non-cacheable, save-blocking result for a failed or obsolete run.
     * Preserve the current issues and processing state when possible; after disposal
     * or a snapshot error, use a minimal result that still prevents saving.
     */
    private blockingValidationState(
        runOutcome: ValidationRunOutcome,
        options?: ValidateOptions
    ): ValidationState {
        if (!this._disposed) {
            try {
                return { ...this.buildValidationState(options), isValid: false, doNotSave: true, runOutcome };
            }
            catch (error) {
                this.logger.error(ensureError(error));
                if (runOutcome === ValidationRunOutcome.Obsolete)
                    runOutcome = ValidationRunOutcome.FailedAndObsolete;
            }
        }
        return {
            isValid: false,
            doNotSave: true,
            issuesFound: null,
            asyncProcessing: false,
            group: options?.group,
            runOutcome: runOutcome
        };
    }

    /**
     * Changes the validation state to itself initial: Undetermined
     * with no error messages.
     * Any in-progress manager validation becomes obsolete, even when a group
     * is specified or no host state changes.
     */
    public clearValidation(options?: ValidateOptions): boolean {
        this._validationGeneration++;
        let changed = false;
        for (const vh of this.validatableValueHost()) {
            if (vh.clearValidation(options))
                changed = true;
        }
        if (changed)
            this.notifyValidationStateChanged(null, options);
        return changed;
    }
    /**
     * Returns the current validation state of the ValueHost.
     * Does not invoke the validate() method; it only returns the current state.
     * Will return the cached validation state if it matches the requested options; otherwise, it recalculates the validation state.
     * @param options - Provides guidance on which validators to include.
     * Recommend setting options.preliminary to true if invoking validate() prior to submitting
     * to avoid reporting required field errors prematurely.
     * @returns The current ValidationState object. Its value is calculated to get all of its properties.
     */
    public currentValidationState(options?: ValidateOptions | null): ValidationState
    {
        // the createValidationState method may have a heavy task with numerous issuesFound. So we don't recalculate it unless necessary.
        if (this._cachedCurrentValidationState)
        {
            if (!options ||
                (this._cachedCurrentValidationState.group === (options.group ?? undefined) && this._cachedDuringEdit === options.duringEdit))
                return this._cachedCurrentValidationState;
            this.invalidateValidationStateCache();
        }
        this._cachedCurrentValidationState = this.createValidationState(options ?? undefined);
        this._cachedDuringEdit = options?.duringEdit;
        return this._cachedCurrentValidationState;
    }
    private _cachedCurrentValidationState: ValidationState | undefined = undefined;
    private _cachedDuringEdit: boolean | undefined = undefined;

    private invalidateValidationStateCache(): void {
        this._cachedCurrentValidationState = undefined;
        this._cachedDuringEdit = undefined;
    }

    protected createValidationState(options?: ValidateOptions): ValidationState
    {
        // Always refreshes the cache as this is the time we insist on recalculating the validation state.
        this._cachedCurrentValidationState = this.buildValidationState(options);
        this._cachedDuringEdit = options?.duringEdit;
        return this._cachedCurrentValidationState;
    }

    /** Builds a snapshot without caching it, so blocking results do not replace the current state. */
    private buildValidationState(options?: ValidateOptions): ValidationState {
        return {
            isValid: this.calculateIsValid(options),
            doNotSave: this.calculateDoNotSave(options),
            issuesFound: this.getIssuesFound(options ? options.group : undefined),
            asyncProcessing: this.calculateAsyncProcessing(options),
            group: options ? options.group : undefined
        };
    }

    /**
     * ValueHosts that validate should try to fire onValidationStateChanged, even though they also 
     * fire onValueHostValidationStateChanged. This allows systems that observe validation changes 
     * at the valueHostsManager level to know.
     * This function is optionally debounced with a delay in ms coming from
     * ValueHostsManager.notifyValidationStateChangedDelay
     * @param validationState
     * @param options
     */
    public notifyValidationStateChanged(validationState: ValidationState | null, options?: ValidateOptions): void {
        if (options && options.skipCallback)
            return;

        const delay = !options || !options.disableValidationStateChangedDelay ? this.notifyValidationStateChangedDelay : 0;
        if (!this._debounceVHValidated) {
            if (delay)
                this._debounceVHValidated = new Debouncer<notifyValidationStateChangedWorkerHandler>(
                    this.notifyValidationStateChangedWorker.bind(this), delay);
            else {
                this.notifyValidationStateChangedWorker(validationState, options);
                return;
            }
        }
        delay ? this._debounceVHValidated!.run(validationState, options) : this._debounceVHValidated!.forceRun(validationState, options);
    }

    protected notifyValidationStateChangedWorker(validationState: ValidationState | null, options?: ValidateOptions): void {
        this.onValidationStateChanged?.(this, validationState ?? this.createValidationState(options));
    }

    private _debounceVHValidated: Debouncer<notifyValidationStateChangedWorkerHandler> | null = null;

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
    public get notifyValidationStateChangedDelay(): number {
        return this._notifyValidationStateChangedDelay ?? DefaultNotifyValidationStateChangedDelay;
    }
    public set notifyValidationStateChangedDelay(value: number) {
        this._notifyValidationStateChangedDelay = value;
    }
    private _notifyValidationStateChangedDelay: number | null = null;

    /**
     * When true, the current state of validation does not know of any errors. 
     * However, there are other factors to consider: 
     * there may be warning issues found (in IssuesFound),
     * an async validator is still running,
     * validator evaluated as Undetermined.
     * So check {@link doNotSave|doNotSave} as the ultimate guide to saving.
     * When false, there is at least one validation error.
     */
    public get isValid(): boolean {
        return this.calculateIsValid();
    }

    protected calculateIsValid(options?: ValidateOptions): boolean {
        for (const vh of this.validatableValueHost())
            if (vh.groupCheck(options) && !vh.isValid)
                return false;
        return true;
    }
    /**
     * Determines if a validator doesn't consider the ValueHost's value ready to save
     * based on the latest call to validate(). (It does not run validate().)
     * True when at least one ValueHost's ValidationStatus is 
     * Invalid or NeedsValidation
     */
    public get doNotSave(): boolean {
        return this.calculateDoNotSave();
    }

    public calculateDoNotSave(options?: ValidateOptions): boolean {
        for (const vh of this.validatableValueHost())
            if (vh.groupCheck(options) && vh.doNotSave)
                return true;
        return false;
    }
    /**
     * When true, an async Validator is running in any ValueHost
     */
    public get asyncProcessing(): boolean {
        for (const vh of this.validatableValueHost()) {
            if (vh.asyncProcessing)
                return true;
        }
        return false;
    }

    protected calculateAsyncProcessing(options?: ValidateOptions): boolean {
        for (const vh of this.validatableValueHost())
            if (vh.groupCheck(options) && vh.asyncProcessing)
                return true;
        return false;
    }

    /**
     * For a list of external errors, meaning the developer's own code
     * determines there is an error and supplies a list of them here.
     * 
     * Invokes the onValueHostValidationStateChanged callback unless skipCallback is true.
    
     * When Business Logic gathers data from the UI, it runs its own final validation.
     * If its own business rule has been violated or there is another issue, 
     * it should be passed here where it becomes exposed to 
     * the Validation Summary (getIssuesFound) and optionally for an individual ValueHostName,
     * by specifying that valueHostName in ValueHostName.
     * Each time its called, all previous external errors are abandoned.
     * @param errors - A list of external errors to show or null to indicate no errors.
     * @param determinedLocally - when true, your app's code figured out this issue and the error will be
     * revised by the next local validation. When false, for everything else. Allows post validation errors
     * generated by a server to avoid blocking the next attempt to save. Internally sets IssueFound.doNotSave to 
     * this value.
     * @param options - Only considers the skipCallback option.
     * @returns when true, the validation snapshot has changed.
     */
    public addExternalIssuesFound(errors: Array<IssueFound> | null, determinedLocally: boolean, options?: ValidateOptions): boolean {
        let changed = false;
        for (const vh of this.validatableValueHost()) {
            if (vh.clearExternalIssuesFound(options))
                changed = true;
        }
        if (errors)
            for (const error of errors) {
                if (this.addExternalIssueFound(error, determinedLocally, options))
                    changed = true;
            }
        if (changed)
        {
            options = { ...options, disableValidationStateChangedDelay: true };
            this.notifyValidationStateChanged(null, options);
        }
        return changed;
    }
    /**
     * Discards all external errors previously set with addExternalIssuesFound.
     * @param options - Only considers the skipCallback and retainFailureIssues option.
     * @returns when true, the validation snapshot has changed.
     */
    public clearExternalIssuesFound(options?: ValidateOptions): boolean {
        let changed = false;
        for (const vh of this.validatableValueHost()) {
            if (vh.clearExternalIssuesFound(options)) 
                changed = true;
        }

        if (changed)
        {
            options = { ...options, disableValidationStateChangedDelay: true };
            this.notifyValidationStateChanged(null, options);
        }
        return changed;
    }
    /**
     * For a single external issuefound, meaning the developer's own code
     * determines there is an error and supplies it here.
     * Invokes the onValueHostValidationStateChanged callback unless skipCallback is true.
     * Any with empty valueHostName are directed to the ModelValidatorsValueHost, which is the ValueHost that holds errors not associated with any particular ValueHost. If there is no ModelValidatorsValueHost, one will be created.
     * ModelValidatorsValueHost is created if not already available.

     * @param error - The IssueFound to add to the list of external IssuesFound.
     * @param options - Only considers the skipCallback option.
     * @param determinedLocally - when true, your app's code figured out this issue and the error will be
     * revised by the next local validation. When false, for everything else. Allows post validation errors
     * generated by a server to avoid blocking the next attempt to save. Internally sets IssueFound.doNotSave to 
     * this value.
     * @returns when true, the validation snapshot has changed.
     */
    public addExternalIssueFound(error: IssueFound, determinedLocally: boolean, options?: ValidateOptions): boolean {
        let changed = false;
        if (!error.valueHostName)
            error.valueHostName = ModelValidatorsValueHostName;
        let vh = this.getValueHost(error.valueHostName);
        // disabled reroutes to ModelValidatorsValueHost so we can still show it somewhere
        if (vh && !vh.isEnabled()) {
            vh = null;
            this.logger.message(LoggingLevel.Warn, () => `ValueHost ${error.valueHostName} is disabled. Rerouting error to ${ModelValidatorsValueHostName} ValueHost.`);
            error.valueHostName = ModelValidatorsValueHostName;
        }
        if (!vh) {
            vh = this.createModelValidatorsValueHost();
            if (error.valueHostName !== ModelValidatorsValueHostName) {
                this.logger.message(LoggingLevel.Warn, () => `Could not find ValueHost with name ${error.valueHostName}`);
                error.valueHostName = ModelValidatorsValueHostName;
            }
        }

        if (vh instanceof ValidatableValueHostBase)
            if (vh.addExternalIssueFound(error, determinedLocally, options))
                changed = true;
        return changed;
    }

    /**
     * Lists all issues found (error messages and supporting info) for a single FieldValueHost
     * so the input field/element can show error messages and adjust its appearance.
     * @returns An array of 0 or more details of issues found. 
     * When 0, there are no issues and the data is valid. If there are issues, when all
     * have severity = warning, the data is also valid. Anything else means invalid data.
     * Each contains:
     * - name - The name for the ValueHost that contains this error. Use to hook up a click in the summary
     *   that scrolls the associated input field/element into view and sets focus.
     * - errorCode - Identifies the validator supplying the issue.
     * - severity - Helps style the error. Expect Severe, Error, and Warning levels.
     * - errorMessage - Fully prepared, tokens replaced and formatting rules applied
     * - summaryMessage - The message suited for a Validation Summary widget.
     */
    public getIssuesForField(valueHostName: ValueHostName): Array<IssueFound> | null {
        const vh = this.getValueHost(valueHostName);
        if (vh && vh instanceof ValidatableValueHostBase)
            return vh.getIssuesFound();
        return null;
    }
    /**
     * A list of all issues from all FieldValueHosts optionally for a given group.
     * Use with a Validation Summary widget and when validating the Model itself.
     * @param group - Omit or null to ignore groups. Otherwise this will match to FieldValueHosts with 
     * the same group (case insensitive match).
     * @returns An array of issues found. 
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
    public getIssuesFound(group?: string): Array<IssueFound> | null {
        let list: Array<IssueFound> = [];
        for (const vh of this.validatableValueHost()) {
            const vhIssues = vh.getIssuesFound(group);
            if (vhIssues)
                list = list.concat(vhIssues);
        }
        return list.length ? list : null;
    }

    protected createModelValidatorsValueHost(): IValidatorsValueHost {
        // find existing by ModelValidatorsValueHostName
        // If found, return it. If not, create a new one and add it to the ValueHosts.
        // Log when creating
        const vh = this.getValueHost(ModelValidatorsValueHostName);
        if (vh)
            return vh as IValidatorsValueHost;
        this.logger.message(LoggingLevel.Info, () => 'Creating ModelValidatorsValueHost');
        return this.addValueHost({
            valueHostType: ModelValidatorsValueHostType,
            label: '*',
            name: ModelValidatorsValueHostName
        }, null) as IValidatorsValueHost;
    }

    //#region Payload
    /**
     * Server-side: package validation results for transfer to the client as a string.
     * The client can pass that string to fromValidationPayload to restore issue state.
     * The internals are not intended for use by the consumer.
     * Combines validator-generated IssuesFound with user-supplied External IssuesFound.
     * User can supply external issues prior to this, using addExternalIssueFound, 
     * or can supply them as a parameter to this function. 
     * If supplied as a parameter, it will override any prior external issues.
     * @param externalIssues - Errors from business logic, external validators, etc.
     * @returns Package ready for HTTP/API response
     */
    public toValidationPayload(externalIssues: Array<IssueFound> | null): string {
        if (externalIssues && externalIssues.length > 0)
            this.addExternalIssuesFound(externalIssues, true, { skipCallback: true }); // will clear prior external issues
        const payload = this.getIssuesFound(); // combines validator-generated IssuesFound with user-supplied External IssuesFound
        return JSON.stringify(payload);
    }

    /**
     * Client-side: restore transferred IssueFound state from toValidationPayload().
     * Imported issues are routed through addExternalIssueFound().
     * Issues may align to validator-owned state by errorCode during import.
     * If they align, the validator's IssueFound shape is used instead of the imported one, 
     * allowing the UI to use the validator's errorMessage with tokens replaced.
     * If they do not align, the imported IssueFound is used as-is, but with doNotSave=false 
     * to allow the next validation attempt to clear it.
     * Optionally applies an encoding function to the error messages, such as HTML encoding for safe display on the client.
     * @param payload - Validation data from server
     * @param encode - Targets HTML encoding. When supplied, the function takes the 
     original errorMessage and returns a revised one. We will supply a function
     called encodeHtml(string): string so the user just drops that name in as the parameter.
    * @returns true if state changed
    */
    public fromValidationPayload(payload: string, encode?: null | ((text: string) => string)): boolean {
        this.clearExternalIssuesFound({ skipCallback: true }); // clear prior validation results because we are about to set new ones, and we don't want to trigger callbacks until the end.
        const parsed: Array<IssueFound> = JSON.parse(payload);
        if (!parsed) {
            this.logger.message(LoggingLevel.Warn, () => 'No issues found in payload');
            return false;
        }
        parsed.forEach(i => {
            i.doNotSave = false; // force the consumer to make a round trip to clear these externally generated issues. We don't want them to be able to clear them on the client side without going through the server, because they may be errors that came from server-side validation that the client can't validate for itself, and we want to make sure those errors are not lost until the user has a chance to fix them and resubmit.
            if (!i.valueHostName) {
                i.valueHostName = ModelValidatorsValueHostName;
            }
            if (encode)
            {
                i.errorMessage = encode(i.errorMessage);
                if (i.summaryMessage)
                    i.summaryMessage = encode(i.summaryMessage);
            }
        });
        if (this.addExternalIssuesFound(parsed, false))
            return true;

        return false;
    }
    //#endregion Payload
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
    public broadcastState(validationState: boolean = true, values: boolean = true): void
    {
        if (validationState && this.onValidationStateChanged) {
            const snapshot = this.createValidationState();
            this.notifyValidationStateChanged(snapshot, { disableValidationStateChangedDelay: true });
        }

        if (this.onTextValueChanged || this.onValueHostValidationStateChanged) {
            for (const [name, vh] of this.valueHosts)
            {
                if (vh.isEnabled())
                    vh.broadcastState(validationState, values);
            }
        }
    }
    //#region IValueHostsManagerCallbacks

    /**
     * Called when ValueHostsManager's validate() function has returned.
     * Supplies the result to the callback.
     * Examples: Use to notify the Validation Summary widget(s) to refresh.
     * Use to change the disabled state of the submit button based on validity.
     */
    public get onValidationStateChanged(): ValidationStateChangedHandler | null {
        return this.resolveCallback<ValidationStateChangedHandler>(this._onValidationStateChanged, 'onValidationStateChanged');
    }
    public set onValidationStateChanged(value: ValidationStateChangedHandler | null) {
        this._onValidationStateChanged = value;
    }
    private _onValidationStateChanged: ValidationStateChangedHandler | null = null;

    /**
     * Called when ValueHost's validate() function has returned.
     * Also when validation is cleared or ExternalIssuesFound are added or removed.
     * Supplies the result to the callback.
     * Examples: Use to notify the validation related aspects of the component to refresh, 
     * such as showing error messages and changing style sheets.
     * Use to change the disabled state of the submit button based on validity.
     * You can setup the same callback on individual ValueHosts.
     * Here, it aggregates all ValueHost notifications.
     */
    public get onValueHostValidationStateChanged(): ValueHostValidationStateChangedHandler | null {
        return this.resolveCallback<ValueHostValidationStateChangedHandler>(this._onValueHostValidationStateChanged, 'onValueHostValidationStateChanged');
    }
    public set onValueHostValidationStateChanged(value: ValueHostValidationStateChangedHandler | null) {
        this._onValueHostValidationStateChanged = value;
    }
    private _onValueHostValidationStateChanged: ValueHostValidationStateChangedHandler | null = null;

    //#endregion IValueHostsManagerCallbacks

    /**
     * Gets a CSS selector identifying the DOM container for this ValueHostsManager.
     * It was previously setup through the ValueHostsManagerConfig.containerIdentifier property 
     * or the builder's containerIdentifier property.
     * If this returns undefined, jivs-dom will default to using the `form` element as the container.
     * However, expect an error reminding you to provide a more specific containerIdentifier
     * if the query finds more than one or zero matches.
     */
    public getContainerIdentifier(): string | undefined
    {
        return this.config.containerIdentifier;
    }

    //#region Metadata
    /**
 * Metadata allows storing arbitrary key-value pairs associated with the ValueHostsManager instance.
 * 
 * Retrieve the metadata item associated with the given key. Returns undefined if the key does not exist.
 * @param key The key of the metadata item to retrieve.
 * @returns
 */
    public getMetadata(key: string): unknown | undefined
    {
        assertNotNull(key, 'key');
        return this._metadata?.[key];
    }

    /**
     * Metadata allows storing and retrieving arbitrary key-value pairs associated with the ValueHostsManager instance.
     * Store or discard a metadata item associated with the given key. 
     * If the value is undefined, the metadata item is discarded.
     * @param key The key of the metadata to store or discard
     * @param value The value to store or if undefined, discard.
     */
    public setMetadata(key: string, value: unknown | undefined): void
    {
        assertNotNull(key, 'key');
        if (!this._metadata) {
            this._metadata = {};
        }
        if (value === undefined) {
            delete this._metadata[key];
        } else {
            this._metadata[key] = value;
        }
    }
    private _metadata: Record<string, unknown> | undefined;
//#endregion Metadata    
}

type notifyValidationStateChangedWorkerHandler = (validationState: ValidationState | null, options?: ValidateOptions) => void;