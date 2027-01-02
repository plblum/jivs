/**
 * Concrete implementations of {@link jivs-engine/Conditions/Types!ICondition | ICondition}, and their companion 
 * {@link jivs-engine/Conditions/Types!ConditionConfig | ConditionConfig}.
 * 
 * The conditions found here all use an ConditionConfig for supplying 
 * their configuration. Most Condition classes have a specific interface
 * for their Config, such as {@link RangeConditionConfig} for {@link RangeCondition}.
 * 
 * @module jivs-engine/Conditions/ConcreteConditions
 */

import { CodingError, assertNotNull } from '../Utilities/ErrorHandling';

import
    {
        type ICondition,
        ConditionCategory, ConditionEvaluateResult,
        IEvaluateConditionDuringEdits,
        SupportsDataTypeConverter
    } from '../Interfaces/Conditions';
import type { IValueHost } from '../Interfaces/ValueHost';
import { IValueHostsManager } from '../Interfaces/ValueHostsManager';
import { EvaluateChildConditionResultsBase, EvaluateChildConditionResultsBaseConfig } from './EvaluateChildConditionResultsBase';
import { OneValueConditionBase, OneValueConditionBaseConfig } from './OneValueConditionBase';
import { RegExpConditionBase, RegExpConditionBaseConfig } from './RegExpConditionBase';
import { StringConditionBase, StringConditionBaseConfig } from './StringConditionBase';

import { ComparersResult } from '../Interfaces/DataTypeComparerService';
import { IFieldValueHost } from '../Interfaces/FieldValueHost';
import { IJivsServices } from '../Interfaces/JivsServices';
import { TokenLabelAndValue } from '../Interfaces/MessageTokenSource';
import { IValidatorsValueHost } from '../Interfaces/ValidatorsValueHostBase';
import { toIFieldValueHost } from '../ValueHosts/FieldValueHost';
import { ConditionType } from './ConditionTypes';
import { NumberConditionBase, NumberConditionBaseConfig } from './NumberConditionBase';
import { LoggingLevel } from '../Interfaces/LoggingService';
import { IssueType } from '../Interfaces/Validation';
import { deepEquals } from '../Utilities/Utilities';


/**
 * ConditionConfig for {@link DataTypeCheckCondition}
 */
export interface DataTypeCheckConditionConfig extends OneValueConditionBaseConfig {

}


/**
 * Checks whether a FieldValueHost's native value is compatible with its data type.
 * Jivs always creates a validator for the DataTypeCheckCondition for each FieldValueHost.
 * It is your defense against invalid or incompatible values being assigned to the FieldValueHost.
 * 
 * Some considerations when using this condition:
 * - One must always exist at the top-level of the validation chain for a FieldValueHost to ensure type compatibility is checked before other conditions.
 *   If missing there, it gets added automatically by FieldValueHost.
 * - Any use of it as a child condition is meaningless because one is always running at the top-level.
 * - You cannot disable validator using DataTypeCheckCondition; it is always active for each FieldValueHost.
 * - When it has a value other than null or undefined, it checks the compatibility 
 *   of the value with the FieldValueHost's data type using the DataTypeIdentifierService.
 *
 * - An undefined native value returns Undetermined, as undefined means "has no value" in Jivs. Thus there is nothing to check for type compatibility.
 * - A null native value returns Match or NoMatch depending on ValueHostConfig.nullable.
 * - For any other native value, the DataTypeIdentifierService checks the value
 *   against the FieldValueHost's data type. It follows lookup-key fallbacks when
 *   needed, such as Currency falling back to Number. 
 *      - A supported value returns Match
 *      - An unsupported value returns NoMatch.
 *      - If the configured Lookup Key cannot resolve to an identifier, 
 *          an exception is thrown. Further configuration is required.
 * - If the FieldValueHost has no data type, 
 *      - if the identifier service can identify it, we don't know if the value is actually supported, 
 *          so the result is Match with a warning.
 *      - if the identifier service cannot identify it, an exception is thrown. Further configuration is required.
 *
 * The condition requires an IFieldValueHost and defaults to the DataTypeCheck
 * category. A validator using it normally has Severe severity, so an invalid
 * value stops the remaining validators for that field. A NoMatch for a defined
 * value, including non-nullable null, reports IssueType.IllegalInput. An undefined
 * value does not report illegal input.
 */
