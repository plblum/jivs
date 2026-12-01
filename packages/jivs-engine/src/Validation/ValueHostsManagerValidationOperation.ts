/**
 * Orchestrates a single validation run for the ValueHostsManager, handling host validation, completion tracking, and final state determination.
 * 
 * @module jivs-engine/Validation/ConcreteClasses/ValueHostsManagerValidationOperation
 */

import { ValueHostName } from '../DataTypes/BasicTypes';
import { AsyncValidatorConfig, isAsyncValidatorConfig } from '../Interfaces/AsyncValidator';
import { LoggingLevel } from '../Interfaces/LoggingService';
import { IValidatableValueHost, ValidatableValueHostBaseConfig } from '../Interfaces/ValidatableValueHostBase';
import { ValidateOptions, ValidationRunOutcome, ValidationState, ValidationStatus } from '../Interfaces/Validation';
import { ValidatorsValueHostBaseConfig } from '../Interfaces/ValidatorsValueHostBase';
import { IValueHost, ValueHostConfig } from '../Interfaces/ValueHost';
import { IChangeTracker, IValueHostsManager } from '../Interfaces/ValueHostsManager';
import { ensureError } from '../Utilities/ErrorHandling';
import { LoggingFacade } from '../Utilities/LoggingFacade';
import { ChangeTracker } from '../ValueHosts/ChangeTracker';
import { ValidatorsValueHostBase } from '../ValueHosts/ValidatorsValueHostBase';

/**
 * Orchestrates one model-level validation run. The manager creates a new operation
 * for each validate() call and supplies a copy of the options with isModelLevel set.
 *
 * A run captures its inputs, starts eligible hosts, and waits for every completion
 * returned by those hosts. It then builds a manager snapshot and delivers the final
 * notification. Individual hosts can also notify while validation is in progress.
 *
 * Runs can overlap or become obsolete when inputs, host validation, configuration,
 * or manager lifecycle state change. Only a current run may publish its final
 * snapshot; an obsolete or failed run returns a save-blocking state instead.
 * The operation retains the logger so pending completions can report failures even
 * after the manager is disposed.
 *
 * @internal
 */
export class ValueHostsManagerValidationOperation {
    constructor(
        manager: IValueHostsManager,
        options: ValidateOptions,
        logger: LoggingFacade,
        context: ValueHostsManagerValidationContext
    ) 
    {
        this._manager = manager;
        this._options = options;
        this._logger = logger;
        this._context = context;
    }

    private readonly _manager: IValueHostsManager;
    private readonly _options: ValidateOptions;
    private readonly _logger: LoggingFacade;
    private readonly _context: ValueHostsManagerValidationContext;

    // The generation belongs to the manager, which can invalidate it independently.
    private _generation = 0;
    private readonly _completions: Promise<void>[] = [];
    private _run: ManagerValidationRun | undefined;
    // Failure and obsolescence are independent and can both describe the same run.
    private _failed = false;
    private _obsolete = false;

