/* eslint-disable @typescript-eslint/naming-convention */
/* eslint-disable @typescript-eslint/no-confusing-void-expression */
/* eslint-disable @typescript-eslint/no-unused-vars */

/**
 * COPIED FROM starter_code/configureJivsDom.ts and edited for the jivs-ui-demos site.
 * This is intentionally a diverging copy, as any real Jivs-consuming app would own its copy.
 * Changes to the original are NOT applied automatically. Port them by hand when they matter.
 * Demo edits are marked with "DEMO:".
 *
 * >> WHEN USING JIVS-DOM AND JIVS-SIMPLEDOM, ADD THIS ENTIRE FILE TO YOUR APP. <<
 * 
 * It contains the configureJivsDom() function which you will use to 
 * create and configure the JivsDomServices object, and to attach it as a service of
 * the JivsServices object.
 * Call it from the createJivsServices() function or wherever you set up your JivsServices instance.
 * 
 * It has extensive configuration options. Many have defaults.
 * 
 * Valuable info:
 * - JivsDomServices is stateless. You can create a single instance for your entire multi-threaded app as it starts up if you like.
 * - Many services support lazy loading
 */

import { IJivsServices } from '@plblum/jivs-engine/build/Interfaces/JivsServices';
import { JivsDomServicesInstaller } from '@plblum/jivs-dom/build/Services/JivsDomServicesInstaller';
import { IJivsDomServices } from '@plblum/jivs-dom/build/Interfaces/JivsDomServices';
import { IPresentationFactory } from '@plblum/jivs-dom/build/Interfaces/Presentations_common';
import { IFieldPresentation } from '@plblum/jivs-dom/build/Interfaces/FieldPresentations';
import { IFormPresentation } from '@plblum/jivs-dom/build/Interfaces/FormPresentations';
import { IEditorAdapterDefinitionFactory } from '@plblum/jivs-dom/build/Interfaces/EditorAdapterDefinitions';
import { TextInputPresentation } from '@plblum/jivs-dom/build/FieldPresentations/TextInputPresentation';
import { CheckboxPresentation } from '@plblum/jivs-dom/build/FieldPresentations/CheckboxPresentation';
import { RadioButtonsPresentation } from '@plblum/jivs-dom/build/FieldPresentations/RadioButtonsPresentation';
import { SelectPresentation } from '@plblum/jivs-dom/build/FieldPresentations/SelectPresentation';
import { TextAreaPresentation } from '@plblum/jivs-dom/build/FieldPresentations/TextAreaPresentation';
import { FileInputPresentation } from '@plblum/jivs-dom/build/FieldPresentations/FileInputPresentation';
import { WrappedTextInputPresentation } from '@plblum/jivs-dom/build/FieldPresentations/WrappedTextInputPresentation';
import { WrappedCheckboxPresentation } from '@plblum/jivs-dom/build/FieldPresentations/WrappedCheckboxPresentation';
import { WrappedRadioButtonsPresentation } from '@plblum/jivs-dom/build/FieldPresentations/WrappedRadioButtonsPresentation';
import { WrappedSelectPresentation } from '@plblum/jivs-dom/build/FieldPresentations/WrappedSelectPresentation';
import { WrappedTextAreaPresentation } from '@plblum/jivs-dom/build/FieldPresentations/WrappedTextAreaPresentation';
import { WrappedFileInputPresentation } from '@plblum/jivs-dom/build/FieldPresentations/WrappedFileInputPresentation';
import { PlaceholderPresentation } from '@plblum/jivs-dom/build/FieldPresentations/PlaceholderPresentation';
import { LabelPresentation } from '@plblum/jivs-dom/build/FieldPresentations/LabelPresentation';
import { SelfNamingLabelPresentation } from '@plblum/jivs-dom/build/FieldPresentations/SelfNamingLabelPresentation';
import { RequiredIndicatorPresentation } from '@plblum/jivs-dom/build/FieldPresentations/RequiredIndicatorPresentation';
import { FieldContainerPresentation } from '@plblum/jivs-dom/build/FieldPresentations/FieldContainerPresentation';
import { ElementRole } from '@plblum/jivs-dom/build/Interfaces/Types';
import { PopupErrorMessageDisplayPresentation, PopupErrorMessageDisplayPresentationOptions } from '@plblum/jivs-dom/build/FieldPresentations/PopupErrorMessageDisplayPresentation';
import { MessageFrame } from '@plblum/jivs-dom/build/Presentations_common/MessageFrame';
import { IconMessageFrame } from '@plblum/jivs-dom/build/Presentations_common/IconMessageFrame';
import { HeaderFooterMessageFrame } from '@plblum/jivs-dom/build/Presentations_common/HeaderFooterMessageFrame';
import { InlineErrorMessageDisplayPresentation, InlineErrorMessageDisplayPresentationOptions } from '@plblum/jivs-dom/build/FieldPresentations/InlineErrorMessageDisplayPresentation';
import { ColumnarErrorIndicatorContent, ColumnarErrorIndicatorContentOptions } from '@plblum/jivs-dom/build/FieldPresentations/ErrorIndicatorContent/ColumnarErrorIndicatorContent';
import { IconMessageFrameOptions } from '@plblum/jivs-dom/build/Presentations_common/IconMessageFrame';
import { HeaderFooterMessageFrameOptions } from '@plblum/jivs-dom/build/Presentations_common/HeaderFooterMessageFrame';
import { InputAdapterDefinition } from '@plblum/jivs-dom/build/EditorAdapterDefinitions/InputAdapterDefinition';
import { CheckboxAdapterDefinition } from '@plblum/jivs-dom/build/EditorAdapterDefinitions/CheckboxAdapterDefinition';
import { RadioButtonsAdapterDefinition } from '@plblum/jivs-dom/build/EditorAdapterDefinitions/RadioButtonsAdapterDefinition';
import { FileInputAdapterDefinition } from '@plblum/jivs-dom/build/EditorAdapterDefinitions/FileInputAdapterDefinition';
import { TextAreaAdapterDefinition } from '@plblum/jivs-dom/build/EditorAdapterDefinitions/TextAreaAdapterDefinition';
import { SelectAdapterDefinition } from '@plblum/jivs-dom/build/EditorAdapterDefinitions/SelectAdapterDefinition';
import { PlaceholderAdapterDefinition } from '@plblum/jivs-dom/build/EditorAdapterDefinitions/PlaceholderAdapterDefinition';
import { WrappedInputAdapterDefinition } from '@plblum/jivs-dom/build/EditorAdapterDefinitions/WrappedInputAdapterDefinition';
import { WrappedCheckboxAdapterDefinition } from '@plblum/jivs-dom/build/EditorAdapterDefinitions/WrappedCheckboxAdapterDefinition';
import { WrappedRadioButtonsAdapterDefinition } from '@plblum/jivs-dom/build/EditorAdapterDefinitions/WrappedRadioButtonsAdapterDefinition';
import { WrappedFileInputAdapterDefinition } from '@plblum/jivs-dom/build/EditorAdapterDefinitions/WrappedFileInputAdapterDefinition';
import { WrappedTextAreaAdapterDefinition } from '@plblum/jivs-dom/build/EditorAdapterDefinitions/WrappedTextAreaAdapterDefinition';
import { WrappedSelectAdapterDefinition } from '@plblum/jivs-dom/build/EditorAdapterDefinitions/WrappedSelectAdapterDefinition';
import { ValidationSummaryPresentation, ValidationSummaryPresentationOptions }
    from '@plblum/jivs-dom/build/FormPresentations/ValidationSummaryPresentation';
