import { LocalizedDetailsResult } from '../../src/Interfaces/ErrorMessagesService';
import { ErrorMessagesService } from './../../src/Services/ErrorMessagesService';
import { JivsServices } from '../../src/Services/JivsServices';
import { LookupKey } from '../../src/DataTypes/LookupKeys';
import { CodingError } from '../../src/Utilities/ErrorHandling';

/** Creates an error message service attached to a JivsServices instance. */
function setupErrorMessagesService(): { services: JivsServices, testItem: ErrorMessagesService }
{
    let services = new JivsServices();
    let testItem = new ErrorMessagesService();
    services.errorMessagesService = testItem;
    return { services, testItem };
}

// localize(cultureIdToMatch: string, sourceText: string): string
describe('ErrorMessagesService.localize', () => {
    test('No matching registrations, return the fallback text.', () => {
        let testItem = new ErrorMessagesService();
        expect(testItem.localize('en', 'hello', 'fallback')).toBe('fallback');     // only a key
    });
    test('No matching registrations, no key supplied returns fallback text', () => {
        let testItem = new ErrorMessagesService();
        expect(testItem.localize('en', '', 'fallback')).toBe('fallback');
        expect(testItem.localize('en', null, 'fallback')).toBe('fallback');
    });

    test('en registered only. Stored value on en, fallback on anything else', () => {
        let testItem = new ErrorMessagesService();
        testItem.register('hello', {
            'en': 'en-Hello'
        });
        expect(testItem.localize('en', 'hello', 'fallback')).toBe('en-Hello');
        expect(testItem.localize('en-GB', 'hello', 'GB-fallback')).toBe('en-Hello');
        // not supported culture
        expect(testItem.localize('fr', 'hello', 'frFallback')).toBe('frFallback');
        // valid key, but not registered.
        expect(testItem.localize('en', 'goodbye', 'fallback')).toBe('fallback');
        expect(testItem.localize('en-GB', 'goodbye', 'GBfallback')).toBe('GBfallback');
    });
    test('en and es registered only. Stored value on en or es, fallback on anything else', () => {
        let testItem = new ErrorMessagesService();
        testItem.register('hello', {
            'en': 'en-Hello',
            'es': 'es-Hello'
        });
        expect(testItem.localize('en', 'hello', 'fallback')).toBe('en-Hello');
        expect(testItem.localize('es', 'hello', 'es-fallback')).toBe('es-Hello');
        expect(testItem.localize('es-SP', 'hello', 'es-fallback')).toBe('es-Hello');
        // not supported culture
        expect(testItem.localize('fr', 'hello', 'frFallback')).toBe('frFallback');
        // valid key, but not registered.
        expect(testItem.localize('en', 'goodbye', 'fallback')).toBe('fallback');
        expect(testItem.localize('es', 'goodbye', 'esfallback')).toBe('esfallback');

    });    
    test('en-US, en-GB and en registered.', () =>
    {
        let testItem = new ErrorMessagesService();
        testItem.register('hello', {
            'en-US': 'en-US-Hello',
            'en-GB': 'en-GB-Hello',
            'en': 'en-Hello',
            '*': '*-Hello'
        });
        expect(testItem.localize('en', 'hello', 'fallback')).toBe('en-Hello');
        expect(testItem.localize('en-GB', 'hello', 'GB-fallback')).toBe('en-GB-Hello');
        expect(testItem.localize('en-US', 'hello', 'US-fallback')).toBe('en-US-Hello');
        expect(testItem.localize('en-CA', 'hello', 'US-fallback')).toBe('en-Hello');
        expect(testItem.localize('en-CA', 'hello', null)).toBe('en-Hello');

        // unsupported culture uses the registered wildcard
        expect(testItem.localize('fr', 'hello', 'frFallback')).toBe('*-Hello');
        // valid key, but not registered.
        expect(testItem.localize('en', 'goodbye', 'fallback')).toBe('fallback');
        expect(testItem.localize('es', 'goodbye', 'esfallback')).toBe('esfallback');

    });    

    test('Fallback uses * culture when supplied', () => {
        let testItem = new ErrorMessagesService();
        testItem.register('hello', {
            'fr': 'fr-Hello',
            '*': '*-Hello'
        });
        expect(testItem.localize('en', 'hello', 'fallback')).toBe('*-Hello');
        expect(testItem.localize('es', 'hello', 'fallback')).toBe('*-Hello');
        expect(testItem.localize('fr', 'hello', 'fallback')).toBe('fr-Hello');
        expect(testItem.localize('fr-FR', 'hello', 'fallback')).toBe('fr-Hello');
    });        
    test('With fallbackService setup, request a value that exists on the top level, and that value is returned.', () => {
        let testItem = new ErrorMessagesService();
        testItem.register('hello', {
            'en': 'en-Hello'
        });
        let fallbackService = new ErrorMessagesService();
        testItem.fallbackService = fallbackService;
        fallbackService.register('hello', {
            'en': 'en-Hello-fallback'
        });
        expect(testItem.localize('en', 'hello', 'fallback')).toBe('en-Hello');
    });
    test('With fallbackService setup, request a value that is not on the top level but in the fallbackService, and the value from fallbackService is returned.', () => {
        let testItem = new ErrorMessagesService();
        testItem.register('yo', {
            'en': 'en-Hello'
        });
        let fallbackService = new ErrorMessagesService();
        testItem.fallbackService = fallbackService;
        fallbackService.register('hello', {
            'en': 'en-Hello-fallbackService'
        });
        expect(testItem.localize('en', 'hello', 'fallback')).toBe('en-Hello-fallbackService');
    });    
    test('With fallbackService setup, request a value that is in neither service, and the value from the fallback parameter is returned.', () => {
        let testItem = new ErrorMessagesService();
        testItem.register('yo', {
            'en': 'en-Hello'
        });
        let fallbackService = new ErrorMessagesService();
        testItem.fallbackService = fallbackService;
        fallbackService.register('hello', {
            'en': 'en-Hello-fallback'
        });
        expect(testItem.localize('en', 'X', 'fallback')).toBe('fallback');
        // not matching language
        expect(testItem.localize('sp', 'hello', 'fallback')).toBe('fallback');
        expect(testItem.localize('sp', 'yo', 'fallback')).toBe('fallback');        
    });    
});
// tests for localizeWithDetails are almost identical to localize but need to handle its specialized result
describe('ErrorMessagesService.localizeWithDetails', () => {
    test('No matching registrations, return the fallback text.', () => {
        let testItem = new ErrorMessagesService();
        let result = testItem.localizeWithDetails('en', 'hello', 'fallback');
        expect(result).toEqual(<LocalizedDetailsResult>{
            text: 'fallback',
            result: 'fallback',
            requestedCultureId: 'en'
        });
    });
    test('No matching registrations, no key supplied returns fallback text', () => {
        let testItem = new ErrorMessagesService();
        let result1 = testItem.localizeWithDetails('en', '', 'fallback');
        expect(result1).toEqual(<LocalizedDetailsResult>{
            text: 'fallback',
            result: 'fallback',
            requestedCultureId: 'en'
        });
        let result2 = testItem.localizeWithDetails('en', null, 'fallback');
        expect(result2).toEqual<LocalizedDetailsResult>({
            text: 'fallback',
            result: 'fallback',
            requestedCultureId: 'en'
        });        
    });

    test('en registered only. Stored value on en, fallback on anything else', () => {
        let testItem = new ErrorMessagesService();
        testItem.register('hello', {
            'en': 'en-Hello'
        });
        let result1 = testItem.localizeWithDetails('en', 'hello', 'fallback');
        expect(result1).toEqual(<LocalizedDetailsResult>{
            text: 'en-Hello',
            result: 'localized',
            requestedCultureId: 'en',
            actualCultureId: 'en'
        });        
        let result2 = testItem.localizeWithDetails('en-GB', 'hello', 'GB-fallback');
        expect(result2).toEqual(<LocalizedDetailsResult>{
            text: 'en-Hello',
            result: 'localized',
            requestedCultureId: 'en-GB',
            actualCultureId: 'en'
        });
        // not supported culture
        let result3 = testItem.localizeWithDetails('fr', 'hello', 'frFallback');
        expect(result3).toEqual(<LocalizedDetailsResult>{
            text: 'frFallback',
            result: 'fallback',
            requestedCultureId: 'fr',
        });
        // valid key, but not registered.
        let result4 = testItem.localizeWithDetails('en', 'goodbye', 'fallback');
        expect(result4).toEqual(<LocalizedDetailsResult>{
            text: 'fallback',
            result: 'fallback',
            requestedCultureId: 'en'
        });
        let result5 = testItem.localizeWithDetails('en-GB', 'goodbye', 'GBfallback');
        expect(result5).toEqual(<LocalizedDetailsResult>{
            text: 'GBfallback',
            result: 'fallback',
            requestedCultureId: 'en-GB'
        });
    });
    test('Exact culture takes precedence over language and *', () => {
        let testItem = new ErrorMessagesService();
        testItem.register('hello', {
            'en-US': 'en-US-Hello',
            'en': 'en-Hello',
            '*': '*-Hello'
        });

        expect(testItem.localizeWithDetails('en-US', 'hello', 'fallback')).toEqual<LocalizedDetailsResult>({
            text: 'en-US-Hello',
            result: 'localized',
            requestedCultureId: 'en-US',
            actualCultureId: 'en-US'
        });
        expect(testItem.localizeWithDetails('en-GB', 'hello', 'fallback')).toEqual<LocalizedDetailsResult>({
            text: 'en-Hello',
            result: 'localized',
            requestedCultureId: 'en-GB',
            actualCultureId: 'en'
        });
        expect(testItem.localizeWithDetails('fr', 'hello', 'fallback')).toEqual<LocalizedDetailsResult>({
            text: '*-Hello',
            result: 'localized',
            requestedCultureId: 'fr',
            actualCultureId: '*'
        });
    });
    test('en and es registered only. Stored value on en or es, fallback on anything else', () => {
        let testItem = new ErrorMessagesService();
        testItem.register('hello', {
            'en': 'en-Hello',
            'es': 'es-Hello'
        });

        let result1 = testItem.localizeWithDetails('en', 'hello', 'fallback');
        expect(result1).toEqual(<LocalizedDetailsResult>{
            text: 'en-Hello',
            result: 'localized',
            requestedCultureId: 'en',
            actualCultureId: 'en'
        });                
        let result2 = testItem.localizeWithDetails('es', 'hello', 'es-fallback');
        expect(result2).toEqual(<LocalizedDetailsResult>{
            text: 'es-Hello',
            result: 'localized',
            requestedCultureId: 'es',
            actualCultureId: 'es'
        });
        let result3 = testItem.localizeWithDetails('es-SP', 'hello', 'es-fallback');
        expect(result3).toEqual(<LocalizedDetailsResult>{
            text: 'es-Hello',
            result: 'localized',
            requestedCultureId: 'es-SP',
            actualCultureId: 'es'
        });
        // not supported culture
        let result4 = testItem.localizeWithDetails('fr', 'hello', 'frFallback');
        expect(result4).toEqual(<LocalizedDetailsResult>{
            text: 'frFallback',
            result: 'fallback',
            requestedCultureId: 'fr',
        });
        // valid key, but not registered.
        let result5 = testItem.localizeWithDetails('en', 'goodbye', 'fallback');
        expect(result5).toEqual(<LocalizedDetailsResult>{
            text: 'fallback',
            result: 'fallback',
            requestedCultureId: 'en'
        });
        let result6 = testItem.localizeWithDetails('es', 'goodbye', 'esfallback');
        expect(result6).toEqual(<LocalizedDetailsResult>{
            text: 'esfallback',
            result: 'fallback',
            requestedCultureId: 'es'
        });

    });
    test('Fallback uses * culture when supplied', () => {
        let testItem = new ErrorMessagesService();
        testItem.register('hello', {
            'fr': 'fr-Hello',
            '*': '*-Hello'
        });

        let result1 = testItem.localizeWithDetails('en', 'hello', 'fallback');
        expect(result1).toEqual(<LocalizedDetailsResult>{
            text: '*-Hello',
            result: 'localized',
            requestedCultureId: 'en',
            actualCultureId: '*'
        });                
        let result2 = testItem.localizeWithDetails('es', 'hello', 'fallback');
        expect(result2).toEqual(<LocalizedDetailsResult>{
            text: '*-Hello',
            result: 'localized',
            requestedCultureId: 'es',
            actualCultureId: '*'
        });
        let result3 = testItem.localizeWithDetails('fr', 'hello', 'fallback');
        expect(result3).toEqual(<LocalizedDetailsResult>{
            text: 'fr-Hello',
            result: 'localized',
            requestedCultureId: 'fr',
            actualCultureId: 'fr'
        });
    });
    test('With fallbackService setup, request a value that exists on the top level, and that value is returned.', () => {
        let testItem = new ErrorMessagesService();
        testItem.register('hello', {
            'en': 'en-Hello'
        });
        let fallbackService = new ErrorMessagesService();
        testItem.fallbackService = fallbackService;
        fallbackService.register('hello', {
            'en': 'en-Hello-fallback'
        });

        let result1 = testItem.localizeWithDetails('en', 'hello', 'fallback');
        expect(result1).toEqual(<LocalizedDetailsResult>{
            text: 'en-Hello',
            result: 'localized',
            requestedCultureId: 'en',
            actualCultureId: 'en'
        });                
    });
    test('With fallbackService setup, request a value that is not on the top level but in the fallbackService, and the value from fallbackService is returned.', () => {
        let testItem = new ErrorMessagesService();
        testItem.register('yo', {
            'en': 'en-Hello'
        });
        let fallbackService = new ErrorMessagesService();
        testItem.fallbackService = fallbackService;
        testItem.register('hello', {
            'en': 'en-Hello-fallbackService'
        });

        let result1 = testItem.localizeWithDetails('en', 'hello', 'fallback');
        expect(result1).toEqual(<LocalizedDetailsResult>{
            text: 'en-Hello-fallbackService',
            result: 'localized',
            requestedCultureId: 'en',
            actualCultureId: 'en'
        });                
    });
    test('With fallbackService setup, request a value that is in neither service, and the value from the fallback parameter is returned.', () => {
        let testItem = new ErrorMessagesService();
        testItem.register('yo', {
            'en': 'en-Hello'
        });
        let fallbackService = new ErrorMessagesService();
        testItem.fallbackService = fallbackService;
        testItem.register('hello', {
            'en': 'en-Hello-fallback'
        });

        let result1 = testItem.localizeWithDetails('en', 'X', 'fallback');
        expect(result1).toEqual(<LocalizedDetailsResult>{
            text: 'fallback',
            result: 'fallback',
            requestedCultureId: 'en',
        });                
        let result2 = testItem.localizeWithDetails('sp', 'hello', 'fallback');
        expect(result2).toEqual(<LocalizedDetailsResult>{
            text: 'fallback',
            result: 'fallback',
            requestedCultureId: 'sp',
        });
        // not matching language
        let result3 = testItem.localizeWithDetails('sp', 'yo', 'fallback');
        expect(result3).toEqual(<LocalizedDetailsResult>{
            text: 'fallback',
            result: 'fallback',
            requestedCultureId: 'sp',
        });
    });
});

