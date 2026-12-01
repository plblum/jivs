import { ValueHostType } from '../../src/Interfaces/ValueHostFactory';
import { createJivsServicesForTesting } from '../../src/Support/createJivsServicesForTesting';
import { CodingError } from '../../src/Utilities/ErrorHandling';
import { ValueHostsManager } from '../../src/Validation/ValueHostsManager';
import { ChangeTracker } from '../../src/ValueHosts/ChangeTracker';
import { MockJivsServices, MockValueHostsManager } from '../TestSupport/mocks';

/**
 * Creates a manager with two independently adjustable ValueHosts.
 */
function setup()
{
    let manager = new MockValueHostsManager(new MockJivsServices(false, false));
    let first = manager.addMockValueHost('First', 'String', 'First');
    let second = manager.addMockValueHost('Second', 'String', 'Second');
    return { manager, first, second };
}

// Constructor choices define which hosts can affect subsequent checks.
describe('ChangeTracker constructor', () =>
{
    test('An array tracks its supplied hosts rather than every host in the manager', () =>
    {
        let { first, second } = setup();
        let testItem = new ChangeTracker([first]);
        second.changeCounter++;
        expect(testItem.inputChanged()).toBe(false);
        first.changeCounter++;
        expect(testItem.inputChanged()).toBe(true);
    });

    test('A manager and names track only the named hosts', () =>
    {
        let { manager, first, second } = setup();
        let testItem = new ChangeTracker(manager, ['Second']);
        first.changeCounter++;
        expect(testItem.inputChanged()).toBe(false);
        second.changeCounter++;
        expect(testItem.inputChanged()).toBe(true);
    });

    test('A manager without names captures all existing hosts', () =>
    {
        let { manager, first, second } = setup();
        let testItem = new ChangeTracker(manager);
        first.changeCounter++;
        expect(testItem.inputChanged()).toBe(true);
        testItem.refresh();
        expect(testItem.inputChanged()).toBe(false);
        second.changeCounter++;
        expect(testItem.inputChanged()).toBe(true);
    });

    test('An empty name list also captures all existing hosts', () =>
    {
        let { manager, second } = setup();
        let testItem = new ChangeTracker(manager, []);
        second.changeCounter++;
        expect(testItem.inputChanged()).toBe(true);
    });

    test('A manager with no hosts captures an empty snapshot', () =>
    {
        let manager = new MockValueHostsManager(new MockJivsServices(false, false));
        let testItem = new ChangeTracker(manager);
        expect(testItem.inputChanged()).toBe(false);
        manager.addMockValueHost('Later', 'String', 'Later').changeCounter++;
        expect(testItem.inputChanged()).toBe(false);
    });

    test('An empty host array is setup but will always return false for inputChanged', () =>
    {
        let testItem = new ChangeTracker([]);
        expect(testItem.inputChanged()).toBe(false);
        expect(() => testItem.refresh()).not.toThrow();
        expect(testItem.inputChanged()).toBe(false);
    });

    test('An unknown name is rejected instead of silently omitting the dependency', () =>
    {
        let { manager } = setup();
        expect(() => new ChangeTracker(manager, ['First', 'Missing']))
            .toThrow('Value host "Missing" not found');
    });

    test('A null or undefined constructor argument is rejected', () =>
    {
        expect(() => new ChangeTracker(null!)).toThrow(CodingError);
        expect(() => new ChangeTracker(undefined!)).toThrow(/Invalid argument/);
    });
});

