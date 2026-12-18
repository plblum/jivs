/**
 * Demo end-user guidance:
 * Purpose: starts the MarketingLife Expo page and reports setup or loading failures visibly.
 * Jivs-specific features: application-wide Jivs services, Demo Shell initialization, and visible
 * initialization status.
 * Key features: loads the separate demo content, creates the shared Jivs setup, and owns only
 * page startup and error reporting.
 */
import '@plblum/jivs-dom/assets/jivs-dom.css';
import 'tippy.js/dist/tippy.css';
import './expo.css';

import Prism from 'prismjs';
import { extractCapturedTypeScript, loadDemoShell } from '../../src/demo-shell';
import { createExpoServices } from './expoSetup';

// NOTE: the ?raw parameter is associated with Vite
// and tells Vite to import the file content as a raw string rather than executing it as a module.
import setupCode from './expoSetup.ts?raw';
import servicesCode from './createJivsServices.ts?raw';
import rulesCode from './RegistrationModelRules.ts?raw';
import formRulesCode from './ExpoFormRules.ts?raw';

function reportError(target: HTMLElement, error: unknown): void
{
    console.error(error);
    target.textContent = error instanceof Error ? error.message : String(error);
    target.setAttribute('role', 'alert');
}

async function start(): Promise<void>
{
    const root = document.querySelector<HTMLElement>('#demo-root');
    if (!root)
        throw new Error('Demo shell root was not found.');

    try
    {
        // DEMO: Create the application-wide Jivs services once. Managers and rules added later
        // share this instance rather than creating or replacing data-type registrations.
        // 1. Calls createJivsServices() function
        // 2. retains the JivsServices instance on the global jivsServices
        // 3. Expands the default services and localized text
        createExpoServices();

        const formArea = await loadDemoShell(root, new URL('./content.html', import.meta.url));
        const status = formArea.querySelector<HTMLElement>('[data-expo-status]');
        if (!status)
            throw new Error('The Expo content is missing its status element.');

        const examples = [
            { selector: '[data-expo-loading-code]', source: setupCode, topic: 'loading' },
            { selector: '[data-expo-rules-code]', source: rulesCode, topic: 'rules' },
            { selector: '[data-expo-form-rules-code]', source: formRulesCode, topic: 'form-rules' },
            { selector: '[data-expo-cultures-code]', source: servicesCode, topic: 'localization' },
            { selector: '[data-expo-messages-code]', source: setupCode, topic: 'localization' }
        ];
        for (const example of examples)
        {
            const element = root.querySelector<HTMLElement>(example.selector);
            const source = extractCapturedTypeScript(example.source, example.topic);
            if (!element || !source)
                throw new Error(`The Expo documentation example ${ example.selector } is missing.`);
            element.textContent = source;
            Prism.highlightElement(element);
        }

        status.textContent = 'MarketingLife Expo loaded.';
        status.setAttribute('role', 'status');
    }
    catch (error)
    {
        const message = document.createElement('p');
        root.replaceChildren(message);
        reportError(message, error);
    }
}

void start();
