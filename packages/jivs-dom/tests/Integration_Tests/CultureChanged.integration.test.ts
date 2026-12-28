/** @jest-environment jsdom */
import { LookupKey } from '@plblum/jivs-engine/build/DataTypes/LookupKeys';
import { IssueType } from '@plblum/jivs-engine/build/Interfaces/Validation';
import { FormInstaller } from '../../src/FormInstaller/FormInstaller';
import { createTestForm, type TestForm } from './TestingSupport/CreateTestForm';
import { createDefaultTestFieldRepository } from './TestingSupport/TestFieldRepository';
import { useCleanDocument } from './TestingSupport/TestFileSupport';
import { ConditionType } from '@plblum/jivs-engine/build/Conditions/ConditionTypes';

useCleanDocument();

/** Lets the Promise returned by the ignored ValueHostsManager.validate() call settle. */
async function settle(): Promise<void>
{
    await new Promise(resolve => setTimeout(resolve, 0));
}

/**
 * Two localized fields plus a localize element and a validation summary, installed by the real FormInstaller.
 * Each field has its own label and localization key and a required validator.
 * Email's message comes from the ErrorMessagesService by condition type. Phone's validator
 * has an explicit errorMessage plus errorMessagel10n, so its message comes from that localization key.
 */
function installLocalizedForm(): TestForm
{
    let repo = createDefaultTestFieldRepository();
    repo.registerIdentity({
        name: 'Email',
        description: 'Required text with a localized label',
        addConfig: (builder, name) =>
        {
            builder.field(name, LookupKey.String, { label: 'Email address', labell10n: 'Field.Email' })
                .requireText();   // message comes from the ErrorMessagesService
        },
        addEditor: (page, name) => { page.inputEditor(name, 'text'); }
    });
    repo.registerIdentity({
        name: 'Phone',
        description: 'Required text whose validator names its own localization key',
        addConfig: (builder, name) =>
        {
            builder.field(name, LookupKey.String, { label: 'Phone number', labell10n: 'Field.Phone' })
                .requireText({ errorMessage: 'INLINE Phone required in English', errorMessagel10n: 'Phone.Required' });
        },
        addEditor: (page, name) => { page.inputEditor(name, 'text'); }
    });
    repo.registerFieldTemplate('selfNaming', (page, field) =>
    {
        page.label(field.name, 'Original label', 'SelfNamingLabel');
        field.addEditor(page);
        page.errorDisplay(field.name);
    });
    repo.registerFormTemplate('localized', page =>
    {
        let form = page.form('localized-form');
        form.field('Email', 'selfNaming');
        form.field('Phone', 'selfNaming');
        form.raw('<p data-jivs-role="localize" data-jivs-localizekey="Page.Title">Original title</p>');
        form.validationSummary();
    });
    let t = createTestForm({
        repository: repo,
        formTemplate: 'localized',
        install: false,
        configureServices: services =>
        {
            // not in the default test cultures
            services.cultureService.register({ cultureId: 'fr-FR', fallbackCultureId: 'fr' });
            services.errorMessagesService.register('Field.Email', { en: 'Email address', fr: 'Adresse courriel' });
            services.errorMessagesService.register('Field.Phone', { en: 'Phone number', fr: 'Numero de telephone' });
            services.errorMessagesService.register('Phone.Required', { en: 'Phone required in English', fr: 'Telephone requis' });
            services.errorMessagesService.register('Field.Phone', { en: 'Phone number', fr: 'Numero de telephone' });
            services.errorMessagesService.register('Phone.Required', { en: 'Phone required in English', fr: 'Telephone requis' });
            services.errorMessagesService.register('Page.Title', { en: 'Sign up', fr: 'Inscription' });
            services.errorMessagesService.registerErrorMessage(ConditionType.RequireText, null, { en: 'Required in English', fr: 'Requis en francais' });
        }
    });
    t.page.assign();
    // The static install also attaches the dispatchers that deliver validation state to presentations.
    FormInstaller.install(t.vhm, t.collector);
    return t;
}

/** Makes both required fields empty, so validation reports them. An unset value is not reported. */
function setEmpty(t: TestForm): void
{
    t.vhm.getFieldByElementIdentifier('Email')!.setValue('');
    t.vhm.getFieldByElementIdentifier('Phone')!.setValue('');
}

function setValid(t: TestForm): void
{
    t.vhm.getFieldByElementIdentifier('Email')!.setValue('a@b.com');
    t.vhm.getFieldByElementIdentifier('Phone')!.setValue('555-1212');
}

/**
 * ElementRegistry.cultureChanged() refreshes labels and localized text immediately and revalidates
 * so error displays and summaries are rebuilt, all from the real installed form.
 */
