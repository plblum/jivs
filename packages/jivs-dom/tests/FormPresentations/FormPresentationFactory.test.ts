/** @jest-environment jsdom */
import type { IFormPresentation } from '../../src/Interfaces/FormPresentations';
import { ElementRole } from '../../src/Interfaces/Types';
import { FormPresentationFactory } from '../../src/FormPresentations/FormPresentationFactory';
import { LocalizeTextPresentation } from '../../src/FormPresentations/LocalizeTextPresentation';
import { ValidationSummaryPresentation } from '../../src/FormPresentations/ValidationSummaryPresentation';
import { MessageFrame } from '../../src/Presentations_common/MessageFrame';
import { createMockJivsDomServices, createMockValueHostsManager } from '../TestSupport/MockJivsDomServices';

interface ISetup
{
    factory: FormPresentationFactory;
}

function setup(): ISetup
{
    let domServices = createMockJivsDomServices();
    return {
        factory: new FormPresentationFactory(domServices)
    };
}

// FormPresentationFactory specializes the common factory to create form-level presentations.
describe('FormPresentationFactory', () => {
    test('Creates a registered form presentation with the supplied element', () => {
        let { factory } = setup();
        let element = document.createElement('section');
        let messageFrame = new MessageFrame({ useSummaryMessages: true });
        let creatorElement: HTMLElement | undefined;
        factory.register('summary', candidate => {
            creatorElement = candidate;
            return new ValidationSummaryPresentation(candidate, messageFrame, {});
        });

        let result = factory.create(element, ElementRole.summary, 'SUMMARY');

        expect(result).toBeInstanceOf(ValidationSummaryPresentation);
        expect(creatorElement).toBe(element);
    });

    test('Uses a role default when the presentation name is omitted', () => {
        let { factory } = setup();
        let element = document.createElement('section');
        let messageFrame = new MessageFrame({ useSummaryMessages: true });
        let createdPresentation: IFormPresentation | undefined;
        let creatorElement: HTMLElement | undefined;
        factory.register('summary', candidate => {
            creatorElement = candidate;
            createdPresentation = new ValidationSummaryPresentation(candidate, messageFrame, {});
            return createdPresentation;
        });
        factory.setDefaultPresentationName(ElementRole.summary, 'summary');

        let result = factory.create(element, ElementRole.summary);

        expect(result).toBe(createdPresentation);
        expect(creatorElement).toBe(element);
    });
});

// The built-in localization registration must work without application-specific factory setup.
describe('FormPresentationFactory localize registration', () => {
    test('Creates the default localize presentation for the supplied element', () => {
        let domServices = createMockJivsDomServices();
        let valueHostsManager = {
            ...createMockValueHostsManager(domServices),
            behaviors: { activeCultureId: 'en' }
        };
        domServices.services.errorMessagesService.register('Greeting', { en: 'Hello' });
        let factory = new FormPresentationFactory(domServices);
        let element = document.createElement('p');
        element.setAttribute('data-jivs-localizekey', 'Greeting');

        let result = factory.create(element, ElementRole.localize);

        expect(result).toBeInstanceOf(LocalizeTextPresentation);
        result!.init(valueHostsManager);
        expect(element.textContent).toBe('Hello');
    });

    test('Creates the built-in presentation by its case-insensitive registration name', () => {
        let { factory } = setup();
        let element = document.createElement('p');

        let result = factory.create(element, ElementRole.localize, 'LOCALIZETEXT');

        expect(result).toBeInstanceOf(LocalizeTextPresentation);
    });

    test('Allows an application to replace the built-in creator before the first lookup', () => {
        let { factory } = setup();
        let element = document.createElement('p');
        let replacement = new ValidationSummaryPresentation(element,
            new MessageFrame({ useSummaryMessages: true }), {});
        factory.register('LocalizeText', () => replacement);

        expect(factory.create(element, ElementRole.localize)).toBe(replacement);
    });
});
