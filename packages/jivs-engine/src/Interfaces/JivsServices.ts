/**
 * Provides a dependency injection approach to this library.
 * 
 * To add more services, use setService(name, service) to add a new service to the IJivsServices instance.
 * Alternatively, use the ModuleServicesInstaller to add services to the global default IJivsServices instance.
 * @module jivs-engine/Services/Types/IJivsServices
 */

import { IDataTypeCheckGeneratorService } from './DataTypeCheckGeneratorService';
import { IDataTypeFormatterService } from './DataTypeFormatterService';
import { IValidatorFactory } from './Validator';
import { IMessageTokenResolverService } from './MessageTokenResolverService';
import { ITokenResolverService } from './TokenResolverService';
import { IDataTypeParserService } from './DataTypeParserService';
import { IValidatorConfigMergeService } from './ConfigMergeService';
import { ICachingService } from './CachingService';

import { IValueHostFactory } from './ValueHostFactory';
import { IServices } from './Services';
import { ILoggingService } from './LoggingService';
import { ICultureService } from './CultureService';
import { IErrorMessagesService } from './ErrorMessagesService';
import { ILookupKeyFallbackService } from './LookupKeyFallbackService';
import { IDataTypeConverterService } from './DataTypeConverterService';
import { IDataTypeIdentifierService } from './DataTypeIdentifierService';
import { IDataTypeComparerService } from './DataTypeComparerService';
import { IConditionFactory } from './Conditions';
import { IValueHostConfigMergeService } from './ConfigMergeService';
import { IValueAdapterService } from './ValueAdapterService';
import { IObjectFinderService } from './ObjectFinderService';
import { ValidationSeverity } from './Validation';
import { SubmissionWorkflowSettings } from './Submitter';

/**
 * Full interface representation of JivsServices.
 * To add more services, use setService(name, service) to add a new service to the IJivsServices instance.
 * Alternatively, use the ModuleServicesInstaller to add services to the global default IJivsServices instance.
 */
export interface IJivsServices extends IServices {

    /**
     * Global settings for the Jivs.
     */
    settings: JivsGlobalSettings;

    /**
     * Service to get the ILoggingService instance that replaces
     * tokens in messages.
     * Defaults to using the global defaultLoggingService
     */
    loggingService: ILoggingService;    


    /**
     * Factory for generating classes that implement IValueHost that use ValueHostConfig.
     */
    valueHostFactory: IValueHostFactory;    

    /**
     * Service for identifying cultures that you will use in the app,
     * by their CultureID  ('en', 'en-US', 'en-GB', etc), and provides
     * fallbacks for when a requested CultureID is not found.
     */
    cultureService: ICultureService;


    /**
     * Factory to create Condition objects.
     */
    conditionFactory: IConditionFactory;

    /**
     * Service for identifing the Data Type Lookup Key associated with a data type
     * using {@link jivs-engine/DataTypes/Types/IDataTypeIdentifier!IDataTypeIdentifier | IDataTypeIdentifier} instances.
     */
    dataTypeIdentifierService: IDataTypeIdentifierService;
    
    /**
     * Service for changing the original value into 
     * something that you want a condition to evaluate
     * using {@link jivs-engine/DataTypes/Types/IDataTypeConverter!IDataTypeConverter | IDataTypeConverter} instances.
     */
    dataTypeConverterService: IDataTypeConverterService;
    
    /**
     * Service for changing the comparing two values
     * using {@link jivs-engine/DataTypes/Types/IDataTypeComparer!IDataTypeComparer | IDataTypeComparer} instances.
     */
    dataTypeComparerService: IDataTypeComparerService;
    
    /**
     * Service for formatting data types used within tokens of error messages
    *  using {@link jivs-engine/DataTypes/Types/IDataTypeFormatter!IDataTypeFormatter | IDataTypeFormatter} instances.
     */
    dataTypeFormatterService: IDataTypeFormatterService;

    /**
     * Service for parsing strings into the native data type
     */
    dataTypeParserService: IDataTypeParserService;


    /**
     * Supports the `errorMessage` and `summaryMessage` properties of `Validators` in two ways:
     *    - It provides a reusable library of default strings, avoiding the need to configure 
     *        the same messages on every `Validator`.
     *    - It provides localized versions of those strings and of text used to replace tokens within them.
     */
    errorMessagesService: IErrorMessagesService;

    /**
     * Service for creating a relationship between a lookup key and another
     * that is the base data type it is built around.
     * For example, LookupKey.Integer uses a number as the base data type.
     * So it has a relationship with LookupKey.Number.
     * This service keeps these relationships. The DataTypeFormatterService and DataTypeParserService
     * consume this as they try to find the best fitting Formatter or Parser.
     * So go ahead and assign your ValueHost.datatype to LookupKey.Integer.
     * If there is no IntegerParser (there isn't), expect to be using the NumberParser.
     */
    lookupKeyFallbackService: ILookupKeyFallbackService;

    /**
     * Service to get the IValueHostConfigMergeService instance that 
     * determines how to merge ValueHost configurations from business logic and UI.
     */
    valueHostConfigMergeService: IValueHostConfigMergeService;

    /**
     * Service that supports automatic generation of Conditions for the Data Type Check
     * using {@link jivs-engine/DataTypes/Types/IDataTypeCheckGenerator!IDataTypeCheckGenerator | IDataTypeCheckGenerator} instances.
     */
    dataTypeCheckGeneratorService: IDataTypeCheckGeneratorService;