describe('ElementRegistry.cultureChanged end to end', () =>
{
    test('Labels and localize elements show the initial culture after installation', () =>
    {
        let t = installLocalizedForm();
        expect(t.element('label', 'Email').textContent).toBe('Email address');
        expect(t.element('label', 'Phone').textContent).toBe('Phone number');
        expect(t.element('localize').textContent).toBe('Sign up');
    });

    test('Changing the culture updates the label and localize text synchronously', () =>
    {
        let t = installLocalizedForm();

        t.vhm.behaviors.activeCultureId = 'fr';
        t.registry.cultureChanged();

        expect(t.element('label', 'Email').textContent).toBe('Adresse courriel');
        expect(t.element('label', 'Phone').textContent).toBe('Numero de telephone');
        expect(t.element('localize').textContent).toBe('Inscription');
    });

    test('Changing back to the original culture restores the text', async () =>
    {
        let t = installLocalizedForm();
        t.vhm.behaviors.activeCultureId = 'fr';
        t.registry.cultureChanged();
        await settle();

        t.vhm.behaviors.activeCultureId = 'en';
        t.registry.cultureChanged();
        await settle();

        expect(t.element('label', 'Email').textContent).toBe('Email address');
        expect(t.element('label', 'Phone').textContent).toBe('Phone number');
        expect(t.element('localize').textContent).toBe('Sign up');
    });

    test('Revalidation shows the required message in the new culture in the error display and summary', async () =>
    {
        let t = installLocalizedForm();
        setEmpty(t);
        let display = t.element('error', 'Email');
        let phoneDisplay = t.element('error', 'Phone');
        let summary = t.element('summary');
        expect(display.textContent).toBe('');
        expect(phoneDisplay.textContent).toBe('');

        t.vhm.behaviors.activeCultureId = 'fr';
        t.registry.cultureChanged();
        await settle();

        expect(display.textContent).toContain('Requis en francais');
        expect(phoneDisplay.textContent).toContain('Telephone requis');
        expect(summary.textContent).toContain('Requis en francais');
        expect(summary.textContent).toContain('Telephone requis');
    });

    test('Existing issues are rebuilt in the new culture', async () =>
    {
        let t = installLocalizedForm();
        setEmpty(t);
        await t.vhm.validate();
        let display = t.element('error', 'Email');
        let phoneDisplay = t.element('error', 'Phone');
        expect(display.textContent).toContain('Required in English');
        expect(phoneDisplay.textContent).toContain('Phone required in English');

        t.vhm.behaviors.activeCultureId = 'fr';
        t.registry.cultureChanged();
        await settle();

        expect(display.textContent).toContain('Requis en francais');
        expect(display.textContent).not.toContain('Required in English');
        expect(phoneDisplay.textContent).toContain('Telephone requis');
        expect(phoneDisplay.textContent).not.toContain('Phone required in English');
    });

    test('A corrected field has no messages after the culture changes', async () =>
    {
        let t = installLocalizedForm();
        setValid(t);

        t.vhm.behaviors.activeCultureId = 'fr';
        t.registry.cultureChanged();
        await settle();

        expect(t.element('error', 'Email').textContent).toBe('');
        expect(t.element('error', 'Phone').textContent).toBe('');
        expect(t.element('summary').textContent).toBe('');
    });

    test('External validation issues are cleared and external failures are retained unchanged', async () =>
    {
        let t = installLocalizedForm();
        setValid(t);
        t.vhm.addExternalIssuesFound([
            { valueHostName: 'Email', errorCode: 'Taken', errorMessage: 'Already used' },
            { errorCode: 'SaveDown', errorMessage: 'Save unavailable', type: IssueType.Failure }
        ], true);
        expect(t.element('summary').textContent).toContain('Already used');

        t.vhm.behaviors.activeCultureId = 'fr';
        t.registry.cultureChanged();
        await settle();

        let summaryText = t.element('summary').textContent!;
        expect(summaryText).not.toContain('Already used');
        expect(summaryText).toContain('Save unavailable');
    });

    test('The notification logs no warnings or errors', async () =>
    {
        let t = installLocalizedForm();
        // Both fields need native values before revalidation runs.
        setEmpty(t);

        t.vhm.behaviors.activeCultureId = 'fr';
        t.registry.cultureChanged();
        await settle();

        expect(t.services.loggingService.entryCount).toBe(0);
    });
});

/**
 * ErrorMessagesService localizes using the culture's fallback chain, such as fr-FR to fr to en.
 * A culture without any replacement text uses the next culture in its chain.
 */
