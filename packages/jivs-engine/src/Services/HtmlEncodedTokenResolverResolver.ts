/**
 * Resolves message tokens and prepares HTML-safe output.
 * @module jivs-engine/Services/ConcreteClasses/HtmlEncodedTokenResolverResolver
 */

import { TokenLabelAndValue } from '../Interfaces/MessageTokenSource';
import { MessagePart, MessageText } from '../Interfaces/TokenResolverService';
import { encodeHtml } from './HtmlMessageTokenResolverService';
import { TokenResolverService } from './TokenResolverService';

/**
 * HTML output resolver that encodes literal text and formatted token values
 * without encoding the message during token resolution.
 */
export class HtmlEncodedTokenResolverResolver extends TokenResolverService
{
    /**
     * Assemble HTML for message parts.
     *
     * Literal text and token values are each encoded once. Resolved tokens
     * are wrapped in a token span with their purpose as an additional class.
     * @param message - Unencoded string or structured message parts.
     * @returns HTML-safe output text.
     */
    public override prepareForOutput(message: MessageText): string
    {
        if (typeof message === 'string')
            return encodeHtml(message);

        let output = '';
        message.forEach((part: MessagePart) => {
            if (part.text !== undefined)
                output += encodeHtml(part.text);
            else if (part.formatted !== undefined)
            {
                const purposeClass = part.purpose ? ` ${part.purpose}` : '';
                output += `<span class="token${purposeClass}">` +
                    encodeHtml(part.formatted) +
                    '</span>';
            }
        });
        return output;
    }

    /**
     * Keep resolved values unencoded until HTML output preparation.
     * @param replacement - Unencoded formatted token value.
     * @param tav - Token metadata for presentation.
     * @returns The unencoded formatted token value.
     */
    protected override finalizeReplacement(
        replacement: string,
        tav: TokenLabelAndValue
    ): string
    {
        return replacement;
    }
}
