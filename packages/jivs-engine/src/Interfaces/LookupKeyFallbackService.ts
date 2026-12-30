/**
 * {@inheritDoc jivs-engine/Services/Types/ILookupKeyFallbackService!ILookupKeyFallbackService:interface } 
 * @module jivs-engine/Services/Types/ILookupKeyFallbackService
 */

import { IService } from './Services';

/**
 * Service for creating a relationship between a lookup key and another
 * that is the base data type it is built around.
 * For example, LookupKey.Integer uses a number as the base data type.
 * So it has a relationship with LookupKey.Number.
 * This service keeps these relationships. The DataTypeFormatterService and DataTypeParserService
 * consume this as they try to find the best fitting Formatter or Parser.
 * 
 * Suppose that your FieldValueHost has its datatype="PositiveInteger".
 * Initially DataTypeFormatterService and DataTypeParserService look for a Formatter
 * or Parser whose LookupKey is "PositiveInteger". If not found, we don't want to 
 * force the user to either create a new class or register a map with "PositiveInteger"
 * and a suitable class: NumberFormatter or NumberParser.
 * 
 * As a result, the user should register each NEW lookupkey they create if it has a
 * natural base data type.
 * 
 * Jivs will automatically register its own built-in LookupKeys (see LookupKeys.ts)
 * 
 */
export interface ILookupKeyFallbackService extends IService {

  /**
   * Add a lookup key and its fallback.
   * If the lookup key already exists, it is replaced.
   * Register each NEW lookupkey you create if it has a natural base data type.
   * Jivs has already registered its own lookup keys.
   * @param lookupKey
   * @param fallbackLookupKey 
   */
  register(lookupKey: string, fallbackLookupKey: string): void;

  /**
   * Returns the fallback LookupKey for the value passed in, or null if not found.
   * @param lookupKey 
   */
  find(lookupKey: string): string | null;

  /**
   * Calls the function with the supplied lookup key, then each fallback in order.
   * Use it to do work with each key until that work succeeds.
   *
   * Return true from the function to stop processing, or false to try the next key.
   * The function can use a closure to retain the result of its work.
   * ```ts
   * let value_from_closure = ...; // replace with the actual value you want to check
   * let string_to_create = '';
   * const result = fallbackService.process('PositiveInteger', lk => {
   *     let fmt = services.getFormatter(lk); // mock function to get a formatter for the lookup key
   *     if (fmt && fmt.supports(value_from_closure))
   *     {
   *         string_to_create = fmt.format(value_from_closure);
   *         return true;
   *     }
   *     return false;
   * });
   * ```
   * @param lookupKey - The first key to process.
   * @param fn - Processes a key and returns true when processing is complete.
   * @returns True if the function returned true; false if the chain ended first.
   * @throws CodingError if a loop is encountered in the fallback chain.
   */
  process(lookupKey: string, fn: (fallbackLookupKey: string) => boolean): boolean;

  /**
   * Determine if the initialLookupKey can fallback to the targetLookupKey.
   * @param initialLookupKey 
   * @param targetLookupKey 
   * @returns true when fallback is possible, false otherwise.
   */
  canFallbackTo(initialLookupKey: string, targetLookupKey: string): boolean;

  /**
   * If lookupKey is registered, this follows the chain of fallbacks until
   * it finds the deepest match. If not found, returns null.
   * @param lookupKey 
   * @returns the deepest match or null if not found.
   */
  fallbackToDeepestMatch(lookupKey: string): string | null;

}

