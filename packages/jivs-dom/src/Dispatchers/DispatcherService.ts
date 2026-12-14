/**
 * Dispatcher service for managing various types of dispatchers in the Jivs DOM framework.
 * 
 * @module jivs-dom/Dispatchers/ConcreteClasses/DispatcherService
 */

import { IFieldValueHost } from '@plblum/jivs-engine/build/Interfaces/FieldValueHost';
import { IValidatableValueHost, ValueHostValidationState } from '@plblum/jivs-engine/build/Interfaces/ValidatableValueHostBase';
import { ValidationState } from '@plblum/jivs-engine/build/Interfaces/Validation';
import { IValueHost } from '@plblum/jivs-engine/build/Interfaces/ValueHost';
import { IValueHostsManager } from '@plblum/jivs-engine/build/Interfaces/ValueHostsManager';
import { toIFieldValueHost } from '@plblum/jivs-engine/build/ValueHosts/FieldValueHost';
import { DispatcherCreator, IDispatcherService, IFieldValidationDispatcher, IFormValidationDispatcher, ITextValueDispatcher, IValueDispatcher } from '../Interfaces/Dispatchers';
import { IJivsDomServices } from '../Interfaces/JivsDomServices';
import { DomServiceBase } from '../Services/DomServiceBase';
import { FieldValidationDispatcher } from './FieldValidationDispatcher';
import { FormValidationDispatcher } from './FormValidationDispatcher';
import { TextValueDispatcher } from './TextValueDispatcher';
import { ValueDispatcher } from './ValueDispatcher';

/**
 * @inheritdoc jivs-dom/Types/Dispatchers!IDispatcherService
 */
