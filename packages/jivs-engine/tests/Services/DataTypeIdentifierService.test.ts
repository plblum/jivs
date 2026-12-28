import {
    BooleanDataTypeIdentifier, DateDataTypeIdentifier, DateTimeDataTypeIdentifier,
    LocalDateDataTypeIdentifier, NumberDataTypeIdentifier, StringDataTypeIdentifier,
    TimeOfDayDataTypeIdentifier
} from "../../src/DataTypes/DataTypeIdentifiers";
import { LookupKey } from "../../src/DataTypes/LookupKeys";
import { IDataTypeIdentifier } from "../../src/Interfaces/DataTypeIdentifier";
import { LoggingCategory, LoggingLevel } from "../../src/Interfaces/LoggingService";
import { DataTypeIdentifierService } from "../../src/Services/DataTypeIdentifierService";
import { TestingLoggingService } from "../../src/Support/TestingLoggingService";
import { MockJivsServices } from "../TestSupport/mocks";

class TestDataType { }
class TestIdentifier implements IDataTypeIdentifier {
    serialize(): never { throw new Error('Serialization is not used in this test.'); }
    deserialize(): never { throw new Error('Deserialization is not used in this test.'); }
    dataTypeLookupKey: string = 'TEST';
    supportsValue(value: any): boolean {
        return value instanceof TestDataType;
    }
    sampleValue() {
        return new TestDataType();
    }
}

describe('DataTypeIdentifierService register and find', () => {

    test('Confirms Number, Boolean, String, and Date are preinstalled', () => {
        let testItem = new DataTypeIdentifierService();
        expect(testItem.find(0)).toBeInstanceOf(NumberDataTypeIdentifier);
        expect(testItem.find(false)).toBeInstanceOf(BooleanDataTypeIdentifier);
        expect(testItem.find('abc')).toBeInstanceOf(StringDataTypeIdentifier);
        expect(testItem.find(new Date())).toBeInstanceOf(DateDataTypeIdentifier);
        expect(testItem.find({})).toBeNull();
        expect(testItem.find([])).toBeNull();
    });
    test('register adds new item', () => {
        let testItem = new DataTypeIdentifierService();
        let services = new MockJivsServices(false, false);
        testItem.services = services;
        testItem.register(new TestIdentifier());
        expect(testItem.identify(new TestDataType())).toBe('TEST');
        // confirm we didn't clobber the built in ones
        expect(testItem.identify(0)).toBe(LookupKey.Number);
        expect(testItem.identify(false)).toBe(LookupKey.Boolean);
    });
    test('register replaces existing item', () => {
        class TestDataType { }
        class TestIdentifier implements IDataTypeIdentifier {
            serialize(): never { throw new Error('Serialization is not used in this test.'); }
            deserialize(): never { throw new Error('Deserialization is not used in this test.'); }
            dataTypeLookupKey: string = LookupKey.Date;  // will replace Dates...
            supportsValue(value: any): boolean {
                return value instanceof TestDataType;
            }
            sampleValue() {
                return new TestDataType();
            }

        }
        let testItem = new DataTypeIdentifierService();
        let services = new MockJivsServices(false, false);
        testItem.services = services;
        testItem.register(new TestIdentifier());
        expect(testItem.identify(new TestDataType())).toBe(LookupKey.Date);
        expect(testItem.identify(new Date())).toBeNull();
        // confirm we didn't clobber the built in ones
        expect(testItem.identify(0)).toBe(LookupKey.Number);
        expect(testItem.identify(false)).toBe(LookupKey.Boolean);

    });
});

