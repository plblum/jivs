/** @jest-environment jsdom */
import type { IssueFound, ValidationState } from '@plblum/jivs-engine/build/Interfaces/Validation';
import type { IValueHostsManager } from '@plblum/jivs-engine/build/Interfaces/ValueHostsManager';
import type { IJivsDomServices } from '../../src/Interfaces/JivsDomServices';
import { ValidationSummaryPresentation } from '../../src/FormPresentations/ValidationSummaryPresentation';
import {
    NotificationMessageFrame,
    type NotificationMessageFrameGlobalOptions,
    type NotificationMessageFrameOptions
} from '../../src/Presentations_common/NotificationMessageFrame';
import { setupFieldValueHostForTesting } from '../TestSupport/FieldValueHostTestFunctions';
import { createMockJivsDomServices, createMockValueHostsManager } from '../TestSupport/MockJivsDomServices';

/**
 * Creates a notification frame with optional global and instance configuration.
 */
function setup(
    globalOptions: NotificationMessageFrameGlobalOptions = {},
    instanceOptions: NotificationMessageFrameOptions = {}
): {
    testItem: NotificationMessageFrame,
    domServices: IJivsDomServices,
    valueHostsManager: IValueHostsManager
}
{
    let domServices = createMockJivsDomServices();
    domServices.options.notificationMessageFrame = globalOptions;
    let valueHostsManager = Object.assign(createMockValueHostsManager(domServices), {
        behaviors: { activeCultureId: 'en-US' }
    });
    return {
        testItem: new NotificationMessageFrame(instanceOptions),
        domServices: domServices,
        valueHostsManager: valueHostsManager
    };
}

// The presentation must add the message-content class because this frame uses its supplied container.
describe('NotificationMessageFrame.needsContainerUpdate', () => {
    test('Requests the message-content class on the presentation container', () => {
        let { testItem } = setup();

        expect(testItem.needsContainerUpdate()).toBe(true);
    });
});

// Applying the frame displays one configured notification rather than the individual issues.
describe('NotificationMessageFrame.apply', () => {
    test('Uses the default notification and replaces earlier content without listing issues', () => {
        let { testItem, domServices, valueHostsManager } = setup();
        let container = document.createElement('div');
        container.innerHTML = '<p>Earlier content</p>';
        let issues: IssueFound[] = [
            { errorMessage: 'First issue' },
            { errorMessage: 'Second issue' }
        ];
        testItem.setDomServices(domServices);

        testItem.apply(container, issues, valueHostsManager, null);

        expect(container.innerHTML).toBe('Fix the errors.');
        expect(container.textContent).not.toContain('First issue');
        expect(container.textContent).not.toContain('Second issue');
    });

    test('Uses global content and lets instance content override it', () => {
        let global = setup({ contentHtml: '<strong>Global notification</strong>' });
        let instance = setup(
            { contentHtml: '<strong>Global notification</strong>' },
            { contentHtml: '<em>Instance notification</em>' }
        );
        let globalContainer = document.createElement('div');
        let instanceContainer = document.createElement('div');
        global.testItem.setDomServices(global.domServices);
        instance.testItem.setDomServices(instance.domServices);

        global.testItem.apply(globalContainer, [], global.valueHostsManager, null);
        instance.testItem.apply(instanceContainer, [], instance.valueHostsManager, null);

        expect(globalContainer.innerHTML).toBe('<strong>Global notification</strong>');
        expect(instanceContainer.innerHTML).toBe('<em>Instance notification</em>');
    });

    test('Resolves localized content using the instance key and falls back when the culture is not registered', () => {
        let { testItem, domServices, valueHostsManager } = setup(
            { contentHtml: 'Global fallback', contentHtmll10n: 'global-notification' },
            { contentHtml: 'Fallback: {Count} issues', contentHtmll10n: 'instance-notification' }
        );
        domServices.services.errorMessagesService.register('global-notification', { 'fr-CA': 'Global' });
        domServices.services.errorMessagesService.register('instance-notification', {
            'fr-CA': '<strong>Corrigez {Count} erreurs</strong>'
        });
        let container = document.createElement('div');
        let issues: IssueFound[] = [{ errorMessage: 'First' }, { errorMessage: 'Second' }];
        testItem.setDomServices(domServices);

        valueHostsManager.behaviors.activeCultureId = 'fr-CA';
        testItem.apply(container, issues, valueHostsManager, null);
        expect(container.innerHTML).toBe('<strong>Corrigez 2 erreurs</strong>');

        valueHostsManager.behaviors.activeCultureId = 'en-US';
        testItem.apply(container, issues, valueHostsManager, null);
        expect(container.innerHTML).toBe('Fallback: 2 issues');
    });

    test('Substitutes an HTML-encoded field label and the number of supplied issues', () => {
        let { testItem, domServices, valueHostsManager } = setup({}, {
            contentHtml: '<strong>{Label}</strong>: {Count} issues'
        });
        let { valueHost } = setupFieldValueHostForTesting({ label: 'Card <number> & name' });
        let container = document.createElement('div');
        let issues: IssueFound[] = [{ errorMessage: 'First' }, { errorMessage: 'Second' }];
        testItem.setDomServices(domServices);

        testItem.apply(container, issues, valueHostsManager, valueHost);

        expect(container.innerHTML).toBe('<strong>Card &lt;number&gt; &amp; name</strong>: 2 issues');
    });

    test('Rejects a missing container', () => {
        let { testItem, domServices, valueHostsManager } = setup();
        testItem.setDomServices(domServices);

        expect(() => testItem.apply(null!, [], valueHostsManager, null)).toThrow(/containerElement/);
    });

    test('Reports that DOM services must be initialized before applying content', () => {
        let { testItem, valueHostsManager } = setup();

        expect(() => testItem.apply(document.createElement('div'), [], valueHostsManager, null))
            .toThrow('DOM services not initialized.');
    });
});

// A real summary shows the notification only while the validation state contains issues.
describe('NotificationMessageFrame with ValidationSummaryPresentation', () => {
    test('Renders one notification for multiple issues and clears it after correction', () => {
        let { testItem, valueHostsManager } = setup({}, {
            contentHtml: 'Please fix {Count} errors.'
        });
        let container = document.createElement('div');
        let presentation = new ValidationSummaryPresentation(container, testItem, {});
        let issues: IssueFound[] = [{ errorMessage: 'First' }, { errorMessage: 'Second' }];
        let invalid: ValidationState = {
            isValid: false, doNotSave: true, issuesFound: issues, asyncProcessing: false
        };
        let valid: ValidationState = {
            isValid: true, doNotSave: false, issuesFound: null, asyncProcessing: false
        };
        presentation.init(valueHostsManager);

        presentation.apply(invalid);
        expect(container.classList.contains('jivs-messagecontent')).toBe(true);
        expect(container.textContent).toBe('Please fix 2 errors.');

        presentation.apply(valid);
        expect(container.textContent).toBe('');
        expect(container.classList.contains('jivs-has-issues')).toBe(false);
    });
});
