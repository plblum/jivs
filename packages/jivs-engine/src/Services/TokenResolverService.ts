/**
 * Resolves message tokens while retaining literal and formatted message parts.
 * @module jivs-engine/Services/ConcreteClasses/TokenResolverService
 */

import type { DataTypeResolution } from '../Interfaces/DataTypes';
import { LogErrorDetails, LoggingCategory, LoggingLevel, LogOptions } from '../Interfaces/LoggingService';
import { IMessageTokenSource, TokenLabelAndValue } from '../Interfaces/MessageTokenSource';
import { ITokenResolverService, MessagePart, MessageText } from '../Interfaces/TokenResolverService';
import { IValidatorsValueHost } from '../Interfaces/ValidatorsValueHostBase';
import { IValueHostsManager } from '../Interfaces/ValueHostsManager';
import { assertNotNull, CodingError, ensureError } from '../Utilities/ErrorHandling';
import { ServiceWithAccessorBase } from './ServiceWithAccessorBase';

/**
 * Resolves message templates without HTML encoding or markup.
 *
 * No-token messages remain strings. Messages containing valid token patterns
 * become literal and formatted parts that preserve token boundaries and order.
 */
export class TokenResolverService extends ServiceWithAccessorBase implements ITokenResolverService
{
    /**
     * Matches tokens accepted by the existing message resolver.
     */
    private readonly _tokensInMessageRegEx = /\{[a-z]\w*(:[a-z]\w*)?\}/ig;

    /**
     * Resolve tokens in a message and retain their boundaries.
     * @param message - Message template to resolve. Message parts are returned unchanged.
     * @param valueHost - Provides stateful information to token sources.
     * @param valueHostsManager - Provides formatting and culture services.
     * @param hosts - Sources supplying token names and values.
     * @returns A string when no tokens are present; otherwise structured message parts.
     */
    public resolveTokens(
        message: MessageText,
        valueHost: IValidatorsValueHost,
        valueHostsManager: IValueHostsManager,
        ...hosts: IMessageTokenSource[]
    ): MessageText
    {
        assertNotNull(message, 'message');
        if (typeof message !== 'string')
            return message;
        assertNotNull(valueHostsManager, 'valueHostResolver');
        if (!hosts || !hosts.length || hosts[0] == null)
            throw new CodingError('hosts required');

        if (!this._tokensInMessageRegEx.test(message))
            return message;

        this._tokensInMessageRegEx.lastIndex = 0;

        let allTavs: TokenLabelAndValue[] = [];
        hosts.forEach((tokenSource) => {
            const tavs = tokenSource.getValuesForTokens(valueHost, valueHostsManager);
            if (tavs)
                allTavs = allTavs.concat(tavs);
        });

        const parts: MessagePart[] = [];
        let scanPosition = 0;

        message.replace(this._tokensInMessageRegEx, (
            full: string,
            _formatterKey: string | undefined,
            offset: number
        ) => {
            if (offset > scanPosition)
                this.appendLiteralPart(parts, message.substring(scanPosition, offset));

            const capturedToken = new CapturedToken(full);
            let resolved = false;

            for (let i = 0; !resolved && i < allTavs.length; i++)
            {
                const tav = allTavs[i];
                if (capturedToken.isMatch(tav))
                {
                    try
                    {
                        const replacement = capturedToken.replacement(tav.associatedValue, valueHostsManager);
                        if (replacement.value !== undefined)
                        {
                            const resolvedPart: MessagePart = {
                                formatted: this.finalizeReplacement(replacement.value, tav)
                            };
                            if (tav.purpose !== undefined)
                                resolvedPart.purpose = tav.purpose;
                            parts.push(resolvedPart);
                            resolved = true;
                        }
                        else if (replacement.errorDetails)
                        {
                            this.logger.log(LoggingLevel.Error, () => {
                                return {
                                    message: `${capturedToken.full}: ${replacement.errorDetails!.errorMessage}`,
                                    category: LoggingCategory.Configuration
                                };
                            });
                        }
                    }
                    catch (e)
                    {
                        const err = ensureError(e);
                        this.logger.error(err, (options?: LogOptions) => {
                            const details: LogErrorDetails = {
                                data: { token: capturedToken.full }
                            };
                            return details;
                        });
                    }
                }
            }

            if (!resolved)
            {
                this.appendLiteralPart(parts, full);
                this.logger.message(LoggingLevel.Warn, () => `{${full}}: Token not replaced.`);
            }

            scanPosition = offset + full.length;
            return full;
        });

        if (scanPosition < message.length)
            this.appendLiteralPart(parts, message.substring(scanPosition));

        return parts;
    }

    /**
     * Assemble a plain string without HTML encoding or markup.
     * @param message - String or structured message parts.
     * @returns The concatenated plain message.
     */
    public prepareForOutput(message: MessageText): string
    {
        if (typeof message === 'string')
            return message;

        let output = '';
        message.forEach((part) => {
            if (part.text !== undefined)
                output += part.text;
            else if (part.formatted !== undefined)
                output += part.formatted;
        });
        return output;
    }

    /**
     * Allows subclasses to customize a resolved token value.
     * @param replacement - Formatted token value.
     * @param tav - Token metadata, including purpose.
     * @returns The replacement value for a plain output context.
     */
    protected finalizeReplacement(replacement: string, tav: TokenLabelAndValue): string
    {
        return replacement;
    }

    private appendLiteralPart(parts: MessagePart[], text: string): void
    {
        if (text.length === 0)
            return;

        const lastPart = parts[parts.length - 1];
        if (lastPart?.text !== undefined)
            lastPart.text += text;
        else
            parts.push({ text });
    }
}

/**
 * Represents one token found in the original message template.
 */
class CapturedToken
{
    public constructor(full: string)
    {
        this.full = full;
        this.token = '';
        this.formatterKey = null;
        this.extractParts(full);
    }

    public full: string;
    public token: string;
    public formatterKey: string | null;

    private extractParts(full: string): void
    {
        const tokenText = full.substring(1, full.length - 1).toLowerCase();
        const splitPos = tokenText.indexOf(':');
        if (splitPos >= 0)
        {
            this.token = tokenText.substring(0, splitPos);
            this.formatterKey = tokenText.substring(splitPos + 1);
        }
        else
            this.token = tokenText;
    }

    public isMatch(tav: TokenLabelAndValue): boolean
    {
        return tav.tokenLabel.toLowerCase() === this.token;
    }

    public replacement(
        replacementValue: any,
        valueHostsManager: IValueHostsManager
    ): DataTypeResolution<string>
    {
        return valueHostsManager.services.dataTypeFormatterService.format(
            replacementValue,
            this.formatterKey ?? null,
            valueHostsManager.behaviors.activeCultureId!
        );
    }
}