describe('ElementRegistry.cultureChanged with culture fallbacks', () =>
{
    test('A regional culture falls back to its language for labels, localize text and messages', async () =>
    {
        let t = installLocalizedForm();
        setEmpty(t);

        t.vhm.behaviors.activeCultureId = 'fr-FR';
        t.registry.cultureChanged();
        await settle();

        expect(t.element('label', 'Email').textContent).toBe('Adresse courriel');
        expect(t.element('label', 'Phone').textContent).toBe('Numero de telephone');
        expect(t.element('localize').textContent).toBe('Inscription');
        expect(t.element('error', 'Email').textContent).toContain('Requis en francais');
        expect(t.element('error', 'Phone').textContent).toContain('Telephone requis');
        expect(t.element('summary').textContent).toContain('Requis en francais');
    });

    test('A regional culture with its own text wins over its language', () =>
    {
        let t = installLocalizedForm();
        t.services.errorMessagesService.register('Page.Title', { en: 'Sign up', fr: 'Inscription', 'fr-FR': 'Inscription FR' });

        t.vhm.behaviors.activeCultureId = 'fr-FR';
        t.registry.cultureChanged();

        expect(t.element('localize').textContent).toBe('Inscription FR');
        expect(t.element('label', 'Email').textContent).toBe('Adresse courriel');
    });

    test('A culture without registered text uses the configured label and keeps earlier localize text', async () =>
    {
        let t = installLocalizedForm();
        t.vhm.behaviors.activeCultureId = 'fr';
        t.registry.cultureChanged();
        await settle();

        // ErrorMessagesService only falls back from region to language to '*', not through CultureService.
        t.vhm.behaviors.activeCultureId = 'de';
        t.registry.cultureChanged();
        await settle();

        expect(t.element('label', 'Email').textContent).toBe('Email address');
        expect(t.element('label', 'Phone').textContent).toBe('Phone number');
        expect(t.element('localize').textContent).toBe('Inscription');
    });

    test('Text registered for * is used by a culture without its own text', () =>
    {
        let t = installLocalizedForm();
        t.services.errorMessagesService.register('Page.Title', { en: 'Sign up', '*': 'Any culture title' });
        t.services.errorMessagesService.register('Field.Email', { en: 'Email address', '*': 'Any culture email' });

        t.vhm.behaviors.activeCultureId = 'de';
        t.registry.cultureChanged();

        expect(t.element('localize').textContent).toBe('Any culture title');
        expect(t.element('label', 'Email').textContent).toBe('Any culture email');
        expect(t.element('label', 'Phone').textContent).toBe('Phone number');
    });

    test('Messages are not shown for a culture without registered text', async () =>
    {
        let t = installLocalizedForm();
        setEmpty(t);

        t.vhm.behaviors.activeCultureId = 'de';
        t.registry.cultureChanged();
        await settle();

        // Email has only the service's message; Phone has an explicit errorMessage fallback.
        expect(t.element('error', 'Email').textContent).not.toContain('Required in English');
        expect(t.element('error', 'Phone').textContent).toContain('Phone required in English');
    });

    test('A culture the CultureService does not know does not break the notification', async () =>
    {
        let t = installLocalizedForm();
        t.vhm.behaviors.activeCultureId = 'fr';
        t.registry.cultureChanged();
        await settle();

        t.vhm.behaviors.activeCultureId = 'xx';
        expect(() => t.registry.cultureChanged()).not.toThrow();
        await settle();

        expect(t.element('label', 'Email').textContent).toBeTruthy();
        expect(t.element('localize').textContent).toBeTruthy();
    });
});

/**
 * After the notification, the manager keeps using the new culture.
 */
describe('ElementRegistry.cultureChanged followed by later validation', () =>
{
    test('Validation after the change reports messages in the new culture', async () =>
    {
        let t = installLocalizedForm();
        setValid(t);
        t.vhm.behaviors.activeCultureId = 'fr';
        t.registry.cultureChanged();
        await settle();
        expect(t.element('summary').textContent).toBe('');

        setEmpty(t);
        await t.vhm.validate();

        expect(t.element('error', 'Email').textContent).toContain('Requis en francais');
        expect(t.element('error', 'Phone').textContent).toContain('Telephone requis');
    });

    test('Several changes in a row end with messages in the last culture', async () =>
    {
        let t = installLocalizedForm();
        setEmpty(t);

        for (let culture of ['fr', 'en', 'fr-FR', 'en', 'fr'])
        {
            t.vhm.behaviors.activeCultureId = culture;
            t.registry.cultureChanged();
        }
        await settle();

        expect(t.element('label', 'Email').textContent).toBe('Adresse courriel');
        expect(t.element('error', 'Email').textContent).toContain('Requis en francais');
        expect(t.element('error', 'Email').textContent).not.toContain('Required in English');
        expect(t.element('error', 'Phone').textContent).toContain('Telephone requis');
        expect(t.services.loggingService.entryCount).toBe(0);
    });

    test('Changing back to English restores English messages already shown in French', async () =>
    {
        let t = installLocalizedForm();
        setEmpty(t);
        t.vhm.behaviors.activeCultureId = 'fr';
        t.registry.cultureChanged();
        await settle();

        t.vhm.behaviors.activeCultureId = 'en';
        t.registry.cultureChanged();
        await settle();

        expect(t.element('error', 'Email').textContent).toContain('Required in English');
        expect(t.element('error', 'Phone').textContent).toContain('Phone required in English');
        expect(t.element('summary').textContent).toContain('Required in English');
    });
});