export class DataTypeCheckCondition extends OneValueConditionBase<DataTypeCheckConditionConfig>
{
    public static get DefaultConditionType(): ConditionType { return ConditionType.DataTypeCheck; }
    
    public override evaluate(valueHost: IValueHost | null, valueHostsManager: IValueHostsManager): ConditionEvaluateResult
    {
        this.evaluatedIssueTypeValue = undefined;
        valueHost = this.ensurePrimaryValueHost(valueHost, valueHostsManager);
        const iValueHost = toIFieldValueHost(valueHost);
        if (iValueHost === null)
        {
            const error = new CodingError('Invalid ValueHost used. Must be a FieldValueHost');
            this.logger(valueHostsManager.services).error(error);   // throws error
        }
        let nativeValue = iValueHost!.getValue();
        if (nativeValue === undefined)
            return ConditionEvaluateResult.Undetermined;

        if (nativeValue === null)
        {
            if (iValueHost!.isNullable)
                return ConditionEvaluateResult.Match;
            this.evaluatedIssueTypeValue = IssueType.IllegalInput;
            return ConditionEvaluateResult.NoMatch;
        }
        let dataType = iValueHost!.getDataType();
        if (dataType == null) // null or undefined
        {
            if (valueHostsManager.services.dataTypeIdentifierService.identify(nativeValue) !== null)
            {
                this.logger(valueHostsManager.services).message(
                    LoggingLevel.Warn,
                    () => `ValueHost "${iValueHost!.getName()}" has no dataType. DataTypeCheckCondition allowed the value without verifying its expected type. This is a security risk; assign a dataType.`);
                return ConditionEvaluateResult.Match;
            }
            let error = new CodingError(`ValueHost "${iValueHost!.getName()}" has no dataType, and its value type is unknown. Assign a dataType or register a DataTypeIdentifier`);
            this.logger(valueHostsManager.services).error(error);   // throws error
        }
        const valueSupported = valueHostsManager.services.dataTypeIdentifierService.supports(nativeValue, dataType!);
        if (valueSupported === true)
            return ConditionEvaluateResult.Match;
        if (valueSupported === false)
        {
            this.evaluatedIssueTypeValue = IssueType.IllegalInput;
            return ConditionEvaluateResult.NoMatch;
        }
        // dataTypeIdentifierService had no definitive answer for this value and lookup key
        let error = new CodingError(`No DataTypeIdentifier resolves Lookup Key "${dataType}". Register one or configure a fallback.`);
        this.logger(valueHostsManager.services).error(error);   // throws error
        return ConditionEvaluateResult.Undetermined; // will not be reached because logger throws
    }

    protected get defaultCategory(): ConditionCategory {
        return ConditionCategory.DataTypeCheck;
    }
}

/**
 * ConditionConfig for {@link RequireTextCondition}
 */
export interface RequireTextConditionConfig extends OneValueConditionBaseConfig {
    /**
     * Removes leading and trailing whitespace before evaluating the string.
     */
    trim?: boolean;    

    /**
     * Determines the result when the input is an empty string.
     * Only used when the native value is a string.
     * If not specified, defaults to NoMatch.
     */
    emptyStringResult?: ConditionEvaluateResult;

    /**
     * Normally a value of null is considered NoMatch. When this is set, it determines the value.
     * If you want to consider null as valid, supply Match. If you don't want to evaluate null
     * at all, supply Undetermined.
     * While the ValueHost also has its own nullable flag, this does not use it.
     * When a ValueHost is not nullable, it is invalid to actually have null as a native value
     * and the DataTypeCheckCondition will report it as a violation.
     * Expect that any value host using this condition to test for null is already
     * established as nullable, and this indicates that the particular use of this field
     * shouldn't get assigned null.
     */    
    nullValueResult?: ConditionEvaluateResult;    

    /**
     * In addition to emptyStringResult and nullValueResult, this property allows specifying a value
     * that represents an unassigned state. This can be used to differentiate between a value that
     * has not been set and other types of invalid or missing values.
     * For example, numbers often use 0 or -1 to indicate an unassigned state.
     * Not used when undefined.
     * Values must have the same type and value; for example, 0 does not match '0'.
     * Internally we use our deepEquals function to compare the unassignedValue with the input value.
     */
    unassignedValue?: unknown;
}

