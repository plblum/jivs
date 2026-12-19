import Prism, { type TokenStream } from 'prismjs';
import 'prismjs/components/prism-typescript';
import 'prismjs/themes/prism.css';
import './demo-shell.css';

/**
 * Extracts source sections marked for display in a documentation topic.
 * Marker lines are excluded; a section can name multiple topic IDs separated by `|`.
 * Sections may be nested so a focused example can also appear in a larger one.
 * Ordinary source comments outside capture blocks remain available for direct display.
 * @param code - Complete TypeScript source text.
 * @param topicId - Documentation topic ID from `data-demo-show-topic`.
 * @returns Capture-block source concatenated in source order, or an empty string.
 */
export function extractCapturedTypeScript(code: string, topicId: string): string
{
    const active: boolean[] = [];
    const captured: string[][] = [];
    let section: string[] | null = null;
    for (const line of code.replace(/\r\n/g, '\n').split('\n'))
    {
        const start = line.match(/^[ \t]*\/\/CAPTURE:([^\r\n]+)$/);
        const end = /^[ \t]*\/\/ENDCAPTURE[ \t]*$/.test(line);
        if (start)
            active.push(start[1].split('|').some((id) => id.trim() === topicId));
        else if (end)
        {
            if (!active.length)
                throw new Error('Unexpected ENDCAPTURE marker.');
            active.pop();
        }
        else if (active.some(Boolean))
        {
            if (!section)
            {
                section = [];
                captured.push(section);
            }
            section.push(line);
        }
        if (!active.some(Boolean))
            section = null;
    }
    if (active.length)
        throw new Error('Unclosed CAPTURE marker.');
    return captured.map((lines) =>
    {
        const indentation = Math.min(...lines.filter((line) => line.trim())
            .map((line) => line.match(/^[ \t]*/)?.[0].length ?? 0));
        return lines.map((line) => line.slice(indentation)).join('\n').trim();
    }).join('\n\n');
}

function stripExplorerComments(code: string): string
{
    const ranges: Array<{ start: number; end: number }> = [];
    let offset = 0;
    function findComments(tokens: TokenStream): void
    {
        if (typeof tokens === 'string')
            offset += tokens.length;
        else if (Array.isArray(tokens))
            tokens.forEach(findComments);
        else if (tokens.type === 'comment')
        {
            const start = offset;
            offset += tokens.length;
            const comment = code.slice(start, offset);
            if (comment.startsWith('/***') && comment.endsWith('***/'))
                ranges.push({ start, end: offset });
        }
        else
            findComments(tokens.content);
    }

    findComments(Prism.tokenize(code, Prism.languages.typescript));
    let result = '';
    let previousEnd = 0;
    for (const range of ranges)
    {
        const lineStart = code.lastIndexOf('\n', range.start - 1) + 1;
        const newline = code.indexOf('\n', range.end);
        const lineEnd = newline < 0 ? code.length : newline;
        const wholeLine = /^[ \t]*$/.test(code.slice(lineStart, range.start)) &&
            /^[ \t]*\r?$/.test(code.slice(range.end, lineEnd));
        result += code.slice(previousEnd, wholeLine ? lineStart : range.start);
        if (wholeLine)
            previousEnd = newline < 0 ? lineEnd : newline + 1;
        else
        {
            result += ' ';
            previousEnd = range.end;
        }
    }
    return result + code.slice(previousEnd);
}

Prism.hooks.add('before-sanity-check', (env) =>
{
    if ((env.language === 'typescript' || env.language === 'ts') &&
        env.element?.closest('.demo-shell-topics') && env.code)
        env.code = stripExplorerComments(env.code);
});

class DemoHint extends HTMLElement
{
    private readonly _button: HTMLButtonElement;

