/**
 * {@inheritDoc jivs-engine/ValueHosts/Types/CalcValueHost}
 * @module jivs-engine/ValueHosts/ConcreteClasses/CalcValueHost
 */
import { ICalcValueHost, CalcValueHostConfig, CalcValueHostInstanceState, CalcValueHostSetValueOptions } from '../Interfaces/CalcValueHost';
import { IValueHost, SetValueOptions, ValueHostConfig, toIValueHost } from '../Interfaces/ValueHost';
import { ValueHostType } from '../Interfaces/ValueHostFactory';
import { IValueHostsManager } from '../Interfaces/ValueHostsManager';
import { ValueHostBase, ValueHostBaseGenerator } from './ValueHostBase';
import { LoggingCategory, LoggingLevel } from '../Interfaces/LoggingService';
import { CodingError, ensureError } from '../Utilities/ErrorHandling';
import { SimpleValueType } from '../Interfaces/DataTypeConverterService';
import { LookupKey } from '../DataTypes/LookupKeys';
import { deepEquals } from '../Utilities/Utilities';


/**
 * {@inheritDoc jivs-engine/ValueHosts/Types/CalcValueHost} 
 */
export class CalcValueHost<TConfig extends CalcValueHostConfig = CalcValueHostConfig,
    TState extends CalcValueHostInstanceState = CalcValueHostInstanceState,
    TOptions extends CalcValueHostSetValueOptions = CalcValueHostSetValueOptions>
    extends ValueHostBase<TConfig, TState, TOptions>
    implements ICalcValueHost<TOptions>
{
    constructor(valueHostsManager: IValueHostsManager, config: TConfig, state: TState)
    {
        super(valueHostsManager, config, state);
    }

    public override get readOnly(): boolean {
        return true;
    }

    public override setEnabled(enabled: boolean): void
    {
        this.logger!.message(LoggingLevel.Debug,
            () => `CalcValueHost is always enabled`);
    }
    
    public override isEnabled(): boolean
    {
        return true;
    }

    /**
     * Exposes the names of the dependency value hosts that this calculation relies on.
     * This allows the system to track dependencies and update the calculation when any of the dependencies change.
     * While not required, we recommend using this if the calculation is consumed
     * by a FieldValueHost in its calculation feature, to ensure that any changes
     * to valuehosts in this list rerun the calculation automatically and keep the calculation result up to date.
     * 
     * This value is set in CalcValueHostConfig.dependencyValueHostNames.
     * If undefined, there are no dependencies setup. (Never returns [])
     */
    public get dependencyValueHostNames(): readonly string[] | undefined
    {
        if (this.config.dependencyValueHostNames && this.config.dependencyValueHostNames.length > 0)
            return this.config.dependencyValueHostNames;
        return undefined;
    }

    /**
     * Provides conversion support against the original value using the DataTypeConverters
     * and DataTypeIdentifiers through services.dataTypeConverterService.convert()
     * @param value - The value to be converted. Check its type and possibly its content.
     * @param sourceLookupKey - The value can represent several other values, such as a Date 
     * represents date, time, etc. Use this when you need to distinguish between them.
     * If null or '', evaluate the value itself,
     * such as checking its class (using 'instanceof') or for properties of an interface
     * that you are using.
     * This is often the dataType property of the ValueHost.
     * @param resultLookupKey - The lookup key that the result should be.
     * @returns The converted value. If the value is not convertable, return undefined.
     */
    public convert(value: any, sourceLookupKey: string | null, resultLookupKey: string): SimpleValueType
    {
        const result = this.valueHostsManager.services.dataTypeConverterService.convert(value, sourceLookupKey, resultLookupKey);
        return result.value;
    }
    /**
     * Provides conversion support against the original value using the DataTypeConverters
     * and DataTypeIdentifiers through services.dataTypeConverterService.convert().
     * Attempts to convert it all the way down to a number, string or boolean.
     * Return null if the value represents null.
     * Return undefined if the value was unconvertable.
     * @param value - The value to be converted. Check its type and possibly its content.
     * @param sourceLookupKey - The value can represent several other values, such as a Date 
     * represents date, time, etc. Use this when you need to distinguish between them.
     * If null or '', evaluate the value itself,
     * such as checking its class (using 'instanceof') or for properties of an interface
     * that you are using.
     * This is often the dataType property of the ValueHost.
     * @param resultLookupKey - The lookup key that the result should be. When handling conditions,
     * this is usually from conditionConfig.conversionLookupKey or secondConversionLookupKey.
     * @returns The converted value. If the value is not convertable, return undefined.
     */
    public convertToPrimitive(value: any, sourceLookupKey: string | null, resultLookupKey: LookupKey.Number | LookupKey.String | LookupKey.Boolean): SimpleValueType
    {
        const result = this.valueHostsManager.services.dataTypeConverterService.convertUntilResult(value, sourceLookupKey, resultLookupKey);
        return result.value;
    }

    /**
     * Returns the calculated value or undefined if it could not calculate.
     * Returns undefined if the ValueHost is not enabled.
     * @returns 
     */
    public override getValue(): SimpleValueType {
        if (this._reentrantCount > 0)
            throw new CodingError('Recursive call from your Calculation function not allowed.');
        try {
            this._reentrantCount++;
            if (this.config.calcFn)
            {
                if (!this.isEnabled())
                {
                    this.getValueWhenDisabledLog();
                    return undefined;
                }
                try
                {
                    let value = this.config.calcFn(this, this.valueHostsManager);
                    let valueChanged = !deepEquals(value, this.instanceState.value);
                    this.updateInstanceState((stateToUpdate) =>
                    {
                        if (valueChanged)
                        {
                            stateToUpdate.value = value;
                        }
                        // used to bump the change counter, but we leave callbacks for the consumer like FieldValueHost
                        this.additionalInstanceStateUpdatesOnSetValue(stateToUpdate, valueChanged,
                            {
                                skipValueChangedCallback: true
                            } as TOptions);
                        return stateToUpdate;
                    }, this);
                    return value;
                }
                catch (ex)
                {
                    const err = ensureError(ex);
                    this.logger.error(err);
                    throw err;
                }
            }
            this.logger.log(LoggingLevel.Warn, (options) => {
                return {
                    message: 'calcFn property not configured',
                    category: LoggingCategory.Configuration,
                    identity: this.getName(),
                    feature: 'ValueHost'
                };
            });
            return undefined;
        }
        finally
        {
            this._reentrantCount--;
        }
    }
    /**
     * Used by getValue to ensure its never called from the function it calls.
     * If the user needs to call the same function recursively, they can directly call it recursively,
     * not use getValue.
     */
    private _reentrantCount = 0;
}

