/**
 * Tracks changes to value hosts by monitoring their change counters.
 * 
 * @module jivs-engine/ValueHosts/ConcreteClasses/ChangeTracker
 */

import { ValueHostName } from '../DataTypes/BasicTypes';
import { IValueHost } from '../Interfaces/ValueHost';
import { IValueHostsManager } from '../Interfaces/ValueHostsManager';
import { toIValueHostsManager } from '../Interfaces/ValueHostsManager';
import { CodingError } from '../Utilities/ErrorHandling';
import type { IChangeTracker } from '../Interfaces/ValueHostsManager';

/**
 * Tracks a list of ValueHosts together with their change counters to detect modifications.
 * Provide any of these formats into the constructor:
 * - An array of IValueHost instances
 * - An IValueHostsManager instance with a list value host names to include
 * - An IValueHostsManager instance with no included value host names to tracks all value hosts
 * 
 * Call `inputChanged()` to check if any of the tracked value hosts have changed since they were captured.
 * Call refresh() to update the captured change counters to reflect the current state of the value hosts.
 */
export class ChangeTracker implements IChangeTracker
{
    constructor(valueHosts: Array<IValueHost>);
    constructor(valueHostsManager: IValueHostsManager, includedValueHosts?: readonly ValueHostName[])
    constructor(arg1: Array<IValueHost> | IValueHostsManager, includedValueHosts?: readonly ValueHostName[])
    {
        if (Array.isArray(arg1))
        {
            if (!arg1.length)
            {
                this._inputs = [];
                this._valueHostsManager = null;
            }
            else
            {
                this._inputs = arg1.map(host => ({ name: host.getName(), host, changeCounter: host.changeCounter }));
                this._valueHostsManager = arg1[0].valueHostsManager;
            }
        }
        else if (toIValueHostsManager(arg1))
        {
            const valueHostsManager = arg1 as IValueHostsManager;
            this._valueHostsManager = valueHostsManager;
            // if includedValueHosts is not provided, track all value hosts
            if (!includedValueHosts || includedValueHosts.length === 0)
            {
                this._inputs = Array.from(valueHostsManager.enumerateValueHosts()).map(host =>
                {
                    const name = host.getName();
                    return { name, host, changeCounter: host.changeCounter };
                });
            }
            else
            {
                this._inputs = (includedValueHosts ?? []).map(name =>
                {
                    const host = valueHostsManager.getValueHost(name);
                    if (!host)
                        throw new CodingError(`Value host "${ name }" not found`);
                    return { name, host, changeCounter: host.changeCounter };
                });
            }
        }
        else
            throw new CodingError(`Invalid argument provided to ChangeTracker constructor`);
    }

    private _valueHostsManager: IValueHostsManager | null = null;
    private _inputs: CapturedValueHostCounter[];
    public dispose(): void
    {
        this._valueHostsManager = null;
        this._inputs = [];
    }

    /**
     * Determines if any of the tracked value hosts have changed since they were captured.
     * @returns True if any of the tracked value hosts have changed since they were captured; otherwise, false.
     */
    public inputChanged(): boolean
    {
        let changed = false;
        for (const input of this._inputs)
        {
            const current = this._valueHostsManager!.getValueHost(input.name);
            if (!current || current !== input.host || current.changeCounter !== input.changeCounter)
            {
                changed = true;
                break;
            }
        }
        return changed;
    }
    public refresh(): void
    {

        for (const input of this._inputs)
        {
            const current = this._valueHostsManager!.getValueHost(input.name);
            if (current)
                input.changeCounter = current.changeCounter;
        }

    }
    /**
     * Captured change counters for the value hosts that this pending context is tracking.
     * Returns null if no value hosts are being tracked (RestartWhenPending=Always)
     */
    protected get inputs(): CapturedValueHostCounter[] | null
    {
        return this._inputs;
    }

}

/**
 * Represents the captured state of a value host, including its name, reference, and change counter.
 */
export interface CapturedValueHostCounter
{
    name: ValueHostName;
    host: IValueHost;
    changeCounter: number;
}