    /**
     * Starts this single-use operation immediately. If no host returns a completion,
     * the final notification is delivered synchronously, before the Promise is observed.
     * Otherwise, the Promise settles after all collected host processing has finished.
     */
    public async execute(): Promise<ValidationState> {
        if (this._context.isDisposed()) {
            this._logger.error(new Error('ValueHostsManager has been disposed'));
            return this.blockingValidationState(ValidationRunOutcome.Failed);
        }
        this._generation = this._context.startRun();

        try {
            const run = this._run = this.beginValidationRun();
            // Preliminary validation retains external issues. Otherwise, clear them
            // without callbacks before validating; a later notification updates the UI.
            if (!this._options.preliminary && this.isValidationRunCurrent(run)) {
                this._manager.clearExternalIssuesFound({ ...this._options, skipCallback: true });
            }

            // Let each validatable host perform its validation.
            for (const vh of this._context.validatableValueHosts()) {
                // A host or callback may have changed an input or started a newer run.
                if (!this.isValidationRunCurrent(run))
                    break;
                // Preliminary validation leaves previously attempted hosts alone.
                if (this._options.preliminary &&
                    vh.validationStatus !== ValidationStatus.NotAttempted &&
                    vh.validationStatus !== ValidationStatus.NeedsValidation)
                    continue;

                // Built-in hosts expose a generation to detect independent revalidation
                // or clearing, even if none of the tracked input values has changed.
                const validatorHost = run.participatingHosts.has(vh) && vh instanceof ValidatorsValueHostBase ? vh : null;
                const previousGeneration = validatorHost?.validationGeneration;
                const result = vh.validate(this._options);
                if (result?.completions)
                    this._completions.push(...result.completions);
                if (validatorHost && previousGeneration !== undefined) {
                    const currentGeneration = validatorHost.validationGeneration;
                    // A change greater than one means reentrant validation started a newer run.
                    if (currentGeneration > previousGeneration + 1) {
                        this._obsolete = true;
                        break;
                    }
                    run.hosts.push({ host: validatorHost, generation: currentGeneration });
                }
            }
        }
        catch (error) {
            this._failed = true;
            this._logger.error(ensureError(error));
        }

        // Host completions include the hosts' processing of validator results, not
        // merely the underlying validator promises. Even after startup fails, wait
        // for every completion already collected and log each rejection. Do not await
        // an empty list: that would defer the final notification to a microtask.
        if (this._completions.length) {
            const settled = await Promise.allSettled(this._completions);
            for (const item of settled) {
                if (item.status === 'rejected') {
                    this._failed = true;
                    this._logger.error(ensureError(item.reason));
                }
            }
        }

        try {
            let snapshot: ValidationState;
            let obsoleteSnapshot: ValidationState | null;
            if ((obsoleteSnapshot = this.checkForObsolete('Validation did not complete for the current inputs')) !== null)
                return obsoleteSnapshot;

            try {
                if (this._failed)
                    snapshot = this.blockingValidationState(ValidationRunOutcome.Failed);
                else
                    snapshot = { ...this._context.createValidationState(this._options), runOutcome: ValidationRunOutcome.Completed };
            }
            catch (error) {
                this._failed = true;
                this._logger.error(ensureError(error));
                snapshot = this.blockingValidationState(ValidationRunOutcome.Failed);
            }
            // Snapshot creation can invoke application code and start a newer run.
            // Do not leave an obsolete snapshot in the manager's cache.
            if ((obsoleteSnapshot = this.checkForObsolete('Validation became obsolete while creating its snapshot')) !== null) {
                if (!this._context.isDisposed())
                    this._context.invalidateValidationStateCache();
                return obsoleteSnapshot;
            }

            // Deliver immediately, replacing any queued debounce. The callback can
            // itself invalidate this run; its notification cannot then be withdrawn,
            // but the returned state must still block saving.
            this._manager.notifyValidationStateChanged(snapshot, { ...this._options, disableValidationStateChangedDelay: true });
            if ((obsoleteSnapshot = this.checkForObsolete('Validation became obsolete during notification')) !== null)
                return obsoleteSnapshot;

            return snapshot;
        }
        catch (error) {
            this._logger.error(ensureError(error));
            this._failed = true;
            const obsoleteSnapshot = this.checkForObsolete('Validation became obsolete during error handling');
            return obsoleteSnapshot !== null ? obsoleteSnapshot : this.blockingValidationState(ValidationRunOutcome.Failed);
        }
        finally {
            this._run?.changeTracker?.dispose();
        }
    }

    /** Returns a blocking result instead of allowing an obsolete run to publish. */
    private checkForObsolete(message: string): ValidationState | null
    {
        try
        {
            if (this._obsolete || this._context.isDisposed() || this._generation !== this._context.currentGeneration() ||
                (this._run && !this.isValidationRunCurrent(this._run)))
            {
                this._logger.message(LoggingLevel.Info, () => message);
                return this.blockingValidationState(
                    this._failed ? ValidationRunOutcome.FailedAndObsolete : ValidationRunOutcome.Obsolete);
            }
            return null;
        }
        catch (error) { // most likely in isValidationRunCurrent consuming a custom ValueHost that throws
            this._logger.error(ensureError(error));
            return this.blockingValidationState(ValidationRunOutcome.Failed);
        }
    }