describe('getErrorMessage', () => {
    function createErrorMessagesService(): ErrorMessagesService
    {
        let tls = new ErrorMessagesService();
        tls.registerErrorMessage('Code1', null, {
            '*': 'Code1-errormessage'
        });
        tls.registerErrorMessage('Code2', null, {
            '*': 'Code2-errormessage',
            'en': 'en-Code2-errormessage'
        });        
        return tls;
    }
    test('Requested value exists and is returned', () => {
        let testItem = createErrorMessagesService();
        expect(testItem.getErrorMessage('en', 'Code1', null)).toBe('Code1-errormessage');
        expect(testItem.getErrorMessage('en', 'Code2', null)).toBe('en-Code2-errormessage');
        expect(testItem.getErrorMessage('fr', 'Code2', null)).toBe('Code2-errormessage');        
    });
    test('Requested value does not exist and null is returned', () => {
        let testItem = createErrorMessagesService();
        expect(testItem.getErrorMessage('en', 'X1', null)).toBeNull();
    });    
    test('With fallbackService containing an override to Code1 and a new value, Code3, requested value exists and is returned. Requested value does not exist, returns null.', () => {
        let testItem = new ErrorMessagesService();
        let fallbackService = createErrorMessagesService();
        testItem.fallbackService = fallbackService;
        fallbackService.registerErrorMessage('Code1', null, {
            '*': 'Code1-errormessage-topLevel'
        });
        fallbackService.registerErrorMessage('Code3', null, {
            '*': 'Code3-errormessage-topLevel',
            'en': 'en-Code3-errormessage-topLevel'
        });
        expect(testItem.getErrorMessage('en', 'Code1', null)).toBe('Code1-errormessage-topLevel');
        expect(testItem.getErrorMessage('en', 'Code2', null)).toBe('en-Code2-errormessage');
        expect(testItem.getErrorMessage('fr', 'Code2', null)).toBe('Code2-errormessage');        
        expect(testItem.getErrorMessage('en', 'Code3', null)).toBe('en-Code3-errormessage-topLevel');
        expect(testItem.getErrorMessage('fr', 'Code3', null)).toBe('Code3-errormessage-topLevel');       
        expect(testItem.getErrorMessage('fr', 'Code4', null)).toBeNull();     
    });    
});
describe('getSummaryMessage', () => {
    function createErrorMessagesService(): ErrorMessagesService
    {
        let tls = new ErrorMessagesService();
        tls.registerSummaryMessage('Code1', null, {
            '*': 'Code1-summarymessage'
        });
        tls.registerSummaryMessage('Code2', null, {
            '*': 'Code2-summarymessage',
            'en': 'en-Code2-summarymessage'
        });        
        return tls;
    }
    test('Requested value exists and is returned', () => {
        let testItem = createErrorMessagesService();
        expect(testItem.getSummaryMessage('en', 'Code1', null)).toBe('Code1-summarymessage');
        expect(testItem.getSummaryMessage('en', 'Code2', null)).toBe('en-Code2-summarymessage');
        expect(testItem.getSummaryMessage('fr', 'Code2', null)).toBe('Code2-summarymessage');        
    });
    test('Requested value does not exist and null is returned', () => {
        let testItem = createErrorMessagesService();
        expect(testItem.getSummaryMessage('en', 'X1', null)).toBeNull();
    });    
    test('With fallbackService containing an override to Code1 and a new value, Code3, requested value exists and is returned. Requested value does not exist, returns null.', () => {
        let testItem = new ErrorMessagesService();
        let fallbackService = createErrorMessagesService();
        testItem.fallbackService = fallbackService;
        fallbackService.registerSummaryMessage('Code1', null, {
            '*': 'Code1-summarymessage-topLevel'
        });
        fallbackService.registerSummaryMessage('Code3', null, {
            '*': 'Code3-summarymessage-topLevel',
            'en': 'en-Code3-summarymessage-topLevel'
        });
        expect(testItem.getSummaryMessage('en', 'Code1', null)).toBe('Code1-summarymessage-topLevel');
        expect(testItem.getSummaryMessage('en', 'Code2', null)).toBe('en-Code2-summarymessage');
        expect(testItem.getSummaryMessage('fr', 'Code2', null)).toBe('Code2-summarymessage');        
        expect(testItem.getSummaryMessage('en', 'Code3', null)).toBe('en-Code3-summarymessage-topLevel');
        expect(testItem.getSummaryMessage('fr', 'Code3', null)).toBe('Code3-summarymessage-topLevel');       
        expect(testItem.getSummaryMessage('fr', 'Code4', null)).toBeNull();     
    });    
});
describe('getDataTypeName', () => {
    function createErrorMessagesService(): { services: JivsServices, testItem: ErrorMessagesService }
    {
        let setup = setupErrorMessagesService();
        let tls = setup.testItem;
        tls.registerDataTypeLabel('Code1', {
            '*': 'Code1-datatypename'
        });
        tls.registerDataTypeLabel('Code2', {
            '*': 'Code2-datatypename',
            'en': 'en-Code2-datatypename'
        });        
        return setup;
    }
    test('Requested value exists and is returned', () => {
        let { services, testItem } = createErrorMessagesService();
        expect(testItem.getDataTypeLabel('en', 'Code1')).toBe('Code1-datatypename');
        expect(testItem.getDataTypeLabel('en', 'Code2')).toBe('en-Code2-datatypename');
        expect(testItem.getDataTypeLabel('fr', 'Code2')).toBe('Code2-datatypename');        
    });
    test('Requested value does not exist and original data type is returned', () => {
        let { services, testItem } = createErrorMessagesService();
        expect(testItem.getDataTypeLabel('en', 'X1')).toBe('X1');
        expect(testItem.getDataTypeLabel('fr', 'X1')).toBe('X1');
    });    
    test('Pass in null returns null', () => {
        let { services, testItem } = createErrorMessagesService();
        expect(testItem.getDataTypeLabel('en', null!)).toBeNull();
    });        
    test('With fallbackService containing an override to Code1 and a new value, Code3, requested value exists and is returned. Requested value does not exist, returns null.', () => {
        let { services, testItem } = setupErrorMessagesService();
        let fallbackService = new ErrorMessagesService();
        fallbackService.services = services;
        testItem.fallbackService = fallbackService;
        fallbackService.registerDataTypeLabel('Code2', {
            '*': 'Code2-datatypename',
            'en': 'en-Code2-datatypename'
        });
        fallbackService.registerDataTypeLabel('Code1', {
            '*': 'Code1-datatypename-topLevel'
        });
        fallbackService.registerDataTypeLabel('Code3', {
            '*': 'Code3-datatypename-topLevel',
            'en': 'en-Code3-datatypename-topLevel'
        });
        expect(testItem.getDataTypeLabel('en', 'Code1')).toBe('Code1-datatypename-topLevel');
        expect(testItem.getDataTypeLabel('en', 'Code2')).toBe('en-Code2-datatypename');
        expect(testItem.getDataTypeLabel('fr', 'Code2')).toBe('Code2-datatypename');        
        expect(testItem.getDataTypeLabel('en', 'Code3')).toBe('en-Code3-datatypename-topLevel');
        expect(testItem.getDataTypeLabel('fr', 'Code3')).toBe('Code3-datatypename-topLevel');       
        expect(testItem.getDataTypeLabel('fr', 'Code4')).toBe('Code4');     
    });    
});
// Verify error messages prefer the most specific localized key before using the error code alone.
describe('getErrorMessage with lookup key fallbacks', () => {
    test('The original data type wins over its fallback chain and the generic error code', () => {
        let { services, testItem } = setupErrorMessagesService();
        services.lookupKeyFallbackService.register('PositiveInteger', LookupKey.Integer);
        testItem.registerErrorMessage('Code', 'PositiveInteger', { 'en': 'Positive integer error' });
        testItem.registerErrorMessage('Code', LookupKey.Integer, { '*': 'Integer error' });
        testItem.registerErrorMessage('Code', LookupKey.Number, { '*': 'Number error' });
        testItem.registerErrorMessage('Code', null, { '*': 'Generic error' });

        expect(testItem.getErrorMessage('en-US', 'Code', 'PositiveInteger')).toBe('Positive integer error');
    });

    test('The nearest localized fallback wins, including when a more specific key lacks the requested culture', () => {
        let { services, testItem } = setupErrorMessagesService();
        services.lookupKeyFallbackService.register('PositiveInteger', LookupKey.Integer);
        testItem.registerErrorMessage('Code', 'PositiveInteger', { 'es': 'Error especial' });
        testItem.registerErrorMessage('Code', LookupKey.Integer, { 'en': 'Integer error' });
        testItem.registerErrorMessage('Code', LookupKey.Number, { '*': 'Number error' });
        testItem.registerErrorMessage('Code', null, { '*': 'Generic error' });

        expect(testItem.getErrorMessage('en-US', 'Code', 'PositiveInteger')).toBe('Integer error');
        expect(testItem.getErrorMessage('es', 'Code', 'PositiveInteger')).toBe('Error especial');
    });

    test('The deepest data type fallback wins before the generic message; missing messages return null', () => {
        let { services, testItem } = setupErrorMessagesService();
        services.lookupKeyFallbackService.register('PositiveInteger', LookupKey.Integer);
        testItem.registerErrorMessage('Code', LookupKey.Number, { '*': 'Number error' });
        testItem.registerErrorMessage('Code', null, { '*': 'Generic error' });
        testItem.registerErrorMessage('GenericOnly', null, { '*': 'Generic only' });

        expect(testItem.getErrorMessage('en', 'Code', 'PositiveInteger')).toBe('Number error');
        expect(testItem.getErrorMessage('en', 'GenericOnly', 'PositiveInteger')).toBe('Generic only');
        expect(testItem.getErrorMessage('en', 'GenericOnly', null)).toBe('Generic only');
        expect(testItem.getErrorMessage('en', 'Missing', 'PositiveInteger')).toBeNull();
    });

    test('An empty registered error message stops the search instead of using a fallback', () => {
        let { services, testItem } = setupErrorMessagesService();
        testItem.registerErrorMessage('Code', LookupKey.Integer, { '*': '' });
        testItem.registerErrorMessage('Code', LookupKey.Number, { '*': 'Number error' });
        testItem.registerErrorMessage('Code', null, { '*': 'Generic error' });

        expect(testItem.getErrorMessage('en', 'Code', LookupKey.Integer)).toBe('');
    });

    test('A specific message in the fallback service wins before a less specific message in the main service', () => {
        let { services, testItem } = setupErrorMessagesService();
        let fallbackService = new ErrorMessagesService();
        fallbackService.services = services;
        testItem.fallbackService = fallbackService;
        fallbackService.registerErrorMessage('Code', LookupKey.Integer, { '*': 'Fallback service integer' });
        testItem.registerErrorMessage('Code', LookupKey.Number, { '*': 'Main service number' });
        testItem.registerErrorMessage('Code', null, { '*': 'Main service generic' });

        expect(testItem.getErrorMessage('en', 'Code', LookupKey.Integer)).toBe('Fallback service integer');
        testItem.registerErrorMessage('Code', LookupKey.Integer, { '*': 'Main service integer' });
        expect(testItem.getErrorMessage('en', 'Code', LookupKey.Integer)).toBe('Main service integer');
    });
});