import { AriaService } from '@plblum/jivs-dom/build/Aria/AriaService';
import { EditorAriaStaticUpdater } from '@plblum/jivs-dom/build/Aria/EditorAriaStaticUpdater';
import { PopupErrorMessageDisplayStaticUpdater } from '@plblum/jivs-dom/build/Aria/PopupErrorMessageDisplayStaticUpdater';
import { RequiredIndicatorAriaStaticUpdater } from '@plblum/jivs-dom/build/Aria/RequiredIndicatorAriaStaticUpdater';
import { ValidationSummaryAriaStaticUpdater } from '@plblum/jivs-dom/build/Aria/ValidationSummaryAriaStaticUpdater';
import { WrappedRadioButtonsAriaStaticUpdater } from '@plblum/jivs-dom/build/Aria/WrappedRadioButtonsAriaStaticUpdater';
import { HiddenErrorMessagesAriaValidationStateUpdater } from '@plblum/jivs-dom/build/Aria/HiddenErrorMessagesAriaValidationStateUpdater';
import { EditorAriaValidationStateUpdater } from '@plblum/jivs-dom/build/Aria/EditorAriaValidationStateUpdater';
import { HiddenErrorMessagesAriaStaticUpdater } from '@plblum/jivs-dom/build/Aria/HiddenErrorMessagesAriaStaticUpdater';
import { TargetErrorMessageDisplayPresentation, TargetErrorMessageDisplayPresentationOptions } from '@plblum/jivs-dom/build/FieldPresentations/TargetErrorMessageDisplayPresentation';
import { CompositeFieldPresentation } from '@plblum/jivs-dom/build/FieldPresentations/CompositeFieldPresentation';
import { TippyPopupMechanism, type TippyPopupOptions } from '@plblum/jivs-dom-tippy/build/index';
import { SubmitButtonPresentation, SubmitButtonPresentationOptions } from '@plblum/jivs-dom/build/FormPresentations/SubmitButtonPresentation';
import { defaultLocalizeTextPresentationName, LocalizeTextPresentation } from '@plblum/jivs-dom/build/FormPresentations/LocalizeTextPresentation';

// eslint-disable @typescript-eslint/naming-convention

new JivsDomServicesInstaller();  // install the domServices service property on JivsServices

/** Your preferences in one place */
const iconInErrorMessages = '&#9888;'; // ⚠ = '&#9888;'
//   const iconInErrorMessages = '&#x2716;'; // ✖ = '&#x2716;'
const toggleIconInErrorMessages = '&#8250;'; // › = '&#8250;'

/**
 * Call from createJivsServices() or wherever you set up your JivsServices instance.
 * The object itself is already attached to the JivsServices instance as the domServices property
 * by the call above to new JivsDomServicesInstaller().
 * @param jivsServices 
 * @returns 
 */
