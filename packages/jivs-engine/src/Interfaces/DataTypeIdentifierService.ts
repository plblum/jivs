/**
 * {@inheritDoc jivs-engine/Services/Types/IDataTypeIdentifierService!IDataTypeIdentifierService:interface }
 * @module jivs-engine/Services/Types/IDataTypeIdentifierService
 */
import { IDataTypeIdentifier } from './DataTypeIdentifier';
import { IDataTypeService } from './DataTypes';

/**
 * A service for identifing the Data Type Lookup Key associated with a data type
 * using {@link jivs-engine/DataTypes/Types/IDataTypeIdentifier!IDataTypeIdentifier | IDataTypeIdentifier} instances.
 */
export interface IDataTypeIdentifierService extends IDataTypeService<IDataTypeIdentifier> {

    /**
     * When a value is supplied without a DataType Lookup Key, this resolves the
     * DataType Lookup Key. By default, it supports values of type number, boolean,
     * string and Date object.
     * 
     * You can add your own data types by implementing IDataTypeIdentifier
     * and registered you class with the {@link jivs-engine/Services/ConcreteClasses/JivsServices!JivsServices#dataTypeIdentifierService | JivsServices#dataTypeIdentifierService}.
     * @param value 
     * @returns the Data Type Lookup Key if found or null if no match.
     */
    identify(value: any): string | null;

    /**
     * Ensures the value is supported for the given DataType Lookup Key. 
     * It uses the LookupKeyFallbackService for when there is no exact match for the given Lookup Key.
     * @param value 
     * @param lookupKey 
     * @returns true if supported, false if not, and undefined if the Lookup Key cannot be resolved.
     */
    supports(value: any, lookupKey: string): boolean | undefined;

    /**
     * Finds the matching DataType LookupKey for the given value or 
     * null if not supported.
     * @param value 
     * @returns 
     */
    find(value: any): IDataTypeIdentifier | null;

    /**
     * Determines if the lookup key has an associated DataTypeIdentifier.
     * @param lookupKey 
     * @param caseInsensitive When true, uses a case insensitive comparison.
     */
    findByLookupKey(lookupKey: string, caseInsensitive?: boolean): IDataTypeIdentifier | null;
}