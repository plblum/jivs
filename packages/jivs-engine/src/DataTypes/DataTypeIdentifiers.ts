/**
 * Concrete implementations of IDataTypeIdentifiers.
 * Provides a way to associate any value with a datatype lookupkey based on its datatype.
 * This interface is implemented for number as "Number", Date as "Date",
 * Boolean as "Boolean", and String as "String".
 * Each instance is registered with the dataTypeIdentifierService.
 * @module jivs-engine/DataTypes/ConcreteClasses/DataTypeIdentifiers
 */
import { IDataTypeIdentifier } from '../Interfaces/DataTypeIdentifier';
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

    public sampleValue() : boolean {
        return true;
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
export class DateDataTypeIdentifier implements IDataTypeIdentifier
{
    public get dataTypeLookupKey(): string
    {
        return LookupKey.Date;
    }
    public supportsValue(value: any): boolean {
        return value instanceof Date;
    }

    public sampleValue() : Date {
        return new Date(2000, 1, 15, 0, 0, 0, 0); // Feb 15, 2000 isn't particularly meaningful
    }
    
}
/**
 * Identifies a value as a Date object with time (value instanceof Date), and associates it
 * with the lookup key "DateTime" (const LookupKey.DateTime)
 * When DataTypeIdentifierService uses identify(), this must be registered
 * after DateDataTypeIdentifier to ensure that LookupKey.Date is always matched.
 */
export class DateTimeDataTypeIdentifier implements IDataTypeIdentifier
{
    public get dataTypeLookupKey(): string
    {
        return LookupKey.DateTime;
    }
    public supportsValue(value: any): boolean {
        return value instanceof Date;
    }

    public sampleValue() : Date {
        return new Date(2000, 1, 15, 12, 0, 0, 0); // Feb 15, 2000 12:00:00
    }
}

/**
 * Identifies a value as a time of day (value instanceof Date), and associates it
 * with the lookup key "TimeOfDay" (const LookupKey.TimeOfDay)
 * When DataTypeIdentifierService uses identify(), this must be registered
 * after DateDataTypeIdentifier to ensure that LookupKey.Date is always matched.
 */
export class TimeOfDayDataTypeIdentifier implements IDataTypeIdentifier
{
    public get dataTypeLookupKey(): string
    {
        return LookupKey.TimeOfDay;
    }
    public supportsValue(value: any): boolean {
        return value instanceof Date;
    }

    public sampleValue() : Date {
        return new Date(2000, 1, 15, 12, 0, 0, 0); // 12:00:00
    }
}

/**
 * Identifies a value as a local date (value instanceof Date), and associates it
 * with the lookup key "LocalDate" (const LookupKey.LocalDate)
 * When DataTypeIdentifierService uses identify(), this must be registered
 * after DateDataTypeIdentifier to ensure that LookupKey.Date is always matched.
 */
export class LocalDateDataTypeIdentifier implements IDataTypeIdentifier
{
    public get dataTypeLookupKey(): string
    {
        return LookupKey.LocalDate;
    }
    public supportsValue(value: any): boolean {
        return value instanceof Date;
    }

    public sampleValue() : Date {
        return new Date(2000, 1, 15, 0, 0, 0, 0); // Feb 15, 2000
    }
}