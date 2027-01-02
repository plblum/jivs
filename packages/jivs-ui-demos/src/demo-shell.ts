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
        // Keep the first line's indentation, as a section may start inside a block.
        return lines.map((line) => line.slice(indentation)).join('\n').replace(/^\s*\n/, '').trimEnd();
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
    const findTopicAnchor = (element: HTMLElement, topic: HTMLElement): HTMLElement | null =>
    {
        const anchor = element.dataset.demoTopicAnchor;
        return anchor ? topic.querySelector<HTMLElement>(`[id="${ CSS.escape(anchor) }"]`) : null;
    };
    for (const button of standardButtons)
    {
        const names = topicNames(button, 'data-demo-show-topic');
        if (names.length !== 1)
            throw new Error('A standard documentation button must name one topic.');
        findTopics(names);
    }
    for (const link of topicList.querySelectorAll<HTMLButtonElement>('button[data-demo-topic-link]'))
    {
        const names = topicNames(link, 'data-demo-topic-link');
        if (names.length !== 1)
            throw new Error('A documentation topic link must name one topic.');
        findTopics(names);
    }
    for (const icon of formArea.querySelectorAll<DemoHint>('jivs-demo-hint'))
    {
        const topic = findTopics(topicNames(icon, 'topic'))[0];
        if (icon.hasAttribute('data-demo-topic-anchor') && !findTopicAnchor(icon, topic))
            throw new Error(`Demo topic anchor "${ icon.dataset.demoTopicAnchor }" was not found in "${ topic.dataset.demoTopic }".`);
    }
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
    heading.className = 'demo-shell-titlebar';
    heading.textContent = 'Explore the code';
    buttons.classList.add('demo-shell-buttons');
    topicList.classList.add('demo-shell-topics');
    const topicRow = document.createElement('div');
    topicRow.className = 'demo-shell-topic-row';
    const topicViewport = document.createElement('div');
    topicViewport.id = 'demo-shell-topic-buttons';
    topicViewport.className = 'demo-shell-topic-viewport';
    topicViewport.append(...standardButtons);
    const previousTopics = document.createElement('button');
    previousTopics.type = 'button';
    previousTopics.className = 'demo-shell-topic-arrow';
    previousTopics.textContent = '◀';
    previousTopics.setAttribute('aria-label', 'Scroll topics left');
    previousTopics.setAttribute('aria-controls', topicViewport.id);
    previousTopics.hidden = true;
    const nextTopics = document.createElement('button');
    nextTopics.type = 'button';
    nextTopics.className = 'demo-shell-topic-arrow';
    nextTopics.textContent = '▶';
    nextTopics.setAttribute('aria-label', 'Scroll topics right');
    nextTopics.setAttribute('aria-controls', topicViewport.id);
    nextTopics.hidden = true;
    const selectedButton = document.createElement('button');
    selectedButton.type = 'button';
    selectedButton.textContent = 'i';
    selectedButton.setAttribute('aria-label', 'Return to selected topic and Info icon');
    selectedButton.title = 'Return to selected topic and Info icon';
    selectedButton.hidden = true;
    selectedButton.className = 'demo-shell-selected-topic';
    const selectedStatus = document.createElement('span');
    selectedStatus.setAttribute('role', 'status');
    topicRow.append(previousTopics, topicViewport, selectedButton, nextTopics);
    buttons.replaceChildren(topicRow, selectedStatus);
    const scrollTopButton = document.createElement('button');
    scrollTopButton.type = 'button';
    scrollTopButton.className = 'demo-shell-scroll-top';
    scrollTopButton.textContent = '⤒';
    scrollTopButton.setAttribute('aria-label', 'Scroll explorer to top');
    scrollTopButton.setAttribute('aria-controls', documentation.id);
    scrollTopButton.title = 'Scroll explorer to top';
    documentation.append(heading, buttons, topicList, scrollTopButton);
    layout.append(formArea, divider, documentation);
    const scrollSpace = document.createElement('div');
    scrollSpace.hidden = true;
    scrollSpace.setAttribute('aria-hidden', 'true');
    root.replaceChildren(layout, scrollSpace);

    const stackedLayout = window.matchMedia('(max-width: 64rem)');

    function updateExplorerControls(): void
    {
        if (!layout.isConnected)
        {
            window.removeEventListener('scroll', updateExplorerControls);
            window.removeEventListener('resize', updateExplorerControls);
            documentation.removeEventListener('scroll', updateExplorerControls);
            return;
        }
        const bounds = documentation.getBoundingClientRect();
        const left = Math.max(0, bounds.left);
        const right = Math.min(window.innerWidth, bounds.right);
        const top = Math.max(0, bounds.top);
        const bottom = Math.min(window.innerHeight, bounds.bottom);
        const hasRoom = right - left >= 60 && bottom - top >= 60;
        const needsScroll = documentation.scrollTop > 24 || Math.abs(bounds.top) > 24;
        scrollTopButton.classList.toggle('is-visible', hasRoom && needsScroll);
        if (hasRoom && needsScroll)
        {
            scrollTopButton.style.right = `${ window.innerWidth - right + 12 }px`;
            scrollTopButton.style.bottom = `${ window.innerHeight - bottom + 12 }px`;
        }
    }

    window.addEventListener('scroll', updateExplorerControls, { passive: true });
    window.addEventListener('resize', updateExplorerControls, { passive: true });
    documentation.addEventListener('scroll', updateExplorerControls, { passive: true });
    updateExplorerControls();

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
        {
            updateDividerAccessibility();
            updateExplorerControls();
        }
    });
    dividerObserver.observe(layout);
    dividerObserver.observe(formArea);
    dividerObserver.observe(documentation);
    updateDividerAccessibility();

    for (const icon of formArea.querySelectorAll<DemoHint>('jivs-demo-hint'))
    {
        const iconTopics = findTopics(topicNames(icon, 'topic'));
        const anchor = findTopicAnchor(icon, iconTopics[0]);
        const labels = iconTopics.map((topic, index) =>
            (index === 0 ? anchor?.textContent?.trim() : null) ||
            topic.querySelector('h1')?.textContent?.trim() || topic.getAttribute('data-demo-topic'));
        icon.setAccessibleName(`Show documentation: ${ labels.join(', ') }`);
    }

    let selectedIcon: DemoHint | null = null;
    let selectedTopics: string[] = [];
    let topicScrollFrame = 0;

    function stopTopicScroll(): void
    {
        cancelAnimationFrame(topicScrollFrame);
        topicScrollFrame = 0;
        window.removeEventListener('wheel', stopTopicScroll);
        window.removeEventListener('touchstart', stopTopicScroll);
        window.removeEventListener('pointerdown', stopTopicScroll);
        window.removeEventListener('keydown', stopTopicScroll);
    }

    const scrollTime = 1000;

    function animateTopicScroll(update: (progress: number) => void): void
    {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches)
        {
            update(1);
            return;
        }

        const started = performance.now();
        function scrollFrame(now: number): void
        {
            const progress = Math.min((now - started) / scrollTime, 1);
            update(1 - (1 - progress) ** 3);
            if (progress < 1)
                topicScrollFrame = requestAnimationFrame(scrollFrame);
            else
                stopTopicScroll();
        }
        window.addEventListener('wheel', stopTopicScroll, { passive: true });
        window.addEventListener('touchstart', stopTopicScroll, { passive: true });
        window.addEventListener('pointerdown', stopTopicScroll, { passive: true });
        window.addEventListener('keydown', stopTopicScroll);
        topicScrollFrame = requestAnimationFrame(scrollFrame);
    }

    function scrollExplorerToTop(): void
    {
        stopTopicScroll();
        const start = window.scrollY;
        const contentStart = documentation.scrollTop;
        const target = Math.max(0, start + documentation.getBoundingClientRect().top);
        const extra = Math.ceil(target - (document.documentElement.scrollHeight - window.innerHeight));
        if (extra > 0)
        {
            scrollSpace.style.height = `${ scrollSpace.offsetHeight + extra }px`;
            scrollSpace.hidden = false;
        }
        if (start !== target || contentStart !== 0)
            animateTopicScroll((progress) =>
            {
                documentation.scrollTo({ top: contentStart * (1 - progress), behavior: 'instant' });
                window.scrollTo({ top: start + (target - start) * progress, behavior: 'instant' });
            });
    }

    scrollTopButton.addEventListener('click', scrollExplorerToTop);

    function scrollToTopic(topic: HTMLElement, section?: HTMLElement): void
    {
        const heading = section ?? topic.querySelector<HTMLElement>('h1') ?? topic;
        let bounds = heading.getBoundingClientRect();
        const documentationBounds = documentation.getBoundingClientRect();
        if (bounds.bottom > documentationBounds.bottom)
        {
            documentation.scrollTop += bounds.bottom - documentationBounds.bottom;
            bounds = heading.getBoundingClientRect();
        }

        const start = window.scrollY;
        const target = Math.max(0, Math.min(start + bounds.top,
            document.documentElement.scrollHeight - window.innerHeight));
        if (start === target)
            return;
        animateTopicScroll((progress) =>
            window.scrollTo({ top: start + (target - start) * progress, behavior: 'instant' }));
    }

    function nearestScroll(start: number, itemStart: number, itemEnd: number,
        viewStart: number, viewEnd: number, max: number): number
    {
        const offset = itemStart < viewStart ? itemStart - viewStart :
            itemEnd > viewEnd ? itemEnd - viewEnd : 0;
        return Math.max(0, Math.min(start + offset, max));
    }

    function scrollToIcon(icon: DemoHint): void
    {
        if (!formArea.contains(icon) || !icon.getClientRects().length ||
            getComputedStyle(icon).visibility !== 'visible')
        {
            selectedStatus.textContent = 'The selected Info icon is not currently visible in the form.';
            return;
        }
        const iconBounds = icon.getBoundingClientRect();
        const formBounds = formArea.getBoundingClientRect();
        const formTop = formArea.scrollTop;
        const formLeft = formArea.scrollLeft;
        const targetFormTop = nearestScroll(formTop, iconBounds.top, iconBounds.bottom,
            formBounds.top + formArea.clientTop, formBounds.top + formArea.clientTop + formArea.clientHeight,
            formArea.scrollHeight - formArea.clientHeight);
        const targetFormLeft = nearestScroll(formLeft, iconBounds.left, iconBounds.right,
            formBounds.left + formArea.clientLeft, formBounds.left + formArea.clientLeft + formArea.clientWidth,
            formArea.scrollWidth - formArea.clientWidth);

        const top = window.scrollY;
        const left = window.scrollX;
        const verticalOffset = targetFormTop - formTop;
        const horizontalOffset = targetFormLeft - formLeft;
        const verticalMargin = Math.min(16, window.innerHeight / 4);
        const horizontalMargin = Math.min(16, window.innerWidth / 4);
        const targetTop = nearestScroll(top, iconBounds.top - verticalOffset, iconBounds.bottom - verticalOffset,
            verticalMargin, window.innerHeight - verticalMargin,
            document.documentElement.scrollHeight - window.innerHeight);
        const targetLeft = nearestScroll(left, iconBounds.left - horizontalOffset, iconBounds.right - horizontalOffset,
            horizontalMargin, window.innerWidth - horizontalMargin,
            document.documentElement.scrollWidth - window.innerWidth);
        if (formTop === targetFormTop && formLeft === targetFormLeft && top === targetTop && left === targetLeft)
            return;
        animateTopicScroll((progress) =>
        {
            formArea.scrollTo({
                top: formTop + (targetFormTop - formTop) * progress,
                left: formLeft + (targetFormLeft - formLeft) * progress,
                behavior: 'instant'
            });
            window.scrollTo({
                top: top + (targetTop - top) * progress,
                left: left + (targetLeft - left) * progress,
                behavior: 'instant'
            });
        });
    }

    let lastTopicInUrl: string | null = null;

    function updateTopicNavigation(): void
    {
        const gap = parseFloat(getComputedStyle(topicRow).columnGap);
        const available = topicRow.clientWidth - (selectedButton.hidden ? 0 : selectedButton.offsetWidth + gap);
        const overflow = topicViewport.scrollWidth > available + 1;
        previousTopics.hidden = !overflow;
        nextTopics.hidden = !overflow;
        previousTopics.disabled = topicViewport.scrollLeft <= 1;
        nextTopics.disabled = topicViewport.scrollLeft + topicViewport.clientWidth >= topicViewport.scrollWidth - 1;
    }

    function revealTopicButton(button: HTMLButtonElement): void
    {
        const viewport = topicViewport.getBoundingClientRect();
        const bounds = button.getBoundingClientRect();
        const target = nearestScroll(topicViewport.scrollLeft, bounds.left, bounds.right,
            viewport.left, viewport.right, topicViewport.scrollWidth - topicViewport.clientWidth);
        topicViewport.scrollTo({ left: target, behavior: 'instant' });
        updateTopicNavigation();
    }

    function scrollTopics(direction: -1 | 1): void
    {
        stopTopicScroll();
        const start = topicViewport.scrollLeft;
        const target = Math.max(0, Math.min(start + direction * topicViewport.clientWidth * 0.75,
            topicViewport.scrollWidth - topicViewport.clientWidth));
        if (start !== target)
            animateTopicScroll((progress) =>
                topicViewport.scrollTo({ left: start + (target - start) * progress, behavior: 'instant' }));
    }

    previousTopics.addEventListener('click', () => scrollTopics(-1));
    nextTopics.addEventListener('click', () => scrollTopics(1));
    topicViewport.addEventListener('scroll', updateTopicNavigation, { passive: true });
    let lastTopicViewportWidth = 0;
    const topicNavigationObserver = new ResizeObserver(() =>
    {
        if (!layout.isConnected)
            topicNavigationObserver.disconnect();
        else
        {
            updateTopicNavigation();
            const width = topicViewport.clientWidth;
            if (width !== lastTopicViewportWidth)
            {
                lastTopicViewportWidth = width;
                const activeButton = standardButtons.find((button) => button.getAttribute('aria-pressed') === 'true');
                if (activeButton)
                    revealTopicButton(activeButton);
            }
        }
    });
    topicNavigationObserver.observe(topicRow);
    topicNavigationObserver.observe(topicViewport);
    for (const button of standardButtons)
        topicNavigationObserver.observe(button);

    function updateTopicUrl(button: HTMLButtonElement | null): void
    {
        const url = new URL(window.location.href);
        if (button && standardButtons.includes(button))
            url.searchParams.set('topic', topicNames(button, 'data-demo-show-topic')[0]);
        else
            url.searchParams.delete('topic');
        lastTopicInUrl = url.searchParams.get('topic');
        if (url.href !== window.location.href)
            window.history.replaceState(window.history.state, '', url.href);
    }

    function showTopics(names: string[], activeButton: HTMLButtonElement | null, updateUrl = true): void
    {
        stopTopicScroll();
        selectedStatus.textContent = '';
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
        updateTopicNavigation();
        if (activeButton && standardButtons.includes(activeButton))
            revealTopicButton(activeButton);
        if (updateUrl)
            updateTopicUrl(activeButton);
    }

    function scrollToTopicAnchor(section: HTMLElement): void
    {
        documentation.scrollTop += section.getBoundingClientRect().top -
            documentation.getBoundingClientRect().top - documentation.clientTop;
    }

    for (const button of standardButtons)
        button.addEventListener('click', () =>
        {
            showTopics(topicNames(button, 'data-demo-show-topic'), button);
        });
    topicList.addEventListener('click', (event) =>
    {
        if (!(event.target instanceof Element))
            return;
        const link = event.target.closest<HTMLButtonElement>('button[data-demo-topic-link]');
        if (!link || !topicList.contains(link))
            return;
        const names = topicNames(link, 'data-demo-topic-link');
        const target = findTopics(names)[0];
        const button = standardButtons.find((item) =>
            topicNames(item, 'data-demo-show-topic')[0] === names[0]) ?? null;
        showTopics(names, button);
        // Optionally jump to a subsection of the topic, identified by its id.
        const section = findTopicAnchor(link, target);
        const heading = section ?? target.querySelector<HTMLElement>('h1') ?? target;
        if (!heading.hasAttribute('tabindex'))
            heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
        section?.scrollIntoView({ block: 'start' });
    });
    selectedButton.addEventListener('click', () =>
    {
        showTopics(selectedTopics, selectedButton);
        if (selectedIcon)
        {
            const section = findTopicAnchor(selectedIcon, findTopics(selectedTopics)[0]);
            if (section)
                scrollToTopicAnchor(section);
            scrollToIcon(selectedIcon);
        }
    });
    formArea.addEventListener('click', (event) =>
    {
        if (!(event.target instanceof Element))
            return;
        const icon = event.target.closest<DemoHint>('jivs-demo-hint');
        if (!icon || !formArea.contains(icon))
            return;
        const names = topicNames(icon, 'topic');
        const topic = findTopics(names)[0];
        selectedIcon?.setSelected(false);
        selectedIcon = icon;
        selectedTopics = names;
        selectedButton.hidden = false;
        showTopics(names, selectedButton);
        const section = findTopicAnchor(icon, topic);
        if (section)
            scrollToTopicAnchor(section);
        if (section || stackedLayout.matches)
            scrollToTopic(topic, section ?? undefined);
    });

    Prism.highlightAllUnder(topicList);
    const intro = standardButtons.find((button) => button.getAttribute('data-demo-show-topic') === 'intro')!;
    function restoreTopicFromUrl(): void
    {
        const requestedTopic = new URL(window.location.href).searchParams.get('topic');
        const initialButton = requestedTopic === null ? intro : standardButtons.find((button) =>
            topicNames(button, 'data-demo-show-topic')[0] === requestedTopic);
        if (!initialButton)
        {
            console.warn(`Unknown demo topic in URL: "${ requestedTopic }". Showing Intro.`);
            updateTopicUrl(null);
        }
        else
            lastTopicInUrl = requestedTopic;
        const button = initialButton ?? intro;
        showTopics(topicNames(button, 'data-demo-show-topic'), button, false);
    }
    restoreTopicFromUrl();
    window.addEventListener('popstate', () =>
    {
        if (new URL(window.location.href).searchParams.get('topic') !== lastTopicInUrl)
            restoreTopicFromUrl();
    });
    return formArea;
}
