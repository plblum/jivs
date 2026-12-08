/**
 * Supplies services and tools to be used as dependency injection
 * into the classes of this system.
 * 
 * There are many configuration choices involved. Its best to have
 * a function that creates JivsServices with its configuration together.
 * Copy the /starter_code/create_JivsServices.ts file into your app.
 * It contains such a function, createJivsServices().
 * Edit that file to adjust your configuration.
 * 
 * JivsServices is stateless. You can create a single instance for your entire multi-threaded app as it starts up if you like.
 * Many services support lazy loading.
 * 
 * To add more services, use setService(name, service) to add a new service to the IJivsServices instance.
 * Alternatively, use the ModuleServicesInstaller to add services to the global default IJivsServices instance.
 * @module jivs-engine/Services/ConcreteClasses/JivsServices
 */

import { CodingError } from '../Utilities/ErrorHandling';
import type { IValidatorFactory } from '../Interfaces/Validator';
import { JivsGlobalSettings, ServiceName, type IJivsServices } from '../Interfaces/JivsServices';
import { ValidatorFactory } from '../Validation/ValidatorFactory';
import { IDataTypeCheckGeneratorService } from '../Interfaces/DataTypeCheckGeneratorService';
import { IDataTypeFormatterService } from '../Interfaces/DataTypeFormatterService';
import { IMessageTokenResolverService } from '../Interfaces/MessageTokenResolverService';
import { ITokenResolverService } from '../Interfaces/TokenResolverService';
import { IDataTypeParserService } from '../Interfaces/DataTypeParserService';
import { IValidatorConfigMergeService, IValueHostConfigMergeService } from '../Interfaces/ConfigMergeService';
import { ValidatorConfigMergeService } from './ConfigMergeService';
import { ICachingService } from '../Interfaces/CachingService';
import { CachingService } from './CachingService';
import type { ILoggingService } from '../Interfaces/LoggingService';
import { initJivsGlobalSettings } from '../Interfaces/JivsServices';
import { IValueHostFactory } from '../Interfaces/ValueHostFactory';
import { ValueHostFactory, registerStandardValueHostGenerators } from '../ValueHosts/ValueHostFactory';
import { ConsoleLoggingService } from './ConsoleLoggingService';
import { Services } from './Services';
import { ICultureService } from '../Interfaces/CultureService';
import { CultureService } from './CultureService';
import { IErrorMessagesService } from '../Interfaces/ErrorMessagesService';
import { ErrorMessagesService } from './ErrorMessagesService';
import { ILookupKeyFallbackService } from '../Interfaces/LookupKeyFallbackService';
import { LookupKeyFallbackService } from './LookupKeyFallbackService';
import { IDataTypeConverterService } from '../Interfaces/DataTypeConverterService';
import { IDataTypeIdentifierService } from '../Interfaces/DataTypeIdentifierService';
import { IDataTypeComparerService } from '../Interfaces/DataTypeComparerService';
import { IConditionFactory } from '../Interfaces/Conditions';

import { ValueHostConfigMergeService } from './ConfigMergeService';
import { IValueAdapterService } from '../Interfaces/ValueAdapterService';
import { ValueAdapterService } from './ValueAdapterService';
import { IObjectFinderService } from '../Interfaces/ObjectFinderService';
import { ObjectFinderService } from './ObjectFinderService';
/**
 * Supplies services and tools to be used as dependency injection
 * into the classes of this system. It also supplies factories.
 * 
 * There are many configuration choices involved. Its best to have
 * a function that creates JivsServices with its configuration together.
 * Copy the /starter_code/create_JivsServices.ts file into your app.
 * It contains such a function, createJivsServices().
 * Edit that file to adjust your configuration.
 * 
 * To add more services, use setService(name, service) to add a new service to the IJivsServices instance.
 * Alternatively, use the ModuleServicesInstaller to add services to the global default IJivsServices instance.
 */
export class JivsServices extends Services implements IJivsServices
{
    constructor(defaultCultureId: string = 'en')
    {
        super();
        const service = new CultureService(defaultCultureId);
        this.setService(ServiceName.culture, service);        
    }

