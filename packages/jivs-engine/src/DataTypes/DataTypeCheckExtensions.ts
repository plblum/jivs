/**
 * {@inheritDoc jivs-engine/DataTypes/Types/IDataTypeCheckExtension!IDataTypeCheckExtension:interface }
 * @module jivs-engine/DataTypes/ConcreteClasses/DataTypeCheckExtensions
 */
import { IConditionFactory, ICondition, ConditionCategory, ConditionConfig } from '../Interfaces/Conditions';
import { IFieldValueHost } from '../Interfaces/FieldValueHost';
import { IDataTypeCheckExtension } from '../Interfaces/DataTypeCheckExtension';
import { LookupKey } from './LookupKeys';
import { DataTypeCheckConditionConfig } from '../Conditions/ConcreteConditions';
import { ConditionType } from '../Conditions/ConditionTypes';
import { assertNotNull, CodingError } from '../Utilities/ErrorHandling';

/**
 * Base class implementation of IDataTypeCheckExtension that is designed to handle
 * a specific data type.
 */
export abstract class DataTypeCheckExtensionBase implements IDataTypeCheckExtension
{
    constructor(dataType: string)
    {
        assertNotNull(dataType, 'dataType');
        this._dataType = dataType;
    }
    protected get dataType(): string
    {
        return this._dataType;
    }
    private readonly _dataType: string;

    public supportsValue(dataType: string): boolean
    {
        return this._dataType === dataType;
    }

    public createConditions(valueHost: IFieldValueHost, dataType: string,
        conditionFactory: IConditionFactory): Array<ICondition>
    {
        const conditions: Array<ICondition> = [];
        this.addConditions(conditions, valueHost, dataType, conditionFactory);
        return conditions;
    }

    /**
     * Deliver new Conditions into the conditions array.
     * Do not add DataTypeCheckCondition.
     * @param conditions 
     * @param valueHost 
     * @param dataType 
     * @param conditionFactory 
     */
    protected abstract addConditions(conditions: Array<ICondition>,
        valueHost: IFieldValueHost, dataType: string,
        conditionFactory: IConditionFactory): void
    
}


/**
 * Provides an easy way to build a mapping between a Lookup Key and a list of Conditions
 * that will form the auto-generated validators.
 */
export class ListOfConditionsDataTypeCheckExtension extends DataTypeCheckExtensionBase
{
    constructor(dataType: string, conditionConfigs: Array<ConditionConfig>)
    {
        super(dataType);
        assertNotNull(conditionConfigs, 'conditionConfigs');
        if (conditionConfigs.length === 0)
        {
            throw new CodingError('conditionConfigs cannot be empty.');
        }
        this._conditionConfigs = conditionConfigs;
        for (let i = 0; i < conditionConfigs.length; i++)
            conditionConfigs[i].category = ConditionCategory.DataTypeCheck;
    }

    protected override addConditions(conditions: Array<ICondition>,
        valueHost: IFieldValueHost, dataType: string,
        conditionFactory: IConditionFactory): void
    {
        for (const conditionConfig of this._conditionConfigs)
        {
            conditions.push(conditionFactory.create(conditionConfig));
        }
    }


    protected get conditionConfigs(): Array<ConditionConfig>
    {
        return this._conditionConfigs;
    }
    private readonly _conditionConfigs: Array<ConditionConfig>;
}


/**
 * For dataType=LookupKey.Integer
 * It adds IntegerCondition.
 */
export class IntegerDataTypeCheckExtension extends DataTypeCheckExtensionBase
{
    constructor(dataType: string = LookupKey.Integer) {
        super(dataType);
    }
    override addConditions(conditions: Array<ICondition>,
        valueHost: IFieldValueHost, dataType: string,
        conditionFactory: IConditionFactory): void {
        conditions.push(conditionFactory.create(({
            conditionType: ConditionType.Integer,
            valueHostName: valueHost.getName(),
            category: ConditionCategory.DataTypeCheck
        } as DataTypeCheckConditionConfig)));        
    }   
}

/**
 * Use with Data Types that are strings with a strong pattern.
 * This class uses a regular expression to reflect the strong pattern.
 * Automatically created by DataTypeCheckExtensionService.registerDataType(dataType, data).
 * Data can be:
 * - A RegExp instance, which will be used to create a RegExpCondition.
 * - An array of strings, which will be converted to a RegExp internally.
 * Each will match the entire string case sensitively.
 * Results in a RegExpCondition with Category=DataTypeCheck and expression = regexp.
 */
export class RegExpDataTypeCheckExtension extends DataTypeCheckExtensionBase
{
    constructor(dataType: string, data: RegExp | Array<string>)
    {
        super(dataType);
        assertNotNull(data, 'data');
        this._regexp = data instanceof RegExp ? data : this.toRegExp(data);
    }

    protected get RegExp(): RegExp {
        return this._regexp;
    }
    private readonly _regexp: RegExp;

    /**
     * Converts the strings into a RegExp instance that must entirely match 
     * any of the strings case insensitively.
     * Applies regex encoding to ensure the entire string is matched.
     * @param data The array of strings to be converted into a RegExp.
     * @returns A RegExp instance that matches any of the strings entirely and case sensitively.
     */
    private toRegExp(data: Array<string>): RegExp
    {
        let encodedData = data.map(str => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

        return new RegExp('^(?:' + encodedData.join('|') + ')$');
    }

    public addConditions(conditions: Array<ICondition>, valueHost: IFieldValueHost, dataType: string,
        conditionFactory: IConditionFactory): void {
        conditions.push(conditionFactory.create(({
            conditionType: ConditionType.RegExp,
            valueHostName: valueHost.getName(),
            category: ConditionCategory.DataTypeCheck,
            expression: this._regexp
        } as DataTypeCheckConditionConfig)));

    }
}