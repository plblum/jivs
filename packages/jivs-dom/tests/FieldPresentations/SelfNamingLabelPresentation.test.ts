/** @jest-environment jsdom */
import type { IFieldValueHost } from '@plblum/jivs-engine/build/Interfaces/FieldValueHost';
import type { IJivsServices } from '@plblum/jivs-engine/build/Interfaces/JivsServices';
import { LoggingLevel } from '@plblum/jivs-engine/build/Interfaces/LoggingService';
import { ValidationStatus } from '@plblum/jivs-engine/build/Interfaces/Validation';
import {
    SelfNamingLabelPresentation,
    SelfNamingLabelPresentationGlobalOptions,
    SelfNamingLabelPresentationOptions
} from '../../src/FieldPresentations/SelfNamingLabelPresentation';
import { DomLoggingFacade } from '../../src/Utilities/DomLoggingFacade';
import { createMockJivsDomServices, createMockValueHostsManager } from '../TestSupport/MockJivsDomServices';
import { createStubFieldValueHost, RecordingLoggingService } from '../TestSupport/mocks';
import { setupFieldValueHostForTesting } from '../TestSupport/FieldValueHostTestFunctions';

class NullLabelPresentation extends SelfNamingLabelPresentation
{
    protected override getLabelText(): string | null
    {
        return null;
    }
}

class RedirectedLabelPresentation extends SelfNamingLabelPresentation
{
    constructor(element: HTMLElement, private readonly target: HTMLElement)
    {
        super(element, { contentTagSelector: '.label-text' });
    }

    protected override resolvePresentationElement(): HTMLElement
    {
        return this.target;
    }
}

/**
 * Creates a presentation with a field-host fake and a recording logger.
 * The host initially returns "Field label" unless another label is supplied.
 */
function setup(
    label: string = 'Field label',
    options?: SelfNamingLabelPresentationOptions,
    globalOptions?: SelfNamingLabelPresentationGlobalOptions
)
{
    let element = document.createElement('label');
    let domServices = createMockJivsDomServices();
    domServices.options.selfNamingLabel = globalOptions ?? {};
    let logger = new RecordingLoggingService();
    domServices.services.loggingService = logger;
    let valueHostsManager = createMockValueHostsManager(domServices);
    let valueHost: IFieldValueHost = {
        ...createStubFieldValueHost('Field1'),
        valueHostsManager: valueHostsManager,
        getLabel: () => label,
        required: false
    };
    let testItem = new SelfNamingLabelPresentation(element, options);
    return { element, domServices, logger, valueHost, testItem };
}

// Initialization uses the host's label as literal text and preserves authored content for an empty label.
describe('SelfNamingLabelPresentation.init', () => {
    test('Replaces the presentation content with literal label text during initialization', () => {
        let { testItem, valueHost, element } = setup('R&D <em>"Sales"</em>');
        element.innerHTML = '<span>Authored label</span>';

        testItem.init(valueHost);

        expect(element.textContent).toBe('R&D <em>"Sales"</em>');
        expect(element.querySelector('em')).toBeNull();
        expect(element.children).toHaveLength(0);
    });

    test('Leaves authored content unchanged when the host returns an empty label', () => {
        let { testItem, valueHost, element } = setup('');
        element.innerHTML = '<span>Authored label</span>';

        testItem.init(valueHost);

        expect(element.innerHTML).toBe('<span>Authored label</span>');
    });

    test('Leaves authored content unchanged when an overridden label hook returns null', () => {
        let { valueHost, element } = setup();
        let testItem = new NullLabelPresentation(element);
        element.innerHTML = '<span>Authored label</span>';

        testItem.init(valueHost);

        expect(element.innerHTML).toBe('<span>Authored label</span>');
    });

    test('Leaves a selected container and its siblings unchanged when the label is empty', () => {
        let { testItem, valueHost, element, logger } = setup('', {
            contentTagSelector: '.label-text'
        });
        element.innerHTML = '<span class="label-text">Original</span><span>*</span>';

        testItem.init(valueHost);

        expect(element.innerHTML).toBe('<span class="label-text">Original</span><span>*</span>');
        expect(logger.calls).toHaveLength(0);
    });

    test('Validation updates preserve the label while applying inherited validation styling', () => {
        let { testItem, valueHost, element } = setup('Initial label');
        testItem.init(valueHost);
        valueHost.getLabel = () => 'Changed label';

        testItem.apply({
            isValid: false, status: ValidationStatus.Invalid, corrected: false,
            doNotSave: true, issuesFound: null, asyncProcessing: false
        });

        expect(element.textContent).toBe('Initial label');
        expect(element.classList.contains('jivs-invalid')).toBe(true);

        testItem.assignContent();
        expect(element.textContent).toBe('Changed label');
    });

    test('A later empty label does not erase content when assignContent is called again', () => {
        let { testItem, valueHost, element } = setup('Initial label');
        testItem.init(valueHost);
        valueHost.getLabel = () => '';

        testItem.assignContent();

        expect(element.textContent).toBe('Initial label');
    });

    test('Cannot assign content after the presentation has been disposed', () => {
        let { testItem, valueHost } = setup();
        testItem.init(valueHost);
        testItem.dispose();

        expect(() => testItem.assignContent()).toThrow('Value host not initialized.');
    });
});