/**
 * Evaluates a native value to require that it has been assigned a value.
 * It provides the classic "required field" check for all native value types.
 * 
 * It supports several use cases:
 * - If the input is a string, it can be evaluated after optional trimming. It returns
 *   emptyStringResult if the string is empty.
 * - If the input is any other type, it is evaluated as Match.
 * - If the input is null, it can be evaluated according to the nullValueResult configuration.
 * - If the input is undefined, it is considered NoMatch.
 * - If the unassignedValue config is setup, exact matches to this value are considered NoMatch.
 * 
 * Here are the rules:
 * - Match when the native value is a non-empty string after trimming whitespace if the trim option is enabled.
 * - Match when the native value is any other type.
 * - this.config.emptyStringResult when the native value is an empty string after trimming.
 * - this.config.nullValueResult when the native value is null.
 * - NoMatch when the input is undefined. Undefined means "has no value", and in 
 *   the case of RequiredTextCondition, its absence is considered NoMatch.
 * It has two evaluation features:
 * - ICondition.evaluate() evaluates the native value.
 * - IEvaluateConditionDuringEdits.evaluateDuringEdit() evaluates the input value as the user is
 * editing the input. It is invoked by FieldValueHost.setTextValue(option.DuringEdit = true)
 * and supports the trim property.
 */
export class RequireTextCondition extends OneValueConditionBase<RequireTextConditionConfig>
    implements IEvaluateConditionDuringEdits
{
    public static get DefaultConditionType(): ConditionType { return ConditionType.RequireText; }    

    public evaluate(valueHost: IValueHost | null, valueHostsManager: IValueHostsManager): ConditionEvaluateResult {
        valueHost = this.ensurePrimaryValueHost(valueHost, valueHostsManager);
        const value = valueHost.getValue();
        if (value === undefined) 
            return ConditionEvaluateResult.NoMatch;
        if (value === null)
            return this.config.nullValueResult ?? ConditionEvaluateResult.NoMatch;

        if (this.config.unassignedValue !== undefined &&
            deepEquals(value, this.config.unassignedValue))
            return ConditionEvaluateResult.NoMatch;

        if (typeof value !== 'string')
            return ConditionEvaluateResult.Match;
        let text = value;
        if (this.config.trim ?? true)
            text = text.trim();        
        if (text == '')
            return this.config.emptyStringResult ?? ConditionEvaluateResult.NoMatch;
        return ConditionEvaluateResult.Match;
    }

    public evaluateDuringEdits(text: string, valueHost: IFieldValueHost, services: IJivsServices): ConditionEvaluateResult {
        if (this.config.trim ?? true)
            text = text.trim();
        if (text == '')
            return this.config.emptyStringResult ?? ConditionEvaluateResult.NoMatch;
        return ConditionEvaluateResult.Match;
    }    
    protected get defaultCategory(): ConditionCategory {
        return ConditionCategory.Require;
    }    
}

/**
 * ConditionConfig for {@link NotNullCondition}
 */
export interface NotNullConditionConfig extends OneValueConditionBaseConfig {

}

/**
 * To evaluate the Native Value when it may contain a null,
 * and null is not valid in this case.
 * Reports NoMatch when the value is null.

 * See also RequireTextCondition which includes checking for null in addition to the empty string.
 */
export class NotNullCondition extends OneValueConditionBase<NotNullConditionConfig>
{
    public static get DefaultConditionType(): ConditionType { return ConditionType.NotNull; }    

    public evaluate(valueHost: IValueHost | null, valueHostsManager: IValueHostsManager): ConditionEvaluateResult {
        valueHost = this.ensurePrimaryValueHost(valueHost, valueHostsManager);
        const value = valueHost.getValue();
        if (value === undefined) 
            return ConditionEvaluateResult.Undetermined;
        if (value === null)
            return ConditionEvaluateResult.NoMatch;
        return ConditionEvaluateResult.Match;
    }

    protected get defaultCategory(): ConditionCategory {
        return ConditionCategory.Require;
    }
}

/**
 * ConditionConfig for {@link RegExpCondition}
 */
