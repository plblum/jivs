
/**
 * Let's suppose that you have a class which can be represented by a number,
 * and you want that class to be treated like that number within the Conditions
 * that compare two values.
 * In this example, the class is a TimeSpan with properties of Hours, Minutes, and Seconds.
 * You want its number representation to be in hours (a decimal value so 1hr 30m is 1.5).
 * You want to setup the the EqualToCondition like this:
 * <EqualToConditionConfig>{
 *   conditionType: "EqualTo",
 *   valueHostName: "TextBox1", // your code supplies the textbox value to its ValueHost as a TimeSpan
 *   secondValue: 1.5 // Compare to this number of hours
 * }
 * 
 * We need to teach this library about your TimeSpan.
 * You will create and register 2 classes with the dataTypeConverterService and dataTypeIdentifierService properties 
 * (found on the JivsServices object).
 * 1. IDataTypeIdentifier - Class to recognize the TimeSpan object, give it a Lookup Key,
 *    and serialize it in captured ValueHost state. See TimeSpanIdentifier below.
 * 2. IDataTypeConverter - Class that knows how to get the number from the value coming
 *    from the ValueHost (converts TimeSpan to total hours)
 *    See TimeSpanToHoursConverter class below.
 * Registration is shown at the bottom of the file.
 * 
 */

import { IDataTypeIdentifier } from '@plblum/jivs-engine/build/Interfaces/DataTypeIdentifier';
import { IJivsServices } from '@plblum/jivs-engine/build/Interfaces/JivsServices';
import { DataTypeConverterService } from '@plblum/jivs-engine/build/Services/DataTypeConverterService';
import { DataTypeIdentifierService } from '@plblum/jivs-engine/build/Services/DataTypeIdentifierService';
import { LookupKey } from '@plblum/jivs-engine/build/DataTypes/LookupKeys';
import { DataTypeConverterBase } from '@plblum/jivs-engine/build/DataTypes/DataTypeConverters';

export class TimeSpan
{
    constructor(hours: number, minutes?: number, seconds?: number)
    {
        this._hours = hours;
        this._minutes = minutes ?? 0;
        this._seconds = seconds ?? 0;
    }
    public get hours(): number
    {
        return this._hours;
    }
    private readonly _hours: number;
    public get minutes(): number
    {
        return this._minutes;
    }
    private readonly _minutes: number;
    public get seconds(): number
    {
        return this._seconds;
    }
    private readonly _seconds: number;

    public get totalSeconds(): number
    {
        return this._hours * 3600 + this._minutes * 60 + this._seconds;
    }

    public get totalHours(): number
    {
        let totalSeconds = this.totalSeconds;
        return totalSeconds / 3600;
    }
}

export const TimeSpanLookupKey = 'TimeSpan';
export const TimeSpanAsHoursLookupKey = 'TimeSpanAsHours';
export const TimeSpanAsSecondsLookupKey = 'TimeSpanAsSeconds';

export class TimeSpanIdentifier implements IDataTypeIdentifier
{
    public get dataTypeLookupKey(): string { return TimeSpanLookupKey;}
    public supportsValue(value: any): boolean {
        return value instanceof TimeSpan;
    }
    /** Converts a TimeSpan into a JSON-compatible representation. */
    public serialize(value: unknown): unknown {
        const timeSpan = value as TimeSpan;
        return { hours: timeSpan.hours, minutes: timeSpan.minutes, seconds: timeSpan.seconds };
    }
    /** Reconstructs a TimeSpan from its serialized components. */
    public deserialize(value: unknown): TimeSpan {
        const parts = value as { hours: number; minutes: number; seconds: number };
        return new TimeSpan(parts.hours, parts.minutes, parts.seconds);
    }
    public sampleValue() : TimeSpan {
        return new TimeSpan(1, 30);
    }
}
// handles the value without any source lookup key or for the specific key "TimeSpan"
// Converts both to hours and seconds based on the resultLookupKey
// being "TimeSpanAsHours" or "TimeSpanAsSeconds"
export class TimeSpanConverter extends DataTypeConverterBase
{
    public convert(value: TimeSpan, sourceLookupKey: string | null, resultLookupKey: string) : number {
        switch (resultLookupKey)
        {
            case TimeSpanAsHoursLookupKey:
                return value.totalHours;
            case TimeSpanAsSecondsLookupKey:
                return value.totalSeconds;
            default:
                return value.totalHours;
        }
    }
    protected validValue(value: any): boolean {
        return value instanceof TimeSpan;
    }
    public supportedResultLookupKeys(): string[] {
        return [LookupKey.Number, TimeSpanAsHoursLookupKey, TimeSpanAsSecondsLookupKey];
    }
    public supportedSourceLookupKeys(): (string | null)[] {
        return [null, TimeSpanLookupKey];
    }  

}

// Register after you have JivsServices instance. Setup only on the JivsServices
export function registerTimeSpan(services: IJivsServices): void
{
    let dtis = services.dataTypeIdentifierService as DataTypeIdentifierService;
    // or move just this line into registerDataTypeIdentifiers() function         
    dtis.register(new TimeSpanIdentifier());
    let dtcs = services.dataTypeConverterService as DataTypeConverterService;
    // or move just this line into registerDataTypeConverters() function         
    dtcs.register(new TimeSpanConverter()); 

    // now whenever a Condition's value is TimeSpan, it gets identified as LookupKey="TimeSpan"
    // When its time to compare, the TimeSpanToHoursConverters are asked if they support the value.
    // When they do, the comparision immediately calls convert and now has a number value.
}
