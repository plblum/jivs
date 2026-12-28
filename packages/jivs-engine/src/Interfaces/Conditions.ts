/**
 * A Condition is a tool to evaluate value(s) against a rule
 * to see if the value(s) conform.
 * Conditions exist for each business rule pattern, such as 
 * required, string matches the data type, compare value to another.
 * 
 * Classes should be registered in the ConditionFactory.
 * 
 * Conditions can get data from any ValueHost registered in the ValueHostsManager.
 * They can also be implemented specific to the consuming system, such as 
 * calling an API function, and using the result to determine how evaluation went.
 * 
 * Key interfaces:
 * - {@link ICondition} - Provides the evaluate() function for implementations.
 * - {@link ConditionConfig} - Used to configure a condition's rules, without the user
 *   having to know about the actual class involved. 
 * - {@link IConditionCore } - Blending the ICondition with 
 *   the ConditionConfig, for implementing conditions that are configured
 *   through the Config. Most Condition classes supplied in this library
 *   implement this interface.
 * @module jivs-engine/Conditions/Types
 */

import { IValueHost } from './ValueHost';
import { IJivsServices } from './JivsServices';
import { IFieldValueHost } from './FieldValueHost';
import { IValueHostsManager } from './ValueHostsManager';
import type { IssueType } from './Validation';

/**
 * The basis for any condition that you want to work with these validators.
 * There are a number of implementations based on its subclass IConditionCore,
 * all which allow a Config approach of configuration.
 * Implement this directly when you want to handle all of the work in the evaluate()
 * function yourself, and supply your own way of configuring.
 * 
 * NOTE: Classes that implement ICondition can introduce IDisposable
 * knowing the dispose function will be called as a Validator is disposed.
 * Conditions that reference other conditions should call 
 * toDisposable(cond)?.dispose() in response.
 */
export interface ICondition {
    /**
     * A unique identifier for the specific implementation, like "RequireText" or "Range".
     * Its value appears in the IssueFound.errorCode property unless overridden in ValidatorConfig.errorCode.
     * It allows the consumer of both to correlate those instances with the specific condition.
     * When defining conditions through a ConditionConfig, the conditionType property must 
     * be assigned with a valid ConditionType.
     */
    conditionType: string;

    /**
     * Evaluate something against the rules defined in the implementation. Return whether
     * the data was consistent or violates the rules, or the data couldn't be used to run the rule. 
     * @param valueHost - Most values are found amongst the ValueHosts in the ValueHostsManager.
     * Conditions can look them up using ValueHostsManager.getValueHost().getValue() or getTextValue().
     * This parameter is used as an optimization, both to avoid that lookup and to avoid
     * the user typing in a ValueHostName when creating the Condition instance.
     * Validator.validate() knows to pass the ValueHostName that hosts the Validator.
     * Expect this to be null in other cases, such as when Condition is a child of the AllMatchCondition
     * and its peers. In otherwords, support both ways.
     * @param valueHostsManager - Its primary use is to lookup ValueHosts to get their data.
     * @returns Any of these values:
     * - Match - consistent with the rule
     * - NoMatch - violates the rule
     * - Undetermined - Cannot invoke the rule. Usually data incompatible with use within the rule,
     *    like the value is null, undefined, or the wrong data type.
     */
    evaluate(valueHost: IValueHost | null, valueHostsManager: IValueHostsManager): ConditionEvaluateResult;

    /**
     * The issue type for the most recent evaluation when it returned NoMatch.
     * Undefined means an ordinary validation issue. A Validator reads this immediately
     * after evaluate() or evaluateDuringEdits() returns NoMatch and copies it to IssueFound.type.
     * It does not use this property when evaluation is skipped or returns another result.
     *
     * Implementations that use this property must assign or reset it on every evaluation,
     * including during-edit evaluation and error paths. This is transient condition-instance
     * state, not ValueHost instance state. Use a separate condition instance for each usage.
     */
    readonly evaluatedIssueType?: IssueType;

    /**
     * Helps identify the purpose of the Condition. Impacts:
     * * Sort order of the list of Conditions evaluated by an Validator,
     *   placing Require before supplemental DataTypeCheck conditions.
     *   FieldValueHost places its native-value DataTypeCheckCondition guard before Require.
     * * Sets FieldValueHostConfig.required.
     * * Sets ValidatorConfig.severity when undefined, where Require
     *   and DataTypeCheck will use Severe. Others will use Error.
     * Many Conditions have this value predefined. However, all will let the user
     * override it with ConditionConfig.category.
     */
    category: ConditionCategory;
}