    /**
     * Global settings for the Jivs system.
     * These settings can be accessed and modified as needed.
     */
    public get settings(): JivsGlobalSettings {
       if (!this._settings) {
           this._settings = initJivsGlobalSettings();
       }
       return this._settings;
    }
    private _settings?: JivsGlobalSettings = undefined;
    
    /**
     * Service to create Culture objects.
     */
    public get cultureService(): ICultureService {
        return this.getService<ICultureService>(ServiceName.culture)!;
    }
    public set cultureService(service: ICultureService) {
        this.setService(ServiceName.culture, service);
    }

    /**
     * Service to get the ILoggingService instance that replaces
     * tokens in messages.
     * Defaults to using ConsoleLoggingService.
     */
    public get loggingService(): ILoggingService {
        let service = this.getService<ILoggingService>(ServiceName.logging);
        if (!service) {
            service = new ConsoleLoggingService();
            this.setService(ServiceName.logging, service);
        }
        return service;
    }
    public set loggingService(service: ILoggingService) {
        this.setService(ServiceName.logging, service);
    }


    /**
     * Factory to create Condition objects.
     */
    public get conditionFactory(): IConditionFactory {
        const factory = this.getService<IConditionFactory>(ServiceName.conditionFactory);
        if (!factory)
            throw new CodingError('Must assign JivsServices.ConditionFactory.');
        return factory;
    }
    public set conditionFactory(factory: IConditionFactory) {
        this.setService(ServiceName.conditionFactory, factory);
    }

    /**
     * Service for identifing the Data Type Lookup Key associated with a data type
     * using {@link jivs-engine/DataTypes/Types/IDataTypeIdentifier!IDataTypeIdentifier | IDataTypeIdentifier} instances.
     */

    public get dataTypeIdentifierService(): IDataTypeIdentifierService {
        const service = this.getService<IDataTypeIdentifierService>(ServiceName.identifier);
        if (!service)
            throw new CodingError('Must assign JivsServices.dataTypeIdentifierService.');

        return service;
    }
    public set dataTypeIdentifierService(service: IDataTypeIdentifierService) {
        this.setService(ServiceName.identifier, service);
    } 
    
    /**
     * Service for changing the original value into 
     * something that you want a condition to evaluate
     * using {@link jivs-engine/DataTypes/Types/IDataTypeConverter!IDataTypeConverter | IDataTypeConverter} instances.
     */
    public get dataTypeConverterService(): IDataTypeConverterService {
        const service = this.getService<IDataTypeConverterService>(ServiceName.converter);
        if (!service)
            throw new CodingError('Must assign JivsServices.dataTypeConverterService.');

        return service;
    }
    public set dataTypeConverterService(service: IDataTypeConverterService) {
        this.setService(ServiceName.converter, service);
    }

    /**
     * Service for changing the comparing two values
     * using {@link jivs-engine/DataTypes/Types/IDataTypeComparer!IDataTypeComparer | IDataTypeComparer} instances.
     */
    public get dataTypeComparerService(): IDataTypeComparerService {
        const service = this.getService<IDataTypeComparerService>(ServiceName.comparer);
        if (!service)
            throw new CodingError('Must assign JivsServices.dataTypeComparerService.');

        return service;
    }
    public set dataTypeComparerService(service: IDataTypeComparerService) {
        this.setService(ServiceName.comparer, service);
    }