// Verify summary messages use the same lookup key precedence independently of error messages.
describe('getSummaryMessage with lookup key fallbacks', () => {
    test('The original data type wins over its fallback chain and the generic error code', () => {
        let { services, testItem } = setupErrorMessagesService();
        services.lookupKeyFallbackService.register('PositiveInteger', LookupKey.Integer);
        testItem.registerSummaryMessage('Code', 'PositiveInteger', { 'en': 'Positive integer summary' });
        testItem.registerSummaryMessage('Code', LookupKey.Integer, { '*': 'Integer summary' });
        testItem.registerSummaryMessage('Code', LookupKey.Number, { '*': 'Number summary' });
        testItem.registerSummaryMessage('Code', null, { '*': 'Generic summary' });

        expect(testItem.getSummaryMessage('en-US', 'Code', 'PositiveInteger')).toBe('Positive integer summary');
    });

    test('The nearest localized fallback wins, including when a more specific key lacks the requested culture', () => {
        let { services, testItem } = setupErrorMessagesService();
        services.lookupKeyFallbackService.register('PositiveInteger', LookupKey.Integer);
        testItem.registerSummaryMessage('Code', 'PositiveInteger', { 'es': 'Resumen especial' });
        testItem.registerSummaryMessage('Code', LookupKey.Integer, { 'en': 'Integer summary' });
        testItem.registerSummaryMessage('Code', LookupKey.Number, { '*': 'Number summary' });
        testItem.registerSummaryMessage('Code', null, { '*': 'Generic summary' });

        expect(testItem.getSummaryMessage('en-US', 'Code', 'PositiveInteger')).toBe('Integer summary');
        expect(testItem.getSummaryMessage('es', 'Code', 'PositiveInteger')).toBe('Resumen especial');
    });

    test('The deepest data type fallback wins before the generic summary; missing messages return null', () => {
        let { services, testItem } = setupErrorMessagesService();
        services.lookupKeyFallbackService.register('PositiveInteger', LookupKey.Integer);
        testItem.registerSummaryMessage('Code', LookupKey.Number, { '*': 'Number summary' });
        testItem.registerSummaryMessage('Code', null, { '*': 'Generic summary' });
        testItem.registerSummaryMessage('GenericOnly', null, { '*': 'Generic only' });

        expect(testItem.getSummaryMessage('en', 'Code', 'PositiveInteger')).toBe('Number summary');
        expect(testItem.getSummaryMessage('en', 'GenericOnly', 'PositiveInteger')).toBe('Generic only');
        expect(testItem.getSummaryMessage('en', 'GenericOnly', null)).toBe('Generic only');
        expect(testItem.getSummaryMessage('en', 'Missing', 'PositiveInteger')).toBeNull();
    });

    test('An empty registered summary stops the search instead of using a fallback', () => {
        let { services, testItem } = setupErrorMessagesService();
        testItem.registerSummaryMessage('Code', LookupKey.Integer, { '*': '' });
        testItem.registerSummaryMessage('Code', LookupKey.Number, { '*': 'Number summary' });
        testItem.registerSummaryMessage('Code', null, { '*': 'Generic summary' });

        expect(testItem.getSummaryMessage('en', 'Code', LookupKey.Integer)).toBe('');
    });

    test('A specific summary in the fallback service wins before a less specific summary in the main service', () => {
        let { services, testItem } = setupErrorMessagesService();
        let fallbackService = new ErrorMessagesService();
        fallbackService.services = services;
        testItem.fallbackService = fallbackService;
        fallbackService.registerSummaryMessage('Code', LookupKey.Integer, { '*': 'Fallback service integer' });
        testItem.registerSummaryMessage('Code', LookupKey.Number, { '*': 'Main service number' });
        testItem.registerSummaryMessage('Code', null, { '*': 'Main service generic' });

        expect(testItem.getSummaryMessage('en', 'Code', LookupKey.Integer)).toBe('Fallback service integer');
        testItem.registerSummaryMessage('Code', LookupKey.Integer, { '*': 'Main service integer' });
        expect(testItem.getSummaryMessage('en', 'Code', LookupKey.Integer)).toBe('Main service integer');
    });
});