export interface RegExpConditionConfig extends RegExpConditionBaseConfig {
    /**
     * Used either expressionAsString or expression for the expression.
     * When using expressionAsString, it is combined with IgnoreCase and Global to create
     * the regular expression.
     * Expressions must be compatible with JavaScript RegExp. Tests ignore captures and matches.
     * Expect RegExp.test() to evaluate.
     */
    expressionAsString?: string;
    /**
     * Used together with expressionAsString to set the case insensitive search option on the Regexp when true.
     * If undefined, it is treated as false.
     */
    ignoreCase?: boolean;

    /**
     * Used together with expressionAsString to set the multiline option on the Regexp when true.
     * When used, ^ and $ match to newlines, not just start and end of the full string.
     * If undefined, it is treated as false.
     */
    multiline?: boolean;

    /**
     * Actual JavaScript Regular Expression object, complete with its flags.
     * It is an alternative to expressionAsString. If both are supplied, this takes precedence.
     */
    expression?: RegExp;
}

/**
 * Evaluates the native value, which must be a string, against a regular expression.
 * This implementation has the user supply the regular expression through
 * RegExpConditionConfig.
 * 
 * Supports validateOptions.duringEdit = true so long as Config.supportsDuringEdit
 * is true or undefined.
 */
export class RegExpCondition<TConfig extends RegExpConditionConfig = RegExpConditionConfig> extends RegExpConditionBase<TConfig>
{
    /**
     * Participates in releasing memory.
     * While not required, the idea is to be a more friendly participant in the ecosystem.
     * Note that once called, expect null reference errors to be thrown if any other functions
     * try to use them.
     */
    public override dispose(): void
    {
        super.dispose();
        this._savedRE = undefined!;
    }        
    public static get DefaultConditionType(): ConditionType { return ConditionType.RegExp; }
    
    private _savedRE: RegExp | null = null; // cache the results. By design, any change to the Config requires creating a new instance of the condition, discarding this

    protected getRegExp(services: IJivsServices): RegExp {
        if (!this._savedRE) {
            let re: RegExp | null = this.config.expression ?? null;
            if (!re) {
                if (this.config.expressionAsString) {
                    // this may throw an exception due to bad expression pattern
                    re = new RegExp(this.config.expressionAsString,
                        (this.config.ignoreCase ? 'i' : '') +
                        (this.config.multiline ? 'm' : ''));
                }
                else
                    throw new CodingError('RegExpConditionConfig does not have a regular expression assigned to expression or ExpressionOrString properties.');
            }
            this._savedRE = re;
        }
        return this._savedRE;
    }
    protected override evaluateString(text: string, valueHost: IValueHost, services: IJivsServices): ConditionEvaluateResult {
        const found = this.getRegExp(services).test(text);
        return found ? ConditionEvaluateResult.Match : ConditionEvaluateResult.NoMatch;
    }    

}


/**
 * ConditionConfig for {@link RangeCondition}
 */
export interface RangeConditionConfig extends OneValueConditionBaseConfig, SupportsDataTypeConverter {
    /**
     * Native data type representing the minimum of the range.
     * When undefined or null, no minimum.
     */
    minimum: any;

    /**
     * Native data type representing the maximum of the range.
     * When undefined or null, no maximum.
     */
    maximum: any;
}

/**
 * Compare the native datatype value against two other values to ensure
 * it is with the range established. The minimum and maximum are included
 * in the range.
 * 
 * Supports these tokens: {Minimum} and {Maximum}
 * 
 * When data types differ or don't support GreaterThan/LessThan evaluate as Undetermined.
 * Supports Config.conversionLookupKey, but its only applied to the incoming value, not Min/Max.
 */
export class RangeCondition extends OneValueConditionBase<RangeConditionConfig>
{
    public static get DefaultConditionType(): ConditionType { return ConditionType.Range; }
    
