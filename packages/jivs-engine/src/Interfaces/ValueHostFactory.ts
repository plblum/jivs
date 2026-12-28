/**
 * Factory for generating classes that implement IValueHost that use ValueHostConfig.
 * ValueHostConfig identifies the desired ValueHost class.
 * Most apps will use the standard FieldValueHost class.
 * @module jivs-engine/ValueHosts/Types/ValueHostFactory
 */

import { ValueHostConfig, ValueHostInstanceState, IValueHost } from './ValueHost';
import { IValueHostsManager } from './ValueHostsManager';

/**
 * Interface for creating ValueHostFactory classes.
 */
export interface IValueHostFactory {
    /**
     * Creates the instance.
     * @param valueHostsManager 
     * @param config - determines the class. All classes supported here must ValueHostConfig to get their setup.
     * @param state - Allows restoring the state of the new ValueHost instance. Use Factory.createInstanceState() to create an initial value.
     */
    create(valueHostsManager: IValueHostsManager, config: ValueHostConfig, state: ValueHostInstanceState): IValueHost;
    /**
     * Adjusts the state from a previous time to conform to the Config.
     * For example, if the Config had a rule change, some data in the state may
     * be obsolete and can be discarded.
     * This runs before ValueHost construction and deserialization. Captured
     * state may contain a serialized value or an omitted undefined value;
     * explicitly supplied native state remains native.
     * @param state 
     * @param config 
     */
    cleanupInstanceState(state: ValueHostInstanceState, config: ValueHostConfig): void;
    /**
     * Creates an initialized InstanceState object
     * @param config 
     */
    createInstanceState(config: ValueHostConfig): ValueHostInstanceState;

    /**
     * Confirms that the ValueHostConfig matches to a registered
     * ValueHostGenerator. Throws if not found.
     * @param config 
     */
    ensureRegistered(config: ValueHostConfig): void;
}

/**
 * Used by the ValueHostFactory to recognize a specific ValueHost class from the ValueHostConfig
 * and create it, plus create its state.
 */
export interface IValueHostGenerator {
    /**
     * Determines if it can by used to create the ValueHost instance based on the Config.
     * @param config 
     * @returns Can create when true.
     */
    canCreate(config: ValueHostConfig): boolean;
    /**
     * Creates the instance.
     * @param valueHostsManager 
     * @param config 
     * @param state 
     */
    create(valueHostsManager: IValueHostsManager, config: ValueHostConfig, state: ValueHostInstanceState): IValueHost;
    /**
     * Adjusts the state from a previous time to conform to the Config.
     * For example, if the Config had a rule change, some data in the state may
     * be obsolete and can be discarded.
     * This runs before ValueHost construction and deserialization. Captured
     * state may contain a serialized value or an omitted undefined value;
     * explicitly supplied native state remains native.
     * @param state 
     * @param config 
     */
    cleanupInstanceState(state: ValueHostInstanceState, config: ValueHostConfig): void;
    /**
     * Creates an initialized InstanceState object
     * @param config 
     */
    createInstanceState(config: ValueHostConfig): ValueHostInstanceState;
}

/**
 * Provides the values supported by the ValueHostFactory and its Generators
 * that map to each ValueHost class.
 */
export enum ValueHostType
{
/**
 * Associated with FieldValueHost
 */    
    Field = 'Field',
/**
 * Associated with StaticValueHost
 */    
    Static = 'Static',
/**
 * Associated with CalcValueHost
 */    
    Calc = 'Calc'
}