// A selector targets only the label text container, leaving sibling content and presentation styling intact.
describe('SelfNamingLabelPresentation contentTagSelector', () => {
    test('Replaces a matching descendant without replacing its siblings', () => {
        let { testItem, valueHost, element } = setup('Field label', {
            contentTagSelector: '.label-text'
        });
        element.innerHTML = '<span class="label-text">Original</span><span class="required">*</span>';

        testItem.init(valueHost);

        expect(element.querySelector('.label-text')?.textContent).toBe('Field label');
        expect(element.querySelector('.required')?.textContent).toBe('*');
        expect(element.classList.contains('jivs-label')).toBe(true);
    });

    test('Searches within the resolved presentation element rather than the original element', () => {
        let { valueHost, element } = setup();
        let presentationElement = document.createElement('label');
        element.innerHTML = '<span class="label-text">Original element</span>';
        presentationElement.innerHTML = '<span class="label-text">Presentation element</span>';
        let testItem = new RedirectedLabelPresentation(element, presentationElement);

        testItem.init(valueHost);

        expect(element.querySelector('.label-text')?.textContent).toBe('Original element');
        expect(presentationElement.querySelector('.label-text')?.textContent).toBe('Field label');
        expect(presentationElement.classList.contains('jivs-label')).toBe(true);
    });

    test('Does not select a matching element outside the presentation element', () => {
        let { testItem, valueHost, element, logger } = setup('Field label', {
            contentTagSelector: '.label-text'
        });
        let parent = document.createElement('div');
        let outside = document.createElement('span');
        outside.className = 'label-text';
        outside.textContent = 'Outside';
        parent.append(element, outside);

        testItem.init(valueHost);

        expect(element.textContent).toBe('Field label');
        expect(outside.textContent).toBe('Outside');
        expect(logger.calls).toEqual([{
            level: LoggingLevel.Error,
            details: {
                message: 'Content element not found for selector: .label-text',
                feature: 'Dom',
                data: {}
            }
        }]);
    });

    test('Logs the missing selector and falls back to the presentation element', () => {
        let { testItem, valueHost, element, logger } = setup('Field label', {
            contentTagSelector: '.missing'
        });
        element.id = 'field-label';
        element.innerHTML = '<span>Original</span>';

        testItem.init(valueHost);

        expect(element.textContent).toBe('Field label');
        expect(element.children).toHaveLength(0);
        expect(logger.calls).toEqual([{
            level: LoggingLevel.Error,
            details: {
                message: 'Content element not found for selector: .missing',
                feature: 'Dom',
                data: { idAttribute: 'field-label' }
            }
        }]);
    });

    test('Falls back when no logging service is available', () => {
        let { testItem, valueHost, element, domServices } = setup('Field label', {
            contentTagSelector: '.missing'
        });
        domServices.loggingFacade = new DomLoggingFacade(
            { loggingService: undefined } as unknown as IJivsServices
        );

        expect(() => testItem.init(valueHost)).not.toThrow();
        expect(element.textContent).toBe('Field label');
    });

    test('Throws for invalid CSS selector syntax', () => {
        let { testItem, valueHost, logger } = setup('Field label', {
            contentTagSelector: '['
        });

        expect(() => testItem.init(valueHost)).toThrow();
        expect(logger.calls).toHaveLength(0);
    });
});

