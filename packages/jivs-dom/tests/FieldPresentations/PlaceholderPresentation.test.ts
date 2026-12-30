/** @jest-environment jsdom */
import type { IFieldValueHost } from '@plblum/jivs-engine/build/Interfaces/FieldValueHost';
import type { ValueHostValidationState } from '@plblum/jivs-engine/build/Interfaces/ValidatableValueHostBase';
import { ValidationStatus } from '@plblum/jivs-engine/build/Interfaces/Validation';
import type { IValueHostsManager } from '@plblum/jivs-engine/build/Interfaces/ValueHostsManager';
import { PlaceholderTextValueAdapter } from '../../src/Adapters/PlaceholderTextValueAdapter';
import { PlaceholderPresentation, defaultPlaceholderPresentationName } from '../../src/FieldPresentations/PlaceholderPresentation';
import type { ITextValueAdapter } from '../../src/Interfaces/Adapters';
import type { IJivsElement } from '../../src/Interfaces/IJivsElement';
import type { IJivsDomServices } from '../../src/Interfaces/JivsDomServices';
import { setupFieldValueHostForTesting } from '../TestSupport/FieldValueHostTestFunctions';
import { createMockJivsDomServices, createMockValueHostsManager } from '../TestSupport/MockJivsDomServices';
import { createStubFieldValueHost } from '../TestSupport/mocks';

class RecordingTextValueAdapter implements ITextValueAdapter
{
    public writes: Array<string | undefined> = [];

    public readTextValue(): string | undefined
    {
        return undefined;
    }

    public writeTextValue(textValue: string | undefined): void
    {
        this.writes.push(textValue);
    }
}

function initPresentation(presentation: PlaceholderPresentation, domServices: IJivsDomServices): void
{
    let valueHostsManager = {
        services: { domServices: domServices }
    } as unknown as IValueHostsManager;
    presentation.init({ valueHostsManager } as IFieldValueHost);
}

/**
 * Initializes a presentation with a recording adapter and a field host.
 * The host is calculated with an undefined text value unless specified otherwise.
 */
function setupCultureChange(isCalculated: boolean = true, textValue?: string)
{
    let element = document.createElement('span') as IJivsElement;
    let adapter = new RecordingTextValueAdapter();
    element.jivsTextValueAdapter = adapter;
    let valueHost: IFieldValueHost = {
        ...createStubFieldValueHost('Field1'),
        valueHostsManager: createMockValueHostsManager(createMockJivsDomServices()),
        isCalculated: isCalculated,
        getTextValue: () => textValue
    };
    let testItem = new PlaceholderPresentation(element);
    testItem.init(valueHost);
    return { element, adapter, testItem };
}

// PlaceholderPresentation adds its specific CSS marker alongside the shared editor and validity classes.
describe('PlaceholderPresentation persistent classes', () => {
    test('Adds the placeholder, editor, and validity presentation classes', () => {
        let element = document.createElement('span');
        let presentation = new PlaceholderPresentation(element);

        initPresentation(presentation, createMockJivsDomServices());

        expect(element.className).toBe('jivs-isvalidpresentation jivs-editor jivs-editor-placeholder');
    });

    test('Adds configured variation classes after the persistent classes', () => {
        let element = document.createElement('span');
        let presentation = new PlaceholderPresentation(element, {
            variationClasses: 'wide highlighted'
        });

        initPresentation(presentation, createMockJivsDomServices());

        expect(element.className).toBe(
            'jivs-isvalidpresentation jivs-editor jivs-editor-placeholder wide highlighted'
        );
    });
});

// Invalid validation state is always reflected on the placeholder, even when optional state classes are disabled.
describe('PlaceholderPresentation validation state', () => {
    test('Adds jivs-invalid when the field value host is invalid', () => {
        let element = document.createElement('span');
        let presentation = new PlaceholderPresentation(element);
        initPresentation(presentation, createMockJivsDomServices());
        let state = {
            isValid: false,
            status: ValidationStatus.Invalid,
            corrected: false
        } as ValueHostValidationState;

        presentation.apply(state);

        expect(element.classList.contains('jivs-invalid')).toBe(true);
    });
});

