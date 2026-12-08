/**
 * Creates the JivsServices object with all service objects, but very few pre-installed
 * objects added to the factories. It targets examples where we want to show specific objects
 * being added. It uses ConsoleLoggingService with LoggingLevel.Error.
 * 
 * Remember that once you get the result of the createMinimalJivsServices() function, you can
 * replace the services with your own objects, and populate the factories.
 * @module jivs-engine/Support/CreateMinimalJivsServices
 */

import { DataTypeCheckConditionConfig, DataTypeCheckCondition } from '../Conditions/ConcreteConditions';
import { ConditionFactory } from '../Conditions/ConditionFactory';
import { ConditionType } from '../Conditions/ConditionTypes';
import { LoggingLevel } from '../Interfaces/LoggingService';
import { IJivsServices, JivsEnvironment } from '../Interfaces/JivsServices';
import { DataTypeCheckGeneratorService } from '../Services/DataTypeCheckGeneratorService';
import { ValueHostConfigMergeService, ValidatorConfigMergeService } from '../Services/ConfigMergeService';
import { ConsoleLoggingService } from '../Services/ConsoleLoggingService';
import { DataTypeComparerService } from '../Services/DataTypeComparerService';
import { DataTypeConverterService } from '../Services/DataTypeConverterService';
import { DataTypeFormatterService } from '../Services/DataTypeFormatterService';
import { DataTypeIdentifierService } from '../Services/DataTypeIdentifierService';
import { DataTypeParserService } from '../Services/DataTypeParserService';
import { MessageTokenResolverService } from '../Services/MessageTokenResolverService';
import { TokenResolverService } from '../Services/TokenResolverService';
import { ErrorMessagesService } from '../Services/ErrorMessagesService';
import { JivsServices } from '../Services/JivsServices';


/**
 * Creates the JivsServices object with all service objects, but very few pre-installed
 * objects added to the factories. It targets examples where we want to show specific objects
 * being added. It uses ConsoleLoggingService with LoggingLevel.Error.
 * 
 * Remember that once you get the result of the createMinimalJivsServices() function, you can
 * replace the services with your own objects, and populate the factories.
 * @param defaultCultureId 
 * @returns The created IJivsServices instance.
 */
export function createMinimalJivsServices(defaultCultureId: string, environment: JivsEnvironment = JivsEnvironment.DOM): IJivsServices {
    const services = new JivsServices(defaultCultureId);
    services.settings.environment = environment;

    services.loggingService = new ConsoleLoggingService(LoggingLevel.Error);

    // --- CultureServices ----------------------------
    services.conditionFactory = new ConditionFactory();
    // no Conditions pre-installed except DataTypecheck because
    // we are leaving on autogenerate (dataTypeCheckGeneratorService.enabled = true)
    (services.conditionFactory as ConditionFactory).register<DataTypeCheckConditionConfig>(
        ConditionType.DataTypeCheck, (config) => new DataTypeCheckCondition(config));

    const dtis = new DataTypeIdentifierService();
    services.dataTypeIdentifierService = dtis; 
    // Number, String, Boolean and Date are preinstalled

    const dtfs = new DataTypeFormatterService();
    services.dataTypeFormatterService = dtfs;
    // no Formatters pre-installed

    const dtcs = new DataTypeConverterService();
    services.dataTypeConverterService = dtcs;
    // no Converters pre-installed
    
    const dtcmps = new DataTypeComparerService();
    services.dataTypeComparerService = dtcmps;  
    // no Comparers pre-installed

    const dtps = new DataTypeParserService();
    services.dataTypeParserService = dtps;  
    // no Parsers pre-installed    

    const ag = new DataTypeCheckGeneratorService();
    services.dataTypeCheckGeneratorService = ag; 
    // no DataTypeCheckGenerators pre-installed

    services.errorMessagesService = new ErrorMessagesService();

    services.messageTokenResolverService = new MessageTokenResolverService();
    services.tokenResolverService = new TokenResolverService();

    services.valueHostConfigMergeService = new ValueHostConfigMergeService();
    services.validatorConfigMergeService = new ValidatorConfigMergeService();

    return services;
}