    constructor()
    {
        super();
        const shadow = this.attachShadow({ mode: 'open' });
        const style = document.createElement('style');
        style.textContent = `
            :host { display: inline-flex; vertical-align: middle; }
            button {
                box-sizing: border-box;
                width: var(--demo-hint-size, 0.8rem);
                height: var(--demo-hint-size, 0.8rem);
                padding: 0;
                border: 1px solid #8997aa;
                border-radius: 50%;
                background: white;
                color: #17283e;
                font: bold var(--demo-hint-font-size, 6pt) system-ui, sans-serif;
                line-height: 1;
                cursor: pointer;
            }
            :host([data-selected]) button {
                border-color: #74499d;
                background: #e9dcf5;
                color: #42215d;
            }
            button:focus-visible { outline: 3px solid #276fbd; outline-offset: 2px; }
        `;
        this._button = document.createElement('button');
        this._button.type = 'button';
        this._button.tabIndex = -1;
        this._button.textContent = 'i';
        this._button.setAttribute('aria-pressed', 'false');
        shadow.append(style, this._button);
    }

    public setAccessibleName(name: string): void
    {
        this._button.setAttribute('aria-label', name);
    }

    public setSelected(selected: boolean): void
    {
        this.toggleAttribute('data-selected', selected);
        this._button.setAttribute('aria-pressed', String(selected));
    }
}

if (!customElements.get('jivs-demo-hint'))
    customElements.define('jivs-demo-hint', DemoHint);

function requireSection(content: DocumentFragment, selector: string): HTMLElement
{
    const matches = content.querySelectorAll<HTMLElement>(selector);
    if (matches.length !== 1)
        throw new Error(`Demo content must contain exactly one ${ selector } section.`);
    return matches[0];
}

function topicNames(element: HTMLElement, attribute: string): string[]
{
    const names = element.getAttribute(attribute)?.trim().split(/\s+/).filter(Boolean) ?? [];
    if (!names.length || new Set(names).size !== names.length)
        throw new Error(`Invalid ${ attribute } on a demo navigation button.`);
    return names;
}