/**
 * Supports CalcValueHost class. Used when the Config.valueHostType = ValueHostType.Calc
 */
export class CalcValueHostGenerator extends ValueHostBaseGenerator {

    public canCreate(config: ValueHostConfig): boolean {
        return config.valueHostType === ValueHostType.Calc;
    }
    public create(valueHostsManager: IValueHostsManager, config: CalcValueHostConfig, state: CalcValueHostInstanceState): ICalcValueHost {
        return new CalcValueHost(valueHostsManager, config, state);
    }

    public cleanupInstanceState(state: CalcValueHostInstanceState, config: CalcValueHostConfig): void {
        // nothing needed.
    }
}

/**
 * Determines if the object implements ICalcValueHost.
 * @param source 
 * @returns source typecasted to ICalcValueHost if appropriate or null if not.
 */
export function toICalcValueHost(source: any): ICalcValueHost | null {
    if (source instanceof CalcValueHost)
        return source as ICalcValueHost;
    if (toIValueHost(source) && hasICalcValueHostSpecificMembers(source))
        return source as ICalcValueHost;
    return null;
}

/**
 * Returns true when it finds members introduced on ICalcValueHost.
 * @param source 
 * @returns 
 */
export function hasICalcValueHostSpecificMembers(source: IValueHost): boolean
{
    const test = source as ICalcValueHost;
    // members introduced on ICalcValueHost
    return (test.convert !== undefined &&
        test.convertToPrimitive !== undefined);    
}