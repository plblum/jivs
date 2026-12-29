/**
 * Registers the payment dialog's field and form presentations at application startup.
 */
import type { IJivsServices } from '@plblum/jivs-engine/build/Interfaces/JivsServices';
import type { ValidationState } from '@plblum/jivs-engine/build/Interfaces/Validation';
import { ModelValidatorsValueHostName } from '@plblum/jivs-engine/build/ValueHosts/ModelValidatorsValueHost';
import { ColumnarErrorIndicatorContent } from '@plblum/jivs-dom/build/FieldPresentations/ErrorIndicatorContent/ColumnarErrorIndicatorContent';
import { PopupErrorMessageDisplayPresentation } from '@plblum/jivs-dom/build/FieldPresentations/PopupErrorMessageDisplayPresentation';
import { ValidationSummaryPresentation } from '@plblum/jivs-dom/build/FormPresentations/ValidationSummaryPresentation';
import { MessageFrame } from '@plblum/jivs-dom/build/Presentations_common/MessageFrame';
import { NotificationMessageFrame } from '@plblum/jivs-dom/build/Presentations_common/NotificationMessageFrame';
import { processorDeclined, processorFailure } from './expoPaymentSubmission';

//CAPTURE:payment-summary
const processorCodes = new Set([processorDeclined, processorFailure]);

// Show processor responses separately from field errors without changing the manager's issues.
// Registered as ExpoPaymentSummary by registerExpoPaymentPresentations at service startup.
class PaymentSummaryPresentation extends ValidationSummaryPresentation
{
    protected override applyCore(state: ValidationState): void
    {
        super.applyCore({
            ...state,
            issuesFound: state.issuesFound?.filter((issue) =>
                issue.errorCode !== undefined && processorCodes.has(issue.errorCode)) ?? null
        });
    }
}

// Show the notification only for field issues, not model-level processor responses.
// Registered as ExpoPaymentFieldSummary by registerExpoPaymentPresentations at service startup.
class PaymentFieldSummaryPresentation extends ValidationSummaryPresentation
{
    protected override applyCore(state: ValidationState): void
    {
        super.applyCore({
            ...state,
            issuesFound: state.issuesFound?.filter((issue) =>
                !!issue.valueHostName && issue.valueHostName !== ModelValidatorsValueHostName) ?? null
        });
    }
}

// Register the dialog's summaries and modal-aware field popup with the shared DOM services.
// registerExpoPaymentServices calls this once at application startup, before installing the form.
export function registerExpoPaymentPresentations(services: IJivsServices): void
{
    const factory = services.domServices.formPresentationFactory;
    // Show processor declines and failures below the buttons, using their summary messages.
    factory.register('ExpoPaymentSummary', (element) =>
        new PaymentSummaryPresentation(element, new MessageFrame({ useSummaryMessages: true }), {}));

    // For field issues, show one notification beside Cancel instead of listing individual messages.
    // Each field's popup supplies its detailed error message.
    factory.register('ExpoPaymentFieldSummary', (element) =>
        new PaymentFieldSummaryPresentation(element,
            new NotificationMessageFrame({
                contentHtml: 'Please fix the errors',
                contentHtmll10n: 'Expo.Validation.FixErrors'
            }), {}));

    // Show field errors in a popup inside the modal dialog, so it appears above the backdrop.
    // The popup opens on hover or focus as well as by activating the error indicator.
    services.domServices.fieldPresentationFactory.register('ExpoPaymentPopup', (element) =>
    {
        const dialog = element.closest('dialog')!;
        return new PopupErrorMessageDisplayPresentation(element,
            new ColumnarErrorIndicatorContent({
                column2Html: '', column3Html: '', column2Htmll10n: '', column3Htmll10n: ''
            }),
            new MessageFrame(),
            { placement: 'right-start', interactive: true, appendTo: () => dialog },
            { variationClasses: ['jivs-position-beside'], popupOnHover: true,
                popupOnHoverOverEditor: true, popupOnFocusInEditor: true });
    });
}
//ENDCAPTURE