//CAPTURE:services-jivs-dom
export function configureJivsDom(jivsServices: IJivsServices):void {
    // Implementation for creating and configuring JivsDomServices goes here
    const domServices = jivsServices.domServices;

    // ARIA Service
    // The service is optional. It is enabled here. Just comment out the following line if you don't want it.
    registerAriaService(domServices);
    //ENDCAPTURE

    // Popup Mechanism
    // Supports popup error messages. Set up in order to use PopupErrorMessageDisplayPresentation.
    // The Popup Mechanism is available in a separate library, such as jivs-dom-tippy for Tippy.js integration.
    // NOTE: Must execute before registerFieldPresentations
    // DEMO: Tippy.js popup mechanism. Must be assigned before registerFieldPresentations runs (it is lazy).
    domServices.popupMechanism = new TippyPopupMechanism();

    //CAPTURE:services-jivs-dom
    // Use registerFieldPresentations to configure the appearance of errors, editors, labels, and more.
    domServices.fieldPresentationFactory.lazyRegistration(
        (factory) => registerFieldPresentations(factory, domServices));    
    
    // Use registerFormPresentations to configure the appearance of validation summaries.
    domServices.formPresentationFactory.lazyRegistration(
        (factory) => registerFormPresentations(factory, domServices));

    // "editors" are anything that the user interacts with to supply a value to your model.
    // If you are using a great library of editors, you'll need to wire up EditorAdapterDefinitions for them.
    // We've already wired up the standard HTML form controls: input, select, and textarea.
    domServices.editorAdapterDefinitionFactory.lazyRegistration(registerEditorAdapterDefinitions);
}
//ENDCAPTURE

/**
 * Field Presentations adjust CSS styles based on the validation state of the field.
 * They support editors, labels, Error Message Displays, field containers, and required indicators.
 * Error Message Displays use the field presentation to generate HTML content that 
 * displays the error messages.
 * 
 * The FieldPresentation classes are highly customizable and we expect you to
 * adjust existing registrations or create variations of them.
 * 
 * Field Presentations are each given a unique key when registered with the factory.
 * Use that same key to specify them.
 * For example, here are two variations of the TextInputPresentation (for input type='text'):
 * factory.register('TextInput', (element) => new TextInputPresentation(element)); // our default
 * factory.register('TextInput+Indicator', 
 *    (element) => new TextInputPresentation(element, {
 *        requiredClassEnabled: true,
 *        variationClasses: 'commandingEditor' // CSS class you created
 *      })); // our default
 * 
 * Our factory already has default field presentations registered
 * for input editors, labels, error message displays, field containers, and required indicators,
 * with their default options. It also supports the all editors within a wrapper (a containing tag)
 * where the CSS style is applied to the wrapper element rather than the individual editors.
 * 
 * Finally, the factory retains a default for each role (editor, label, error, container, required)
 * which you can replace.
 * factory.setDefaultPresentationName(ElementRole.label, 'labelAbove');
 * @param domServices 
 */
