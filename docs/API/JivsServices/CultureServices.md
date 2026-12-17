# CultureService
Jivs is localizable, especially when it comes to parsers and formatters. `CultureService` is a class that identifies the cultures your app will support. By "Culture", we mean the classic ISO language-region stuff, like 'en-US' (US English), 'de-DE' (Germany German), etc.

Actual localization rules are found within the parsers and formatters, but they get the culture from `CultureService`.

As a result, you must ensure `CultureService` is correctly configured with suitable ISO language-region names.

Within the `registerCultures()` function of your `create_JivsServices.ts` file, you will see an initial setup like this:

```ts
export function registerCultures(cs: ICultureService): void
{
   let cultures: Array<CultureIdWithFallback> = [
            {
                cultureId: 'en',
                fallbackCultureId: null    // when this is the default culture,
            },
            {
                cultureId: 'en-US',
                fallbackCultureId: 'en'
            },
            {
                cultureId: 'es',
                fallbackCultureId: 'en'
            },
            {
                cultureId: 'es-MX',
                fallbackCultureId: 'es'
            }
    ];
    cultures.forEach((culture) => cs.register(culture));
}
```
- The `createJivsServices()` function itself lets you pass your default culture in. While it shows 'en' above, you are in control of this function. Modify it as it serves you best.
- In `registerCultures()`, update the array to reflect your cultures. They can be specific to a region ('es-MX') or just to a language ('es').
- Cultures have fallbacks, not just 'es-MX' to 'es', but sometimes to another language entirely, like 'es' to 'en' shown above. This mostly serves parsers and formatters that may not have localization to a desired culture, but can still localize in some fashion.

## Selecting the culture used by ValueHostsManager
Each time its created, `ValueHostsManager` inherits the default culture from the CultureService.

Use this to override that default:
```ts
// prior to creating the ValueHostsManager
let rules = new MyValueHostRules(services); // your implementation does this: builder.behaviors.activeCultureId = 'en';  
let vhm = new ValueHostsManager(rules.configure());
// once the ValueHostsManager exists, change it at will
vhm.behaviors.activeCultureId = 'es-MX';
```
You can change that value on demand. However, don't share `ValueHostManager` between multiple page requests if you allow for changes because your on demand change will impact all threads.

## Changing the culture after initialization
Often a user interface provides a way to select a culture or language. There are two steps to support that when using jivs-dom:

1. Assign the new culture code to `activeCultureId`.
2. When using jivs-dom, have it notify all of the jivs-dom features to refresh themselves. They will use the new setting of `activeCultureId`.    
```ts
vhm.behaviors.activeCultureId = 'fr-CA';
vhm.services.domServices.getElementRegistry(vhm).cultureChanged();
```
The jivs-dom features that are impacted:
- SelfNamingLabelPresentation - labels that get their localized value from ValueHost.getLabel()
- LocalizeTextPresentation - DOM elements using data-jivs-role='localize'
- ErrorMessageDisplay Presentations - Model-level validation will run to have them rebuild their messages in the new language. This has side effects:
    - Expect any required validator for an unedited field to show its message. Normally we wait until edits occur.
    - Expect any External IssueFound not marked as a Type=Failure to be cleared.
    - Expect any External IssueFound with Type=Failure to be retained without a language change.

## API References
- [CultureService class](http://jivs.peterblum.com/TypeDoc/classes/jivs-engine_Services_ConcreteClasses_CultureService.CultureService.html)
---
Go to [JivsServices Home](./Home.md)

Go to [API Home](../Home.md)