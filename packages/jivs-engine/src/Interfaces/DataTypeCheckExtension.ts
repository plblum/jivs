/**
 * {@inheritDoc jivs-engine/DataTypes/Types/IDataTypeCheckExtension!IDataTypeCheckExtension:interface }
 * @module jivs-engine/DataTypes/Types/IDataTypeCheckExtension
 */

import { IConditionFactory, ICondition } from './Conditions';
import { IFieldValueHost } from './FieldValueHost';

/**
 * Provides one or more Conditions that are considered Data Type Check conditions
 * for a specific data type.
 * The actual DataTypeCheckCondition handles the native value type itself,
 * such as if its supposed to be a number, it checks that the value's type is a number,
 * not a string, boolean, etc.
 * Data Types often impose additional constraints beyond the native value type.
 * For example, Email address must follow a specific pattern beyond just being a string.
 * 
 * Each class created must be registered with the DataTypeCheckExtensionService.
 */
export interface IDataTypeCheckExtension
{

/**
 * Determines if the dataType uses this extension for its Data Type Check.
 * Only call CreateCondition when this returns true.
 * @param dataType
 * @returns when true, dataType is supported and createCondition can be used.
 */
    supportsValue(dataType: string): boolean;
/**
 * Creates conditions to expand the Data Type Check for the given data type
 * beyond the native value type check of DataTypeCheckCondition.
 * @param valueHost 
 * @param dataType
 * @param conditionFactory
 * @returns An array of Condition instances to use or empty array auto-generation.
 */
    createConditions(valueHost: IFieldValueHost, dataType: string,
        conditionFactory: IConditionFactory): Array<ICondition>;
}