    /**
     * Service to get the IMessageTokenResolver instance that replaces
     * tokens in messages.
     */
    messageTokenResolverService: IMessageTokenResolverService;

    /**
     * Service that resolves message tokens while retaining literal and formatted
     * message parts for the active output context.
     */
    tokenResolverService: ITokenResolverService;
    
    /**
     * Service to get the IValidatorConfigMergeService instance that 
     * determines how to merge Validator configurations from business logic and UI.
     */
    validatorConfigMergeService: IValidatorConfigMergeService;

    /**
     * Factory for generating Validator.
     */
    validatorFactory: IValidatorFactory;

    /**
     * Service for caching data.
     */
    cachingService: ICachingService;

    /**
     * Service for adapting values between two systems: external data (such as a model) and the ValueHost.
     * It supports the Reader and Writer classes like ModelReader, FormReader, and ModelWriter
     * which uses the rules to determine if the value can be used and if it needs to be transformed.
     * The FieldValueHost supports the ModelReader with the FieldValueHostConfig.readerRule property
     * and the ModelWriter with the FieldValueHostConfig.writerRule property.
     */
    valueAdapterService: IValueAdapterService;

    /**
     * Service for finding the object that hosts a property in an object, given a path to that property.
     */
    objectFinderService: IObjectFinderService;

}

/**
 * Names for services supported by IJivsServices.getService.
 * Users can add other services to IJivsServices simply by providing
 * a unique name. It doesn't have to be in this type.
 */
export enum ServiceName {
    /**
     * IDataTypeFormatterService
     */
    formatter = 'Formatter',
    /**
     * IDataTypeConverterService
     */    
    converter = 'Converter',
    /**
     * IDataTypeComparerService
     */    
    comparer = 'Comparer',
    /**
     * IDataTypeIdentifierService
     */    
    identifier = 'Identifier',
    /**
     * IDataTypeCheckGeneratorService
     */    
    autoGenerator = 'AutoGenerator',
    /**
     * IDataTypeParserService
     */
    parser = 'Parser',

    /**
     * ICultureService
     */
    culture = 'Culture',
    /**
     * ILoggingService
     */    
    logging = 'Logging',
    /**
     * IConditionsFactory
     */    
    conditionFactory = 'ConditionFactory',

    /**
     * ILookupKeyFallbackService
     */
    lookupKeyFallback = 'LookupKeyFallback',
    /**
     * IErrorMessagesService
     */
    errorMessages = 'ErrorMessages',
     /**
     * IMessageTokenResolver
     */
    messageTokenResolver = 'MessageTokenResolver',
    /**
     * ITokenResolverService
     */
    tokenResolver = 'TokenResolver',

    /**
     * IValueHostConfigMergeService
     */
    valueHostConfigMerge = 'valueHostConfigMerge',

    /**
     * IValidatorConfigMergeService
     */
    validatorConfigMerge = 'validatorConfigMerge',    
    /**
     * IValueHostFactory
     */
    valueHostFactory = 'ValueHostFactory',
    /**
     * IValidatorFactory
     */
    validatorFactory = 'ValidatorFactory',
    
    /**
     * ICachingService
     */
    cache = 'Cache',

    /**
     * ValueAdapterService
     */
    valueAdapter = 'ValueAdapter',

    /**
     * IObjectFinderService
     */
    objectFinder = 'ObjectFinder'

}
/**
 * Hosts global settings. Find it in IJivsServices.settings.
 * NOTE: Jivs-dom has its own in IJivsDomServices.options.
 */
export interface JivsGlobalSettings
{
    environment: JivsEnvironment;
    asyncValidation: AsyncValidationSettings;
    submissionWorkflow: SubmissionWorkflowSettings;
}

export enum JivsEnvironment
{
    /**
     * The DOM environment, typically used in client-side applications.
     */
    DOM,
    /**
     * The server environment, typically used in server-side applications.
     */
    Server,
    /**
     * Represents all environments. When selected, tooling that depends on DOM features will
     * not setup anything exclusively for the DOM environment, such as HTML encoding.
     */
    All
}

export interface AsyncValidationSettings
{
    /**
     * Timeout for async validation in milliseconds.
     * Can be overridden on individual AsyncValidators.
     */
    timeout: number;
    /**
     * Default error code for an async validation operation that fails to resolve.
     * This is used to look up a localized message through ErrorMessagesService.
     */
    failedToResolveErrorCode: string;
    /**
     * Unlocalized fallback message for an async validation operation that fails to resolve.
     */
    failedToResolveErrorMessage: string;
    /**
     * Default severity for an async validation operation that fails to resolve.
     * Warning is normalized to Error because the failure blocks saving.
     */
    failedToResolveSeverity: ValidationSeverity;
}

export function initJivsGlobalSettings(): JivsGlobalSettings
{
    return {
        environment: JivsEnvironment.All,
        asyncValidation: {
            timeout: 5000,  // in ms
            failedToResolveErrorCode: 'AsyncValidationFailed',
            failedToResolveErrorMessage: 'We couldn\'t complete this check right now. Please try again.',
            failedToResolveSeverity: ValidationSeverity.Error
        },
        submissionWorkflow: {
            maxPreparationRetries: 5,
            failureErrorCode: 'OperationalFailure',
            failureErrorMessage: 'An unexpected error occurred. Please try again later.'
        }
    };
}