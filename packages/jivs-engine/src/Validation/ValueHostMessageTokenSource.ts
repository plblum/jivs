/**
 * Supplies common message tokens from an associated ValueHost.
 * @module jivs-engine/Validation/ConcreteClasses/ValueHostMessageTokenSource
 */

import { IMessageTokenSource, TokenLabelAndValue } from '../Interfaces/MessageTokenSource';
import { IValidatorsValueHost } from '../Interfaces/ValidatorsValueHostBase';
import { IValueHostResolver } from '../Interfaces/ValueHostResolver';
import { IFieldValueHost } from '../Interfaces/FieldValueHost';

/**
 * Supplies the tokens available directly from a ValueHost:
 * `{Label}`, `{Value}`, and `{DataType}`.
 * They will be localized if ValueHostConfig has the associated l10n properties setup
 * and corresponding strings are setup in the ErrorMessagesService.
 */
export class ValueHostMessageTokenSource implements IMessageTokenSource
{
    /**
     * Read the ValueHost label, value, and data type label.
     * @param valueHost - ValueHost supplying token values.
     * @param valueHostResolver - Resolver supplied for source consistency.
     * @returns The common tokens in Label, Value, DataType order.
     * They will be localized if ValueHostConfig has the associated l10n properties setup
     * and corresponding strings are setup in the ErrorMessagesService.
     */
    public getValuesForTokens(
        valueHost: IValidatorsValueHost,
        valueHostResolver: IValueHostResolver
    ): TokenLabelAndValue[]
    {
        const tokens: TokenLabelAndValue[] = [
            {
                tokenLabel: 'Label',
                associatedValue: valueHost.getLabel(),
                purpose: 'label'
            },
            {
                tokenLabel: 'Value',
                associatedValue: valueHost.getValue(),
                purpose: 'value'
            },
            {
                tokenLabel: 'DataType',
                associatedValue: valueHost.getDataTypeLabel(),
                purpose: 'message'
            }
        ];

        if (tokens[1].associatedValue === undefined)
        {
            const fieldValueHost = valueHost as IFieldValueHost;
            if (typeof fieldValueHost.getTextValue === 'function')
                tokens[1].associatedValue = fieldValueHost.getTextValue();
            if (!tokens[1].associatedValue)
                tokens[1].associatedValue =
                    valueHost.valueHostsManager.services.errorMessagesService.localize(
                        valueHost.valueHostsManager.behaviors.activeCultureId!,
                        'NoValueForToken',
                        '[NO VALUE]') ?? '';
        }

        return tokens;
    }
}
