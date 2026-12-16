/** @jest-environment jsdom */
import type { IJivsServices } from '@plblum/jivs-engine/build/Interfaces/JivsServices';
import { LoggingLevel } from '@plblum/jivs-engine/build/Interfaces/LoggingService';
import { ErrorMessagesService } from '@plblum/jivs-engine/build/Services/ErrorMessagesService';
import { LocalizeTextPresentation } from '../../src/FormPresentations/LocalizeTextPresentation';
import { DomLoggingFacade } from '../../src/Utilities/DomLoggingFacade';
import { createMockJivsDomServices, createMockValueHostsManager } from '../TestSupport/MockJivsDomServices';
import { RecordingLoggingService } from '../TestSupport/mocks';
import { setupFieldValueHostForTesting } from '../TestSupport/FieldValueHostTestFunctions';

class RecordingErrorMessagesService extends ErrorMessagesService
{
    public calls: Array<{ culture: string; key: string | null; fallback: string | null }> = [];
    public result: string | null = 'Localized text';

    public override localize(culture: string, key: string | null, fallback: string | null): string | null
    {
        this.calls.push({ culture, key, fallback });
        return this.result;
    }
}

class Publicify_LocalizeTextPresentation extends LocalizeTextPresentation
{
    public publicify_assignContent(): void
    {
        this.assignContent();
    }
}

class RedirectedLocalizeTextPresentation extends Publicify_LocalizeTextPresentation
{
    constructor(element: HTMLElement, private readonly target: HTMLElement)
    {
        super(element);
    }

    protected override resolvePresentationElement(): HTMLElement
    {
        return this.target;
    }
}

/**
 * Creates a presentation with recording localization and logging services.
 * The manager uses the active culture "fr-CA" and the element starts with authored markup.
 */
function setup()
{
    let element = document.createElement('p');
    element.id = 'instructions';
    element.innerHTML = '<strong>Original</strong>';
    let domServices = createMockJivsDomServices();
    let logger = new RecordingLoggingService();
    let errorMessagesService = new RecordingErrorMessagesService();
    domServices.services.loggingService = logger;
    domServices.services.errorMessagesService = errorMessagesService;
    let valueHostsManager = {
        ...createMockValueHostsManager(domServices),
        behaviors: { activeCultureId: 'fr-CA' }
    };
    let testItem = new Publicify_LocalizeTextPresentation(element);
    return { element, domServices, logger, errorMessagesService, valueHostsManager, testItem };
}

// Initialization requests the active culture and displays returned text without interpreting it.
describe('LocalizeTextPresentation.init', () => {
    test('Replaces authored markup with literal localized text and preserves tokens', () => {
        let { element, logger, errorMessagesService, valueHostsManager, testItem } = setup();
        element.setAttribute('data-jivs-localizekey', 'Order.Instructions');
        errorMessagesService.result = 'R&D <em>{Label}</em>';

        testItem.init(valueHostsManager);

        expect(errorMessagesService.calls).toEqual([{
            culture: 'fr-CA', key: 'Order.Instructions', fallback: null
        }]);
        expect(element.textContent).toBe('R&D <em>{Label}</em>');
        expect(element.children).toHaveLength(0);
        expect(element.classList.contains('jivs-localize-text')).toBe(true);
        expect(logger.calls).toHaveLength(0);
    });

    test('Preserves authored markup for null and empty localization results', () => {
        for (let result of [null, ''])
        {
            let { element, logger, errorMessagesService, valueHostsManager, testItem } = setup();
            element.setAttribute('data-jivs-localizekey', 'Order.Instructions');
            errorMessagesService.result = result;

            testItem.init(valueHostsManager);

            expect(errorMessagesService.calls).toEqual([{
                culture: 'fr-CA', key: 'Order.Instructions', fallback: null
            }]);
            expect(element.innerHTML).toBe('<strong>Original</strong>');
            expect(element.classList.contains('jivs-localize-text')).toBe(true);
            expect(logger.calls).toHaveLength(0);
        }
    });

    test('Reads the key from the installed element and writes to the resolved presentation element', () => {
        let { element, logger, errorMessagesService, valueHostsManager } = setup();
        element.setAttribute('data-jivs-localizekey', 'Installed.Key');
        let target = document.createElement('div');
        target.setAttribute('data-jivs-localizekey', 'Different.Key');
        target.innerHTML = '<span>Target</span>';
        let testItem = new RedirectedLocalizeTextPresentation(element, target);

        testItem.init(valueHostsManager);

        expect(errorMessagesService.calls).toEqual([{
            culture: 'fr-CA', key: 'Installed.Key', fallback: null
        }]);
        expect(element.innerHTML).toBe('<strong>Original</strong>');
        expect(target.textContent).toBe('Localized text');
        expect(target.children).toHaveLength(0);
        expect(target.classList.contains('jivs-localize-text')).toBe(true);
        expect(logger.calls).toHaveLength(0);
    });
});

