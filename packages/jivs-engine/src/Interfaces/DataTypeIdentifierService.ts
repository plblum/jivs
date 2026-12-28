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
     * Finds the first registered identifier that supports the value.
     * The lazy loader runs only when no currently registered identifier matches.
     * This selection is also used to serialize object values in captured state.
     * @param value - The native value to identify.
     * @returns The matching identifier, or null if none supports the value.
     */
    find(value: any): IDataTypeIdentifier | null;

    /**
     * Finds an identifier registered for the exact lookup key, without
     * following fallbacks. Runs the lazy loader before looking up the key.
     * When a lazy registration replaces an existing identifier, its
     * serialization must be compatible with any state already captured under
     * that key.
     * @param lookupKey - The key registered by the identifier.
     * @param caseInsensitive - When true, uses a case-insensitive comparison.
     * @returns The matching identifier, or null if the key is not registered.
     */
    findByLookupKey(lookupKey: string, caseInsensitive?: boolean): IDataTypeIdentifier | null;
}