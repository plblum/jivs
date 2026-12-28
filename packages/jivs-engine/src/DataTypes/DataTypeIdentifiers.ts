/**
 * Concrete implementations of IDataTypeIdentifiers.
 * Provides a way to associate any value with a datatype lookupkey based on its datatype.
 * This interface is implemented for number as "Number", Date as "Date",
 * Boolean as "Boolean", and String as "String".
 * Each instance is registered with the dataTypeIdentifierService.
 * @module jivs-engine/DataTypes/ConcreteClasses/DataTypeIdentifiers
 */
import { IDataTypeIdentifier } from '../Interfaces/DataTypeIdentifier';
import { CodingError } from '../Utilities/ErrorHandling';
import { LookupKey } from './LookupKeys';

/**
 * Identifies a value as a strings (typeof value === 'string'), and associates it
 * with the lookup key "String" (const LookupKey.String)
 */
export class StringDataTypeIdentifier implements IDataTypeIdentifier
{
    public get dataTypeLookupKey(): string
    {
        return LookupKey.String;
    }
    public supportsValue(value: any): boolean {
        return typeof value === 'string';
    }

    /** {@inheritDoc jivs-engine/DataTypes/Types/IDataTypeIdentifier!IDataTypeIdentifier.serialize} */
    public serialize(value: unknown): unknown {
        return value;
    }

    /** {@inheritDoc jivs-engine/DataTypes/Types/IDataTypeIdentifier!IDataTypeIdentifier.deserialize} */
    public deserialize(value: unknown): unknown {
        return value;
    }

    public sampleValue() : string {
        return 'sample';
    }
    
}
/**
 * Identifies a value as a number (typeof value === 'number'), and associates it
 * with the lookup key "Number" (const LookupKey.Number)
 */
export class NumberDataTypeIdentifier implements IDataTypeIdentifier
{
    public get dataTypeLookupKey(): string
    {
        return LookupKey.Number;
    }
    public supportsValue(value: any): boolean {
        return typeof value === 'number';
    }

    /** {@inheritDoc jivs-engine/DataTypes/Types/IDataTypeIdentifier!IDataTypeIdentifier.serialize} */
    public serialize(value: unknown): unknown {
        return value;
    }

    /** {@inheritDoc jivs-engine/DataTypes/Types/IDataTypeIdentifier!IDataTypeIdentifier.deserialize} */
    public deserialize(value: unknown): unknown {
        return value;
    }

    public sampleValue() : number {
        return 1;
    }
}

/**
 * Identifies a value as a boolean (typeof value === 'boolean'), and associates it
 * with the lookup key "Boolean" (const LookupKey.Boolean)
 */
export class BooleanDataTypeIdentifier implements IDataTypeIdentifier
{
    public get dataTypeLookupKey(): string
    {
        return LookupKey.Boolean;
    }
    public supportsValue(value: any): boolean {
        return typeof value === 'boolean';
    }

    /** {@inheritDoc jivs-engine/DataTypes/Types/IDataTypeIdentifier!IDataTypeIdentifier.serialize} */
    public serialize(value: unknown): unknown {
        return value;
    }

    /** {@inheritDoc jivs-engine/DataTypes/Types/IDataTypeIdentifier!IDataTypeIdentifier.deserialize} */
    public deserialize(value: unknown): unknown {
        return value;
    }

    public sampleValue() : boolean {
        return true;
    }
    
}

/**
 * Base class for Data Types associated with JavaScript Date objects.
 */
export abstract class DateObjectDataTypeIdentifierBase implements IDataTypeIdentifier
{
    public abstract get dataTypeLookupKey(): string
    public supportsValue(value: any): boolean
    {
        return value instanceof Date;
    }

    /** Serializes the full timestamp as an ISO string. Throws a CodingError for an invalid Date. */
    public serialize(value: unknown): string
    {
        const date = value as Date;
        if (Number.isNaN(date.getTime()))
            throw new CodingError('Cannot serialize an invalid Date.');
        return date.toISOString();        
    }

    /** Reconstructs a Date from the serialized ISO timestamp. */
    public deserialize(value: unknown): Date
    {
        if (typeof value !== 'string')
            throw new CodingError('Cannot deserialize non-string value to Date.');
        return new Date(value as string);
    }

    public sampleValue(): Date
    {
        return new Date(2000, 1, 15, 0, 0, 0, 0); // Feb 15, 2000 isn't particularly meaningful
    }

}
/**
 * Identifies a value as a Date object (value instanceof Date), and associates it
 * with the lookup key "Date" (const LookupKey.Date)
 * It uses the lookup key "Date" which only has the date part of date and time, 
 * not "DateTime" because the time part is less frequently used.
 * Explicitly specify a lookup key of "DateTime" if time is needed.
 * When DataTypeIdentifierService uses identify(), this must be registered
 * before DateTimeDataTypeIdentifier and others that check for Date object
 * because LookupKey.Date is the default for identify() matching.
 */
export class DateDataTypeIdentifier extends DateObjectDataTypeIdentifierBase
{
    public get dataTypeLookupKey(): string
    {
        return LookupKey.Date;
    }    
}
/**
 * Identifies a value as a Date object with time (value instanceof Date), and associates it
 * with the lookup key "DateTime" (const LookupKey.DateTime)
 * When DataTypeIdentifierService uses identify(), this must be registered
 * after DateDataTypeIdentifier to ensure that LookupKey.Date is always matched.
 */
export class DateTimeDataTypeIdentifier extends DateObjectDataTypeIdentifierBase
{
    public get dataTypeLookupKey(): string
    {
        return LookupKey.DateTime;
    }

    public override sampleValue() : Date {
        return new Date(2000, 1, 15, 12, 0, 0, 0); // Feb 15, 2000 12:00:00
    }
}

/**
 * Identifies a value as a time of day (value instanceof Date), and associates it
 * with the lookup key "TimeOfDay" (const LookupKey.TimeOfDay)
 * When DataTypeIdentifierService uses identify(), this must be registered
 * after DateDataTypeIdentifier to ensure that LookupKey.Date is always matched.
    */
    export class TimeOfDayDataTypeIdentifier extends DateObjectDataTypeIdentifierBase
{
    public get dataTypeLookupKey(): string
    {
        return LookupKey.TimeOfDay;
    }

    public override sampleValue() : Date {
        return new Date(2000, 1, 15, 12, 0, 0, 0); // 12:00:00
    }
}

/**
 * Identifies a value as a local date (value instanceof Date), and associates it
 * with the lookup key "LocalDate" (const LookupKey.LocalDate)
 * When DataTypeIdentifierService uses identify(), this must be registered
 * after DateDataTypeIdentifier to ensure that LookupKey.Date is always matched.
 */
export class LocalDateDataTypeIdentifier extends DateObjectDataTypeIdentifierBase
{
    public get dataTypeLookupKey(): string
    {
        return LookupKey.LocalDate;
    }

    public override sampleValue() : Date {
        return new Date(2000, 1, 15, 0, 0, 0, 0); // Feb 15, 2000
    }
}