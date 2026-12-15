import { LookupKey } from '@plblum/jivs-engine/build/DataTypes/LookupKeys';
import type { IJivsServices } from '@plblum/jivs-engine/build/Interfaces/JivsServices';
import type { IValueHostsManagerConfigBuilder } from '@plblum/jivs-builder/build/Interfaces/ManagerConfigBuilder';
import { ValueHostRulesBase } from '@plblum/jivs-builder/build/ValueHostRules/ValueHostRules';

export class NameRules extends ValueHostRulesBase
{
    constructor(services: IJivsServices)
    {
        super(services);
    }

    protected override configureRules(builder: IValueHostsManagerConfigBuilder): void
    {
        builder.field('FirstName', LookupKey.String, { propertyName: 'firstName' })
            .requireText({ errorMessage: 'Enter your first name.' });
        builder.field('LastName', LookupKey.String, { propertyName: 'lastName' })
            .requireText({ errorMessage: 'Enter your last name.' });
        builder.containerIdentifier = '#shell-fixture-form';
    }
}
