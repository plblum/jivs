/**
 * {@inheritDoc jivs-engine/Services/ConcreteClasses/DataTypeIdentifierService!DataTypeIdentifierService:class }
 * @module jivs-engine/Services/ConcreteClasses/DataTypeIdentifierService
 */

import { BooleanDataTypeIdentifier, DateDataTypeIdentifier, NumberDataTypeIdentifier, StringDataTypeIdentifier } from '../DataTypes/DataTypeIdentifiers';
import { IDataTypeIdentifier } from '../Interfaces/DataTypeIdentifier';
import { IDataTypeIdentifierService } from '../Interfaces/DataTypeIdentifierService';
import { LoggingCategory, LoggingLevel } from '../Interfaces/LoggingService';
import { CodingError, ensureError } from '../Utilities/ErrorHandling';
import { valueForLog } from '../Utilities/Utilities';
import { DataTypeServiceBase } from './DataTypeServiceBase';
import { LookupKeyFallbackService } from './LookupKeyFallbackService';

/**
 * A service for identifing the Data Type Lookup Key associated with a data type
 * using {@link jivs-engine/DataTypes/Types/IDataTypeIdentifier!IDataTypeIdentifier | IDataTypeIdentifier} instances.
 * 
 * This class is available on {@link jivs-engine/Services/ConcreteClasses/JivsServices!JivsServices#dataTypeIdentifierService | JivsServices.dataTypeIdentifierService}.
 */
export class DataTypeIdentifierService extends DataTypeServiceBase<IDataTypeIdentifier>
implements IDataTypeIdentifierService
{

    constructor()
    {
        super();
        this.preRegister();
    }

    protected preRegister(): void
    {
        this.register(new NumberDataTypeIdentifier());
        this.register(new StringDataTypeIdentifier());
        this.register(new BooleanDataTypeIdentifier());
        this.register(new DateDataTypeIdentifier());             
        // any other predefined are found in create_JivsServices.ts so users can opt out
    }
    protected indexOfExisting(item: IDataTypeIdentifier): number {
        const itemDTK = item.dataTypeLookupKey.toLowerCase();
        return this.getAll(false).findIndex((idt) => idt.dataTypeLookupKey.toLowerCase() === itemDTK);
    }

    /**
     * {@inheritDoc jivs-engine/Services/Types/IDataTypeIdentifierService!IDataTypeIdentifierService.identify }
     */    
    public identify(value: any): string | null {
        const idt = this.find(value);
        const result = idt ? idt.dataTypeLookupKey : null;
        this.logger.log(LoggingLevel.Debug, () => {
            return {
                message: `Identified ${valueForLog(result)}`,
                category: LoggingCategory.Result
            
            };
        });
        return result;
    }

    /**
     * Ensures the value is supported for the given DataType Lookup Key. 
     * It uses the LookupKeyFallbackService for when there is no exact match for the given Lookup Key.
     * @param value 
     * @param lookupKey 
     * @returns true if supported, false if not, and undefined if the Lookup Key cannot be resolved.
     */
    public supports(value: any, lookupKey: string): boolean | undefined
    {
        return this.supportsRecursive(value, lookupKey, new Set<string>());
    }

    protected supportsRecursive(value: any, lookupKey: string | null, alreadyChecked: Set<string>): boolean | undefined
    {
        try {

            if (lookupKey === null)
                throw new CodingError('Value type requires a LookupKey');

            // recursion defense
            LookupKeyFallbackService.ensureRecursionSafe(lookupKey, alreadyChecked);    // throws if already checked

            const dti = this.findByLookupKey(lookupKey, true);
            if (dti)
                return dti.supportsValue(value);
            const fallbackLookupKey = this.services.lookupKeyFallbackService.find(lookupKey);
            if (fallbackLookupKey) {
                this.logger.message(LoggingLevel.Debug, () => `Trying fallback: ${fallbackLookupKey}`);
                return this.supportsRecursive(value, fallbackLookupKey, alreadyChecked);
            }
            
            return undefined;
        }
        catch (e) {
            const err = ensureError(e);
            this.logger.error(err); // will throw if SevereErrorBase
            return undefined;
        }
    }    
    /**
     * Finds the matching DataType LookupKey for the given value or 
     * null if not supported.
     * Runs the lazyloader if setup and the first search fails.
     * @param value 
     * @returns 
     */
    public find(value: any): IDataTypeIdentifier | null {
        let result = this.getAll(false).find((idt) => idt.supportsValue(value)) ?? null;
        if (result === null && this.ensureLazyLoaded())
            result = this.find(value);
        return result;        
    }
    /**
     * Determines if the lookup key has an associated DataTypeIdentifier.
     * @param lookupKey 
     * @param caseInsensitive When true, uses a case insensitive comparison.
     */
    public findByLookupKey(lookupKey: string, caseInsensitive?: boolean): IDataTypeIdentifier | null
    {
        if (caseInsensitive)
            lookupKey = lookupKey.toLowerCase();
        const result = this.getAll().find((idt) => {
            if (caseInsensitive)
                return idt.dataTypeLookupKey.toLowerCase() === lookupKey;
            else
                return idt.dataTypeLookupKey === lookupKey;
        }) ?? null;
        return result;
    }

}