    public evaluate(valueHost: IValueHost | null, valueHostsManager: IValueHostsManager): ConditionEvaluateResult {
        valueHost = this.ensurePrimaryValueHost(valueHost, valueHostsManager);
        const value = valueHost.getValue();
        if (value == null)  // includes undefined
        {
            this.logNothingToEvaluate('value', valueHostsManager.services);
            return ConditionEvaluateResult.Undetermined;
        }

        const services = valueHostsManager.services;
        //        let lookupKey = this.config.conversionLookupKey ?? valueHost.getDataType();
        const valueInfo = this.tryConversion(value, valueHost.getDataType(), this.config.conversionLookupKey, services);
        if (valueInfo.failed)
            return ConditionEvaluateResult.Undetermined;
        
        const lower = this.config.minimum != null ?  // null/undefined
            services.dataTypeComparerService.compare(this.config.minimum, valueInfo.value,
                null, valueInfo.lookupKey ?? null) :
            ComparersResult.Equal; // always valid
        if (lower === ComparersResult.Undetermined) {
            this.logTypeMismatch(services, 'value', 'minimum', valueInfo.value, this.config.minimum ?? '');

            return ConditionEvaluateResult.Undetermined;
        }
        const upper = this.config.maximum != null ?  // null/undefined
            services.dataTypeComparerService.compare(this.config.maximum, valueInfo.value,
                null, valueInfo.lookupKey ?? null) :
            ComparersResult.Equal; // always value
        if (upper === ComparersResult.Undetermined) {
            this.logTypeMismatch(valueHostsManager.services, 'value', 'maximum', valueInfo.value, this.config.maximum ?? '');            
            return ConditionEvaluateResult.Undetermined;
        }
        if (lower === ComparersResult.Equal || lower === ComparersResult.LessThan)
            if (upper === ComparersResult.Equal || upper === ComparersResult.GreaterThan)
                return ConditionEvaluateResult.Match;


        return ConditionEvaluateResult.NoMatch;
    }
    public override getValuesForTokens(valueHost: IValidatorsValueHost, valueHostsManager: IValueHostsManager): Array<TokenLabelAndValue> {
        let list: Array<TokenLabelAndValue> = [];
        list = list.concat(super.getValuesForTokens(valueHost, valueHostsManager));
        // same order of precidence as in Evaluate

        list.push({
            tokenLabel: 'Minimum',
            associatedValue: this.config.minimum ?? null,
            purpose: 'parameter'
        });
        list.push({
            tokenLabel: 'Maximum',
            associatedValue: this.config.maximum ?? null,
            purpose: 'parameter'
        });
        return list;
    }
    protected get defaultCategory(): ConditionCategory {
        return ConditionCategory.Comparison;
    }
}



/**
 * ConditionConfig for {@link StringLengthCondition}
 */
export interface StringLengthConditionConfig extends StringConditionBaseConfig {
    /**
     * Native data type representing the minimum of the range.
     * When undefined or null, no minimum
     */
    minimum?: number | null;

    /**
     * Native data type representing the maximum of the range.
     * When undefined or null, no maximum.
     */
    maximum?: number | null;
}

/**
 * Evaluates the length of a string in characters (after trimming if Trim is true).
 * 
 * Compares the result to non-null Minimum and/or Maximum parameters.
 * 
 * Supports these tokens: {Length}, {Minimum} and {Maximum}
 * 
 * Supports validateOptions.duringEdit = true so long as Config.supportsDuringEdit
 * is true or undefined. In that case, it respects the Config.trim property.
 */
export class StringLengthCondition extends StringConditionBase<StringLengthConditionConfig>
{
    public static get DefaultConditionType(): ConditionType { return ConditionType.StringLength; }
    
    protected evaluateString(text: string, valueHost: IValueHost, services: IJivsServices): ConditionEvaluateResult {
        const len = text.length;  // already trimmed
        return this.evaluateLength(len, valueHost);
    }
    private evaluateLength(len: number, valueHost: IValueHost): ConditionEvaluateResult
    {
        valueHost.saveIntoInstanceState('Len', len);
        if (this.config.minimum != null)    // null/undefined
            if (len < this.config.minimum)
                return ConditionEvaluateResult.NoMatch;
        if (this.config.maximum != null)    // null/undefined
            if (len > this.config.maximum)
                return ConditionEvaluateResult.NoMatch;
        return ConditionEvaluateResult.Match;
    }