function registerFieldPresentations(factory: IPresentationFactory<IFieldPresentation>,
    domServices: IJivsDomServices): void
{
    let options = domServices.options;  // setup globals for many options. Shown in use later in this section.
    
    // FYI: this function is lazy loaded.
    //CAPTURE:field-elements-default-presentations
    // The presentation used when an element has no data-jivs-presentation attribute
    factory.setDefaultPresentationName(ElementRole.editor, 'inputEditor');
    factory.setDefaultPresentationName(ElementRole.label, 'Label');
    factory.setDefaultPresentationName(ElementRole.required, 'RequiredIndicator');
    factory.setDefaultPresentationName(ElementRole.container, 'FieldContainer');
    factory.setDefaultPresentationName(ElementRole.error, 'InlineError');
    //ENDCAPTURE

    // EDITORS
    // DEMO: the editor adapter definitions return the library's default presentation names,
    // so these must match them (the original starter code used different names).
    factory.register('inputEditor', (element) => new TextInputPresentation(element as HTMLInputElement));
    factory.register('checkboxEditor', (element) => new CheckboxPresentation(element as HTMLInputElement));
    factory.register('radiobuttonsEditor', (element) => new RadioButtonsPresentation(element as HTMLInputElement));
    factory.register('selectEditor', (element) => new SelectPresentation(element as HTMLSelectElement));
    factory.register('textareaEditor', (element) => new TextAreaPresentation(element as HTMLTextAreaElement));
    factory.register('fileInputEditor', (element) => new FileInputPresentation(element as HTMLInputElement));
    factory.register('wrappedInputEditor', (element) => new WrappedTextInputPresentation(element));
    factory.register('wrappedCheckboxEditor', (element) => new WrappedCheckboxPresentation(element));
    factory.register('wrappedRadioButtonsEditor', (element) => new WrappedRadioButtonsPresentation(element));
    factory.register('wrappedSelectEditor', (element) => new WrappedSelectPresentation(element));
    factory.register('wrappedTextAreaEditor', (element) => new WrappedTextAreaPresentation(element));
    factory.register('wrappedFileInputEditor', (element) => new WrappedFileInputPresentation(element));
    factory.register('placeholderEditor', (element) => new PlaceholderPresentation(element));

    // LABELS, REQUIRED INDICATORS, AND CONTAINERS
    factory.register('Label', (element) => new LabelPresentation(element));
    factory.register('SelfNamingLabel', (element) => new SelfNamingLabelPresentation(element));
    factory.register('RequiredIndicator', (element) => new RequiredIndicatorPresentation(element));
    factory.register('FieldContainer', (element) => new FieldContainerPresentation(element));

    // DEMO:
    factory.register('inputEditorValidated', (element) =>
        new TextInputPresentation(element as HTMLInputElement, {
            validatedClassEnabled: true
        }));
    factory.register('inputEditorValidatedCorrected', (element) =>
        new TextInputPresentation(element as HTMLInputElement, {
            validatedClassEnabled: true,
            correctedClassEnabled: true
        }));
    factory.register('LabelValidated', (element) =>
        new LabelPresentation(element, {
            validatedClassEnabled: true
        }));
    factory.register('LabelValidatedCorrected', (element) =>
        new LabelPresentation(element, {
            validatedClassEnabled: true,
            correctedClassEnabled: true
        }));

    // ERROR MESSAGE DISPLAYS
    /*  Error Message Displays are more complex, as they have several components,
     * each supported by other HTML generating classes, and numerous options.
     * The components are:
     * 1. The tag you add to the page to anchor the error messages.
     *    ErrorMessageDisplayPresentation subclasses customizes that tag
     *    and gathers together the other parts through its constructor.
     *    - InlineErrorMessageDisplayPresentation is where errors are shown inline.
     *    - PopupErrorMessageDisplayPresentation is where errors are shown in a popup.
     * 
     * 2. The Message Frame, which provides the content around the Message Content component.
     *    Here you typically find headers, icons, and other decorative elements.
     *    - MessageFrame is just a single tag wrapped around the Message Content.
     *    - IconMessageFrame places an icon to the side of the Message Content.
     *    - HeaderFooterMessageFrame includes an optional localized header and footer 
     *      around the Message Content.
     * 
     * 3. The Message Content, which contains the actual error message HTML.
     *    IssuesFoundFormatterService generates just the Message Content, either as a single
     *    span for a single issue or a ul containing li elements for multiple issues.
     *
     * 4. Popup only: The Popup Container, which is the outermost tag for the popup variant of the Error Message Display.
     *    It is generated, styled, positioned and managed by a popup library.
     *    It gets its content from the Message Frame and Message Content.
     * 
     * 5. Popup only: Error Indicator Content, which is used as the content for 
     *    PopupErrorMessageDisplayPresentation to create the visual indicator for errors, such as an icon or badge.
     *    - ColumnarErrorIndicatorContent provides one or more columns, that can display icons and text.        
     */

    /* Setup the Message Frame (wraps the Message Content with optional headers, footers, and icons)
        
        MessageFrame: no header, footer, or icon. Just the Message Content.
        <div class="jivs-messageframe">
            <!-- Message Content goes here -->
        </div>

        const messageFrame = new MessageFrame({
            messagesLimit: 0 // limit for the number of messages, 0 means no limit. Can set globally
        });

        HeaderFooterMessageFrame: includes an optional localized header and footer around the Message Content.
        <div class="jivs-headerfootermessageframe">
            <div class="jivs-header">
                <!-- Header Content goes here -->
            </div>
            <div class="jivs-messagecontent">
                <!-- Message Content goes here -->
            </div>
            <div class="jivs-footer">
                <!-- Footer Content goes here -->
            </div>
        </div>

        const messageFrame = new HeaderFooterMessageFrame({
            headerHtml: 'header in HTML', // Can set globally
            footerHtml: 'footer in HTML', // Can set globally
            headerHtmll10n: 'localization key for headerHtml', // setup in ErrorMessagesService. Can set globally
            footerHtmll10n: 'localization key for footerHtml', // setup in ErrorMessagesService. Can set globally
            messagesLimit: 0, // limit for the number of messages, 0 means no limit. Can set globally
            outerClasses: [] // array of additional CSS classes to apply to <div class="jivs-headerfootermessageframe">
        });

        IconMessageFrame: includes an icon alongside the Message Content.
        <div class="jivs-iconmessageframe">
            <div class='jivs-column1'>
                <!-- Icon element goes here - determined by options -->
            </div>
            <div class='jivs-column2'>
                 <!-- Message Content goes here -->
            </div>
        </div>

        new IconMessageFrame({
            iconContent: 'icon in HTML', // set to supply HTML as the content. Can set globally
            imageSrc: 'image source URL', // set include an img tag with this url. Can set globally
            headerHtml: 'header in HTML', // optional. Can set globally
            headerHtmll10n: 'localization key for headerHtml', // setup in ErrorMessagesService. Can set globally
            messagesLimit: 0, // limit for the number of messages, 0 means no limit. Can set globally
            outerClasses: [] // array of additional CSS classes to apply to <div class="jivs-iconmessageframe">
        });

    */
    
    /**
     * We provide examples of all 3 Message Frames and suitable options.
     * Please create their instance within the register() command because each Message Frame instance
     * is specific to the created Presentation.
     */

    // IconMessageFrame options assigned globally
    options.iconMessageFrame.iconContent = iconInErrorMessages; // The "Warning" symbol: ⚠; Alternative suggestion: ✖ = '&#x2716;'
    // options.headerHtml = 'Please fix the errors';
    // options.headerHtmll10n = 'ErrorMessageHeader'; // suggested localization key. Set it up with the ErrorMessagesService

    // IconMessageFrame options assigned locally, overrides global options if needed
    const iconMFOptions: IconMessageFrameOptions = {
        // same properties as on options.iconMessageFrame
    };

    // HeaderFooterMessageFrame options assigned globally
    options.headerFooterMessageFrame.headerHtml = 'Please fix the errors';
    // options.headerFooterMessageFrame.headerHtmll10n = 'ErrorMessageHeader'; // suggested localization key. Set it up with the ErrorMessagesService
    // options.headerFooterMessageFrame.footerHtml = 'Footer content in HTML';
    // options.headerFooterMessageFrame.footerHtmll10n = 'ErrorMessageFooter'; // suggested localization key. Set it up with the ErrorMessagesService
    
    // HeaderFooterMessageFrame options assigned locally, overrides global options if needed
    const headerFooterMFOptions: HeaderFooterMessageFrameOptions = {
        // same properties as on options.headerFooterMessageFrame
    };


    const inlineEMDOptions: InlineErrorMessageDisplayPresentationOptions = {
        variationClasses: [] // additional CSS classes for <div class="jivs-inlineerrormessagedisplay">
    };
    const inlineEMDOptionsBeside: InlineErrorMessageDisplayPresentationOptions = {
        variationClasses: ['jivs-position-beside'] 
    };    
    const inlineEMDOptionsBelow: InlineErrorMessageDisplayPresentationOptions = {
        variationClasses: ['jivs-position-below'] 
    };    


    factory.register('InlineError',
        (element) => new InlineErrorMessageDisplayPresentation(
            element,
            new MessageFrame(), // alt: new IconMessageFrame(iconMFOptions) and new HeaderFooterMessageFrame(headerFooterMFOptions)
            inlineEMDOptions));
    
    // InlineErrorBeside provides a gap at the start of the error message display
    factory.register('InlineErrorBeside',
        (element) => new InlineErrorMessageDisplayPresentation(
            element,
            new MessageFrame(),
            inlineEMDOptionsBeside
        ));
    
    // InlineErrorBelow provides a gap below the error message display
    factory.register('InlineErrorBelow',
        (element) => new InlineErrorMessageDisplayPresentation(
            element,
            new MessageFrame(),
            inlineEMDOptionsBelow
        ));
    
    /*
       Popup Error Message Display Presentation Options
       REMINDER: In order to use this, you must establish a popup mechanism through domServices.popupMechanism.
   
       There are two separate elements involved:
       - Trigger element that tells the user about the presence of an error, and can trigger it.
       This is managed by PopupErrorMessageDisplayPresentation.
       - Popup element that displays the error message when triggered.
       This is managed by the popup library, through domServices.popupMechanism.
   
       The trigger uses an ErrorIndicatorContent object to generate content. 
       That is were you see an icon and possibly text like 'errors'.

       The popup element gets its content from a MessageFrame object, 
       just like with InlineErrorMessageDisplayPresentation.

       We supply ColumnarErrorIndicatorContent:
       new ColumnarErrorIndicatorContent({
            column1Html: // content for the first column, in HTML. Can set globally
            column2Html: // content for the second column, in HTML. Can set globally
            column3Html: // content for the third column, in HTML. Can set globally
            column1Htmll10n: // localization key for the first column's HTML content. Can set globally
            column2Htmll10n: // localization key for the second column's HTML content. Can set globally
            column3Htmll10n: // localization key for the third column's HTML content. Can set globally
        });
    */

    if (domServices.popupMechanism)
    {

        // ColumnarErrorIndicatorContent options setup globally
        // Locally, we'll use the empty string to block any global content for that column
        //CAPTURE:services-jivs-dom-option
        // A global option applies wherever it isn't overridden. options is domServices.options.
        options.columnarErrorIndicatorContent.column1Html = iconInErrorMessages;
        //ENDCAPTURE
        options.columnarErrorIndicatorContent.column2Html = 'Error';
        options.columnarErrorIndicatorContent.column3Html = toggleIconInErrorMessages;
        options.columnarErrorIndicatorContent.column1Htmll10n = 'Column1EIC'; // suggested localization key. Set it up with the ErrorMessagesService
        options.columnarErrorIndicatorContent.column2Htmll10n = 'Column2EIC'; // suggested localization key. Set it up with the ErrorMessagesService
        options.columnarErrorIndicatorContent.column3Htmll10n = 'Column3EIC'; // suggested localization key. Set it up with the ErrorMessagesService
    
        // ColumnarErrorIndicatorContent options set locally
        // Here we start with the globals, and turn them off by using the empty string.

        // Just show an icon - this can also be set globally in domServices.options.columnarErrorIndicatorContent
        const columnarEICIconOnly: ColumnarErrorIndicatorContentOptions = {
            column2Html: '',   // just disables any global
            column3Html: '',    // just disables any global
            column2Htmll10n: '',   // just disables any global
            column3Htmll10n: ''    // just disables any global
        };
        const columnarEICIconAndMessage: ColumnarErrorIndicatorContentOptions = {
            column3Html: '',    // just disables any global
            column3Htmll10n: ''    // just disables any global
        };
        const columnarEICIconMessageAndToggle: ColumnarErrorIndicatorContentOptions = {
        };

        const popupMechanismOptions: TippyPopupOptions = {
            placement: 'right-start',
            interactive: true,
            appendTo: () => document.body
        };

        const popupEMDOptions: PopupErrorMessageDisplayPresentationOptions = {
            variationClasses: [], // additional CSS classes for <div class="jivs-popuperrormessagedisplay">
            popupOnHover: true,
            popupOnHoverOverEditor: true,
            popupOnFocusInEditor: true
        };
        const popupEMDOptionsBeside: PopupErrorMessageDisplayPresentationOptions = {
            variationClasses: ['jivs-position-beside'],
            popupOnHover: true,
            popupOnHoverOverEditor: true,
            popupOnFocusInEditor: true
        };
        const popupEMDOptionsBelow: PopupErrorMessageDisplayPresentationOptions = {
            variationClasses: ['jivs-position-below'],
            popupOnHover: true,
            popupOnHoverOverEditor: true,
            popupOnFocusInEditor: true
        };
    
        factory.register('PopupError',
            (element) => new PopupErrorMessageDisplayPresentation(
                element,
                new ColumnarErrorIndicatorContent(columnarEICIconOnly),
                new MessageFrame(), // popup's content. alt: new IconMessageFrame(iconMFOptions) and new HeaderFooterMessageFrame(headerFooterMFOptions)
                popupMechanismOptions,
                popupEMDOptions));
        factory.register('PopupErrorBeside', // provides a gap at the start of the error message display
            (element) => new PopupErrorMessageDisplayPresentation(
                element,
                new ColumnarErrorIndicatorContent(columnarEICIconOnly),
                new MessageFrame(),
                popupMechanismOptions,
                popupEMDOptionsBeside
            ));
        factory.register('PopupErrorBelow', // provides a gap below the error message display
            (element) => new PopupErrorMessageDisplayPresentation(
                element,
                new ColumnarErrorIndicatorContent(columnarEICIconOnly),
                new MessageFrame(),
                popupMechanismOptions,
                popupEMDOptionsBelow
            ));
        
    }      
    /**
     * TargetErrorMessageDisplayPresentation lets you use a single shared element 
     * to display error messages for multiple fields in a single target element, 
     * such as a status bar or notification area.
     * It is often used together with InlineErrorMessageDisplayPresentation to provide both inline and target error displays.
     * That requires using a CompositeFieldPresentation to combine both presentations on the same element.
     * 
     * Your target element will be passed two events:
     * - 'jivs-message-show': dispatched when a field has validation errors.
     *      Event type: CustomEvent. detail property is an object with the following properties:
     *          - content: HTMLElement representing the message content to be inserted into the target.
     *          - issuesFound: an array of IssueFound objects representing the validation errors for the field.
     *          - valueHost: the IFieldValueHost instance associated with the field.
     * 
     *    ```ts
     *    element.addEventListener('jivs-message-show', (event: CustomEvent<TargetMessageShowDetail>) => {
     *        element.textContent = '';
     *        element.appendChild(event.detail.content);
     *    });
     *    ```
     * - 'jivs-message-clear': dispatched when a field's validation errors are cleared.
     *      Event type: CustomEvent. detail property is an object with the following properties:
     *          - valueHost: the IFieldValueHost instance associated with the field.
     *
     *    ```ts
     *    element.addEventListener('jivs-message-clear', (event: CustomEvent<TargetMessageClearDetail>) => {
     *        element.textContent = ''; // or whatever content you want to display when errors are cleared
     *    });
     *    ```
     * You determine how to display the error messages in the target element based on these events.
     */
    const targetEMDOptions: TargetErrorMessageDisplayPresentationOptions = {
        showOnFocus: true,  // when editor gains or loses focus
        showOnHover: false, // when hovering over the editor
        targetSelector: '#target-error-messages' // CSS selector for the target element
    };
    factory.register('TargetElementError',
        (element) => new TargetErrorMessageDisplayPresentation(
            element,
            new MessageFrame(),
            targetEMDOptions
        ));

    /**
     * CompositeFieldPresentation allows combining several field presentations
     * under one element. Its primary use case is to support error message displays
     * that need both Inline and Target error message displays.
     */
    factory.register('InlineAndTargetErrors',
        (element) => new CompositeFieldPresentation(
            element,
            [ // list of registered presentation keys
                'InlineError',
                'TargetElementError'
            ]
        ));    
}