// Verify data type labels follow the chain while retaining the original key when no label is found.
describe('getDataTypeLabel with lookup key fallbacks', () => {
    test('The original label wins over labels registered for the fallback keys', () => {
        let { services, testItem } = setupErrorMessagesService();
        services.lookupKeyFallbackService.register('PositiveInteger', LookupKey.Integer);
        testItem.registerDataTypeLabel('PositiveInteger', { 'en': 'a positive integer' });
        testItem.registerDataTypeLabel(LookupKey.Integer, { '*': 'an integer' });
        testItem.registerDataTypeLabel(LookupKey.Number, { '*': 'a number' });

        expect(testItem.getDataTypeLabel('en-US', 'PositiveInteger')).toBe('a positive integer');
    });

    test('The nearest localized label wins, including when a more specific key lacks the requested culture', () => {
        let { services, testItem } = setupErrorMessagesService();
        services.lookupKeyFallbackService.register('PositiveInteger', LookupKey.Integer);
        testItem.registerDataTypeLabel('PositiveInteger', { 'es': 'un entero positivo' });
        testItem.registerDataTypeLabel(LookupKey.Integer, { 'en': 'an integer' });
        testItem.registerDataTypeLabel(LookupKey.Number, { '*': 'a number' });

        expect(testItem.getDataTypeLabel('en-US', 'PositiveInteger')).toBe('an integer');
        expect(testItem.getDataTypeLabel('es', 'PositiveInteger')).toBe('un entero positivo');
    });

    test('The deepest fallback label is used, or the original key when no label is registered', () => {
        let { services, testItem } = setupErrorMessagesService();
        services.lookupKeyFallbackService.register('PositiveInteger', LookupKey.Integer);
        testItem.registerDataTypeLabel(LookupKey.Number, { 'en': 'a number' });

        expect(testItem.getDataTypeLabel('en', 'PositiveInteger')).toBe('a number');
        expect(testItem.getDataTypeLabel('fr', 'PositiveInteger')).toBe('PositiveInteger');
    });

    test('An empty registered label stops the search instead of using a fallback', () => {
        let { services, testItem } = setupErrorMessagesService();
        testItem.registerDataTypeLabel(LookupKey.Integer, { '*': '' });
        testItem.registerDataTypeLabel(LookupKey.Number, { '*': 'a number' });

        expect(testItem.getDataTypeLabel('en', LookupKey.Integer)).toBe('');
    });

    test('A specific label in the fallback service wins before a less specific label in the main service', () => {
        let { services, testItem } = setupErrorMessagesService();
        let fallbackService = new ErrorMessagesService();
        fallbackService.services = services;
        testItem.fallbackService = fallbackService;
        fallbackService.registerDataTypeLabel(LookupKey.Integer, { '*': 'fallback integer' });
        testItem.registerDataTypeLabel(LookupKey.Number, { '*': 'main number' });

        expect(testItem.getDataTypeLabel('en', LookupKey.Integer)).toBe('fallback integer');
        testItem.registerDataTypeLabel(LookupKey.Integer, { '*': 'main integer' });
        expect(testItem.getDataTypeLabel('en', LookupKey.Integer)).toBe('main integer');
    });
});