    public override getValuesForTokens(valueHost: IValidatorsValueHost, valueHostsManager: IValueHostsManager): Array<TokenLabelAndValue> {
        let list: Array<TokenLabelAndValue> = [];
        list = list.concat(super.getValuesForTokens(valueHost, valueHostsManager));
        // same order of precidence as in Evaluate

        list.push({
            tokenLabel: 'Length',
            associatedValue: valueHost.getFromInstanceState('Len') ?? 0,
            purpose: 'parameter'
        });
        list.push({
            tokenLabel: 'Minimum',
            associatedValue: this.config.minimum ?? null,
            purpose: 'parameter'
        });
        list.push({
            tokenLabel: 'Maximum',
            associatedValue: this.config.maximum ?? null,
            purpose: 'parameter'
        });
        return list;
    }
    protected get defaultCategory(): ConditionCategory {
        return ConditionCategory.Comparison;
    }
}
/**
 * ConditionConfig for {@link AllMatchCondition}
 */
export interface AllMatchConditionConfig extends EvaluateChildConditionResultsBaseConfig
{
    
}

/**
 * All Children must evaluate as Match for a result of Match.
 * 
 * If any are still Undetermined after treatUndeterminedAs is applied, this results as Undetermined.
 * 
 * Any child that does not specify its Config.valueHostName will use the ValueHost passed into evaluate()
 */
export class AllMatchCondition extends EvaluateChildConditionResultsBase<AllMatchConditionConfig>
{
    public static get DefaultConditionType(): ConditionType { return ConditionType.All; }
    
    protected evaluateChildren(conditions: ICondition[], parentValueHost: IValueHost | null, valueHostsManager: IValueHostsManager): ConditionEvaluateResult {
        for (const condition of conditions)
            switch (this.cleanupChildResult(condition.evaluate(parentValueHost, valueHostsManager))) {
                case ConditionEvaluateResult.NoMatch:
                    return ConditionEvaluateResult.NoMatch;
                case ConditionEvaluateResult.Undetermined:
                    return ConditionEvaluateResult.Undetermined;
            }
        return ConditionEvaluateResult.Match;
    }
}
/**
 * ConditionConfig for {@link AnyMatchCondition}
 */
export interface AnyMatchConditionConfig extends EvaluateChildConditionResultsBaseConfig
{
    
}
/**
 * At least one Child Condition must evaluate as Match for a result of Match.
 * 
 * If any are still Undetermined after treatUndeterminedAs is applied, this results as Undetermined.
 * 
 * Any child that does not specify its Config.valueHostName will use the ValueHost passed into evaluate()
 */
export class AnyMatchCondition extends EvaluateChildConditionResultsBase<AnyMatchConditionConfig>
{
    public static get DefaultConditionType(): ConditionType { return ConditionType.Any; }

    protected evaluateChildren(conditions: ICondition[], parentValueHost: IValueHost | null, valueHostsManager: IValueHostsManager): ConditionEvaluateResult {
        let countMatches = 0;
        for (const condition of conditions)
            switch (this.cleanupChildResult(condition.evaluate(parentValueHost, valueHostsManager))) {
                case ConditionEvaluateResult.Match:
                    countMatches++;
                    break;
                case ConditionEvaluateResult.Undetermined:
                    return ConditionEvaluateResult.Undetermined;
            }
        return countMatches > 0 ? ConditionEvaluateResult.Match : ConditionEvaluateResult.NoMatch;
    }
}

/**
 * ConditionConfig for {@link CountMatchesCondition}
 */
export interface CountMatchesConditionConfig extends EvaluateChildConditionResultsBaseConfig {
    /**
     * Must have at least this many matches. 0 or higher.
     * When undefined, the Minimum is 1.
     * 0 is supported, allowing for there to be 0 matches. However,
     * that is a special case. Its more likely the user wants to count
     * at least 1.
     */
    minimum?: number;
    /**
     * Must have no more than this many matches.
     * When undefined, there is no Maximum.
     */
    maximum?: number;
}

/**
 * Counts the number of child Conditions that evaluate as Match and determines if that count
 * is within a range of Config.minimum to Config.maximum.
 * When Minimum isn't supplied, it defaults to 1.
 * 
 * Any child that does not specify its Config.valueHostName will use the ValueHost passed into evaluate()
 */
export class CountMatchesCondition extends EvaluateChildConditionResultsBase<CountMatchesConditionConfig>
{
    public static get DefaultConditionType(): ConditionType { return ConditionType.CountMatches; }
    