/**
 * Form Presentations adjust CSS styles based on the validation state of the entire form.
 * They support validation summary and submit widgets.
 * Validation Summaries use the form presentation to generate HTML content that 
 * displays the error messages.
 * 
 * The FormPresentation classes are highly customizable and we expect you to
 * adjust existing registrations or create variations of them.
 * 
 * Form Presentations are each given a unique key when registered with the factory.
 * Use that same key to specify them.
 * For example, here are two variations of the ValidationSummaryPresentation:
 * factory.register('ValidationSummary', (element) => 
 *      new ValidationSummaryPresentation(element, new MessageFrame({ useSummaryMessages: true }), {})); // our default
 * factory.register('ValidationSummary+Custom', 
 *    (element) => new ValidationSummaryPresentation(element, new MessageFrame({ useSummaryMessages: true }), {
 *        variationClasses: 'customValidationSummary' // CSS class you created
 *      })); // our default
 * 
 * Our factory already has default form presentations registered
 * for validation summary, submit widgets, and other form-related components,
 * with their default options. It also supports the all editors within a wrapper (a containing tag)
 * where the CSS style is applied to the wrapper element rather than the individual editors.
 * 
 * Finally, the factory retains a default for each role (validation summary, submit, etc.)
 * which you can replace.
 * factory.setDefaultPresentationName(ElementRole.summary, 'ValidationSummary');
 * @param domServices 
 */