export class DispatcherService extends DomServiceBase
    implements IDispatcherService
{
    constructor(domServices: IJivsDomServices)
    {
        super(domServices);
    }

    protected get textValueDispatcherRegistry(): DispatcherCreator<ITextValueDispatcher> {
        if (!this._textValueDispatcherRegistry) {
            this._textValueDispatcherRegistry = ()=> this.createTextValueDispatcher();
        }
        return this._textValueDispatcherRegistry;
    }
    protected createTextValueDispatcher(): ITextValueDispatcher
    {
        return new TextValueDispatcher(this.domServices);
    }
    protected get valueDispatcherRegistry(): DispatcherCreator<IValueDispatcher> {
        if (!this._valueDispatcherRegistry) {
            this._valueDispatcherRegistry = ()=> this.createValueDispatcher();
        }
        return this._valueDispatcherRegistry;
    }
    protected createValueDispatcher(): IValueDispatcher
    {
        return new ValueDispatcher(this.domServices);
    }

    protected get fieldValidationDispatcherRegistry(): DispatcherCreator<IFieldValidationDispatcher> {
        if (!this._fieldValidationDispatcherRegistry) {
            this._fieldValidationDispatcherRegistry = ()=> this.createFieldValidationDispatcher();
        }
        return this._fieldValidationDispatcherRegistry;
    }
    protected createFieldValidationDispatcher(): IFieldValidationDispatcher
    {
        return new FieldValidationDispatcher(this.domServices);
    }

    protected get formValidationDispatcherRegistry(): DispatcherCreator<IFormValidationDispatcher> {
        if (!this._formValidationDispatcherRegistry) {
            this._formValidationDispatcherRegistry = ()=> this.createFormValidationDispatcher();
        }
        return this._formValidationDispatcherRegistry;
    }
    protected createFormValidationDispatcher(): IFormValidationDispatcher
    {
        return new FormValidationDispatcher(this.domServices);
    }
    private _textValueDispatcherRegistry?: DispatcherCreator<ITextValueDispatcher>;
    private _valueDispatcherRegistry?: DispatcherCreator<IValueDispatcher>;
    private _fieldValidationDispatcherRegistry?: DispatcherCreator<IFieldValidationDispatcher>;
    private _formValidationDispatcherRegistry?: DispatcherCreator<IFormValidationDispatcher>;

    /**
     * Registers a factory function for creating text value changed dispatchers.
     * Replaces any previously registered factory function for this type of dispatcher.
     * @param creator The factory function used to create the dispatcher instance.
     */
    public registerTextValueChangedDispatcher(
        creator: DispatcherCreator<ITextValueDispatcher>): void
    {
        this._textValueDispatcherRegistry = creator;
    }

    /**
     * Registers a factory function for creating value changed dispatchers.
     * Replaces any previously registered factory function for this type of dispatcher.
     * @param creator The factory function used to create the dispatcher instance.
     */
    public registerValueChangedDispatcher(
        creator: DispatcherCreator<IValueDispatcher>): void
    {
        this._valueDispatcherRegistry = creator;
    }

    /**
     * Registers a factory function for creating value host validation state changed dispatchers.
     * Replaces any previously registered factory function for this type of dispatcher.
     * @param creator The factory function used to create the dispatcher instance.
     */
    public registerValueHostValidationStateChangedDispatcher(
        creator: DispatcherCreator<IFieldValidationDispatcher>): void
    {
        this._fieldValidationDispatcherRegistry = creator;
    }

    /**
     * Registers a factory function for creating form validation state changed dispatchers.
     * Replaces any previously registered factory function for this type of dispatcher.
     * @param creator The factory function used to create the dispatcher instance.
     */
    public registerValidationStateChangedDispatcher(
        creator: DispatcherCreator<IFormValidationDispatcher>): void
    {
        this._formValidationDispatcherRegistry = creator;
    }

    /**
     * Composite of using individual attach functions so you can have a one-call
     * solution to attachment. It always attaches onValidationState and onValueHostValidationState
     * because those are fundamental to the operation of the value hosts manager.
     * The decision of using onTextValueChanged and onValueChanged attachments is left to the caller.
     */
    public attach(valueHostsManager: IValueHostsManager, useTextValue?: boolean, useNativeValue?: boolean): void
    {
        this.attachValueHostValidationStateChanged(valueHostsManager);
        this.attachValidationStateChanged(valueHostsManager);
        if (useTextValue)
        {
            this.attachTextValueChanged(valueHostsManager);
        }
        if (useNativeValue)
        {
            this.attachValueChanged(valueHostsManager);
        }
    }

    /**
     * Attaches a ITextValueDispatcher to IValueHostsManager.onTextValueChanged callback.
     * This allows the dispatcher to respond to text value changes in the value hosts managed by the value hosts manager.
     * If onTextValueChanged already has a value, it will be retained and called before the newly attached dispatcher.
     * Multiple attempts will not replace existing dispatcher. The original is returned.
     * @param valueHostsManager The value hosts manager instance.
     * @returns The attached ITextValueDispatcher instance, or null if none could be attached.
     */
    public attachTextValueChanged(valueHostsManager: IValueHostsManager): ITextValueDispatcher | null
    {
        // ValueHostsManager.metadata['onTextValueChanged'] is a flag that this has been installed
        // It retains the dispatcher that was previously attached, if any, and calls it before the new dispatcher.
        let dispatcher: ITextValueDispatcher | null =
            valueHostsManager.getMetadata('onTextValueChanged') as ITextValueDispatcher ?? null;
        if (dispatcher)
            return dispatcher;

        let savedOnTextValueChanged = valueHostsManager.onTextValueChanged;
        dispatcher = this.textValueDispatcherRegistry();
        valueHostsManager.onTextValueChanged = function (valueHost: IValidatableValueHost, oldValue?: string | null) // use function, not lambda intentional to ensure 'this' context is correct
        {
            savedOnTextValueChanged?.apply(this, [valueHost, oldValue]);
            dispatcher.dispatch(valueHost as IFieldValueHost, oldValue ?? undefined);
        };

        valueHostsManager.setMetadata('onTextValueChanged', dispatcher);
        return dispatcher;

    }

    /**
     * Attaches a IValueDispatcher to IValueHostsManager.onValueChanged callback.
     * This allows the dispatcher to respond to value changes in the value hosts managed by the value hosts manager.
     * If onValueChanged already has a value, it will be retained and called before the newly attached dispatcher.
     * Multiple attempts will not replace existing dispatcher. The original is returned.
     * @param valueHostsManager The value hosts manager instance.
     * @returns The attached IValueDispatcher instance, or null if none could be attached.
     */
    public attachValueChanged(valueHostsManager: IValueHostsManager): IValueDispatcher | null
    {
        // ValueHostsManager.metadata['onValueChanged'] is a flag that this has been installed
        // It retains the dispatcher that was previously attached, if any, and calls it before the new dispatcher.
        let dispatcher: IValueDispatcher | null =
            valueHostsManager.getMetadata('onValueChanged') as IValueDispatcher ?? null;
        if (dispatcher)
            return dispatcher;

        let savedOnValueChanged = valueHostsManager.onValueChanged;
        dispatcher = this.valueDispatcherRegistry();
        valueHostsManager.onValueChanged = function (valueHost: IValueHost, oldValue?: any) // use function, not lambda intentional to ensure 'this' context is correct
        {
            savedOnValueChanged?.apply(this, [valueHost, oldValue]);
            dispatcher.dispatch(valueHost as IFieldValueHost, oldValue);
        };

        valueHostsManager.setMetadata('onValueChanged', dispatcher);
        return dispatcher;
    }
    

    /**
     * Attaches a IFieldValidationDispatcher to IValueHostsManager.onValueHostValidationStateChanged callback.
     * This allows the dispatcher to respond to value host validation state changes in the value hosts managed by the value hosts manager.
     * If onValueHostValidationStateChanged already has a value, it will be retained and called before the newly attached dispatcher.
     * Multiple attempts will not replace existing dispatcher. The original is returned.
     * @param valueHostsManager The value hosts manager instance.
     * @returns The attached IFieldValidationDispatcher instance, or null if none could be attached.
     */
    public attachValueHostValidationStateChanged(valueHostsManager: IValueHostsManager): IFieldValidationDispatcher | null
    {
        // ValueHostsManager.metadata['onValueHostValidationStateChanged'] retains the previously attached dispatcher, if any.
        let dispatcher: IFieldValidationDispatcher | null =
            valueHostsManager.getMetadata('onValueHostValidationStateChanged') as IFieldValidationDispatcher ?? null;
        if (dispatcher)
            return dispatcher;

        let savedOnValueHostValidationStateChanged = valueHostsManager.onValueHostValidationStateChanged;
        dispatcher = this.fieldValidationDispatcherRegistry();
        valueHostsManager.onValueHostValidationStateChanged = function (valueHost: IValidatableValueHost, state: ValueHostValidationState) // use function, not lambda intentional to ensure 'this' context is correct
        {
            savedOnValueHostValidationStateChanged?.apply(this, [valueHost, state]);
            const fieldValueHost = toIFieldValueHost(valueHost);
            if (fieldValueHost)
                dispatcher.dispatch(fieldValueHost, state);
        };

        valueHostsManager.setMetadata('onValueHostValidationStateChanged', dispatcher);
        return dispatcher;
    }

    /**
     * Attaches a IFormValidationDispatcher to IValueHostsManager.onValidationStateChanged callback.
     * This allows the dispatcher to respond to form validation state changes in the value hosts managed by the value hosts manager.
     * If onValidationStateChanged already has a value, it will be retained and called before the newly attached dispatcher.
     * Multiple attempts will not replace existing dispatcher. The original is returned.
     * @param valueHostsManager The value hosts manager instance.
     * @returns The attached IFormValidationDispatcher instance, or null if none could be attached.
     */
    public attachValidationStateChanged(valueHostsManager: IValueHostsManager): IFormValidationDispatcher | null
    {
        // ValueHostsManager.metadata['onValidationStateChanged'] retains the previously attached dispatcher, if any.
        let dispatcher: IFormValidationDispatcher | null =
            valueHostsManager.getMetadata('onValidationStateChanged') as IFormValidationDispatcher ?? null;
        if (dispatcher)
            return dispatcher;

        let savedOnValidationStateChanged = valueHostsManager.onValidationStateChanged;
        dispatcher = this.formValidationDispatcherRegistry();
        valueHostsManager.onValidationStateChanged = function (valueHostsManager: IValueHostsManager, state: ValidationState) // use function, not lambda intentional to ensure 'this' context is correct
        {
            savedOnValidationStateChanged?.apply(this, [valueHostsManager, state]);
            dispatcher.dispatch(valueHostsManager, state);
        };

        valueHostsManager.setMetadata('onValidationStateChanged', dispatcher);
        return dispatcher;
    }

}