    /**
     * Service for formatting data types used within tokens of error messages
    *  using {@link jivs-engine/DataTypes/Types/IDataTypeFormatter!IDataTypeFormatter | IDataTypeFormatter} instances.
     */
    public get dataTypeFormatterService(): IDataTypeFormatterService {
        const service = this.getService<IDataTypeFormatterService>(ServiceName.formatter);
        if (!service)
            throw new CodingError('Must assign JivsServices.dataTypeFormatterService.');

        return service;
    }
    public set dataTypeFormatterService(service: IDataTypeFormatterService) {
        this.setService(ServiceName.formatter, service);
    }
    /**
     * Service for formatting data types used within tokens of error messages
    *  using {@link jivs-engine/DataTypes/Types/IDataTypeParser!IDataTypeParser | IDataTypeParser} instances.
     */
    public get dataTypeParserService(): IDataTypeParserService {
        const service = this.getService<IDataTypeParserService>(ServiceName.parser);
        if (!service)
            throw new CodingError('Must assign JivsServices.dataTypeParserService.');

        return service;
    }
    public set dataTypeParserService(service: IDataTypeParserService) {
        this.setService(ServiceName.parser, service);
    }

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
    public get lookupKeyFallbackService(): ILookupKeyFallbackService {
        let service = this.getService<ILookupKeyFallbackService>(ServiceName.lookupKeyFallback);
        if (!service)
        {
            service = new LookupKeyFallbackService();
            this.setService(ServiceName.lookupKeyFallback, service);
        }

        return service;
    }
    public set lookupKeyFallbackService(service: ILookupKeyFallbackService) {
        this.setService(ServiceName.lookupKeyFallback, service);
    }


    /**
     * Service to get the IValueHostConfigMergeService instance that 
     * determines how to merge ValueHost configurations from business logic and UI.
     */
    public get valueHostConfigMergeService(): IValueHostConfigMergeService {
        let service = this.getService<IValueHostConfigMergeService>(ServiceName.valueHostConfigMerge);
        if (!service)
        {
            service = new ValueHostConfigMergeService();
            this.setService(ServiceName.valueHostConfigMerge, service);
        }

        return service;
    }
    public set valueHostConfigMergeService(service: IValueHostConfigMergeService) {
        this.setService(ServiceName.valueHostConfigMerge, service);
    }    
    
    /**
     * Service that supports the `errorMessage` and `summaryMessage` properties of `Validators` in two ways:
     *    - It provides a reusable library of default strings, avoiding the need to configure 
     *        the same messages on every `Validator`.
     *    - It provides localized versions of those strings and of text used to replace tokens within them.
     */
    public get errorMessagesService(): IErrorMessagesService
    {
        let service = this.getService<IErrorMessagesService>(ServiceName.errorMessages);
        if (!service) {
            service = new ErrorMessagesService();
            this.setService(ServiceName.errorMessages, service);
        }
        return service;
    }
    public set errorMessagesService(service: IErrorMessagesService)
    {
        this.setService(ServiceName.errorMessages, service);
    }

    //#region ValueHostFactory
    /**
     * The ValueHostFactory to use.
     * It supplies a default if not setup by the user.
     */
    public get valueHostFactory(): IValueHostFactory {
        let service = this.getService<IValueHostFactory>(ServiceName.valueHostFactory);
        if (!service) {
            const factory = service = new ValueHostFactory();
            registerStandardValueHostGenerators(factory);
            this.setService(ServiceName.valueHostFactory, factory);
        }
        return service;
    }
    public set valueHostFactory(factory: IValueHostFactory) {
        this.setService(ServiceName.valueHostFactory, factory);
    }


    /**
     * Service that supports automatic generation of Conditions for the Data Type Check
     * using {@link jivs-engine/DataTypes/Types/IDataTypeCheckGenerator!IDataTypeCheckGenerator | IDataTypeCheckGenerator} instances.
     */
    public get dataTypeCheckGeneratorService(): IDataTypeCheckGeneratorService {
        const service = this.getService<IDataTypeCheckGeneratorService>(ServiceName.autoGenerator);
        if (!service)
            throw new CodingError('Must assign JivsServices.dataTypeCheckGeneratorService.');

        return service;
    }
    public set dataTypeCheckGeneratorService(service: IDataTypeCheckGeneratorService) {
        this.setService(ServiceName.autoGenerator, service);
    }

    /**
     * Service to get the IMessageTokenResolver instance that replaces
     * tokens in messages.
     */
    public get messageTokenResolverService(): IMessageTokenResolverService {
        const service = this.getService<IMessageTokenResolverService>(ServiceName.messageTokenResolver);
        if (!service)
            throw new CodingError('Must assign JivsServices.MessageTokenResolverService.');

        return service;
    }
    public set messageTokenResolverService(service: IMessageTokenResolverService) {
        this.setService(ServiceName.messageTokenResolver, service);
    }