/**
 * Just the data that is used to identify the Condition class to use,
 * along with its configuration -- usually fields also found in business rules.
 * Each use of IConditionCore has its own inherited version of ConditionConfig
 * to supply its own rules.
 * Condition classes that implement IConditionCore are always passed the ConditionConfig
 * as the one and only parameter. The ConditionFactory expects that.
 * Once supplied to the Condition class, consider the ConditionConfig immutable.
 * 
 * ConditionConfig should not contain any supporting functions or services.
 * 
 * The server side could in fact supply this object via JSON,
 * allowing the server's Model to dictate this. However, there are sometimes
 * cases a business rule is client side only (parser error converting "abc" to number)
 * and times when a business rule is server side only (looking for injection attacks
 * for the purpose of logging and blocking.)
 * Examples: 
 * 
 * RequireTextCondition implements IConditionCore<RequireTextConditionConfig> which usually looks like:
 *  `{ conditionType: 'RequireText' }`
 * 
 * RangeCondition implements IConditionCore<RangeConditionConfig> which usually looks like:  
 *  `{ conditionType: 'Range', minimum: any, maximum: any }`
 */
export interface ConditionConfig {
    /**
     * Identifies the class for ConditionFactory to create.
     * It is also used as the Validator's errorCode when ValidatorConfig.errorCode 
     * was not assigned. 
     */
    conditionType: string;

    /**
     * Most Condition classes have an official value for Category.
     * This allows you to override that official value in special situations
     * and supply a value when the Condition does not.
     */
    category?: ConditionCategory;

    //!! Interferes with intellisense support for building with known properties    
    // /**
    //  * Handy way to allow users to enter known properties without getting ts errors.
    //  * However, they can improve things if they typecast to the appropriate
    //  * condition's Config.
    //  */
    // [propName: string]: any;
}

/**
 * The base for conditions implemented within this library.
 */
export interface IConditionCore<TConditionConfig extends ConditionConfig> extends ICondition {

    /**
     * Data that supports the business rule defined in evaluate().
     * Consider this immutable.
     * Expect to create a new Condition instance if its data needs to be changed.
     */
    config: TConditionConfig;
}

/**
 * The result of a condition's evaluate() method.
 */
export enum ConditionEvaluateResult {
    Undetermined,
    Match,
    NoMatch
}

/**
 * Each Category gets assigned a category. For the most part, these are merely info.
 * However, Require and DataTypeCheck have special meaning.
 * Require - the FieldValueHost.required property is true if this is found.
 *   These conditions are placed before other categories except the field's native-value guard.
 *   When Require, ValidatorConfig.severity of Undefined is treated as Severe, not Error
 *   to stop further Condition evaluation.
 * DataTypeCheck - used to ensure we have a valid native object that can be used by other
 *   conditions. Because these should be evaluated before those, these conditions
 *   are placed just after Require, except that FieldValueHost places its
 *   DataTypeCheckCondition native-value guard before Require.
 *   When DataTypeCheck, ValidatorConfig.severity of Undefined is treated as Severe, not Error,
 *   to stop further Condition evaluation.
 *   Users may set RegExpCondition's Category to DataTypeCheck if the expression confirms 
 *   a string is the expected data type, like USPhoneNumber or EmailAddress.
 * In fact, these categories determine a sort order for the Conditions on one ValidatorsValueHostBase.
 * The enum values determine the category sort order; the field guard is a separate exception.
 */
export enum ConditionCategory {
    /**
     * Use when the data is required: RequireTextCondition, NotNullCondition.
     * These are evaluated before other categories except the FieldValueHost native-value guard,
     * and will stop further evaluation
     * if evaluation is NoMatch (unless user explicitly sets ValidatorConfig.severity to Error or Warning.)
     */
    Require,
    /**
     * Use to check the data is in its expected final form, whether a primitive, object (like Date), or
     * if it remains a string, it contains the expected pattern: DataTypeCheckCondition, RegExpCondition
     * The FieldValueHost native-value guard is evaluated before Require. Other conditions in this
     * category are evaluated after Require and before the remaining categories, and will stop further evaluation
     * if evaluation is NoMatch (unless user explicitly sets ValidatorConfig.severity to Error or Warning.)
      */
    DataTypeCheck,
    /**
     * Provides logical comparison: EqualToCondition, GreaterThanCondition, etc.
     */
    Comparison,
    /**
     * For string data that is expected to have specific contents, but isn't required to conform to the data type.
     * For example, a postal code is a good DataTypeCheck regular expression. 
     * If you want to include specific postal codes, you might use a regular expression and its category 
     * would be Contents.
     */
    Contents,
    /**
     * Evaluation is based on the evaluation results of Child conditions.
     * Generally these inherit from ConditionWithChildrenBase or ConditionWithOneChildBase
     */
    Children,
    /**
     * For anything else.
     */
    Undetermined,
    /**
     * For AsyncValidators, which don't have a condition
     * and are expected to execute last in a valuehost list of validators.
     * So its after Undetermined.
     */
    Async
}