// Culture changes refresh only the calculated undefined placeholder, not defined or authored text.
describe('PlaceholderPresentation.cultureChanged', () => {
    test('Requests an undefined text write for a calculated field on each culture change', () => {
        let { adapter, testItem } = setupCultureChange();

        testItem.cultureChanged();
        testItem.cultureChanged();

        expect(adapter.writes).toEqual([undefined, undefined]);
    });

    test('Leaves a calculated field with defined text to its normal dispatcher', () => {
        let { element, adapter, testItem } = setupCultureChange(true, 'Result');
        element.textContent = 'Result';

        testItem.cultureChanged();

        expect(adapter.writes).toEqual([]);
        expect(element.textContent).toBe('Result');
    });

    test('Treats an empty string as defined text', () => {
        let { adapter, testItem } = setupCultureChange(true, '');

        testItem.cultureChanged();

        expect(adapter.writes).toEqual([]);
    });

    test('Preserves authored content for a non-calculated field with undefined text', () => {
        let { element, adapter, testItem } = setupCultureChange(false);
        element.textContent = 'Authored content';

        testItem.cultureChanged();

        expect(adapter.writes).toEqual([]);
        expect(element.textContent).toBe('Authored content');
    });

    test('Does not fail when the text adapter is absent or not used', () => {
        let { element, testItem } = setupCultureChange();
        delete element.jivsTextValueAdapter;
        element.textContent = 'Existing content';

        expect(() => testItem.cultureChanged()).not.toThrow();
        element.jivsTextValueAdapter = null;
        expect(() => testItem.cultureChanged()).not.toThrow();
        expect(element.textContent).toBe('Existing content');
    });

    test('Uses the adapter on the supplied Jivs element when it differs from the display element', () => {
        let display = document.createElement('span');
        let jivsElement = document.createElement('div') as IJivsElement;
        let adapter = new RecordingTextValueAdapter();
        jivsElement.jivsTextValueAdapter = adapter;
        let valueHost: IFieldValueHost = {
            ...createStubFieldValueHost('Field1'),
            valueHostsManager: createMockValueHostsManager(createMockJivsDomServices()),
            isCalculated: true,
            getTextValue: () => undefined
        };
        let testItem = new PlaceholderPresentation(display, undefined, jivsElement);
        testItem.init(valueHost);

        testItem.cultureChanged();

        expect(adapter.writes).toEqual([undefined]);
    });
});

// The presentation and real adapter cooperate with a real host to display the active culture's placeholder.
describe('PlaceholderPresentation.cultureChanged with a real FieldValueHost and adapter', () => {
    test('Refreshes the undefined-calculation text when the manager culture changes', () => {
        let { valueHost, valueHostsManager, errorMessagesService } = setupFieldValueHostForTesting({
            calculation: {
                sourceValueHostName: 'Calculation',
                textForUndefined: 'Unavailable',
                textForUndefinedl10n: 'Field.Unavailable'
            }
        }, 'en');
        errorMessagesService.register('Field.Unavailable', { en: 'Waiting', fr: 'En attente' });
        let element = document.createElement('span') as IJivsElement;
        let adapter = new PlaceholderTextValueAdapter(valueHost, element, null);
        element.jivsTextValueAdapter = adapter;
        let testItem = new PlaceholderPresentation(element);
        testItem.init(valueHost);
        adapter.writeTextValue(undefined);
        expect(element.textContent).toBe('Waiting');

        valueHostsManager.behaviors.activeCultureId = 'fr';
        testItem.cultureChanged();
        expect(element.textContent).toBe('En attente');

        valueHostsManager.behaviors.activeCultureId = 'en';
        testItem.cultureChanged();
        expect(element.textContent).toBe('Waiting');
    });
});

// The exported name is the registration key used to select this companion presentation.
describe('PlaceholderPresentation registration name', () => {
    test('Exports the placeholder editor presentation name', () => {
        expect(defaultPlaceholderPresentationName).toBe('placeholderEditor');
    });
});