// Invalid markup is logged and left unchanged without asking the localization service to resolve a key.
describe('LocalizeTextPresentation missing localization key', () => {
    test('Logs an error for a missing or empty key and preserves the original markup', () => {
        for (let key of [null, ''])
        {
            let { element, logger, errorMessagesService, valueHostsManager, testItem } = setup();
            if (key !== null)
                element.setAttribute('data-jivs-localizekey', key);

            testItem.init(valueHostsManager);

            expect(element.innerHTML).toBe('<strong>Original</strong>');
            expect(errorMessagesService.calls).toHaveLength(0);
            expect(logger.calls).toEqual([{
                level: LoggingLevel.Error,
                details: {
                    message: 'Missing or empty data-jivs-localizekey attribute.',
                    feature: 'Dom',
                    type: testItem,
                    data: { idAttribute: 'instructions' }
                }
            }]);
        }
    });

    test('Preserves content without throwing when no logging service is available', () => {
        let { element, domServices, errorMessagesService, valueHostsManager, testItem } = setup();
        domServices.loggingFacade = new DomLoggingFacade(
            { loggingService: undefined } as unknown as IJivsServices
        );

        expect(() => testItem.init(valueHostsManager)).not.toThrow();
        expect(element.innerHTML).toBe('<strong>Original</strong>');
        expect(errorMessagesService.calls).toHaveLength(0);
    });
});

// Culture and validation changes do not refresh text unless a subclass explicitly invokes the hook.
describe('LocalizeTextPresentation subsequent updates', () => {
    test('Leaves text unchanged after culture and validation changes until content is reassigned', () => {
        let { element, logger, errorMessagesService, valueHostsManager, testItem } = setup();
        element.setAttribute('data-jivs-localizekey', 'Order.Instructions');
        testItem.init(valueHostsManager);
        valueHostsManager.behaviors.activeCultureId = 'en';
        errorMessagesService.result = 'Updated text';

        testItem.apply({
            isValid: false, doNotSave: true, issuesFound: null, asyncProcessing: false
        });

        expect(element.textContent).toBe('Localized text');
        expect(errorMessagesService.calls).toHaveLength(1);

        testItem.publicify_assignContent();

        expect(element.textContent).toBe('Updated text');
        expect(errorMessagesService.calls).toEqual([
            { culture: 'fr-CA', key: 'Order.Instructions', fallback: null },
            { culture: 'en', key: 'Order.Instructions', fallback: null }
        ]);
        expect(logger.calls).toHaveLength(0);
    });
});

// Real engine services and manager confirm that registered text is resolved for the active culture.
describe('LocalizeTextPresentation with real engine localization', () => {
    test('Uses the manager active culture and retains authored markup for an unknown key', () => {
        let { valueHostsManager, errorMessagesService } = setupFieldValueHostForTesting(null, 'en');
        valueHostsManager.behaviors.activeCultureId = 'fr';
        errorMessagesService.register('Order.Instructions', { en: 'Enter details', fr: 'Details en francais' });
        let element = document.createElement('p');
        element.setAttribute('data-jivs-localizekey', 'Order.Instructions');

        new LocalizeTextPresentation(element).init(valueHostsManager);

        expect(element.textContent).toBe('Details en francais');

        let missing = document.createElement('p');
        missing.setAttribute('data-jivs-localizekey', 'Order.Missing');
        missing.innerHTML = '<strong>Fallback</strong>';
        new LocalizeTextPresentation(missing).init(valueHostsManager);

        expect(missing.innerHTML).toBe('<strong>Fallback</strong>');
    });
});