export async function loadDemoShell(root: HTMLElement, contentUrl: URL): Promise<HTMLElement>
{
    const response = await fetch(contentUrl);
    if (!response.ok)
        throw new Error(`Could not load demo content (${ response.status } ${ response.statusText }).`);

    const template = document.createElement('template');
    template.innerHTML = await response.text();
    const formArea = requireSection(template.content, '[data-demo-form]');
    const buttons = requireSection(template.content, '[data-demo-buttons]');
    const topicList = requireSection(template.content, '[data-demo-topic-list]');
    const topics = new Map<string, HTMLElement>();
    for (const topic of topicList.querySelectorAll<HTMLElement>('[data-demo-topic]'))
    {
        const name = topic.getAttribute('data-demo-topic')?.trim();
        if (!name || /\s/.test(name) || topics.has(name))
            throw new Error(`Invalid or duplicate demo topic: ${ name ?? '' }.`);
        topics.set(name, topic);
    }

    const standardButtons = Array.from(buttons.querySelectorAll<HTMLButtonElement>('button[data-demo-show-topic]'));
    if (!standardButtons.length)
        throw new Error('Demo content must provide standard topic buttons.');
    const findTopics = (names: string[]): HTMLElement[] => names.map((name) =>
    {
        const topic = topics.get(name);
        if (!topic)
            throw new Error(`Demo topic "${ name }" was not found.`);
        return topic;
    });
    for (const button of standardButtons)
    {
        const names = topicNames(button, 'data-demo-show-topic');
        if (names.length !== 1)
            throw new Error('A standard documentation button must name one topic.');
        findTopics(names);
    }
    for (const icon of formArea.querySelectorAll<DemoHint>('jivs-demo-hint'))
        findTopics(topicNames(icon, 'topic'));
    if (!standardButtons.some((button) => button.getAttribute('data-demo-show-topic') === 'intro'))
        throw new Error('Demo content must provide an Intro button.');

    const layout = document.createElement('div');
    layout.className = 'demo-shell';
    formArea.classList.add('demo-shell-form');
    if (!formArea.id)
        formArea.id = 'demo-shell-form';
    const documentation = document.createElement('section');
    documentation.className = 'demo-shell-documentation';
    documentation.id = 'demo-shell-documentation';
    documentation.setAttribute('aria-labelledby', 'demo-shell-docs-heading');
    const divider = document.createElement('div');
    divider.className = 'demo-shell-divider';
    divider.tabIndex = 0;
    divider.setAttribute('role', 'separator');
    divider.setAttribute('aria-label', 'Documentation panel width');
    divider.setAttribute('aria-controls', documentation.id);
    divider.setAttribute('aria-orientation', 'vertical');
    const heading = document.createElement('h2');
    heading.id = 'demo-shell-docs-heading';
    heading.textContent = 'Explore the code';
    buttons.classList.add('demo-shell-buttons');
    topicList.classList.add('demo-shell-topics');
    const selectedButton = document.createElement('button');
    selectedButton.type = 'button';
    selectedButton.textContent = 'i';
    selectedButton.setAttribute('aria-label', 'Selected topic');
    selectedButton.title = 'Return to selected topic';
    selectedButton.hidden = true;
    selectedButton.className = 'demo-shell-selected-topic';
    buttons.append(selectedButton);
    documentation.append(heading, buttons, topicList);
    layout.append(formArea, divider, documentation);
    root.replaceChildren(layout);

    const stackedLayout = window.matchMedia('(max-width: 64rem)');

    function dividerBounds(): { min: number; max: number; available: number }
    {
        if (stackedLayout.matches)
        {
            const min = 64;
            const max = Math.max(min, window.innerHeight,
                formArea.scrollHeight + formArea.offsetHeight - formArea.clientHeight);
            return { min, max, available: max };
        }
        const style = getComputedStyle(layout);
        const available = layout.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) -
            2 * parseFloat(style.columnGap) - divider.offsetWidth;
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
        return { min: 20 * rem, max: available - 24 * rem, available };
    }

    function updateDividerAccessibility(): void
    {
        const { min, max, available } = dividerBounds();
        if (stackedLayout.matches)
        {
            const value = Math.round(formArea.getBoundingClientRect().height);
            divider.setAttribute('aria-label', 'Form panel height');
            divider.setAttribute('aria-controls', formArea.id);
            divider.setAttribute('aria-orientation', 'horizontal');
            divider.setAttribute('aria-valuemin', String(min));
            divider.setAttribute('aria-valuemax', String(max));
            divider.setAttribute('aria-valuenow', String(value));
            divider.setAttribute('aria-valuetext', `${ value } pixels`);
            return;
        }
        divider.setAttribute('aria-label', 'Documentation panel width');
        divider.setAttribute('aria-controls', documentation.id);
        divider.setAttribute('aria-orientation', 'vertical');
        const documentationPercent = (width: number): number => Math.round((available - width) / available * 100);
        const value = documentationPercent(formArea.getBoundingClientRect().width);
        divider.setAttribute('aria-valuemin', String(documentationPercent(max)));
        divider.setAttribute('aria-valuemax', String(documentationPercent(min)));
        divider.setAttribute('aria-valuenow', String(value));
        divider.setAttribute('aria-valuetext', `${ value }% of available width`);
    }

    function setFormSize(size: number): void
    {
        const { min, max } = dividerBounds();
        const property = stackedLayout.matches ? '--demo-shell-form-height' : '--demo-shell-form-width';
        layout.style.setProperty(property, `${ Math.max(min, Math.min(max, size)) }px`);
        updateDividerAccessibility();
    }

    let drag: { pointerId: number; stacked: boolean; start: number; size: number } | null = null;
    divider.addEventListener('pointerdown', (event) =>
    {
        if (event.button !== 0 || !event.isPrimary)
            return;
        event.preventDefault();
        const stacked = stackedLayout.matches;
        const rect = formArea.getBoundingClientRect();
        drag = { pointerId: event.pointerId, stacked, start: stacked ? event.clientY : event.clientX,
            size: stacked ? rect.height : rect.width };
        divider.setPointerCapture(event.pointerId);
        divider.focus();
    });
    divider.addEventListener('pointermove', (event) =>
    {
        if (drag?.pointerId === event.pointerId && drag.stacked === stackedLayout.matches)
            setFormSize(drag.size + (drag.stacked ? event.clientY : event.clientX) - drag.start);
    });
    divider.addEventListener('lostpointercapture', () => { drag = null; });
    divider.addEventListener('keydown', (event) =>
    {
        const { min, max } = dividerBounds();
        const stacked = stackedLayout.matches;
        const rect = formArea.getBoundingClientRect();
        const size = stacked ? rect.height : rect.width;
        switch (event.key)
        {
            case 'ArrowUp':
                if (!stacked) return;
                setFormSize(size - 16); break;
            case 'ArrowDown':
                if (!stacked) return;
                setFormSize(size + 16); break;
            case 'ArrowLeft':
                if (stacked) return;
                setFormSize(size - 16); break;
            case 'ArrowRight':
                if (stacked) return;
                setFormSize(size + 16); break;
            case 'Home': setFormSize(stacked ? min : max); break;
            case 'End': setFormSize(stacked ? max : min); break;
            default: return;
        }
        event.preventDefault();
    });
    const dividerObserver = new ResizeObserver(() =>
    {
        if (!layout.isConnected)
            dividerObserver.disconnect();
        else
            updateDividerAccessibility();
    });
    dividerObserver.observe(layout);
    dividerObserver.observe(formArea);
    updateDividerAccessibility();

    for (const icon of formArea.querySelectorAll<DemoHint>('jivs-demo-hint'))
    {
        const labels = findTopics(topicNames(icon, 'topic')).map((topic) =>
            topic.querySelector('h1')?.textContent?.trim() || topic.getAttribute('data-demo-topic'));
        icon.setAccessibleName(`Show documentation: ${ labels.join(', ') }`);
    }

    let selectedIcon: DemoHint | null = null;
    let selectedTopics: string[] = [];

    function showTopics(names: string[], activeButton: HTMLButtonElement): void
    {
        const visible = findTopics(names);
        for (const topic of topics.values())
        {
            topic.hidden = !visible.includes(topic);
            topic.classList.remove('demo-shell-topic-continuation');
        }
        for (const topic of visible.slice(1))
            topic.classList.add('demo-shell-topic-continuation');
        // Moving the original blocks preserves their highlighted code and any demo updates.
        topicList.append(...visible);
        documentation.scrollTop = 0;
        for (const button of [...standardButtons, selectedButton])
            button.setAttribute('aria-pressed', String(button === activeButton));
        selectedButton.hidden = activeButton !== selectedButton;
        selectedIcon?.setSelected(activeButton === selectedButton);
    }

    for (const button of standardButtons)
        button.addEventListener('click', () =>
        {
            showTopics(topicNames(button, 'data-demo-show-topic'), button);
        });
    selectedButton.addEventListener('click', () =>
    {
        showTopics(selectedTopics, selectedButton);
    });
    formArea.addEventListener('click', (event) =>
    {
        if (!(event.target instanceof Element))
            return;
        const icon = event.target.closest<DemoHint>('jivs-demo-hint');
        if (!icon || !formArea.contains(icon))
            return;
        const names = topicNames(icon, 'topic');
        findTopics(names);
        selectedIcon?.setSelected(false);
        selectedIcon = icon;
        selectedTopics = names;
        selectedButton.hidden = false;
        showTopics(names, selectedButton);
    });

    Prism.highlightAllUnder(topicList);
    const intro = standardButtons.find((button) => button.getAttribute('data-demo-show-topic') === 'intro')!;
    showTopics(['intro'], intro);
    return formArea;
}