    /**
     * Captures group-matching hosts and declared async dependencies, including
     * dependencies outside the selected group. ChangeTracker records their identities
     * and change counters without reading values, which could trigger calculations
     * and change application state. Async dependencies are omitted for preliminary
     * and during-edit runs and for validators configured to skip model-level runs.
     */
    private beginValidationRun(): ManagerValidationRun {
        const inputs = new Map<IValueHost, null>();
        const participatingHosts = new Set<IValidatableValueHost>();
        const addInput = (host: IValueHost): void => {
            if (!inputs.has(host))
                inputs.set(host, null);
        };
        for (const host of this._context.validatableValueHosts()) {
            if (!host.groupCheck(this._options, false))
                continue;
            addInput(host);
            participatingHosts.add(host);
            // Async validators do not participate in preliminary or during-edit runs.
            if (this._options.preliminary || this._options.duringEdit)
                continue;
            const config = this._context.getValueHostConfig(host.getName()) as ValidatableValueHostBaseConfig | undefined;
            const validatorConfigs = (config as ValidatorsValueHostBaseConfig | undefined)?.validatorConfigs;
            for (const validatorConfig of validatorConfigs ?? []) {
                if (!isAsyncValidatorConfig(validatorConfig))
                    continue;
                const asyncConfig = validatorConfig as AsyncValidatorConfig;
                if (this._options.isModelLevel && asyncConfig.skipOnModelLevelValidation)
                    continue;
                for (const name of asyncConfig.dependencyValueHostNames ?? []) {
                    const dependency = this._manager.getValueHost(name);
                    // The validator reports missing dependencies if it actually runs.
                    if (!dependency)
                        continue;
                    addInput(dependency);
                }
            }
        }
        return {
            generation: this._generation,
            changeTracker: new ChangeTracker([...inputs.keys()]),
            participatingHosts, hosts: []
        };
    }

    /**
     * Checks manager ownership, captured input identity and versions, and the
     * generations of built-in validator hosts already visited. Custom validatable
     * hosts must protect their own pending results from independent revalidation
     * or clearing; they do not expose the built-in host generation.
     */
    private isValidationRunCurrent(run: ManagerValidationRun): boolean {
        if (this._context.isDisposed() || run.generation !== this._context.currentGeneration())
            return false;
        return run.changeTracker.inputChanged() === false &&
            run.hosts.every(record => record.host.validationGeneration === record.generation);
    }

    /**
     * Produces a non-cacheable, save-blocking result for a failed or obsolete run.
     * Preserve current issues and processing state if they can still be calculated.
     * After disposal or a calculation error, return a minimal blocking state instead.
     * A calculation error while handling obsolescence also marks the run as failed.
     */
    private blockingValidationState(runOutcome: ValidationRunOutcome): ValidationState {
        if (!this._context.isDisposed()) {
            try {
                return { ...this._context.buildValidationState(this._options), isValid: false, doNotSave: true, runOutcome };
            }
            catch (error) {
                this._logger.error(ensureError(error));
                if (runOutcome === ValidationRunOutcome.Obsolete)
                    runOutcome = ValidationRunOutcome.FailedAndObsolete;
            }
        }
        return {
            isValid: false,
            doNotSave: true,
            issuesFound: null,
            asyncProcessing: false,
            group: this._options.group,
            runOutcome: runOutcome
        };
    }
}


/**
 * Manager-owned state and non-public hooks needed by a single validation run.
 * Callbacks preserve the manager's protected overrides and keep lifecycle and cache
 * ownership with the manager. Public manager methods are accessed through the manager.
 * @internal
 */
export interface ValueHostsManagerValidationContext
{
    isDisposed(): boolean;
    startRun(): number;
    currentGeneration(): number;
    validatableValueHosts(): Generator<IValidatableValueHost>;
    getValueHostConfig(name: ValueHostName): ValueHostConfig | undefined;
    createValidationState(options: ValidateOptions): ValidationState;
    buildValidationState(options: ValidateOptions): ValidationState;
    invalidateValidationStateCache(): void;
}

/** Records the inputs and built-in host runs a manager run must still own. */
interface ManagerValidationRun
{
    generation: number;
    changeTracker: IChangeTracker;
    participatingHosts: Set<IValidatableValueHost>;
    hosts: Array<{ host: { readonly validationGeneration: number; }; generation: number; }>;
}