function registerFormPresentations(factory: IPresentationFactory<IFormPresentation>,
    domServices: IJivsDomServices): void
{
    let options = domServices.options;  // setup globals for many options. Shown in use later in this section.

    // FYI: this function is lazy loaded.
    factory.setDefaultPresentationName(ElementRole.summary, 'ValidationSummary');
    factory.setDefaultPresentationName(ElementRole.submit, 'SubmitButton');
    factory.setDefaultPresentationName(ElementRole.localize, defaultLocalizeTextPresentationName);

    // VALIDATION SUMMARY
    /* Validation Summaries have several components,
     * each supported by other HTML generating classes, and numerous options.
     * The components are:
     * 1. The tag you add to the page to anchor the error messages.
     *    ValidationSummaryPresentation
     * 
     * 2. The Message Frame, which provides the content around the Message Content component.
     *    Here you typically find headers, icons, and other decorative elements.
     *    These are the same as found with Error Message Displays, and can use the same styles 
     *    and options if you like.
     *    - MessageFrame is just a single tag wrapped around the Message Content.
     *    - IconMessageFrame places an icon to the side of the Message Content.
     *    - HeaderFooterMessageFrame includes an optional localized header and footer 
     *      around the Message Content.
     *    - NotificationMessageFrame displays one notification instead of listing individual issues.
     *      Its default is "Fix the errors." The notification can include the {Count} token.
     *      Add this import at the top of the file:
     *
     *      import { NotificationMessageFrame } from '@plblum/jivs-dom/build/Presentations_common/NotificationMessageFrame';
     *
     *      Then register a separate summary presentation:
     *
     *      factory.register('ValidationSummaryNotification', (element) =>
     *          new ValidationSummaryPresentation(element, new NotificationMessageFrame({
     *              contentHtml: 'Please review {Count} issues.',
     *              contentHtmll10n: 'ValidationSummaryNotification' // optional localization key
     *          }), {}));
     *
     *      Register localized text with ErrorMessagesService. If no translation matches,
     *      the frame falls back to contentHtml. Global defaults can be set on
     *      options.notificationMessageFrame; instance options override them.
     * 
     * 3. The Message Content, which contains the actual error message HTML.
     *    IssuesFoundFormatterService generates just the Message Content, either as a single
     *    span for a single issue or a ul containing li elements for multiple issues.
     *
     * How to click on the validation summary to focus on the associated form fields.
     * 1. A click on a specific error message will trigger the IssueClicked event.
     *    Setup a listener on or above the Presentation outer tag for 'IssueClicked' events.
     *    The event object contains the identity of the associated field in its elementIdentifier property.
     *    Use that to route focus to the associated form field.
     * 2. Setup CSS to entice the user to click on the error messages, 
     *    such as using hover effects or highlighting the messages.
     *    .jivs-validationsummary.jivs-issueclicked [data-identifier]
     *    {
     *      cursor: pointer;     
     *    }
     *    .jivs-validationsummary.jivs-issueclicked [data-identifier]:hover
     *    {
     *      text-decoration: underline; 
     *    }
     * 3. In the ValidationSummaryPresentationOptions, add 'jivs-issueclicked' 
     *    to the variationClasses array.
     * 
     *      factory.register('ValidationSummary', (element) => 
     *          new ValidationSummaryPresentation(element, new MessageFrame({ useSummaryMessages: true }),
     *          {
     *              variationClasses: ['jivs-issueclicked']
     *          }));
     */


    /**
     * The examples show Message Frame configuration and suitable options.
     * Please create their instance within the register() command because each Message Frame instance
     * is specific to the created Presentation.
     */

    // IconMessageFrame options assigned globally
    options.iconMessageFrame.iconContent = iconInErrorMessages; // The "Warning" symbol: ⚠; Alternative suggestion: ✖ = '&#x2716;'
    // options.headerHtml = 'Please fix the errors';
    // options.headerHtmll10n = 'ErrorMessageHeader'; // suggested localization key. Set it up with the ErrorMessagesService
    // NotificationMessageFrame options assigned globally
    options.notificationMessageFrame.contentHtml = 'Please review {Count} issues.';
    // options.notificationMessageFrame.contentHtmll10n = 'ValidationSummaryNotification'; // optional localization key

    // IconMessageFrame options assigned locally, overrides global options if needed
    const iconMFOptions: IconMessageFrameOptions = {
        // same properties as on options.iconMessageFrame
    };

    //CAPTURE:services-jivs-dom-presentation
    const validationSummaryOptions: ValidationSummaryPresentationOptions = { };
    //ENDCAPTURE
    const validationSummaryOptionsIssuesClicked: ValidationSummaryPresentationOptions = {
        variationClasses: ['jivs-issueclicked']
    };

    // Validation Summary Presentation
    //CAPTURE:services-jivs-dom-presentation
    factory.register('ValidationSummary', (element) =>
        new ValidationSummaryPresentation(element,
            new MessageFrame({ useSummaryMessages: true }),
            validationSummaryOptions));
    //ENDCAPTURE
    
    // SUBMIT BUTTONS
    /**
     * The SubmitButtonPresentation changes two aspects of a button element:
     *  - it applies CSS classes for styling: 'jivs-submitbutton' and when applicable 'jivs-doNotSave'
     *  - it manages the disabled state based on the validation state
     * It only works with button elements of type "submit" or "button", and input elements of type "submit" or "button".
     */
    let submitButtonOptions: SubmitButtonPresentationOptions = {
        allowDisable: true
    };
    factory.register('SubmitButton', (element) =>
        new SubmitButtonPresentation(element, submitButtonOptions));    

    // LOCALIZE ROLE
    factory.register(defaultLocalizeTextPresentationName, (element) => new LocalizeTextPresentation(element));

}

