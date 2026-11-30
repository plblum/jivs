/**
 * @inheritdoc jivs-engine/ReaderWriter/Types
 * @module jivs-engine/ReaderWriter/AbstractClasses
 * 
 */
import { ValueAdapterRule } from '../Interfaces/ValueAdapterService';
import { IFieldValueHost } from '../Interfaces/FieldValueHost';
import { LoggingLevel } from '../Interfaces/LoggingService';
import { IWriter, WriterOptions } from '../Interfaces/ReaderAndWriter';
import { IValueHostsManager } from '../Interfaces/ValueHostsManager';
import { FieldValueHost } from '../ValueHosts/FieldValueHost';
import { ReaderWriterBase } from './ReaderWriterBase';
import { ObjectFinderResolution } from '../Interfaces/ObjectFinderService';

/**
 * Base class for writers. Reads from the ValueHosts and writes to the external data's fields.
 * At this level, it does not incorporate any of the ValueAdapterService.
 *
 * See {@link jivs-engine/ReaderWriter/Types!IWriter} for details.
 *
 * @typeParam TExternalData - The type of the external data object that this writer will write to.
 */

export abstract class WriterBase<TExternalData extends object, TOptions extends WriterOptions = WriterOptions>
    extends ReaderWriterBase<TExternalData>
    implements IWriter
{
    /**
     * @param valueHostsManager - The manager for the ValueHosts.
     * @param model
     */
    constructor(valueHostsManager: IValueHostsManager, model: TExternalData, options?: TOptions)
    {
        super(valueHostsManager, model);
        this._options = options ?? {} as TOptions;
    }

    protected get options(): TOptions
    {
        return this._options;
    }
    private _options: TOptions;

    /**
     * Writes the data from the ValueHostsManager to the external source.
     * It uses the FieldValueHostConfig to determine how to write the data and convert it to the correct type.
     * In particular, dataType to ensure the value is converted to the correct type.
     * It writes to the log for each field written, and logs errors if any occur.
     * Invalid values are handled by the ValueAdapterService and the error message is logged.
     * They do not throw errors, but log them and continue writing the rest of the fields.
     */
    public write(): void
    {
        let generator = this.valueHostsManager.enumerateValueHosts((valueHost) => valueHost instanceof FieldValueHost);
        for (let vh of generator)
        {
            let source = vh as IFieldValueHost;
            if (!this.options.filter || this.options.filter(source))
                this.writeOne(source);
        }

    }

    /**
     * Writes a value to a destination. Value comes from the source FieldValueHost.
     * @param source 
     */
    protected abstract writeOne(source: IFieldValueHost): boolean;

}

/**
 * Expands the WriterBase to use the ValueAdapterService rules.
 * The ValueAdapterService determines if a value should be adjusted or 
 * skipped before being set into the editor.
 *
 * @typeParam TExternalData - The type of the external data object that this writer will write to.
 * @typeParam TOptions
 */
