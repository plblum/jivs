import type { IValueHostsManager } from '@plblum/jivs-engine/build/Interfaces/ValueHostsManager';

type ExpoTextParameters = Record<string, string>;

interface ExpoTextBinding
{
    key: string;
    fallback: string;
    parameters?: ExpoTextParameters;
    attribute?: string;
}

/**
 * Keeps application-owned text and attributes in sync with the main form's culture.
 * Jivs presentations handle static form text; these bindings cover dynamic text,
 * attributes and elements outside the installed forms.
 */
export class ExpoText
{
    private readonly bindings = new Map<HTMLElement, ExpoTextBinding>();

    public constructor(private readonly manager: IValueHostsManager)
    {
    }

    public localize(key: string, fallback: string, parameters?: ExpoTextParameters): string
    {
        const culture = this.manager.behaviors.activeCultureId;
        if (!culture)
            throw new Error('The Expo manager has no active culture.');
        const text = this.manager.services.errorMessagesService.localize(culture, key, fallback);
        if (text === null)
            throw new Error(`Expo text "${ key }" has no localized text or fallback.`);
        return text.replace(/\{(\w+)\}/g, (match, name: string) => parameters?.[name] ?? match);
    }

    public set(element: HTMLElement, key: string, fallback: string, parameters?: ExpoTextParameters): void
    {
        this.bindings.set(element, { key, fallback, parameters });
        this.render(element);
    }

    public setAttribute(element: HTMLElement, attribute: string, key: string, fallback: string): void
    {
        this.bindings.set(element, { key, fallback, attribute });
        this.render(element);
    }

    public clear(element: HTMLElement): void
    {
        this.bindings.delete(element);
        element.textContent = '';
    }

    public refresh(): void
    {
        for (const element of this.bindings.keys())
            this.render(element);
    }

    private render(element: HTMLElement): void
    {
        const binding = this.bindings.get(element);
        if (!binding)
            throw new Error('The Expo text binding is missing.');
        const text = this.localize(binding.key, binding.fallback, binding.parameters);
        if (binding.attribute)
            element.setAttribute(binding.attribute, text);
        else
            element.textContent = text;
    }
}