/**
 * An Editor Adapter Definition associated your editor components with Jivs-Dom.
 * Many editors are simply the input, select, and textarea HTML elements.
 * They have been registered with default adapter definitions in Jivs-Dom.
 * Also built in: input, select, textarea that are wrapped in a containing element,
 * which helps establish presentations associated with the editor component.
 * 
 * Use this function when you have a new editor component that needs to be associated with Jivs-Dom.
 * Create yours by subclassing EditorAdapterDefinitionBase.
 * 
 * A definition is responsible for:
 *  - recognizing the element as supported by this definition;
 *  - resolving the element that serves as the JivsElement;
 *  - supplying the TextValueAdapter and optional ValueAdapter so that jivs-dom
 *    can read and write the value of the element;
 *  - attaching event handlers that send edited values to the IFieldValueHost;
 *  - identifying the field presentation used to show that the editor is invalid;
 *  - optionally supporting ARIA attributes related to validation state.
 * @param domServices 
 */
function registerEditorAdapterDefinitions(factory: IEditorAdapterDefinitionFactory): void
{
    // FYI: this function is lazy loaded.
    // InputAdapterDefinition provides the Adapter Key in the second parameter.
    factory.register(new InputAdapterDefinition('text', 'input:text', 80));
    factory.register(new InputAdapterDefinition('password', 'input:password', 80));
    factory.register(new InputAdapterDefinition('email', 'input:email', 80));
    factory.register(new InputAdapterDefinition('number', 'input:number', 80));
    factory.register(new InputAdapterDefinition('url', 'input:url', 80));
    factory.register(new InputAdapterDefinition('tel', 'input:tel', 80));
    factory.register(new InputAdapterDefinition('date', 'input:date', 80));
    factory.register(new InputAdapterDefinition('month', 'input:month', 80));
    factory.register(new InputAdapterDefinition('week', 'input:week', 80));
    factory.register(new InputAdapterDefinition('time', 'input:time', 80));
    factory.register(new InputAdapterDefinition('datetime-local', 'input:datetime-local', 80));
    factory.register(new CheckboxAdapterDefinition('input:checkbox', 80));
    factory.register(new RadioButtonsAdapterDefinition('input:radio', 80));
    factory.register(new FileInputAdapterDefinition('input:file', 80));
    factory.register(new PlaceholderAdapterDefinition('placeholder', 80, 'span'));

    factory.register(new TextAreaAdapterDefinition('textarea', 80));
    //CAPTURE:services-jivs-dom-editor
    // An editor adapter tells Jivs-DOM how to work with a type of editor, here <select>.
    factory.register(new SelectAdapterDefinition('select', 80));
    //ENDCAPTURE

    // wrapped around the native HTML form controls
    // InputAdapterDefinition provides the Adapter Key in the second parameter.
    // Default wrapped adapter keys look like this: 'wrapped:input:type'
    factory.register(new WrappedInputAdapterDefinition('text', 'wrapped:input:text', 80));
    factory.register(new WrappedInputAdapterDefinition('password', 'wrapped:input:password', 80));
    factory.register(new WrappedInputAdapterDefinition('email', 'wrapped:input:email', 80));
    factory.register(new WrappedInputAdapterDefinition('number', 'wrapped:input:number', 80));
    factory.register(new WrappedInputAdapterDefinition('url', 'wrapped:input:url', 80));
    factory.register(new WrappedInputAdapterDefinition('tel', 'wrapped:input:tel', 80));
    factory.register(new WrappedInputAdapterDefinition('date', 'wrapped:input:date', 80));
    factory.register(new WrappedInputAdapterDefinition('month', 'wrapped:input:month', 80));
    factory.register(new WrappedInputAdapterDefinition('week', 'wrapped:input:week', 80));
    factory.register(new WrappedInputAdapterDefinition('time', 'wrapped:input:time', 80));
    factory.register(new WrappedInputAdapterDefinition('datetime-local', 'wrapped:input:datetime-local', 80));
    factory.register(new WrappedCheckboxAdapterDefinition('wrapped:input:checkbox', 80));
    factory.register(new WrappedRadioButtonsAdapterDefinition('wrapped:input:radio', 80));
    factory.register(new WrappedFileInputAdapterDefinition('wrapped:input:file', 80));
    factory.register(new WrappedTextAreaAdapterDefinition('wrapped:textarea', 80));
    factory.register(new WrappedSelectAdapterDefinition('wrapped:select', 80));

}

