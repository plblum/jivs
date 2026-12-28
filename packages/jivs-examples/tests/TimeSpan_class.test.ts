import { ComparersResult } from '@plblum/jivs-engine/build/Interfaces/DataTypeComparerService';
import { DataTypeComparerService } from '@plblum/jivs-engine/build/Services/DataTypeComparerService';
import { DataTypeConverterService } from '@plblum/jivs-engine/build/Services/DataTypeConverterService';
import { DataTypeIdentifierService } from '@plblum/jivs-engine/build/Services/DataTypeIdentifierService';
import { ValueHostType } from '@plblum/jivs-engine/build/Interfaces/ValueHostFactory';
import { createJivsServicesForTesting } from '@plblum/jivs-engine/build/Support/createJivsServicesForTesting';
import { ValueHostsManager } from '@plblum/jivs-engine/build/Validation/ValueHostsManager';
import {
    TimeSpan, TimeSpanIdentifier, TimeSpanConverter,
    TimeSpanLookupKey, TimeSpanAsSecondsLookupKey, TimeSpanAsHoursLookupKey,
    registerTimeSpan
} from '../src/TimeSpan_class';
import { createMinimalJivsServices } from '../src/support';

// All test relative to 2001-05-15
function testTimeSpanToHours(timeSpan: TimeSpan, expected: number)
{
    expect(timeSpan.totalHours).toBe(expected);
}
function testTimeSpanToSeconds(timeSpan: TimeSpan, expected: number)
{
    expect(timeSpan.totalSeconds).toBe(expected);
}
test('The TimeSpan class itself', () => {
    testTimeSpanToHours(new TimeSpan(1, 0, 0), 1.0);
    testTimeSpanToHours(new TimeSpan(0, 30, 0), 0.5);
    testTimeSpanToHours(new TimeSpan(0, 0, 0), 0);

    testTimeSpanToSeconds(new TimeSpan(1, 0, 0), 3600);
    testTimeSpanToSeconds(new TimeSpan(0, 30, 0), 1800);
    testTimeSpanToSeconds(new TimeSpan(0, 0, 1), 1);
});

test('Test TimeSpanIdentifier class members for expected results', () => {
    let dti = new TimeSpanIdentifier();
    expect(dti.dataTypeLookupKey).toBe(TimeSpanLookupKey);
    expect(dti.supportsValue(new TimeSpan(1, 0))).toBe(true);
    expect(dti.supportsValue(1)).toBe(false);
});

// Each component must survive JSON independently so the native TimeSpan can be reconstructed.
describe('TimeSpanIdentifier serialization', () => {
    test.each([
        [0, 0, 0],
        [2, 35, 17],
        [-1, 75, 0.5]
    ])('Restores the components of TimeSpan(%s, %s, %s) after JSON', (hours, minutes, seconds) => {
        let testItem = new TimeSpanIdentifier();
        let original = new TimeSpan(hours, minutes, seconds);
        let serialized = testItem.serialize(original);

        expect(serialized).toEqual({ hours, minutes, seconds });
        expect(original.hours).toBe(hours);
        expect(original.minutes).toBe(minutes);
        expect(original.seconds).toBe(seconds);

        let restored = testItem.deserialize(JSON.parse(JSON.stringify(serialized)));
        expect(restored).toBeInstanceOf(TimeSpan);
        expect(restored).not.toBe(original);
        expect(restored.hours).toBe(hours);
        expect(restored.minutes).toBe(minutes);
        expect(restored.seconds).toBe(seconds);
    });

    test('The registered identifier restores a TimeSpan in a new ValueHostsManager', () => {
        let services = createJivsServicesForTesting();
        registerTimeSpan(services);
        let config = {
            name: 'Duration', valueHostType: ValueHostType.Static,
            dataType: TimeSpanLookupKey, initialValue: new TimeSpan(2, 35, 17)
        };
        let source = new ValueHostsManager({ services, valueHostConfigs: [config] });
        let original = source.getValueHost('Duration')!.getValue();
        let captured = source.captureState();
        expect(JSON.parse(captured).vh[0]).toEqual(expect.objectContaining({
            name: 'Duration',
            value: { hours: 2, minutes: 35, seconds: 17 },
            _sdt: TimeSpanLookupKey
        }));
        expect(source.getValueHost('Duration')!.getValue()).toBe(original);

        let target = new ValueHostsManager({ services, valueHostConfigs: [config], capturedState: captured });
        let restored = target.getValueHost('Duration')!.getValue();
        expect(restored).toBeInstanceOf(TimeSpan);
        expect(restored).not.toBe(original);
        expect(restored.hours).toBe(2);
        expect(restored.minutes).toBe(35);
        expect(restored.seconds).toBe(17);
    });
});

