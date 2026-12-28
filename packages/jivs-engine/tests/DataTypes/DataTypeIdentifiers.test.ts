import {
    StringDataTypeIdentifier, NumberDataTypeIdentifier, BooleanDataTypeIdentifier,
    DateDataTypeIdentifier, DateTimeDataTypeIdentifier, TimeOfDayDataTypeIdentifier,
    LocalDateDataTypeIdentifier, DateObjectDataTypeIdentifierBase
} from '../../src/DataTypes/DataTypeIdentifiers';
import { LookupKey } from '../../src/DataTypes/LookupKeys';
import { CodingError } from '../../src/Utilities/ErrorHandling';

/** Provides a concrete identifier for testing the shared Date behavior. */
class TestDateObjectDataTypeIdentifier extends DateObjectDataTypeIdentifierBase {
    public get dataTypeLookupKey(): string {
        return LookupKey.Date;
    }
}

// Verify the shared Date behavior independently of the concrete lookup keys.
describe('DateObjectDataTypeIdentifierBase', () => {
    test('Supports Date objects, including invalid Dates, but not other values', () => {
        let testItem = new TestDateObjectDataTypeIdentifier();
        expect(testItem.supportsValue(new Date('2024-02-29T12:34:56.789Z'))).toBe(true);
        expect(testItem.supportsValue(new Date(NaN))).toBe(true);
        expect(testItem.supportsValue('2024-02-29T12:34:56.789Z')).toBe(false);
        expect(testItem.supportsValue(null)).toBe(false);
        expect(testItem.supportsValue(undefined)).toBe(false);
    });

    test('Provides a valid Date as its sample value', () => {
        let testItem = new TestDateObjectDataTypeIdentifier();
        let sample = testItem.sampleValue();
        expect(sample).toBeInstanceOf(Date);
        expect(Number.isNaN(sample.getTime())).toBe(false);
        expect(testItem.supportsValue(sample)).toBe(true);
    });

    // The full timestamp must survive the outer JSON serialization without changing the source Date.
    describe('serialize and deserialize', () => {
        test.each([
            ['a timestamp with milliseconds', '2024-02-29T12:34:56.789Z', '2024-02-29T12:34:56.789Z'],
            ['a timestamp before the epoch', '1969-12-31T23:59:59.123Z', '1969-12-31T23:59:59.123Z'],
            ['a timestamp with an offset across midnight', '2024-01-01T00:15:30.456+02:00', '2023-12-31T22:15:30.456Z']
        ])('Preserves %s through JSON', (_label, input, expected) => {
            let testItem = new TestDateObjectDataTypeIdentifier();
            let original = new Date(input);
            let originalTime = original.getTime();

            let serialized = testItem.serialize(original);
            expect(serialized).toBe(expected);
            expect(original.getTime()).toBe(originalTime);

            let parsed = JSON.parse(JSON.stringify({ value: serialized }));
            let restored = testItem.deserialize(parsed.value);
            expect(restored).toBeInstanceOf(Date);
            expect(restored).not.toBe(original);
            expect(restored.getTime()).toBe(originalTime);
        });

        test('Rejects an invalid Date with a CodingError instead of losing its value', () => {
            let testItem = new TestDateObjectDataTypeIdentifier();
            let invalid = new Date(NaN);
            expect(() => testItem.serialize(invalid)).toThrow(CodingError);
            expect(() => testItem.serialize(invalid)).toThrow('Cannot serialize an invalid Date.');
        });

        test.each([
            ['undefined', undefined],
            ['null', null],
            ['a number', 0],
            ['a boolean', false],
            ['an object', {}],
            ['an array', []],
            ['a Date', new Date('2024-02-29T12:34:56.789Z')]
        ])('Rejects %s when deserializing', (_label, value) => {
            let testItem = new TestDateObjectDataTypeIdentifier();
            expect(() => testItem.deserialize(value)).toThrow(CodingError);
            expect(() => testItem.deserialize(value)).toThrow('Cannot deserialize non-string value to Date.');
        });
    });
});

// All Date lookup keys must retain the full timestamp, including the time of day.
describe.each([
    ['Date', () => new DateDataTypeIdentifier()],
    ['DateTime', () => new DateTimeDataTypeIdentifier()],
    ['TimeOfDay', () => new TimeOfDayDataTypeIdentifier()],
    ['LocalDate', () => new LocalDateDataTypeIdentifier()]
])('%s identifier serialization', (_name, createIdentifier) => {
    test('Preserves the full timestamp through JSON', () => {
        let testItem = createIdentifier();
        let value = new Date('2024-02-29T12:34:56.789Z');
        let serialized = testItem.serialize(value);
        expect(serialized).toBe('2024-02-29T12:34:56.789Z');
        expect(testItem.deserialize(JSON.parse(JSON.stringify(serialized))).getTime()).toBe(value.getTime());
    });
});