describe('DataTypeIdentifierService.identify', () => {

    // IdentifyLookupKey(value: any): string
    test('identify', () => {
        let testItem = new DataTypeIdentifierService();
        let services = new MockJivsServices(false, false);
        testItem.services = services;
        let logger = services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;

        testItem.register(new TestIdentifier());
        expect(testItem.identify(0)).toBe(LookupKey.Number);
        expect(logger.findMessage('Identified "Number"', LoggingLevel.Debug)).toBeTruthy();


        expect(testItem.identify('abc')).toBe(LookupKey.String);
        expect(testItem.identify(false)).toBe(LookupKey.Boolean);
        expect(testItem.identify(new Date())).toBe(LookupKey.Date);
        expect(testItem.identify(new TestDataType())).toBe('TEST');        
        expect(testItem.identify({})).toBeNull();
        expect(testItem.identify([])).toBeNull();
    });

    test('Date remains the identified Lookup Key after loading the other Date object identifiers', () => {
        let testItem = new DataTypeIdentifierService();
        let services = new MockJivsServices(false, false);
        let logger = services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;
        testItem.services = services;
        let loadCount = 0;
        testItem.lazyLoad = (service) => {
            loadCount++;
            service.register(new DateTimeDataTypeIdentifier());
            service.register(new TimeOfDayDataTypeIdentifier());
            service.register(new LocalDateDataTypeIdentifier());
        };
        let date = new Date('2000-02-15T12:34:56.000Z');

        // A preinstalled match does not trigger lazy loading.
        expect(testItem.identify(date)).toBe(LookupKey.Date);
        expect(loadCount).toBe(0);

        // A keyed check loads the additional identifiers without changing identification order.
        expect(testItem.supports(date, LookupKey.DateTime)).toBe(true);
        expect(loadCount).toBe(1);
        expect(testItem.identify(date)).toBe(LookupKey.Date);
        expect(testItem.find(date)).toBeInstanceOf(DateDataTypeIdentifier);
        expect(logger.containsLog('Identified "Date"', LoggingLevel.Debug)).toBe(true);

        for (let lookupKey of [LookupKey.DateTime, LookupKey.LocalDate, LookupKey.TimeOfDay]) {
            expect(testItem.supports(date, lookupKey)).toBe(true);
            expect(testItem.supports('2000-02-15T12:34:56.000Z', lookupKey)).toBe(false);
        }
        expect(testItem.supports(date, LookupKey.TimeOfDayHMS)).toBe(true);
        expect(testItem.supports('12:34:56', LookupKey.TimeOfDayHMS)).toBe(false);
        expect(logger.containsLog('Trying fallback: TimeOfDay', LoggingLevel.Debug, null,
            { feature: 'service', type: DataTypeIdentifierService })).toBe(true);
        expect(loadCount).toBe(1);
        expect(logger.findMessage(null, LoggingLevel.Error)).toBeNull();
    });
});