test('Test TimeSpanConverter class members for expected results', () => {
    let dtc = new TimeSpanConverter();
    expect(dtc.canConvert(new TimeSpan(1, 0), null, TimeSpanAsHoursLookupKey)).toBe(true);
    expect(dtc.canConvert(new TimeSpan(1, 0), TimeSpanLookupKey, TimeSpanAsHoursLookupKey)).toBe(true);
    expect(dtc.canConvert(new TimeSpan(1, 0), null, TimeSpanAsSecondsLookupKey)).toBe(true);
    expect(dtc.canConvert(new TimeSpan(1, 0), TimeSpanLookupKey, TimeSpanAsSecondsLookupKey)).toBe(true);
    expect(dtc.canConvert(new TimeSpan(1, 0), 'willnotmatch', TimeSpanAsHoursLookupKey)).toBe(false);
    expect(dtc.canConvert(new Date(), null, TimeSpanAsHoursLookupKey)).toBe(false);
    expect(dtc.canConvert(new Date(), TimeSpanLookupKey, TimeSpanAsHoursLookupKey)).toBe(false);
    expect(dtc.canConvert(0, TimeSpanLookupKey, TimeSpanAsHoursLookupKey)).toBe(false);
    expect(dtc.canConvert(new TimeSpan(1, 0), null, 'willnotmatch')).toBe(false);
    expect(dtc.canConvert(new TimeSpan(1, 0), TimeSpanLookupKey, 'willnotmatch')).toBe(false);

});

test('Register and test values against the TimeSpanIdentifier', () => {
    let dtis = new DataTypeIdentifierService();
    dtis.register(new TimeSpanIdentifier());

    expect(dtis.identify(new TimeSpan(0, 1, 0))).toBe(TimeSpanLookupKey);
});

test('Register and test values against TimeSpanConverter', () => {
    let vs = createMinimalJivsServices('en');
    let dtcs = vs.dataTypeConverterService as DataTypeConverterService;    
    dtcs.register(new TimeSpanConverter());
    let timeSpan1 = new TimeSpan(1, 0);
    let timeSpan2 = new TimeSpan(2, 0);
    expect(dtcs.find(timeSpan1, null, TimeSpanAsHoursLookupKey)).toBeInstanceOf(TimeSpanConverter);
    expect(dtcs.find(timeSpan1, TimeSpanLookupKey, TimeSpanAsHoursLookupKey)).toBeInstanceOf(TimeSpanConverter);
    expect(dtcs.find(timeSpan1, null, TimeSpanAsSecondsLookupKey)).toBeInstanceOf(TimeSpanConverter);
    expect(dtcs.find(timeSpan1, TimeSpanLookupKey, TimeSpanAsSecondsLookupKey)).toBeInstanceOf(TimeSpanConverter);
    expect(dtcs.find(timeSpan1, 'willnotmatch', TimeSpanAsHoursLookupKey)).toBeNull();
    let compareService = vs.dataTypeComparerService as DataTypeComparerService;
    expect(compareService.compare(timeSpan1, timeSpan1, TimeSpanLookupKey, TimeSpanLookupKey)).toBe(ComparersResult.Equal);
    expect(compareService.compare(timeSpan1, timeSpan2, TimeSpanLookupKey, TimeSpanLookupKey)).toBe(ComparersResult.LessThan);
});