// Verify circular lookup key chains are reported instead of silently selecting a generic result.
describe('message lookups with circular lookup key fallbacks', () => {
    test('Each changed lookup reports a cycle when no registered text stops the search', () => {
        let { services, testItem } = setupErrorMessagesService();
        services.lookupKeyFallbackService.register('A', 'B');
        services.lookupKeyFallbackService.register('B', 'A');

        expect(() => testItem.getErrorMessage('en', 'Code', 'A')).toThrow(CodingError);
        expect(() => testItem.getSummaryMessage('en', 'Code', 'A')).toThrow(CodingError);
        expect(() => testItem.getDataTypeLabel('en', 'A')).toThrow(CodingError);
    });
});

// Verify fallback service and lazy-loading behavior still works with lookup key traversal.
describe('lookup key traversal with service fallbacks and lazy loading', () => {
    test('When neither service has a matching entry, messages are null and the label is the original key', () => {
        let { services, testItem } = setupErrorMessagesService();
        let fallbackService = new ErrorMessagesService();
        fallbackService.services = services;
        testItem.fallbackService = fallbackService;

        expect(testItem.getErrorMessage('en', 'Missing', LookupKey.Integer)).toBeNull();
        expect(testItem.getSummaryMessage('en', 'Missing', LookupKey.Integer)).toBeNull();
        expect(testItem.getDataTypeLabel('en', LookupKey.Integer)).toBe(LookupKey.Integer);
    });

    test('A lazy loader can register messages and a label for a fallback key', () => {
        let { services, testItem } = setupErrorMessagesService();
        let loadCount = 0;
        testItem.lazyLoad = service => {
            loadCount++;
            service.registerErrorMessage('Code', LookupKey.Number, { '*': 'Number error' });
            service.registerSummaryMessage('Code', LookupKey.Number, { '*': 'Number summary' });
            service.registerDataTypeLabel(LookupKey.Number, { '*': 'a number' });
        };

        expect(testItem.getErrorMessage('en', 'Code', LookupKey.Integer)).toBe('Number error');
        expect(testItem.getSummaryMessage('en', 'Code', LookupKey.Integer)).toBe('Number summary');
        expect(testItem.getDataTypeLabel('en', LookupKey.Integer)).toBe('a number');
        expect(loadCount).toBe(1);
    });
});

