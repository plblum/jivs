import { JivsEnvironment } from '../../src/Interfaces/JivsServices';
import { ErrorMessagesService } from '../../src/Services/ErrorMessagesService';
import { createJivsServicesForTesting } from '../../src/Support/createJivsServicesForTesting';
import { ErrorIssuesConverter } from '../../src/Validation/ErrorIssuesConverter';
import { ValueHostsManager } from '../../src/Validation/ValueHostsManager';

/**
 * Creates a converter and a manager with real services for the selected environment.
 */
function setupErrorIssuesConverter(environment: JivsEnvironment = JivsEnvironment.DOM)
{
    let services = createJivsServicesForTesting({ environment });
    let valueHostsManager = new ValueHostsManager({ services, valueHostConfigs: [] });
    valueHostsManager.behaviors.activeCultureId = 'en';
    let testItem = new ErrorIssuesConverter();
    return { services, valueHostsManager, testItem };
}

// Error details must not reach users, regardless of the shape or number of external errors.
describe('ErrorIssuesConverter.convert error replacement', () => {
    test('replaces errors, strings, objects, and arrays with one default issue', () => {
        let { valueHostsManager, testItem } = setupErrorIssuesConverter();
        let externalErrors: Array<string | unknown[] | object> = [
            new Error('Private error detail'),
            'Private error detail',
            '',
            { message: 'Private error detail', errorCode: 'PrivateCode' },
            [new Error('First private detail'), 'Second private detail'],
            []
        ];

        for (let externalError of externalErrors) {
            expect(testItem.convert(externalError, valueHostsManager)).toEqual([{
                errorCode: 'OperationalFailure',
                errorMessage: 'An unexpected error occurred. Please try again later.'
            }]);
        }
    });

    test('uses the current manager settings for each conversion', () => {
        let setup = setupErrorIssuesConverter();
        let otherSetup = setupErrorIssuesConverter();
        setup.services.settings.submissionWorkflow.failureErrorCode = 'SaveUnavailable';
        setup.services.settings.submissionWorkflow.failureErrorMessage = 'Please retry saving.';
        otherSetup.services.settings.submissionWorkflow.failureErrorCode = 'OtherFailure';
        otherSetup.services.settings.submissionWorkflow.failureErrorMessage = 'Please contact support.';

        expect(setup.testItem.convert(new Error('Private'), setup.valueHostsManager)).toEqual([{
            errorCode: 'SaveUnavailable',
            errorMessage: 'Please retry saving.'
        }]);
        expect(setup.testItem.convert(new Error('Private'), otherSetup.valueHostsManager)).toEqual([{
            errorCode: 'OtherFailure',
            errorMessage: 'Please contact support.'
        }]);

        setup.services.settings.submissionWorkflow.failureErrorMessage = 'Retry later.';
        expect(setup.testItem.convert(new Error('Private'), setup.valueHostsManager)).toEqual([{
            errorCode: 'SaveUnavailable',
            errorMessage: 'Retry later.'
        }]);
    });
});

// The configured code must flow into the inherited localization and HTML cleanup.
describe('ErrorIssuesConverter.convert localized messages', () => {
    test('localizes the configured code and encodes the resulting messages for the DOM', () => {
        let { services, valueHostsManager, testItem } = setupErrorIssuesConverter();
        services.settings.submissionWorkflow.failureErrorCode = 'SaveUnavailable';
        services.settings.submissionWorkflow.failureErrorMessage = 'Fallback message';
        let messages = services.errorMessagesService as ErrorMessagesService;
        messages.registerErrorMessage('SaveUnavailable', null, { en: '<Try & again>' });
        messages.registerSummaryMessage('SaveUnavailable', null, { en: 'Save "failed"' });

        expect(testItem.convert(new Error('Private detail'), valueHostsManager)).toEqual([{
            errorCode: 'SaveUnavailable',
            errorMessage: '&lt;Try &amp; again&gt;',
            summaryMessage: 'Save &quot;failed&quot;'
        }]);
    });
});