// Self-naming-label globals are independent of label globals and can be overridden by the factory.
describe('SelfNamingLabelPresentation global and instance options', () => {
    test('Uses the self-naming-label global selector instead of the label globals', () => {
        let { testItem, valueHost, element, domServices } = setup(
            'Field label', undefined, { contentTagSelector: '.self-naming' }
        );
        domServices.options.label = { validatedClassEnabled: true };
        element.innerHTML = '<span class="self-naming">Original</span><span>Sibling</span>';

        testItem.init(valueHost);
        testItem.apply({
            isValid: true, status: ValidationStatus.Valid, corrected: false,
            doNotSave: false, issuesFound: null, asyncProcessing: false
        });

        expect(element.querySelector('.self-naming')?.textContent).toBe('Field label');
        expect(element.lastElementChild?.textContent).toBe('Sibling');
        expect(element.classList.contains('jivs-validated')).toBe(false);
    });

    test('Uses an instance selector in preference to the global selector', () => {
        let { testItem, valueHost, element } = setup(
            'Field label',
            { contentTagSelector: '.instance' },
            { contentTagSelector: '.global' }
        );
        element.innerHTML = '<span class="global">Global</span><span class="instance">Instance</span>';

        testItem.init(valueHost);

        expect(element.querySelector('.global')?.textContent).toBe('Global');
        expect(element.querySelector('.instance')?.textContent).toBe('Field label');
    });

    test('Uses self-naming-label global styling and allows an instance to override it', () => {
        let { testItem, valueHost, element } = setup(
            'Field label',
            { validatedClassEnabled: false, correctedClassEnabled: true },
            { validatedClassEnabled: true, correctedClassEnabled: false, requiredClassEnabled: true }
        );
        testItem.init({ ...valueHost, required: true });

        testItem.apply({
            isValid: true, status: ValidationStatus.Valid, corrected: true,
            doNotSave: false, issuesFound: null, asyncProcessing: false
        });

        expect(element.classList.contains('jivs-validated')).toBe(false);
        expect(element.classList.contains('jivs-corrected')).toBe(true);
        expect(element.classList.contains('jivs-required')).toBe(true);
    });

    test('A null instance selector disables the global selector without logging', () => {
        let { testItem, valueHost, element, logger } = setup(
            'Field label', { contentTagSelector: null }, { contentTagSelector: '.global' }
        );
        element.innerHTML = '<span class="global">Original</span>';

        testItem.init(valueHost);

        expect(element.textContent).toBe('Field label');
        expect(element.children).toHaveLength(0);
        expect(logger.calls).toHaveLength(0);
    });
});

// Real engine objects verify that the presentation receives the active culture's localized label.
describe('SelfNamingLabelPresentation with a real FieldValueHost', () => {
    test('Displays the localized label for the manager active culture', () => {
        let { valueHost, errorMessagesService } = setupFieldValueHostForTesting({
            label: 'Fallback label',
            labell10n: 'Field.Label'
        }, 'fr');
        errorMessagesService.register('Field.Label', {
            en: 'First name',
            fr: 'Prénom'
        });
        let element = document.createElement('label');
        let testItem = new SelfNamingLabelPresentation(element);

        testItem.init(valueHost);

        expect(element.textContent).toBe('Prénom');
    });

    test('Displays the configured fallback label when the localization key is unavailable', () => {
        let { valueHost } = setupFieldValueHostForTesting({
            label: 'Fallback label',
            labell10n: 'Field.MissingLabel'
        }, 'fr');
        let element = document.createElement('label');
        let testItem = new SelfNamingLabelPresentation(element);

        testItem.init(valueHost);

        expect(element.textContent).toBe('Fallback label');
    });

    test('An explicit content update retrieves the label in the current culture', () => {
        let { valueHost, valueHostsManager, errorMessagesService } = setupFieldValueHostForTesting({
            label: 'Fallback label',
            labell10n: 'Field.Label'
        }, 'en');
        errorMessagesService.register('Field.Label', { en: 'Name', fr: 'Nom' });
        let element = document.createElement('label');
        let testItem = new SelfNamingLabelPresentation(element);
        testItem.init(valueHost);
        expect(element.textContent).toBe('Name');

        valueHostsManager.behaviors.activeCultureId = 'fr';
        testItem.assignContent();

        expect(element.textContent).toBe('Nom');
    });
});