export abstract class ValueRulesWriterBase<TExternalData extends object, TOptions extends WriterOptions = WriterOptions>
    extends WriterBase<TExternalData, TOptions>
{
    /**
     * @param valueHostsManager - The manager for the ValueHosts.
     * @param model
     * @param options
     */
    constructor(valueHostsManager: IValueHostsManager, model: TExternalData, options?: TOptions)
    {
        super(valueHostsManager, model, options);
    }

    protected override writeOne(source: IFieldValueHost): boolean
    {
        return this.writeField(source);
    }

    /**
     * Writes the fieldvalue from the given ValueHost to the external data.
     * Apply the rules to adjust or skip the value before writing it to the external data.
     *
     * @param source The ValueHost containing the value to write.
     * @param fieldName The name of the external data field to write to.
     * When not provided, it is resolved from the ValueHost's FieldValueHostConfig.propertyName or ValueHostConfig.name.
     */
    public writeField(source: IFieldValueHost, fieldName?: string): boolean 
    {
        if (!fieldName)
        {
            fieldName = source.getPropertyName();
            if (!fieldName)
                return false;   // rare case: no property name to write to
        }
        let valueHostName = source.getName();
        this.logger.message(LoggingLevel.Debug, () => `Preparing to move value from ValueHost '${ valueHostName }' to field '${ fieldName }'.`);

        return this.setValueWithRule(source, fieldName);
    }

    /**
     * Gets the value from the source, applies the rules, and sets it into the external data field if appropriate.
     * @param source The source ValueHost to get the value from.
     * @param fieldName The name of the external data field to set.
     * @returns True if the value was successfully written, false otherwise.
     */
    public setValueWithRule(source: IFieldValueHost, fieldName: string): boolean
    {
        let fieldValue = source.getValue();
        let rule = this.getRule(source);
        if (rule)
        {
            let result = this.adjustValueByRule(fieldValue, rule, source);
            if (result.skip)
                return false;
            fieldValue = result.value;
        }

        // special case: if the value is undefined and there is no rule, we take no action
        else if (rule === undefined && fieldValue === undefined)
        {
            this.logger.message(LoggingLevel.Warn, () => `ValueHost '${ source.getName() }' has no value and no rule applied to field '${ fieldName }'.`);
            return false;
        }
        if (this.setValueIntoExternalData(fieldName, fieldValue, source))
        {
            this.logger.message(LoggingLevel.Info, () => `Field '${ fieldName }' value was assigned from ValueHost '${ source.getName() }'.`);
            return true;
        }
        return false;
    }

    /**
     * Resolve the rule for adjusting or omitting the field value.
     * This class uses valueHost.getWriterRule() to get the rule for the field.
     *
     * Designed to be subclassed to allow for different retrieval mechanisms.
     * Often subclasses are used to avoid the need to setup rules directly in
     * FieldValueHostConfig.writerRule.
     *
     * @param valueHost
     * @returns The rule for the field, or undefined if no rule applies.
     */
    protected getRule(valueHost: IFieldValueHost): ValueAdapterRule | undefined
    {
        return valueHost.getWriterRule();
    }


    /**
     * Write the value to the external data field. This is called after the value has been adjusted by the rule.
     * It assumes the value is valid and can be assigned to the field.
     * The destination is resolved by {@link findDestination}; subclasses can override that method
     * to create or locate child objects before the assignment.
     *
     * @param fieldName The field name on external data to set. This is in a syntax
     * supported by ObjectFinder, which can find child elements in objects and arrays.
     * @param value The value to assign to the external data field, including undefined if supplied.
     * @param valueHost The value host providing the value.
     */
    protected setValueIntoExternalData(fieldName: string, value: any, valueHost: IFieldValueHost): boolean
    {
        let result = this.findDestination(fieldName);
        if (result.object === undefined || result.propertyName === undefined)
        {
            this.logger.message(LoggingLevel.Warn, () => `Field '${ result.propertyName }' does not exist in the external data.`);
            return false;
        }
        // if the object is a class instance, we confirm that the property exists on the class
        // and log an error if it does not.
        // If the object is a plain object, we allow the property to be created if it does not exist.
        const missing = !(result.propertyName! in result.object);
        if (missing && !this.canCreateMissingProperty(result.object, result.propertyName!))
        {
            this.logger.message(LoggingLevel.Error, () => `Specified field '${ result.propertyName }' does not exist in the external data. It will not be set.`);
            return false;
        }

        if (missing)
        {
            this.logger.message(LoggingLevel.Info, () => `Specified field '${ result.propertyName }' does not exist in the external data. It will be created.`);
        }
        (result.object as any)[result.propertyName as string] = value;
        return true;
    }

    /**
     * Finds the object containing the property specified by the field name.
     *
     * By default, it uses the ObjectFinderService to locate the field within the external data.
     * Subclasses can override this method to use a different lookup strategy or to create
     * a known missing parent object before resolving the destination.
     *
     * For example, a writer for a model with an optional address can create the address
     * object before resolving the city property:
     *
     * ```ts
     * interface Person {
     *     address?: { city?: string };
     * }
     *
     * class PersonWriter extends ModelWriter<Person> {
     *     protected override findDestination(fieldName: string): ObjectFinderResolution {
     *         let destination = super.findDestination(fieldName);
     *
     *         if (destination.object === undefined && fieldName === 'address.city') {
     *             this.externalData.address ??= {};
     *             destination = super.findDestination(fieldName);
     *         }
     *
     *         return destination;
     *     }
     * }
     * ```
     *
     * @param fieldName The field name to locate within the external data.
     * @returns An ObjectFinderResolution. Its object or propertyName is undefined when the field cannot be found.
     */
    protected findDestination(fieldName: string): ObjectFinderResolution
    {
        return this.services.objectFinderService.find(this.externalData, fieldName);
    }

    /**
     * Determines whether a missing property can be created on the specified target.
     * The default allows missing properties on plain objects and rejects them on class instances
     * and arrays. Subclasses can override this method when their destination type supports
     * adding properties dynamically.
     * This method controls creation of the final property only; override findDestination
     * when child objects must be created or located.
     *
     * @param target The object or array in which the property may be created.
     * @param propertyName The name of the property to check for creation.
     * @returns A boolean indicating whether the property can be created on the target.
     */
    protected canCreateMissingProperty(target: object | Array<any>, propertyName: string): boolean
    {
        return target.constructor === Object;
    }
}
