/**
 * Demo end-user guidance:
 * Purpose: connect registration-specific behavior to the Expo form.
 * Jivs-specific features: ValueHost change callbacks, enabler conditions, and value reset.
 * Key features: keeps the state row and its stored value in sync with the country.
 */
import type { IValueHostsManager } from '@plblum/jivs-engine/build/Interfaces/ValueHostsManager';

//CAPTURE:field-state-visibility
export function installHomeStateBehavior(manager: IValueHostsManager, stateRow: HTMLElement): void
{
    const state = manager.getFieldValueHost('HomeState');
    if (!state || !manager.getFieldValueHost('HomeCountry'))
        throw new Error('The Expo home country or state field was not found.');

    const updateHomeState = (): void =>
    {
        stateRow.hidden = !state.isEnabled();
        if (stateRow.hidden)
            state.setValue(null, { overrideDisabled: true, reset: true });
    };

    const previousValueChanged = manager.onValueChanged;
    manager.onValueChanged = function (valueHost, oldValue)
    {
        previousValueChanged?.call(this, valueHost, oldValue);
        if (valueHost.getName() === 'HomeCountry')
            updateHomeState();
    };
    updateHomeState();
}
//ENDCAPTURE
