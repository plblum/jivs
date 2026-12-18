import '@plblum/jivs-dom/assets/jivs-dom.css';
import 'tippy.js/dist/tippy.css';
import './fixture.css';

import Prism from 'prismjs';
import { html_beautify } from 'js-beautify';
import { ValueHostsManager } from '@plblum/jivs-engine/build/Validation/ValueHostsManager';
import { EditorReader } from '@plblum/jivs-dom/build/Editors/EditorReader';
import { FormInstaller } from '@plblum/jivs-dom/build/FormInstaller/FormInstaller';
import type { IJivsElement } from '@plblum/jivs-dom/build/Interfaces/IJivsElement';
import { SimpleDomElementCollector } from '@plblum/jivs-dom/build/SimpleDom/SimpleDomElementCollector';
import { configureJivsDom } from '../../src/jivs-setup/configureJivsDom';
import { createJivsServices } from '../../src/jivs-setup/create_JivsServices';
import { loadDemoShell } from '../../src/demo-shell';
import { mountSplitSubmitControl } from '../../src/demo-submit';
import { NameRules } from './NameRules';
import { NameSubmitter, submitName } from './NameSubmission';
import { submitWithoutClientValidation } from './DemoSubmission';
import rulesCode from './NameRules.ts?raw';
import submissionCode from './NameSubmission.ts?raw';
import serverCode from './NameApi.ts?raw';

function reportError(target: HTMLElement, error: unknown): void
{
    console.error(error);
    target.textContent = error instanceof Error ? error.message : String(error);
    target.hidden = false;
}

async function start(): Promise<void>
{
    const root = document.querySelector<HTMLElement>('#demo-root');
    if (!root)
        throw new Error('Demo shell root was not found.');

    try
    {
        const formArea = await loadDemoShell(root, new URL('./content.html', import.meta.url));
        const form = formArea.querySelector<HTMLFormElement>('#shell-fixture-form');
        const presentation = formArea.querySelector<HTMLSelectElement>('#fixture-presentation');
        const errorMessage = formArea.querySelector<HTMLElement>('[data-fixture-error]');
        const status = formArea.querySelector<HTMLElement>('[data-fixture-status]');
        const formCode = root.querySelector<HTMLElement>('[data-form-code]');
        const rulesExample = root.querySelector<HTMLElement>('[data-rules-code]');
        const submissionExample = root.querySelector<HTMLElement>('[data-submission-code]');
        const serverExample = root.querySelector<HTMLElement>('[data-server-code]');
        const splitSubmitHost = formArea.querySelector<HTMLElement>('[data-demo-split-submit]');
        if (!splitSubmitHost)
            throw new Error('The shell fixture is missing its split Submit host.');
        const submitControl = mountSplitSubmitControl(splitSubmitHost, {
            alternatives: [
                { value: 'bypass', label: 'Bypass client validation' },
                { value: 'failure', label: 'Simulate server error' }
            ]
        });
        const submitOptions = submitControl.details;
        if (!form || !presentation || !errorMessage || !status || !formCode || !rulesExample ||
            !submissionExample || !serverExample || !submitOptions)
            throw new Error('The shell fixture is missing a required form element.');

        const exampleForm = form.cloneNode(true);
        if (!(exampleForm instanceof HTMLFormElement))
            throw new Error('Could not prepare the form HTML example.');
        exampleForm.querySelectorAll('jivs-demo-hint').forEach((hint) =>
        {
            const previous = hint.previousSibling;
            const next = hint.nextSibling;
            if (previous?.nodeType === Node.TEXT_NODE && !previous.textContent?.trim() &&
                previous.textContent?.includes('\n') && next?.nodeType === Node.TEXT_NODE &&
                /^[ \t]*\r?\n/.test(next.textContent ?? ''))
                previous.remove();
            hint.remove();
        });
        formCode.textContent = html_beautify(exampleForm.outerHTML, { indent_size: 2, wrap_line_length: 100 });
        rulesExample.textContent = rulesCode;
        submissionExample.textContent = submissionCode;
        serverExample.textContent = serverCode;
        for (const example of [formCode, rulesExample, submissionExample, serverExample])
            Prism.highlightElement(example);

        const services = createJivsServices('en-US');
        configureJivsDom(services);
        const manager = new ValueHostsManager(new NameRules(services).configure());
        manager.setSubmitter(new NameSubmitter());
        const collector = new SimpleDomElementCollector();
        FormInstaller.install(manager, collector);
        new EditorReader(manager).read();

        const examples = Array.from(root.querySelectorAll<HTMLElement>('[data-presentation-code]'))
            .map((element) => ({ element, template: element.textContent ?? '' }));
        presentation.addEventListener('change', () =>
        {
            const name = presentation.value;
            if (name !== 'InlineError' && name !== 'PopupError')
            {
                reportError(errorMessage, new Error(`Unknown presentation: ${ name }.`));
                return;
            }
            for (const oldElement of form.querySelectorAll<IJivsElement>('[data-jivs-role="error"]'))
            {
                oldElement.jivsFieldPresentation?.dispose();
                const replacement = document.createElement('div');
                replacement.setAttribute('data-jivs-role', 'error');
                replacement.setAttribute('data-field', oldElement.getAttribute('data-field')!);
                replacement.setAttribute('data-jivs-presentation', name);
                oldElement.replaceWith(replacement);
            }
            new FormInstaller(manager, collector).install();
            for (const example of examples)
            {
                example.element.textContent = example.template.replaceAll('InlineError', name);
                Prism.highlightElement(example.element);
            }
        });
        form.addEventListener('submit', (event) =>
        {
            event.preventDefault();
            const mode = event.submitter instanceof HTMLButtonElement ? event.submitter.value : 'normal';
            submitOptions.open = false;
            status.textContent = '';
            errorMessage.hidden = true;
            if (mode !== 'normal' && mode !== 'bypass' && mode !== 'failure')
            {
                reportError(errorMessage, new Error(`Unknown submission mode: ${ mode }.`));
                return;
            }
            const attempt = mode === 'normal'
                ? submitName(manager)
                : submitWithoutClientValidation(manager, mode === 'failure');
            void attempt
                .then((success) =>
                {
                    status.textContent = success
                        ? 'The mock API accepted the names. No data was sent to a server.'
                        : 'Submission did not proceed. Check the validation messages.';
                })
                .catch((error: unknown) =>
                {
                    reportError(errorMessage, error);
                });
        });
        form.addEventListener('input', () => { status.textContent = ''; });
    }
    catch (error)
    {
        const message = document.createElement('p');
        message.setAttribute('role', 'alert');
        root.replaceChildren(message);
        reportError(message, error);
    }
}

void start();
