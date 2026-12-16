/**
 * FieldPresentationFactory is responsible for managing the registration and creation of field presentations.
 * It allows for the registration of field presentation creators, setting default presentations for element roles,
 * and creating field presentations based on the role and presentation name.
 * 
 * @module jivs-dom/FieldPresentations/ConcreteClasses/FieldPresentationFactory
 */

import { IFieldPresentation } from '../Interfaces/FieldPresentations';
import { IJivsDomServices } from '../Interfaces/JivsDomServices';
import { IPresentationFactory } from '../Interfaces/Presentations_common'
import { PresentationFactoryBase } from '../Presentations_common/PresentationFactoryBase';
import { defaultTextInputPresentationName, TextInputPresentation } from './TextInputPresentation';
import { defaultCheckboxPresentationName, CheckboxPresentation } from './CheckboxPresentation';
import { defaultSelectPresentationName, SelectPresentation } from './SelectPresentation';
import { defaultRadioButtonsPresentationName, RadioButtonsPresentation } from './RadioButtonsPresentation';
import { defaultTextAreaPresentationName, TextAreaPresentation } from './TextAreaPresentation';
import { defaultFileInputPresentationName, FileInputPresentation } from './FileInputPresentation';
import { WrappedRadioButtonsPresentation, defaultWrappedRadioButtonsPresentationName } from './WrappedRadioButtonsPresentation';
import { WrappedCheckboxPresentation, defaultWrappedCheckboxPresentationName } from './WrappedCheckboxPresentation';
import { WrappedSelectPresentation, defaultWrappedSelectPresentationName } from './WrappedSelectPresentation';
import { WrappedTextAreaPresentation, defaultWrappedTextAreaPresentationName } from './WrappedTextAreaPresentation';
import { WrappedTextInputPresentation, defaultWrappedTextInputPresentationName } from './WrappedTextInputPresentation';
import { WrappedFileInputPresentation, defaultWrappedFileInputPresentationName } from './WrappedFileInputPresentation';
import { defaultLabelPresentationName, LabelPresentation } from './LabelPresentation';
import { ElementRole } from '../Interfaces/Types';
import { defaultRequiredIndicatorPresentationName, RequiredIndicatorPresentation } from './RequiredIndicatorPresentation';
import { defaultFieldContainerPresentationName, FieldContainerPresentation } from './FieldContainerPresentation';
import { defaultInlineErrorMessageDisplayPresentationName, InlineErrorMessageDisplayPresentation, InlineErrorMessageDisplayPresentationOptions } from './InlineErrorMessageDisplayPresentation';
import { MessageFrame } from '../Presentations_common/MessageFrame';
import { defaultPlaceholderPresentationName, PlaceholderPresentation } from './PlaceholderPresentation';
import { defaultSelfNamingLabelPresentationName, SelfNamingLabelPresentation } from './SelfNamingLabelPresentation';

/**
 * Factory class for creating field presentations (implementations of IFieldPresentation)
 * All FieldPresentations are associated with a presentation name.
 * The factory handles registration and creation of field presentations based on their presentation names.
 * It also manages default presentation names for different element roles.
 * 
 * It is consumed by the FieldPresentationInstaller.
 */
export class FieldPresentationFactory extends PresentationFactoryBase<IFieldPresentation>
{
    constructor(domServices: IJivsDomServices)
    {
        super(domServices);
        this.lazyRegistration(factory => this.defaultFactoryRegistrations(factory));
    }

    /**
     * The default factory registrations for field presentations.
     * To expand or replace, use lazyRegistration().
     * 
     * If you want these to be installed and offer replacements by name, do this:
     * ```ts
     * factory.lazyRegistration(factory => {
     * // order is important: default registrations first, then custom ones
     *     factory.defaultFactoryRegistrations(factory);
     *     factory.register(PresentationName, (element) => new PresentationType(element));
     * });
     * ```
     * @param factory 
     */
    public defaultFactoryRegistrations(factory: IPresentationFactory<IFieldPresentation>): void
    {
        //!!WARNING: These values are not used in production.
        // The user needed to see the adapter keys to understand how to consume FieldPresentations.
        // So they are fully displayed in the configureJivsDom.ts file.

        // We keep this here for testing purposes, but may later remove it.

        // Register default field presentations here
        factory.register(defaultTextInputPresentationName, (element) => new TextInputPresentation(element as HTMLInputElement));
        factory.register(defaultCheckboxPresentationName, (element) => new CheckboxPresentation(element as HTMLInputElement));
        factory.register(defaultRadioButtonsPresentationName, (element) => new RadioButtonsPresentation(element as HTMLInputElement));
        factory.register(defaultSelectPresentationName, (element) => new SelectPresentation(element as HTMLSelectElement));
        factory.register(defaultTextAreaPresentationName, (element) => new TextAreaPresentation(element as HTMLTextAreaElement));
        factory.register(defaultFileInputPresentationName, (element) => new FileInputPresentation(element as HTMLInputElement));
        factory.register(defaultWrappedTextInputPresentationName, (element) => new WrappedTextInputPresentation(element));
        factory.register(defaultWrappedCheckboxPresentationName, (element) => new WrappedCheckboxPresentation(element));
        factory.register(defaultWrappedRadioButtonsPresentationName, (element) => new WrappedRadioButtonsPresentation(element));
        factory.register(defaultWrappedSelectPresentationName, (element) => new WrappedSelectPresentation(element));
        factory.register(defaultWrappedTextAreaPresentationName, (element) => new WrappedTextAreaPresentation(element));
        factory.register(defaultWrappedFileInputPresentationName, (element) => new WrappedFileInputPresentation(element));
        factory.register(defaultPlaceholderPresentationName, (element) => new PlaceholderPresentation(element));

        factory.register(defaultLabelPresentationName, (element) => new LabelPresentation(element));
        factory.register(defaultSelfNamingLabelPresentationName, (element) => new SelfNamingLabelPresentation(element)); 
        factory.register(defaultRequiredIndicatorPresentationName, (element) => new RequiredIndicatorPresentation(element));
        factory.register(defaultFieldContainerPresentationName, (element) => new FieldContainerPresentation(element));

        // due to complexity of setup, error message display presentations are not registered here.
        // Find them in configureJivsDom().

        // fallbacks for when no specific presentation is registered for an element role
        factory.setDefaultPresentationName(ElementRole.editor, defaultTextInputPresentationName);
        factory.setDefaultPresentationName(ElementRole.label, defaultLabelPresentationName);
        factory.setDefaultPresentationName(ElementRole.required, defaultRequiredIndicatorPresentationName);
        factory.setDefaultPresentationName(ElementRole.container, defaultFieldContainerPresentationName);

    }
}