/**
 * Conditions that compare values using dataTypeComparerService.compare()
 * will provide LookupKeys from the ValueHost.dataType. 
 * Often the comparison needs a little more work done to the value.
 * Examples:
 * - Case insensitive comparison needs to convert the strings to lowercase
 * - Dates may be compared to each other as the difference between two in days, months, or years.
 *   Conversion would get the total days/months/years (instead of milliseconds).
 * Implement this interface to provide conversionLookupKey to
 * the ConditionConfig. If conversionLookupKey is assigned, pass it
 * to compareValues() instead of ValueHost.dataType.
 * Some LookupKeys that might be used: CaseInsensitive, Integer, TotalDays
 */
export interface SupportsDataTypeConverter extends ConditionConfig
{
    /**
     * Assign to a LookupKey of the data type you want the current value to be
     * converted to before comparing.
     * Examples:
     *  - case insensitive matching, use LookupKey.CaseInsensitive, 
     *  - rounding a number to an integer, use LookupKey.Integer,
     *  - just the Day or Month or any other number in a Date object,
     *    use LookupKey.Day, LookupKey.Month, LookupKey.Year, etc.
     *  - a calculated value derived from the value, like the total days
     *    represented by a Date object, use LookupKey.TotalDays.
     */
    conversionLookupKey?: string | null;
}

/**
 * Implement this interface when your condition should evaluate the text
 * of your Input element as its being edited. Your evaluateDuringEdit() function
 * is called by the Validator.validate() function instead of the 
 * ICondition.evaluate() when validateOption.DuringEdit is true.
 * This is a specialized validator, and not part of model validation.
 * Instead, it takes a string that is provided by the Input element (via
 * FieldValueHost.setTextValue()) and determines if the content is valid.
 * Most validation is based on the already converted native value, 
 * like comparing two values. This validation should be limitd to rules
 * that are limited to a string that is likely not in good enough shape
 * to be converted to native. Examples:
 * - RequireText: does the string have any non-whitespace text?
 * - Reg exp to check for invalid characters, such as entering a password.
 *   This allows you to report immediate problems as the user types.
 * - String length: if the user has exceeded the maximum, they know immediately.
 * In fact, the provided RequireTextCondition, RegExpCondition, and StringLengthCondition
 * have already been setup for this, although their ConditionConfigs let you disable
 * this feature.
 */
export interface IEvaluateConditionDuringEdits extends ICondition
{
    /**
     * Evaluates the text from an Input element that is actively being edited to determine if it violates
     * the rules of this condition. However, this implementation is often very different from
     * the implementation built around the native value. It works with a string value from the Input element,
     * and you aren't expected to retrieve any other value from a ValueHost host. 
     * @param text - Current Text Value from FieldValueHost. It has not been modified, so if
     * you need to work with trimmed (lead and trail whitespace removed) text, you must take
     * care of that yourself.
     * @param valueHost - the ValueHost that invoked this.
     * @param services - just in case, your logic needs more info. However, if the data you need
     * is constant, add a property to your condition's ConditionConfig to supply it.
     */
    evaluateDuringEdits(text: string, valueHost: IFieldValueHost, services: IJivsServices): ConditionEvaluateResult;
}

/**
 * Determines if the source implements IEvaluateConditionDuringEdits, and returns it typecasted.
 * If not, it returns null.
 * @param source 
 */
export function toIEvaluateConditionDuringEdits(source: any): IEvaluateConditionDuringEdits | null {
    if (source && typeof source === 'object') {
        const test = source as IEvaluateConditionDuringEdits;       
        if (test.evaluateDuringEdits !== undefined)
            return test;
    }
    return null;
}


/**
 * Creates instances of Conditions given an ConditionConfig.
 * ConditionConfig.conditionType is used to determine the Condition class to create.
 */
export interface IConditionFactory {
    /**
     * Create an instance of a Condition from the ConditionConfig.
     * @param config 
     * @returns 
     */
    create(config: ConditionConfig): ICondition;

    /**
     * Add or replace a function to create an instance of the Condition
     * given a ConditionConfig.
     * @param conditionType - Unique way to select the function. Uses ConditionConfig.conditionType.
     * @param fn - Expected to create an instance of a Condition.
     */
    register<TConfig extends ConditionConfig>(conditionType: string,
        fn: (config: TConfig) => IConditionCore<TConfig>): void;
    
    /**
     * Helper to see if the conditionType value is registered even
     * when its case is different or it has whitespace that needs trimming.
     * @param conditionType 
     * @returns The real name of the conditionType or null if not found.
     */
    findRealName(conditionType: string): string | null;
    
}