/**
 * Call to add the ARIA service to the DOM services.
 * It installs StaticUpdaters and ValidationStateUpdaters for ARIA support.
 * @param domServices The DOM services instance used to register the ARIA service.
 */
function registerAriaService(domServices: IJivsDomServices): void
{
    const as = domServices.ariaService = new AriaService(domServices);
    as.lazyRegistration((factory) => {
        // Registration logic for ARIA service can be added here if needed.
        factory.registerStaticUpdater(ElementRole.editor, new EditorAriaStaticUpdater());
        factory.registerStaticUpdater(ElementRole.editor, new WrappedRadioButtonsAriaStaticUpdater());
        factory.registerStaticUpdater(ElementRole.error, new PopupErrorMessageDisplayStaticUpdater());
        factory.registerStaticUpdater(ElementRole.required, new RequiredIndicatorAriaStaticUpdater());
        factory.registerStaticUpdater(ElementRole.summary, new ValidationSummaryAriaStaticUpdater());
        factory.registerStaticUpdater(ElementRole.ariaError, new HiddenErrorMessagesAriaStaticUpdater());

        factory.registerValidationStateUpdater(ElementRole.ariaError, new HiddenErrorMessagesAriaValidationStateUpdater());
        factory.registerValidationStateUpdater(ElementRole.editor, new EditorAriaValidationStateUpdater());
    });
}