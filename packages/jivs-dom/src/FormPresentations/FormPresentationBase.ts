/**
 * Base class for form presentations that handles validation state application.
 * @module jivs-dom/FormPresentations/AbstractClasses/FormPresentationBase
 */
import type { ValidationState } from '@plblum/jivs-engine/build/Interfaces/Validation';
import type { IValueHostsManager } from '@plblum/jivs-engine/build/Interfaces/ValueHostsManager';
import { groupsMatch } from '@plblum/jivs-engine/build/Utilities/Utilities';
import { PresentationBase, PresentationBaseGlobalOptions } from '../Presentations_common/PresentationBase';
import { IAriaStaticUpdater } from '../Interfaces/AriaUpdaters';
import { IFormPresentation } from '../Interfaces/FormPresentations';
import { IJivsElement } from '../Interfaces/IJivsElement';
import { PresentationBaseOptions } from '../Presentations_common/PresentationBase';

/**
 * Base class for form presentations that handles validation state application.
 * 
 * - implement init() when you need to perform initialization logic for the form presentation.
 * - implement apply() to update the form presentation based on the validation state.
 * - override getOptionsDefaults() to provide default option values for the form presentation.
 * - override getGlobalOptions() to provide default global option values for the form presentation.
 * - optionally override resolvePresentationElement() to customize the element that is the target of the presentation,
 *   such as the host of the CSS class names.
 * - optionally override getStaticAriaUpdater()
 *   to provide ARIA updates on another element than the presentation element.
 * 
 * ## Groups impact
 * There are two types of groups to consider:
 * - Specific group names: validation includes only specific valuehosts that have the same group name assigned.
 * - No group name: validation includes all valuehosts.
 * 
 * There are several ways to handle validation groups within a form presentation.
 * 1. Form presentation has a specific group name. It will only shows issues for that specific group.
 *    Case 1: validate(same group name) - shows issues for that group.
 *    Case 2: validate(all) - does not show issues for other groups.
 *    Case 3: validate(all) but has the option respondToWildcardGroup=true - shows issues for its own group only.
 *    Case 4: validate(different group name) - retains what was already present, which is only issues for its own group.
 *    
 *    You may need separate form presentations for each group to handle them independently.
 * 
 * 2. Form presentation has no specific group name.
 *    Case 1: validate(all) - shows issues for all groups.
 *    Case 2: validate(specific group name) - shows issues for that specific group only.
 *    
 *    This allows a single ValidationSummary to cover all calls to validate().

 */
export abstract class FormPresentationBase<
    TOptions extends FormPresentationBaseOptions,
    TElement extends IJivsElement = IJivsElement>
    extends PresentationBase<TOptions, TElement>
    implements IFormPresentation
{

    public constructor(element: TElement, options?: TOptions, jivsElement?: IJivsElement)
    {
        super(element, options, jivsElement);
    }

    protected override getOptionDefaults(): Partial<TOptions>
    {
        return {
            ...super.getOptionDefaults(),
            respondToWildcardGroup: false
        } as Partial<TOptions>;
    }
    
    /**
     * Initializes the form presentation. 
     * This method is called once after the presentation is created and 
     * before it is applied to any validation state.
     * @param valueHostsManager The manager for value hosts within the form.
     */
    public init(valueHostsManager: IValueHostsManager): void
    {
        this.initCore(valueHostsManager);
    }

    /**
     * Applies the validation state to the form presentation, 
     * taking into account the presentation's group and wildcard settings.
     * @param state The current validation state to be applied.
     */
    public apply(state: ValidationState): void
    {
        /*
          jivsFormPresentationGroup allows a form element to be dedicated to a specific validation group.
          When assigned and not '', '*', or null, the IFormPresentation should check this upon
          being called by the dispatcher. It will be supplied with the validation group in the ValidationState.group property.
         */

        const presentationGroup = this.element.jivsFormPresentationGroup;
        const presentationIsWildcard = this.isWildcardGroup(presentationGroup);
        if (presentationIsWildcard)
        {
            this.applyCore(state);
            return;
        }        
        const stateIsWildcard = this.isWildcardGroup(state.group);

        // Handle the case where the presentation group is not a wildcard but the state group is a wildcard.
        if (stateIsWildcard)
        {
            if (!this.options.respondToWildcardGroup)
            {
                return;
            }

            this.applyCore(
                this.valueHostsManager.currentValidationState({
                    group: presentationGroup
                }));
            return;
        }

        if (groupsMatch(presentationGroup, state.group))
        {
            this.applyCore(state);
        }
    }

    /**
     * Implement to provide the logic for applying the validation state to the form presentation.
     * @param state The current validation state to be applied.
     */
    protected abstract applyCore(state: ValidationState): void;

    private isWildcardGroup(group: string | null | undefined): boolean
    {
        return group === null
            || group === undefined
            || group === ""
            || group === "*";
    }

    /**
     * Allows the FormPresentation to override the default Aria Static Updater.
     * Use when the target element for arias is not the presentation element.
     * 
     * NOTE: There is no similar ARIA validation state updater because
     * the ARIA attributes do not have any dynamic validation attributes at the form level.
     * 
     * @returns The static ARIA element updater, or null if not available,
     * which means use the default Aria Static Updater.
     */
    public getStaticAriaUpdater(): IAriaStaticUpdater | null
    {
        return null;
    }
}

/**
 * "Global Options" are for options that can be setup in 
 * globally and supply a default when not overridden in the Presentations options.
 */
export interface FormPresentationBaseGlobalOptions extends PresentationBaseGlobalOptions
{
    /**
     * Use when form presentation has a specific group to allow it to display issues 
     * specific to that group when ValueHostsManager.validate() does not specify a group.
     * 
     * Outcomes:
     * - validate(matching group) - shows issues for that specific group.
     * - validate(wildcard group), respondToWildcardGroup = true - shows issues for that specific group.
     * - validate(wildcard group), respondToWildcardGroup = false - retains the current list of issues, which are specific to the presentation's group.
     * - validate(non-matching group) - does not show issues at all.
     */
    respondToWildcardGroup?: boolean;
    
}
/**
 * Options specific to the form presentation instance.
 * Includes both the base options and the global options for the form.
 * Only add options here that are used situationally.
 */
export interface FormPresentationBaseOptions extends PresentationBaseOptions,
    FormPresentationBaseGlobalOptions
{
}