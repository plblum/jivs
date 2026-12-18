export interface DemoSubmitOption
{
    value: string;
    label: string;
}

export interface DemoSplitSubmitOptions
{
    normalLabel?: string;
    normalValue?: string;
    alternatives: DemoSubmitOption[];
}

export interface DemoSplitSubmitControl
{
    element: HTMLDivElement;
    details: HTMLDetailsElement;
}

export function createSplitSubmitControl(options: DemoSplitSubmitOptions): DemoSplitSubmitControl
{
    const element = document.createElement('div');
    element.className = 'demo-split-submit';

    const normal = document.createElement('button');
    normal.type = 'submit';
    normal.value = options.normalValue ?? 'normal';
    normal.textContent = options.normalLabel ?? 'Submit';

    const details = document.createElement('details');
    details.className = 'demo-split-submit-options';

    const summary = document.createElement('summary');
    summary.setAttribute('aria-label', 'More submit options');
    const arrow = document.createElement('span');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '\u25be';
    summary.append(arrow);

    const menu = document.createElement('div');
    menu.className = 'demo-split-submit-menu';
    for (const alternative of options.alternatives)
    {
        const button = document.createElement('button');
        button.type = 'submit';
        button.value = alternative.value;
        button.textContent = alternative.label;
        menu.append(button);
    }

    details.append(summary, menu);
    element.append(normal, details);

    element.addEventListener('click', (event) =>
    {
        if (event.target instanceof HTMLButtonElement)
            details.open = false;
    });

    return { element, details };
}

export function mountSplitSubmitControl(
    host: HTMLElement,
    options: DemoSplitSubmitOptions
): DemoSplitSubmitControl
{
    const control = createSplitSubmitControl(options);
    host.replaceWith(control.element);
    return control;
}
