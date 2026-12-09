/**
 * Preserves message templates for downstream token resolution.
 * @module jivs-engine/Services/ConcreteClasses/ServerToClientTokenResolverService
 */

import { IMessageTokenSource } from '../Interfaces/MessageTokenSource';
import { MessageText } from '../Interfaces/TokenResolverService';
import { IValidatorsValueHost } from '../Interfaces/ValidatorsValueHostBase';
import { IValueHostsManager } from '../Interfaces/ValueHostsManager';
import { TokenResolverService } from './TokenResolverService';

/**
 * Preserves message templates for a downstream consumer to resolve.
 * Plain output preparation is inherited from {@link TokenResolverService}.
 */
export class ServerToClientTokenResolverService extends TokenResolverService
{
    /**
     * Return the template unchanged without resolving or formatting tokens.
     * @param message - Message template to preserve.
     * @param valueHost - Not used by this resolver.
     * @param valueHostsManager - Not used by this resolver.
     * @param hosts - Not used by this resolver.
     * @returns The unchanged message template.
     */
    public override resolveTokens(
        message: MessageText,
        valueHost: IValidatorsValueHost,
        valueHostsManager: IValueHostsManager,
        ...hosts: IMessageTokenSource[]
    ): MessageText
    {
        return message;
    }
}
