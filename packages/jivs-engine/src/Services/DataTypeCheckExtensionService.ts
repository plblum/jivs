/**
 * @module jivs-engine/Services/ConcreteClasses/DataTypeCheckExtensionService
 */

import { ListOfConditionsDataTypeCheckExtension, RegExpDataTypeCheckExtension } from '../DataTypes/DataTypeCheckExtensions';
import { ConditionConfig, ICondition } from '../Interfaces/Conditions';
import { IDataTypeCheckExtension } from '../Interfaces/DataTypeCheckExtension';
import { IDataTypeCheckExtensionService } from '../Interfaces/DataTypeCheckExtensionService';
import { IFieldValueHost } from '../Interfaces/FieldValueHost';
import { LogDetails, LoggingCategory, LoggingLevel } from '../Interfaces/LoggingService';
import { assertNotNull, CodingError } from '../Utilities/ErrorHandling';
import { valueForLog } from '../Utilities/Utilities';
import { DataTypeServiceBase } from './DataTypeServiceBase';

/**
 * @inheritdoc jivs-engine/Services/Types/IDataTypeCheckExtensionService!IDataTypeCheckExtensionService
 */
export class DataTypeCheckExtensionService extends DataTypeServiceBase<IDataTypeCheckExtension>
    implements IDataTypeCheckExtensionService
{
    protected indexOfExisting(item: IDataTypeCheckExtension): number {
        return -1; // does not support replacing registered items
    }
    /**
     * When true, data type check conditions are auto generated if not 
     * supplied in the ValueHost's list of validators.
     * Defaults to true.
     */
    public get enabled(): boolean
    {
        return this._enabled;
    }
    public set enabled(value: boolean)
    {
        this._enabled = value;
    }
    private _enabled: boolean = true;
    
    /**
     * {@inheritDoc jivs-engine/Services/Types/IDataTypeCheckExtensionService!IDataTypeCheckExtensionService#createConditions }
     */    
    public createConditions(valueHost: IFieldValueHost, dataType: string): Array<ICondition>
    {
        let result: Array<ICondition> = [];
        try {
            assertNotNull(valueHost, 'valueHost');
            assertNotNull(dataType, 'dataType');
            const generator = this.find(dataType);
            if (generator !== null) {
                this.logger.message(LoggingLevel.Debug, () => `Using ${valueForLog(generator)}`);
                result = generator.createConditions(valueHost, dataType, this.services.conditionFactory); // may return null
                return result;
            }
            return [];
        }
        finally
        {
            this.logger.log(LoggingLevel.Info, () => {
                const details: LogDetails = {
                    category: LoggingCategory.Result,
                    message: null!
                };
                if (result.length > 0)
                {
                    const conditionNames = result.map((c) => c.conditionType).join('; ');
                    details.message = `Auto generated: ${conditionNames}`;
                }
                else
                    details.message = 'Nothing to auto generate';
                return details;
            });            
        }
    }

    /**
     * Finds the first {@link jivs-engine/DataTypes/Types/IDataTypeCheckExtension!IDataTypeCheckExtension | IDataTypeCheckExtension}
     * that supports the value, or null if none are found.
     * Runs the lazyloader if setup and the first search fails.
     * @param dataType 
     * @returns 
     */
    public find(dataType: string): IDataTypeCheckExtension | null {
        let result = this.getAll(false).find((dtg) => dtg.supportsValue(dataType)) ?? null;
        if (result === null && this.ensureLazyLoaded())
            result = this.find(dataType);
        return result;        
    }
    /**
     * Registers a lookup key with the corresponding data used to create an IDataTypeCheckExtension.
     * This allows the service to automatically generate data type check conditions for the specified lookup key.
     * 
     * This is a great way to quickly add your own enumerated types and strings with strong pattern
     * types (like Email). The result is that types you introduce automatically get a validator
     * performing a data type check like this:
     * ```ts
     * const emailLookupKey = 'Email';
     * dataTypeCheckExtensionService.registerDataType(emailLookupKey, /^[^\s@]+@[^\s@]+\.[^\s@]+$/);
     * ```
     * Now use the Builder:
     * ```ts
     * builder.field('emailAddress', emailLookupKey); // this now has a RegExpCondition auto-assigned
     * ```
     * 
     * @param dataType The data type lookup key to register the generator for. Usually you have created 
     * a Lookup Key for your own type, like 'Email' or 'MyEnumType'.
     * @param rule - Behavior depends on the input:
     *  - regexp - uses a RegExpCondition internally. If you intend to exactly match the entire string,
     *    always enclose the pattern in ^ and $ to match the entire string.
     *    If you prefer case insensitive matching, include the 'i' flag in the RegExp.
     *  - array of strings - Perform a case sensitive match against each string until one matches.
     *    Internally uses a RegExpCondition.
     *  - array of ConditionConfigs (each must have conditionType property assigned) creates
     *    all of those conditions. Do not include the default DataTypeCheckCondition.
     */
    public registerDataType(dataType: string, rule: RegExp | Array<string> | Array<ConditionConfig>
    ): void
    {
        assertNotNull(dataType, 'dataType');
        assertNotNull(rule, 'rule');
        if (rule instanceof RegExp)
        {
            this.register(new RegExpDataTypeCheckExtension(dataType, rule));
            return;
        }
        else if (Array.isArray(rule))
        {
            if (typeof rule[0] === 'string')
            {
                this.register(new RegExpDataTypeCheckExtension(dataType, rule as Array<string>));
                return;
            }
            else if (typeof rule[0] === 'object' && 'conditionType' in rule[0])
            {
                this.register(new ListOfConditionsDataTypeCheckExtension(dataType, rule as Array<ConditionConfig>));
                return;
            }

        }

        throw new CodingError('Unsupported data type for registerDataType');
    }
}