// Verify that supports checks the expected type, following fallbacks only when needed.
describe('DataTypeIdentifierService.supports', () => {
    test('Checks a direct identifier against matching and mismatched native values', () => {
        let testItem = new DataTypeIdentifierService();

        // A direct lookup does not need services or a logger.
        expect(testItem.supports(0, LookupKey.Number)).toBe(true);
        expect(testItem.supports('invalid', LookupKey.Number)).toBe(false);
        expect(testItem.supports('text', LookupKey.String)).toBe(true);
        expect(testItem.supports(false, LookupKey.Number.toLowerCase())).toBe(false);
    });

    test('Uses the Number identifier for Currency and logs the fallback', () => {
        let testItem = new DataTypeIdentifierService();
        let services = new MockJivsServices(false, false);
        let logger = services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;
        testItem.services = services;

        expect(testItem.supports(10.50, LookupKey.Currency)).toBe(true);
        expect(testItem.supports('invalid', LookupKey.Currency)).toBe(false);
        expect(logger.containsLog('Trying fallback: Number', LoggingLevel.Debug, null,
            { feature: 'service', type: DataTypeIdentifierService })).toBe(true);
    });

    test('Follows multiple fallback keys until an identifier is found', () => {
        let testItem = new DataTypeIdentifierService();
        let services = new MockJivsServices(false, false);
        let logger = services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;
        testItem.services = services;
        services.lookupKeyFallbackService.register('CustomCurrency', LookupKey.Currency);

        expect(testItem.supports(0, 'CustomCurrency')).toBe(true);
        expect(testItem.supports('0', 'CustomCurrency')).toBe(false);
        expect(logger.containsLog('Trying fallback: Currency', LoggingLevel.Debug, null,
            { feature: 'service', type: DataTypeIdentifierService })).toBe(true);
        expect(logger.containsLog('Trying fallback: Number', LoggingLevel.Debug, null,
            { feature: 'service', type: DataTypeIdentifierService })).toBe(true);
    });

    test('Uses the nearest custom identifier instead of falling back after a mismatch', () => {
        let testItem = new DataTypeIdentifierService();
        let services = new MockJivsServices(false, false);
        testItem.services = services;
        testItem.register(new TestIdentifier());
        services.lookupKeyFallbackService.register('Special', 'TEST');
        services.lookupKeyFallbackService.register('TEST', LookupKey.Number);

        expect(testItem.supports(new TestDataType(), 'Special')).toBe(true);
        expect(testItem.supports(5, 'Special')).toBe(false);
    });

    test('Uses the expected custom identifier when its values also match the String identifier', () => {
        class CodeIdentifier implements IDataTypeIdentifier {
            serialize(): never { throw new Error('Serialization is not used in this test.'); }
            deserialize(): never { throw new Error('Deserialization is not used in this test.'); }
            public dataTypeLookupKey = 'Code';
            public supportsValue(value: any): boolean {
                return typeof value === 'string' && /^[A-Z]{2}$/.test(value);
            }
            public sampleValue(): string {
                return 'AB';
            }
        }
        let testItem = new DataTypeIdentifierService();
        let services = new MockJivsServices(false, false);
        testItem.services = services;
        testItem.register(new CodeIdentifier());
        services.lookupKeyFallbackService.register('Code', LookupKey.String);

        // Identifying the value alone would select the preinstalled String identifier.
        expect(testItem.find('AB')).toBeInstanceOf(StringDataTypeIdentifier);
        expect(testItem.supports('AB', 'Code')).toBe(true);
        expect(testItem.supports('invalid', 'Code')).toBe(false);
    });

    test('Returns undefined when neither the requested key nor its fallback has an identifier', () => {
        let testItem = new DataTypeIdentifierService();
        let services = new MockJivsServices(false, false);
        let logger = services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;
        testItem.services = services;
        services.lookupKeyFallbackService.register('Custom', 'UnknownBase');

        expect(testItem.supports(5, 'Unknown')).toBeUndefined();
        expect(testItem.supports(5, 'Custom')).toBeUndefined();
        expect(logger.containsLog('Trying fallback: UnknownBase', LoggingLevel.Debug, null,
            { feature: 'service', type: DataTypeIdentifierService })).toBe(true);
        expect(logger.findMessage(null, LoggingLevel.Error)).toBeNull();
    });

    test('Uses a fallback registered after an earlier lookup was unresolved', () => {
        let testItem = new DataTypeIdentifierService();
        let services = new MockJivsServices(false, false);
        let logger = services.loggingService as TestingLoggingService;
        logger.minLevel = LoggingLevel.Debug;
        testItem.services = services;
        services.lookupKeyFallbackService.register('Custom', 'UnknownBase');

        expect(testItem.supports(5, 'Custom')).toBeUndefined();
        services.lookupKeyFallbackService.register('UnknownBase', LookupKey.Number);
        expect(testItem.supports(5, 'Custom')).toBe(true);
        expect(testItem.supports('5', 'Custom')).toBe(false);
        expect(logger.containsLog('Trying fallback: UnknownBase', LoggingLevel.Debug, null,
            { feature: 'service', type: DataTypeIdentifierService })).toBe(true);
        expect(logger.containsLog('Trying fallback: Number', LoggingLevel.Debug, null,
            { feature: 'service', type: DataTypeIdentifierService })).toBe(true);
    });

    test('Loads a custom identifier before using the fallback', () => {
        let testItem = new DataTypeIdentifierService();
        let services = new MockJivsServices(false, false);
        testItem.services = services;
        services.lookupKeyFallbackService.register('TEST', LookupKey.Number);
        let loadCount = 0;
        testItem.lazyLoad = (service) => {
            loadCount++;
            service.register(new TestIdentifier());
        };

        expect(testItem.supports(new TestDataType(), 'TEST')).toBe(true);
        expect(testItem.supports(5, 'TEST')).toBe(false);
        expect(loadCount).toBe(1);
    });

    test('Logs a lazy loader error, returns undefined, and remains usable', () => {
        let testItem = new DataTypeIdentifierService();
        let services = new MockJivsServices(false, false);
        let logger = services.loggingService as TestingLoggingService;
        testItem.services = services;
        testItem.lazyLoad = () => {
            throw new Error('Identifier loader failed');
        };

        expect(testItem.supports(5, LookupKey.Number)).toBeUndefined();
        expect(logger.containsLog('Identifier loader failed', LoggingLevel.Error, LoggingCategory.Exception,
            { feature: 'service', type: DataTypeIdentifierService })).toBe(true);
        expect(testItem.supports(5, LookupKey.Number)).toBe(true);
    });

    test('Logs an ordinary identifier error and returns undefined', () => {
        class ThrowingIdentifier extends TestIdentifier {
            public override supportsValue(value: any): boolean {
                throw new Error('Identifier failed');
            }
        }
        let testItem = new DataTypeIdentifierService();
        let services = new MockJivsServices(false, false);
        let logger = services.loggingService as TestingLoggingService;
        testItem.services = services;
        testItem.register(new ThrowingIdentifier());

        expect(testItem.supports(5, 'TEST')).toBeUndefined();
        expect(logger.containsLog('Identifier failed', LoggingLevel.Error, LoggingCategory.Exception,
            { feature: 'service', type: DataTypeIdentifierService })).toBe(true);

        // Error handling also continues when there is no attached logging service.
        let withoutServices = new DataTypeIdentifierService();
        withoutServices.register(new ThrowingIdentifier());
        expect(withoutServices.supports(5, 'TEST')).toBeUndefined();
    });

    test('Logs and rethrows a fallback cycle rather than recursing indefinitely', () => {
        let testItem = new DataTypeIdentifierService();
        let services = new MockJivsServices(false, false);
        let logger = services.loggingService as TestingLoggingService;
        testItem.services = services;
        services.lookupKeyFallbackService.register('First', 'Second');
        services.lookupKeyFallbackService.register('Second', 'First');

        expect(() => testItem.supports(5, 'First')).toThrow('loop involving First');
        expect(logger.containsLog('loop involving First', LoggingLevel.Error, LoggingCategory.Exception,
            { feature: 'service', type: DataTypeIdentifierService })).toBe(true);
    });

    test('Logs and rethrows an invalid null lookup key', () => {
        let testItem = new DataTypeIdentifierService();
        let services = new MockJivsServices(false, false);
        let logger = services.loggingService as TestingLoggingService;
        testItem.services = services;

        expect(() => testItem.supports(5, null!)).toThrow('Value type requires a LookupKey');
        expect(logger.containsLog('Value type requires a LookupKey', LoggingLevel.Error, LoggingCategory.Exception,
            { feature: 'service', type: DataTypeIdentifierService })).toBe(true);
    });
});