describe('lazyLoad', () => {
   test('Call to register does not lazy load', () => {
       let testItem = new ErrorMessagesService();
       let loaded = false;
       testItem.lazyLoad = (service) => {
           service.register('Code1', {
               '*': 'Code1_Text'
           });
           loaded = true;
       };
       testItem.register('Code2', { '*': 'Code2_Text' });
       expect(loaded).toBe(false);
   }); 
   test('Call to localize for already registered does not lazy load', () => {
    let testItem = new ErrorMessagesService();
    let loaded = false;
    testItem.lazyLoad = (service) => {
        service.register('Code1', {
            '*': 'Code1_Text'
        });
        loaded = true;
    };
    testItem.register('Code2', { '*': 'Code2_Text' });
    expect(loaded).toBe(false);
    testItem.localize('en', 'Code2', null);
    expect(loaded).toBe(false);

   });     
    test('Call to localize for unregistered does load but later localize does not load for unregistered', () => {
        let testItem = new ErrorMessagesService();
        let loaded = false;
        testItem.lazyLoad = (service) => {
            service.register('Code1', {
                '*': 'Code1_Text'
            });
            loaded = true;
        };
        expect(testItem.localize('en', 'Code1', null)).toBe('Code1_Text');
        expect(loaded).toBe(true);
        // at this point, lazyLoad should be discarded
        loaded = false;
        expect(testItem.localize('en', 'Code2', null)).toBeNull();      // code2 is unregistered  
        expect(loaded).toBe(false);
    });     

    test('registerErrorMessage does not lazyload, getErrorMessage to registered does not lazyload, getErrorMessage to unregister does lazyload, getErrorMessage after lazyload does not lazyload', () => {
        let testItem = new ErrorMessagesService();
        let loaded = false;
        testItem.lazyLoad = (service) => {
            service.registerErrorMessage('Code1', null, {
                '*': 'Code1_Text'
            });
            loaded = true;
        };
        testItem.registerErrorMessage('Code2', null, { '*': 'Code2_Text' }); 
        expect(loaded).toBe(false);
        expect(testItem.getErrorMessage('en', 'Code2', null)).toBe('Code2_Text');
        expect(loaded).toBe(false);
        expect(testItem.getErrorMessage('en', 'Code1', null)).toBe('Code1_Text');   // this should load Code1
        expect(loaded).toBe(true);
        // at this point, lazyLoad should be discarded
        loaded = false;
        expect(testItem.getErrorMessage('en', 'Code3', null)).toBeNull();      // code3 is unregistered  
        expect(loaded).toBe(false);        
    });     
    test('registerSummaryMessage does not lazyload, getSummaryMessage to registered does not lazyload, getSummaryMessage to unregister does lazyload, getSummaryMessage after lazyload does not lazyload', () => {
        let testItem = new ErrorMessagesService();
        let loaded = false;
        testItem.lazyLoad = (service) => {
            service.registerSummaryMessage('Code1', null, {
                '*': 'Code1_Text'
            });
            loaded = true;
        };
        testItem.registerSummaryMessage('Code2', null, { '*': 'Code2_Text' }); 
        expect(loaded).toBe(false);
        expect(testItem.getSummaryMessage('en', 'Code2', null)).toBe('Code2_Text');
        expect(loaded).toBe(false);
        expect(testItem.getSummaryMessage('en', 'Code1', null)).toBe('Code1_Text');   // this should load Code1
        expect(loaded).toBe(true);
        // at this point, lazyLoad should be discarded
        loaded = false;
        expect(testItem.getSummaryMessage('en', 'Code3', null)).toBeNull();      // code3 is unregistered  
        expect(loaded).toBe(false);        
    });     
    test('registerDataTypeLabel does not lazyload, getDataTypeLabel to registered does not lazyload, getDataTypeLabel to unregister does lazyload, getDataTypeLabel after lazyload does not lazyload', () => {
        let { services, testItem } = setupErrorMessagesService();
        let loaded = false;
        testItem.lazyLoad = (service) => {
            service.registerDataTypeLabel('Code1', {
                '*': 'Code1_Text'
            });
            loaded = true;
        };
        testItem.registerDataTypeLabel('Code2', { '*': 'Code2_Text' }); 
        expect(loaded).toBe(false);
        expect(testItem.getDataTypeLabel('en', 'Code2')).toBe('Code2_Text');
        expect(loaded).toBe(false);
        expect(testItem.getDataTypeLabel('en', 'Code1',)).toBe('Code1_Text');   // this should load Code1
        expect(loaded).toBe(true);
        // at this point, lazyLoad should be discarded
        loaded = false;
        expect(testItem.getDataTypeLabel('en', 'Code3')).toBe('Code3');      // code3 is unregistered, so its lookupKey is used
        expect(loaded).toBe(false);        
    });     
});

describe('dispose', () => {
    test('With fallbackService setup, request a value that exists on the top level, and that value is returned.', () => {
        let testItem = new ErrorMessagesService();
        testItem.register('hello', {
            'en': 'en-Hello'
        });
        let fallbackService = new ErrorMessagesService();
        testItem.fallbackService = fallbackService;
        fallbackService.register('hello', {
            'en': 'en-Hello-fallback'
        });
        testItem.dispose();
        expect(() => testItem.localize('en', 'hello', 'fallback')).toThrow(TypeError);
        expect(() => fallbackService.localize('en', 'hello', 'fallback')).toThrow(TypeError);
    });    
});