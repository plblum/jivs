/** @jest-environment jsdom */
import type { IFieldValueHost } from '@plblum/jivs-engine/build/Interfaces/FieldValueHost';
import type { ValueHostValidationState } from '@plblum/jivs-engine/build/Interfaces/ValidatableValueHostBase';
import type { IssueFound } from '@plblum/jivs-engine/build/Interfaces/Validation';
import type { IValueHostsManager } from '@plblum/jivs-engine/build/Interfaces/ValueHostsManager';
import {
    ErrorMessageDisplayPresentationBase,
    ErrorMessageDisplayPresentationBaseOptions
} from '../../src/FieldPresentations/ErrorMessageDisplayPresentationBase';
import type { IJivsDomServices } from '../../src/Interfaces/JivsDomServices';
import { createMockJivsDomServices } from '../TestSupport/MockJivsDomServices';

class TestErrorMessageDisplayPresentation extends
    ErrorMessageDisplayPresentationBase<ErrorMessageDisplayPresentationBaseOptions>
{
    public eventCalls: Array<
        { name: 'remove' } |
        { name: 'apply', valueHost: IFieldValueHost, issuesFound: IssueFound[] }
    > = [];
    public initializedValueHosts: IFieldValueHost[] = [];

    public constructor(element: HTMLElement)
    {
        super(element);
    }

    protected override getGlobalOptions(): object | undefined
    {
        return undefined;
    }

    protected override applyIssuesFound(issuesFound: IssueFound[]): void
    {
        this.eventCalls.push({
            name: 'apply',
            valueHost: this.valueHost,
            issuesFound: issuesFound
        });
        super.applyIssuesFound(issuesFound);
    }

    protected override removeIssuesFound(): void
    {
        this.eventCalls.push({ name: 'remove' });
        super.removeIssuesFound();
    }

    public override init(valueHost: IFieldValueHost): void
    {
        this.initializedValueHosts.push(valueHost);
        super.init(valueHost);
    }
}

function createPresentation(): {
    presentation: TestErrorMessageDisplayPresentation;
    element: HTMLElement;
    valueHost: IFieldValueHost;
}
{
    let element = document.createElement('div');
    let presentation = new TestErrorMessageDisplayPresentation(element);
    let domServices: IJivsDomServices = createMockJivsDomServices();
    let valueHost = {
        valueHostsManager: { services: { domServices: domServices } } as unknown as IValueHostsManager
    } as IFieldValueHost;
    presentation.init(valueHost);
    return { presentation: presentation, element: element, valueHost: valueHost };
}

function createState(issuesFound?: IssueFound[] | null): ValueHostValidationState
{
    return {
        isValid: !issuesFound || issuesFound.length === 0,
        issuesFound: issuesFound
    } as ValueHostValidationState;
}

// Error-message displays provide a stable class contract and style the presentation element itself.
describe('ErrorMessageDisplayPresentationBase identity', () => {
    test('Adds the persistent display class and exposes the default issue-state class', () => {
        let { presentation, element } = createPresentation();

        expect(element.classList.contains('jivs-errormessagedisplay')).toBe(true);
        expect(presentation.hasIssuesClass).toEqual(['jivs-has-issues']);
    });
});

// apply() clears stale issue styling before adding it only when the current state has issues.
describe('ErrorMessageDisplayPresentationBase.apply', () => {
    test('Adds issue styling when issues are present and removes it on an empty state', () => {
        let { presentation, element, valueHost } = createPresentation();
        let issuesFound = [{ errorMessage: 'Invalid value' }] as IssueFound[];

        presentation.apply(createState(issuesFound));
        expect(element.classList.contains('jivs-has-issues')).toBe(true);
        expect(presentation.eventCalls).toEqual([
            { name: 'remove' },
            { name: 'apply', valueHost: valueHost, issuesFound: issuesFound }
        ]);

        presentation.apply(createState([]));
        expect(element.classList.contains('jivs-has-issues')).toBe(false);
        expect(presentation.eventCalls.slice(2)).toEqual([{ name: 'remove' }]);
    });

    test('Removes issue styling when issuesFound is null or undefined', () => {
        let { presentation, element } = createPresentation();
        presentation.apply(createState([{ errorMessage: 'Issue' }] as IssueFound[]));

        presentation.apply(createState(null));
        expect(element.classList.contains('jivs-has-issues')).toBe(false);

        presentation.apply(createState(undefined));
        expect(element.classList.contains('jivs-has-issues')).toBe(false);
        expect(presentation.eventCalls.map(call => call.name)).toEqual([
            'remove', 'apply', 'remove', 'remove'
        ]);
    });

    test('Removes previously added issue styling before applying the next non-empty issue set', () => {
        let { presentation, element } = createPresentation();
        presentation.apply(createState([{ errorMessage: 'First' }] as IssueFound[]));
        presentation.apply(createState([{ errorMessage: 'Second' }] as IssueFound[]));

        expect(element.classList.contains('jivs-has-issues')).toBe(true);
        expect(presentation.eventCalls.map(call => call.name)).toEqual([
            'remove', 'apply', 'remove', 'apply'
        ]);
    });
});

// Initialization happens before validation updates and is not repeated by apply().
describe('ErrorMessageDisplayPresentationBase value-host initialization', () => {
    test('Initializes with the host before apply and does not reinitialize on validation updates', () => {
        let { presentation, valueHost } = createPresentation();

        expect(presentation.initializedValueHosts).toEqual([valueHost]);
        presentation.apply(createState([]));
        presentation.apply(createState([]));

        expect(presentation.initializedValueHosts).toEqual([valueHost]);
    });
});