describe('findByLookupKey', () => {
    test('with case sensitive matches', () => {
        let testItem = new DataTypeIdentifierService();
        let services = new MockJivsServices(false, false);
        testItem.services = services;
        testItem.register(new TestIdentifier());
        expect(testItem.findByLookupKey(LookupKey.Number)).toBeInstanceOf(NumberDataTypeIdentifier);
        expect(testItem.findByLookupKey(LookupKey.Boolean)).toBeInstanceOf(BooleanDataTypeIdentifier);
        expect(testItem.findByLookupKey(LookupKey.String)).toBeInstanceOf(StringDataTypeIdentifier);
        expect(testItem.findByLookupKey(LookupKey.Date)).toBeInstanceOf(DateDataTypeIdentifier);
        expect(testItem.findByLookupKey('TEST')).toBeInstanceOf(TestIdentifier);
        expect(testItem.findByLookupKey('NOTHING')).toBeNull();
    });
    // with case insensitive matches
    test('with case insensitive matches', () => {
        let testItem = new DataTypeIdentifierService();
        let services = new MockJivsServices(false, false);
        testItem.services = services;
        testItem.register(new TestIdentifier());
        expect(testItem.findByLookupKey(LookupKey.Number, true)).toBeInstanceOf(NumberDataTypeIdentifier);
        expect(testItem.findByLookupKey(LookupKey.Boolean, true)).toBeInstanceOf(BooleanDataTypeIdentifier);
        expect(testItem.findByLookupKey(LookupKey.String, true)).toBeInstanceOf(StringDataTypeIdentifier);
        expect(testItem.findByLookupKey(LookupKey.Date, true)).toBeInstanceOf(DateDataTypeIdentifier);
        expect(testItem.findByLookupKey('TEST', true)).toBeInstanceOf(TestIdentifier);
        expect(testItem.findByLookupKey('NOTHING', true)).toBeNull();
        // lower case tests

        expect(testItem.findByLookupKey(LookupKey.Number.toLowerCase(), true)).toBeInstanceOf(NumberDataTypeIdentifier);
        expect(testItem.findByLookupKey(LookupKey.Boolean.toLowerCase(), true)).toBeInstanceOf(BooleanDataTypeIdentifier);
        expect(testItem.findByLookupKey(LookupKey.String.toLowerCase(), true)).toBeInstanceOf(StringDataTypeIdentifier);
        expect(testItem.findByLookupKey(LookupKey.Date.toLowerCase(), true)).toBeInstanceOf(DateDataTypeIdentifier);
        expect(testItem.findByLookupKey('test', true)).toBeInstanceOf(TestIdentifier);
        expect(testItem.findByLookupKey('nothing', true)).toBeNull();

    });
});