// Checks compare captured identities and counters without modifying the snapshot.
describe('ChangeTracker.inputChanged', () =>
{
    test('Repeated checks continue to report changed inputs until the snapshot is refreshed', () =>
    {
        let { manager, first, second } = setup();
        let testItem = new ChangeTracker(manager);
        expect(testItem.inputChanged()).toBe(false);
        first.changeCounter++;
        second.changeCounter++;
        expect(testItem.inputChanged()).toBe(true);
        expect(testItem.inputChanged()).toBe(true);
    });

    test('Replacing a host is detected even when its counter is unchanged', () =>
    {
        let { manager, first } = setup();
        let testItem = new ChangeTracker(manager, ['First']);
        let replacement = manager.addMockValueHost('First', 'String', 'First');
        expect(replacement.changeCounter).toBe(first.changeCounter);
        expect(testItem.inputChanged()).toBe(true);
        expect(testItem.inputChanged()).toBe(true);
    });

    test('Hosts added after capture are not tracked', () =>
    {
        let { manager } = setup();
        let testItem = new ChangeTracker(manager);
        let later = manager.addMockValueHost('Later', 'String', 'Later');
        later.changeCounter++;
        expect(testItem.inputChanged()).toBe(false);
    });

    test('A missing captured host is reported even after another captured host changes', () =>
    {
        let { manager, second } = setup();
        let testItem = new ChangeTracker(manager);
        manager.discardValueHost('First');
        second.changeCounter++;
        expect(testItem.inputChanged()).toBe(true);
        expect(testItem.inputChanged()).toBe(true);
        manager.addMockValueHost('First', 'String', 'First');
        expect(testItem.inputChanged()).toBe(true);
    });
});

// Refresh establishes a new counter baseline for the same selected hosts.
describe('ChangeTracker.refresh', () =>
{
    test('Refresh updates every tracked counter without including later hosts', () =>
    {
        let { manager, first, second } = setup();
        let testItem = new ChangeTracker(manager);
        let later = manager.addMockValueHost('Later', 'String', 'Later');
        first.changeCounter++;
        second.changeCounter++;
        later.changeCounter++;

        expect(testItem.inputChanged()).toBe(true);
        testItem.refresh();
        expect(testItem.inputChanged()).toBe(false);
        later.changeCounter++;
        expect(testItem.inputChanged()).toBe(false);
        second.changeCounter++;
        expect(testItem.inputChanged()).toBe(true);
        testItem.refresh();
        expect(testItem.inputChanged()).toBe(false);
    });

    test('Refresh tolerates a missing captured host, which remains changed', () =>
    {
        let { manager, second } = setup();
        let testItem = new ChangeTracker(manager);
        manager.discardValueHost('First');
        second.changeCounter++;

        expect(() => testItem.refresh()).not.toThrow();
        expect(testItem.inputChanged()).toBe(true);
        manager.addMockValueHost('First', 'String', 'First');
        expect(testItem.inputChanged()).toBe(true);
    });
});

// Disposal releases tracked hosts so later changes do not affect the tracker.
describe('ChangeTracker.dispose', () =>
{
    test('Disposing stops tracking and can be repeated', () =>
    {
        let { manager, first } = setup();
        let testItem = new ChangeTracker(manager);
        expect(() => testItem.dispose()).not.toThrow();
        first.changeCounter++;
        expect(testItem.inputChanged()).toBe(false);
        expect(() => testItem.refresh()).not.toThrow();
        expect(() => testItem.dispose()).not.toThrow();
    });
});

// Real ValueHosts demonstrate counter changes and identity replacement.
describe('ChangeTracker integration with ValueHostsManager', () =>
{
    test('Setting a value and replacing a host are detected through the real manager', () =>
    {
        let manager = new ValueHostsManager({
            services: createJivsServicesForTesting(),
            valueHostConfigs: [{ name: 'First', valueHostType: ValueHostType.Static }]
        });
        let first = manager.getValueHost('First')!;
        let testItem = new ChangeTracker(manager);
        expect(testItem.inputChanged()).toBe(false);
        first.setValue('changed');
        expect(testItem.inputChanged()).toBe(true);
        testItem.refresh();
        expect(testItem.inputChanged()).toBe(false);
        manager.addOrUpdateValueHost({ name: 'First', valueHostType: ValueHostType.Static }, null);
        expect(testItem.inputChanged()).toBe(true);
        expect(testItem.inputChanged()).toBe(true);
        testItem.dispose();
        manager.dispose();
    });
});
