import { FieldValueHostConfig } from '../../src/Interfaces/FieldValueHost';
import { IJivsServices } from '../../src/Interfaces/JivsServices';
import { ValidatorConfig, ValidatorType } from '../../src/Interfaces/Validator';
import { ValueHostType } from '../../src/Interfaces/ValueHostFactory';
import { IValueHostsManagerCallbacks, ValueHostsManagerConfig, ValueHostsManagerInstanceState } from '../../src/Interfaces/ValueHostsManager';
import { createJivsServicesForTesting } from '../../src/Support/createJivsServicesForTesting';
import { Publicify_ValueHostsManager } from './Publicify_classes';
import { createStateContainer } from './utilities';

/**
 * Creates a manager with test services, optional field configs, state and callbacks.
 * The extension service and parser are disabled; the mandatory native-type guard remains enabled.
 */
export function setupValueHostsManager(configs?: Array<FieldValueHostConfig> | null,
    savedVHMState?: ValueHostsManagerInstanceState | null,
    callbacks?: IValueHostsManagerCallbacks): {
        services: IJivsServices,
        valueHostsManager: Publicify_ValueHostsManager
    } {
    let services = createJivsServicesForTesting();
    services.dataTypeCheckExtensionService.enabled = false;
    services.dataTypeParserService.enabled = false;
    let savedState: string | undefined = undefined;
    if (savedVHMState)
    {
        let stateContainer = createStateContainer([]);
        stateContainer.vhm = savedVHMState;
        savedState = JSON.stringify(stateContainer);
    }

    let setup: ValueHostsManagerConfig = {
        services: services,
        valueHostConfigs: configs!,
        capturedState: savedState
    };
    let vhm = new Publicify_ValueHostsManager(setup);
    vhm.onConfigChanged = callbacks?.onConfigChanged ?? null;
    vhm.onValueHostValidationStateChanged = callbacks?.onValueHostValidationStateChanged ?? null;
    vhm.onTextValueChanged = callbacks?.onTextValueChanged ?? null;
    vhm.onValueChanged = callbacks?.onValueChanged ?? null;
    vhm.onValidationStateChanged = callbacks?.onValidationStateChanged ?? null;
    if (callbacks?.notifyValidationStateChangedDelay !== undefined)
        vhm.notifyValidationStateChangedDelay = callbacks?.notifyValidationStateChangedDelay ?? 0;

    return {
        services: services,
        valueHostsManager: vhm
    };
}

/** Creates a numbered field with valid native data and validators for the supplied condition types. */
export function setupFieldValueHostConfig(fieldIndex: number,
    conditionTypes: Array<string> | null): FieldValueHostConfig {
    let labelNumber = fieldIndex + 1;
    let config: FieldValueHostConfig = {
        name: `Field${labelNumber}`,
        valueHostType: ValueHostType.Field,
        label: `Field ${labelNumber}`,
        initialValue: 'initial',
        validatorConfigs: null,
    };
    if (conditionTypes)
        for (let conditionType of conditionTypes) {
            if (!config.validatorConfigs)
                config.validatorConfigs = [];
            config.validatorConfigs.push(<ValidatorConfig>{
                validatorType: ValidatorType.Validator,
                conditionConfig: {
                    conditionType: conditionType
                },
                errorMessage: `Error ${labelNumber}: ${conditionType}`,
                summaryMessage: `Summary ${labelNumber}: ${conditionType}`
            });
        }

    return config;
}
