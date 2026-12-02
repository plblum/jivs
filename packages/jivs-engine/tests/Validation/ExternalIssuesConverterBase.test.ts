import { ErrorMessagesService } from '../../src/Services/ErrorMessagesService';
import { IValueHostsManager } from '../../src/Interfaces/ValueHostsManager';
import { IssueFound } from '../../src/Interfaces/Validation';
import { JivsEnvironment } from '../../src/Interfaces/JivsServices';
import { createJivsServicesForTesting } from '../../src/Support/createJivsServicesForTesting';
import { TestingLoggingService } from '../../src/Support/TestingLoggingService';
import { ExternalIssuesConverterBase } from '../../src/Validation/ExternalIssuesConverterBase';
import { ValueHostsManager } from '../../src/Validation/ValueHostsManager';

/**
 * Passes IssueFound-shaped objects through the base class so its cleanup behavior can be verified.
 */
class TestExternalIssuesConverter extends ExternalIssuesConverterBase {
    protected override toIssuesFound(externalError: string | unknown | object): IssueFound[] {
        if (Array.isArray(externalError))
            return externalError as IssueFound[];
        return [externalError as IssueFound];
    }
}

/**
 * Creates a real manager and services for one environment.
 * @param environment The runtime environment used by the converter.
 */
function setupExternalIssuesConverter(environment: JivsEnvironment = JivsEnvironment.DOM): {
    valueHostsManager: ValueHostsManager,
    converter: TestExternalIssuesConverter,
    services: ReturnType<typeof createJivsServicesForTesting>
} {
    let services = createJivsServicesForTesting({ environment });
    let valueHostsManager = new ValueHostsManager({ services, valueHostConfigs: [] });
    valueHostsManager.behaviors.activeCultureId = 'en';
    let converter = new TestExternalIssuesConverter();
    return { valueHostsManager, converter, services };
}

// Converted issues must use localized messages when available and preserve supplied text otherwise.
describe('ExternalIssuesConverterBase.convert message localization', () => {
    test('replaces messages from the error code and preserves custom messages when no localization exists', () => {
        let setup = setupExternalIssuesConverter();
        let messages = setup.services.errorMessagesService as ErrorMessagesService;
        messages.registerErrorMessage('LocalizedCode', null, { en: '<localized & error>' });
        messages.registerSummaryMessage('LocalizedCode', null, { en: 'Summary "localized"' });
        let externalIssues: IssueFound[] = [
            {
                errorCode: 'LocalizedCode',
                errorMessage: 'Original error',
                summaryMessage: 'Original summary'
            },
            {
                errorCode: 'UnregisteredCode',
                errorMessage: '<custom & error>',
                summaryMessage: 'Summary "custom"'
            }
        ];

        let converted = setup.converter.convert(externalIssues, setup.valueHostsManager);

        expect(converted).toBe(externalIssues);
        expect(converted).toEqual([
            {
                errorCode: 'LocalizedCode',
                errorMessage: '&lt;localized &amp; error&gt;',
                summaryMessage: 'Summary &quot;localized&quot;'
            },
            {
                errorCode: 'UnregisteredCode',
                errorMessage: '&lt;custom &amp; error&gt;',
                summaryMessage: 'Summary &quot;custom&quot;'
            }
        ]);
        expect((setup.services.loggingService as TestingLoggingService).captured).toEqual([]);
    });
});

// Client conversion encodes both messages once; Server conversion leaves them as plain text.
describe('ExternalIssuesConverterBase.convert environment handling', () => {
    test('encodes in DOM and All environments and leaves Server messages unchanged', () => {
        let cases: Array<[JivsEnvironment, string]> = [
            [JivsEnvironment.DOM, '&lt;error&gt; &amp; &quot;'],
            [JivsEnvironment.All, '&lt;error&gt; &amp; &quot;'],
            [JivsEnvironment.Server, '<error> & "']
        ];

        for (let [environment, expectedMessage] of cases) {
            let setup = setupExternalIssuesConverter(environment);
            let issue: IssueFound = {
                errorMessage: '<error> & "',
                summaryMessage: '<summary> & "'
            };

            let converted = setup.converter.convert(issue, setup.valueHostsManager);

            expect(converted).toEqual([{
                errorMessage: expectedMessage,
                summaryMessage: environment === JivsEnvironment.Server
                    ? '<summary> & "'
                    : '&lt;summary&gt; &amp; &quot;'
            }]);
            expect(converted[0]).toBe(issue);
            expect((setup.services.loggingService as TestingLoggingService).captured).toEqual([]);
        }
    });

    test('does not alter empty messages and returns an empty conversion result unchanged', () => {
        let setup = setupExternalIssuesConverter();
        let issue: IssueFound = { errorMessage: '', summaryMessage: '' };

        let convertedIssue = setup.converter.convert(issue, setup.valueHostsManager);
        let convertedEmptyList = setup.converter.convert([], setup.valueHostsManager);

        expect(convertedIssue).toEqual([{ errorMessage: '', summaryMessage: '' }]);
        expect(convertedIssue[0]).toBe(issue);
        expect(convertedEmptyList).toEqual([]);
        expect((setup.services.loggingService as TestingLoggingService).captured).toEqual([]);
    });
});