describe('DataTypeIdentifiers', () => {
    describe('StringDataTypeIdentifier', () => {
        const stringIdentifier = new StringDataTypeIdentifier();

        it('should return the correct dataTypeLookupKey', () => {
            expect(stringIdentifier.dataTypeLookupKey).toEqual(LookupKey.String);
        });

        // Strings must pass through both identifier methods unchanged.
        describe('serialize and deserialize', () => {
            test.each([
                ['an empty string', ''],
                ['ordinary text', 'example'],
                ['special characters', 'line 1\n"line 2" \\ \u00e9']
            ])('Preserves %s', (_label, value) => {
                expect(stringIdentifier.serialize(value)).toBe(value);
                expect(stringIdentifier.deserialize(value)).toBe(value);
            });
        });

        // Each date-related identifier accepts Date objects for its own Lookup Key.
        describe.each([
            ['DateTimeDataTypeIdentifier', () => new DateTimeDataTypeIdentifier(), LookupKey.DateTime],
            ['TimeOfDayDataTypeIdentifier', () => new TimeOfDayDataTypeIdentifier(), LookupKey.TimeOfDay],
            ['LocalDateDataTypeIdentifier', () => new LocalDateDataTypeIdentifier(), LookupKey.LocalDate]
        ])('%s', (_name, createIdentifier, lookupKey) => {
            test('Associates the identifier with its Lookup Key', () => {
                let testItem = createIdentifier();
                expect(testItem.dataTypeLookupKey).toBe(lookupKey);
            });

            test('Supports Date objects at midnight and during the day', () => {
                let testItem = createIdentifier();
                expect(testItem.supportsValue(new Date('2000-02-15T00:00:00.000Z'))).toBe(true);
                expect(testItem.supportsValue(new Date('2000-02-15T12:34:56.000Z'))).toBe(true);
            });

            test.each([
                ['undefined', undefined],
                ['null', null],
                ['a date string', '2000-02-15T12:34:56.000Z'],
                ['a timestamp', Date.UTC(2000, 1, 15, 12, 34, 56)],
                ['a boolean', true],
                ['an object', {}],
                ['an array', []]
            ])('Does not support %s', (_label, value) => {
                let testItem = createIdentifier();
                expect(testItem.supportsValue(value)).toBe(false);
            });

            test('Provides a valid Date sample that the identifier supports', () => {
                let testItem = createIdentifier();
                let sample = testItem.sampleValue();
                expect(sample).toBeInstanceOf(Date);
                expect(Number.isNaN(sample.getTime())).toBe(false);
                expect(testItem.supportsValue(sample)).toBe(true);
            });
        });

        it('should support string values', () => {
            expect(stringIdentifier.supportsValue('test')).toBe(true);
        });

        it('should not support non-string values', () => {
            expect(stringIdentifier.supportsValue(123)).toBe(false);
            expect(stringIdentifier.supportsValue(true)).toBe(false);
            expect(stringIdentifier.supportsValue(new Date())).toBe(false);
        });

        it('should provide a sample value', () => {
            expect(typeof stringIdentifier.sampleValue()).toBe('string');
        });
    });

    describe('NumberDataTypeIdentifier', () => {
        const numberIdentifier = new NumberDataTypeIdentifier();

        it('should return the correct dataTypeLookupKey', () => {
            expect(numberIdentifier.dataTypeLookupKey).toEqual(LookupKey.Number);
        });

        // Finite numbers must pass through both identifier methods unchanged.
        describe('serialize and deserialize', () => {
            test.each([
                ['zero', 0],
                ['a positive integer', 42],
                ['a negative fraction', -12.75],
                ['the largest safe integer', Number.MAX_SAFE_INTEGER]
            ])('Preserves %s', (_label, value) => {
                expect(numberIdentifier.serialize(value)).toBe(value);
                expect(numberIdentifier.deserialize(value)).toBe(value);
            });
        });

        it('should support number values', () => {
            expect(numberIdentifier.supportsValue(123)).toBe(true);
        });

        it('should not support non-number values', () => {
            expect(numberIdentifier.supportsValue('test')).toBe(false);
            expect(numberIdentifier.supportsValue(true)).toBe(false);
            expect(numberIdentifier.supportsValue(new Date())).toBe(false);
        });

        it('should provide a sample value', () => {
            expect(typeof numberIdentifier.sampleValue()).toBe('number');
        });
    });

    describe('BooleanDataTypeIdentifier', () => {
        const booleanIdentifier = new BooleanDataTypeIdentifier();

        it('should return the correct dataTypeLookupKey', () => {
            expect(booleanIdentifier.dataTypeLookupKey).toEqual(LookupKey.Boolean);
        });

        // Both boolean values must pass through the identifier unchanged.
        describe('serialize and deserialize', () => {
            test.each([true, false])('Preserves %s', (value) => {
                expect(booleanIdentifier.serialize(value)).toBe(value);
                expect(booleanIdentifier.deserialize(value)).toBe(value);
            });
        });

        it('should support boolean values', () => {
            expect(booleanIdentifier.supportsValue(true)).toBe(true);
            expect(booleanIdentifier.supportsValue(false)).toBe(true);
        });

        it('should not support non-boolean values', () => {
            expect(booleanIdentifier.supportsValue('test')).toBe(false);
            expect(booleanIdentifier.supportsValue(123)).toBe(false);
            expect(booleanIdentifier.supportsValue(new Date())).toBe(false);
        });

        it('should provide a sample value', () => {
            expect(typeof booleanIdentifier.sampleValue()).toBe('boolean');
        });
    });

    describe('DateDataTypeIdentifier', () => {
        const dateIdentifier = new DateDataTypeIdentifier();

        it('should return the correct dataTypeLookupKey', () => {
            expect(dateIdentifier.dataTypeLookupKey).toEqual(LookupKey.Date);
        });

        it('should support Date object values', () => {
            expect(dateIdentifier.supportsValue(new Date())).toBe(true);
        });

        it('should not support non-Date object values', () => {
            expect(dateIdentifier.supportsValue('test')).toBe(false);
            expect(dateIdentifier.supportsValue(123)).toBe(false);
            expect(dateIdentifier.supportsValue(true)).toBe(false);
        });

        it('should provide a sample value', () => {
            expect(dateIdentifier.sampleValue() instanceof Date).toBe(true);
        });
    });
});