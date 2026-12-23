import {
    StringDataTypeIdentifier, NumberDataTypeIdentifier, BooleanDataTypeIdentifier,
    DateDataTypeIdentifier, DateTimeDataTypeIdentifier, TimeOfDayDataTypeIdentifier,
    LocalDateDataTypeIdentifier
} from '../../src/DataTypes/DataTypeIdentifiers';
import { LookupKey } from '../../src/DataTypes/LookupKeys';

describe('DataTypeIdentifiers', () => {
    describe('StringDataTypeIdentifier', () => {
        const stringIdentifier = new StringDataTypeIdentifier();

        it('should return the correct dataTypeLookupKey', () => {
            expect(stringIdentifier.dataTypeLookupKey).toEqual(LookupKey.String);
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