    protected evaluateChildren(conditions: ICondition[], parentValueHost: IValueHost | null, valueHostsManager: IValueHostsManager): ConditionEvaluateResult {
        let countMatches = 0;
        for (const condition of conditions)
            switch (this.cleanupChildResult(condition.evaluate(parentValueHost, valueHostsManager))) {
                case ConditionEvaluateResult.Match:
                    countMatches++;
                    break;
                case ConditionEvaluateResult.Undetermined:
                    return ConditionEvaluateResult.Undetermined;
            }
        const minimum = this.config.minimum ?? 1;
        if (minimum !== undefined && countMatches < minimum)
            return ConditionEvaluateResult.NoMatch;
        if (this.config.maximum !== undefined && countMatches > this.config.maximum)
            return ConditionEvaluateResult.NoMatch;
        return ConditionEvaluateResult.Match;
    }
}

/**
 * ConditionConfig for {@link PositiveCondition}
 */
export interface PositiveConditionConfig extends NumberConditionBaseConfig
{

}
/**
 * Evaluates a number to confirm it is a value of 0 or higher.
 * The value can be from an object that has a DataTypeConverter to make it into a number.
 * Defaults to a DataTypeCheck ConditionCategory.
 */
export class PositiveCondition extends NumberConditionBase<PositiveConditionConfig>
{
    public static get DefaultConditionType(): ConditionType { return ConditionType.Positive; }    
    protected evaluateNumber(value: number, valueHost: IValueHost, valueHostsManager: IValueHostsManager): ConditionEvaluateResult {
        return value >= 0 ? ConditionEvaluateResult.Match : ConditionEvaluateResult.NoMatch;
    }
    protected get defaultCategory(): ConditionCategory {
        return ConditionCategory.DataTypeCheck;
    }
}

/**
 * ConditionConfig for {@link IntegerCondition}
 */
export interface IntegerConditionConfig extends NumberConditionBaseConfig
{

}
/**
 * Evaluates a number to confirm it is a value is an integer.
 * The value can be from an object that has a DataTypeConverter to make it into a number.
 * Defaults to a DataTypeCheck ConditionCategory.
 */
export class IntegerCondition extends NumberConditionBase<IntegerConditionConfig>
{
    public static get DefaultConditionType(): ConditionType { return ConditionType.Integer; }    
    protected evaluateNumber(value: number, valueHost: IValueHost, valueHostsManager: IValueHostsManager): ConditionEvaluateResult {
        return value === Math.trunc(value) ? ConditionEvaluateResult.Match : ConditionEvaluateResult.NoMatch;
    }
    protected get defaultCategory(): ConditionCategory {
        return ConditionCategory.DataTypeCheck;
    }
}

/**
 * ConditionConfig for {@link MaxDecimalsCondition}
 */
export interface MaxDecimalsConditionConfig extends NumberConditionBaseConfig
{
    /**
     * Maximum number of decimal places allowed.
     * Requires a value.
     */
    maxDecimals: number;
}
/**
 * Evaluates a number to confirm it is a value of 0 or higher.
 * The value can be from an object that has a DataTypeConverter to make it into a number.
 * Defaults to a DataTypeCheck ConditionCategory.
 */
export class MaxDecimalsCondition extends NumberConditionBase<MaxDecimalsConditionConfig>
{
    public static get DefaultConditionType(): ConditionType { return ConditionType.MaxDecimals; }
    
    constructor(config: MaxDecimalsConditionConfig)
    {
        super(config);
        assertNotNull(config.maxDecimals, 'maxDecimals');
        if (config.maxDecimals < 1)
            throw new CodingError('maxDecimals must be 1 or higher');
    }
    protected evaluateNumber(value: number, valueHost: IValueHost, valueHostsManager: IValueHostsManager): ConditionEvaluateResult {
        const poweredValue = value * Math.pow(10, this.config.maxDecimals);
        
        return poweredValue === Math.floor(poweredValue) ? ConditionEvaluateResult.Match : ConditionEvaluateResult.NoMatch;
    }
    protected get defaultCategory(): ConditionCategory {
        return ConditionCategory.DataTypeCheck;
    }
}
