/**
 * {@inheritDoc jivs-engine/DataTypes/Types/IDataTypeIdentifier!IDataTypeIdentifier:interface }
 * @module jivs-engine/DataTypes/Types/IDataTypeIdentifier
 */

/**
 * Provides a way to associate any value with a datatype lookupkey based on its actual datatype.
 * This interface is implemented for number as "Number", Date as "Date",
 * Boolean as "Boolean", and String as "String".
 * Register your implementation with JivsServices.dataTypeIdentifierService.
 * The identifier also serializes native object values in captured ValueHost
 * state. Register an identifier with the same lookup key and compatible
 * serialization on both sides of a state round trip.
 */
export interface IDataTypeIdentifier
{
/**
 * The unique lookup key you will use to identify this native data type.
 * The key "undefined" is reserved for captured ValueHost state, regardless of case.
 */    
    dataTypeLookupKey: string;
/**
 * Determines if the value is identified as a match and maps to DataTypeLookupKey.
 * @param value 
 */
    supportsValue(value: any): boolean;

    /**
     * Converts a supported native value into a JSON-compatible representation.
     * The result must not be undefined and must retain the information needed
     * by deserialize() after JSON.stringify() and JSON.parse(). Implementations
     * are responsible for nested values and must not mutate the supplied value.
     * ValueHost state capture calls this for object values, not primitives.
     * @param value - A native value supported by this identifier.
     * @returns The representation to store in captured state.
     */
    serialize(value: unknown): unknown;

    /**
     * Reconstructs a native value from this identifier's serialized
     * representation after it has passed through JSON.
     * @param value - The parsed representation produced by serialize().
     * @returns The reconstructed native value.
     */
    deserialize(value: unknown): unknown;

    /**
     * Returns a sample value that is representative of the DataTypeLookupKey.
     * Used by ConfigAnalysis to get a value that can be passed into services
     * that take a live value, such as converters, parsers and formatters.
     */
    sampleValue(): any;
}