describe('lazyLoad', () => {
    class NormalDataType { }
    class NormalIdentifier implements IDataTypeIdentifier
    {
        serialize(): never { throw new Error('Serialization is not used in this test.'); }
        deserialize(): never { throw new Error('Deserialization is not used in this test.'); }
        dataTypeLookupKey: string = 'Normal';
        supportsValue(value: any): boolean {
            return value instanceof NormalDataType;
        }     
        sampleValue() {
            return new NormalDataType();
        }
    }
    class LazyDataType { }
    class LazyLoadIdentifier implements IDataTypeIdentifier
    {
        serialize(): never { throw new Error('Serialization is not used in this test.'); }
        deserialize(): never { throw new Error('Deserialization is not used in this test.'); }
        dataTypeLookupKey: string = 'LazyLoad';
        supportsValue(value: any): boolean {
            return value instanceof LazyDataType;
        }
        sampleValue() {
            return new LazyDataType();
        }
    }    
    test('Call to register does not lazy load', () => {
        let tls = new DataTypeIdentifierService();
        let loaded = false;
        tls.lazyLoad = (service) => {
            service.register(new LazyLoadIdentifier());
            loaded = true;
        };
        tls.register(new NormalIdentifier());
        expect(loaded).toBe(false);
    });
    test('Call to find for already registered does not lazy load', () => {
        let tls = new DataTypeIdentifierService();
        let loaded = false;
        tls.lazyLoad = (service) => {
            service.register(new LazyLoadIdentifier());
            loaded = true;
        };
        tls.register(new NormalIdentifier());
        expect(loaded).toBe(false);
        expect(tls.find(new NormalDataType())).toBeInstanceOf(NormalIdentifier);  // looks for NumberIdentifier
        expect(loaded).toBe(false);
 
    });
    test('Call to find for unregistered does load but later find does not load for unregistered', () => {
        let tls = new DataTypeIdentifierService();
        let loaded = false;
        tls.lazyLoad = (service) => {
            service.register(new LazyLoadIdentifier());
            loaded = true;
        };

        expect(loaded).toBe(false);
        expect(tls.find(new LazyDataType())).toBeInstanceOf(LazyLoadIdentifier);
        expect(loaded).toBe(true);
        // at this point, lazyLoad should be discarded. So another request should not load
        loaded = false;
        expect(tls.find(new NormalDataType())).toBeNull();      // Number support not registered
        expect(loaded).toBe(false);
    });
    test('Call to find for unregistered does load but fails to load what it needs but has loaded one we use later', () => {
        let tls = new DataTypeIdentifierService();
        let loaded = false;
        tls.lazyLoad = (service) => {
            service.register(new LazyLoadIdentifier());
            loaded = true;
        };

        expect(loaded).toBe(false);
        expect(tls.find(new NormalDataType())).toBeNull();      // not registered
        expect(loaded).toBe(true);
        // at this point, lazyLoad should be discarded. So another request should not load
        loaded = false;
        expect(tls.find(new LazyDataType())).toBeInstanceOf(LazyLoadIdentifier);
        expect(loaded).toBe(false);
    });    
});