    /**
     * Service that resolves message tokens and prepares structured message text
     * for the active output context.
     */
    public get tokenResolverService(): ITokenResolverService {
        const service = this.getService<ITokenResolverService>(ServiceName.tokenResolver);
        if (!service)
            throw new CodingError('Must assign JivsServices.tokenResolverService.');
        return service;
    }
    public set tokenResolverService(service: ITokenResolverService) {
        this.setService(ServiceName.tokenResolver, service);
    }

    /**
     * Service to get the IValidatorConfigMergeService instance that 
     * determines how to merge ValueHost configurations from business logic and UI.
     */
    public get validatorConfigMergeService(): IValidatorConfigMergeService {
        let service = this.getService<IValidatorConfigMergeService>(ServiceName.validatorConfigMerge);
        if (!service)
        {
            service = new ValidatorConfigMergeService();
            this.setService(ServiceName.validatorConfigMerge, service);
        }

        return service;
    }
    public set validatorConfigMergeService(service: IValidatorConfigMergeService) {
        this.setService(ServiceName.validatorConfigMerge, service);
    }        

    //#region ValidatorFactory    
    /**
     * The ValidatorFactory to use.
     * It supplies a default if not setup by the user.
     */
    public get validatorFactory(): IValidatorFactory {
        let service = this.getService<IValidatorFactory>(ServiceName.validatorFactory);
        if (!service) {
            service = new ValidatorFactory();
            this.setService(ServiceName.validatorFactory, service);
        }
        return service;
    }
    public set validatorFactory(factory: IValidatorFactory) {
        this.setService(ServiceName.validatorFactory, factory);
    }

    //#endregion ValidatorFactory

    // //#region BuildersFactory    
    // /**
    //  * Factory for creating various Builder instances.
    //  */
    // public get buildersFactory(): IBuildersFactory {
    //     let service = this.getService<IBuildersFactory>(ServiceName.buildersFactory);
    //     if (!service) {
    //         service = new BuildersFactory();
    //         this.setService(ServiceName.buildersFactory, service);
    //     }
    //     return service;
    // }
    // public set buildersFactory(factory: IBuildersFactory) {
    //     this.setService(ServiceName.buildersFactory, factory);
    // }

    // //#endregion BuildersFactory       

    /**
     * Service for caching data.
     */
    public get cachingService(): ICachingService {
        let service = this.getService<ICachingService>(ServiceName.cache);
        if (!service)
        {
            service = new CachingService();
            this.setService(ServiceName.cache, service);
        }

        return service;
    }
    public set cachingService(service: ICachingService) {
        this.setService(ServiceName.cache, service);
    }            

    //#region ValueAdapterService
    /**
     * Service for adapting values between two systems: the external source (such as a model) and the ValueHost.
     * The FieldValueHost supports the ModelReader with the FieldValueHostConfig.readerRule property
     * and the ModelWriter with the FieldValueHostConfig.writerRule property.
     */
    public get valueAdapterService(): IValueAdapterService
    {
        let service = this.getService<IValueAdapterService>(ServiceName.valueAdapter);
        if (!service)
        {
            service = new ValueAdapterService();
            this.setService(ServiceName.valueAdapter, service);
        }
        return service;
    }
    public set valueAdapterService(factory: IValueAdapterService)
    {
        this.setService(ServiceName.valueAdapter, factory);
    }

    //#endregion ValueAdapterService

    //#region ObjectFinderService
    /**
     * Provides a service for finding objects within a model based on a textual path.
     */
    public get objectFinderService(): IObjectFinderService
    {
        let service = this.getService<IObjectFinderService>(ServiceName.objectFinder);
        if (!service)
        {
            service = new ObjectFinderService();
            this.setService(ServiceName.objectFinder, service);
        }
        return service;
    }
    public set objectFinderService(factory: IObjectFinderService)
    {
        this.setService(ServiceName.objectFinder, factory);
    }

    //#endregion ObjectFinderService

}
