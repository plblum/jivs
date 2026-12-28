# Serializing ValueHost values

Status: design for review. This feature has not been implemented.

## 1. Problem

`ValueHostsManager.captureState()` collects each ValueHost's instance state and
converts the collection to a JSON string. When the manager is recreated, it
parses that string and supplies each state to a ValueHost.

`ValueHostInstanceState.value` contains the native value. JSON does not retain
the native type of an object: a `Date` becomes a string, and a class instance
becomes a plain object. Restored values can consequently fail
`DataTypeCheckCondition` and cannot be used like the original value.

There is a second problem with `undefined`. JSON omits an object property whose
value is `undefined`. During restoration, the saved state is merged over a
default state containing `ValueHostConfig.initialValue`. If the saved value was
`undefined`, the missing property leaves `initialValue` in place.

Relevant source:

- [`ValueHostInstanceState`](../packages/jivs-engine/src/Interfaces/ValueHost.ts)
- [`ValueHostBase`](../packages/jivs-engine/src/ValueHosts/ValueHostBase.ts)
- [`ValueHostsManager`](../packages/jivs-engine/src/Validation/ValueHostsManager.ts)
- [`IDataTypeIdentifier`](../packages/jivs-engine/src/Interfaces/DataTypeIdentifier.ts)
- [`TimeSpan` example](../packages/jivs-examples/src/TimeSpan_class.ts)

## 2. Scope and decisions

- Keep the manager's captured state as a JSON string.
- Serialize object values through their `IDataTypeIdentifier` before the
  manager runs `JSON.stringify()`. Deserialize them when restoring the
  ValueHost.
- Use `DataTypeIdentifierService.find(value)` to select the identifier for
  the actual object. Save that identifier's `dataTypeLookupKey` in the
  captured ValueHost state.
- The new instance-state `_sdt` (serialization data type) is internal
  serialization metadata. It is distinct from `ValueHostConfig.dataType`,
  which describes the type configured for the ValueHost.
- Serialize a copy of the state. The live instance state and its native value
  must not change during capture.
- Primitive values and `null` do not need an identifier to pass through JSON.
  `undefined` needs a special marker because JSON omits its property.
- An object with no matching identifier causes capture to throw. Applications
  register an identifier for each native object type they use, including a
  plain object or array if it is the ValueHost's value.
- The identifier is responsible for serializing and deserializing its value,
  including any nested objects or arrays. Jivs does not traverse the value
  looking for nested native types.
- `NaN`, `Infinity`, `-Infinity`, and negative zero are not supported Jivs
  values. They are not alternative representations of an unknown value; use
  `undefined`.
- Deserialization is internal to Jivs and may assume the captured state was
  correctly serialized. No legacy captured-state format needs to be supported.

## 3. Identifier contract

Extend `IDataTypeIdentifier` with `serialize()` and `deserialize()` methods.
Serialization receives the native object and returns a value that survives the
manager's `JSON.stringify()` and `JSON.parse()` without losing information
needed for deserialization. A plain object is a suitable result; the
identifier does not need to turn that object into a JSON string. A string or
another JSON-compatible representation may also be used.

Deserialization receives the parsed representation and returns the native
object. The methods must not mutate the live value. Identifier implementations
for primitive types also need to satisfy the interface, although the
ValueHost's capture and restoration paths do not call their serialization
methods for primitive values.

The existing service chooses the first already registered identifier whose
`supportsValue()` matches the object. It runs the lazy loader only if none
matches. Thus, overlapping identifiers must be registered with that selection
behavior in mind. The selected identifier's key, rather than the configured
data type, identifies the deserializer. Restoration must use the identifier
registered under that saved key.

Lazy loading supports two registration phases: register commonly expected
identifiers immediately and defer others until needed. `find(value)` does not
force the deferred phase if a registered identifier already matches.
`findByLookupKey()` does run the lazy loader. A lazy registration that replaces
an existing identifier must remain serialization-compatible with any state
already captured under that key; otherwise, restoration could select a
deserializer that cannot read the earlier representation.

### Date

The existing `DateDataTypeIdentifier` normally wins `find()` for Date objects,
including those configured as `DateTime`, `LocalDate`, or `TimeOfDay`. Its
serialization must retain the full Date timestamp, not just the date portion,
so deserialization recreates the same point in time.

**Recommendation:** Reject an invalid Date during serialization with a
`CodingError`. An invalid Date has no valid timestamp to preserve; it should
not become `null` or an apparently valid Date. This is a capture-time rule,
not a change to `supportsValue()` or DataTypeCheck validation.

### TimeSpan

The existing `TimeSpanIdentifier` is an example of a custom identifier. Its
serializer can return an object containing hours, minutes, and seconds; its
deserializer can use those values to construct a `TimeSpan`. The application
registers the identifier on both the capturing and restoring sides.

## 4. Captured state

Add an optional `_sdt` property to `ValueHostInstanceState` for the
captured representation. It is present only when the value needs special
restoration:

| Live value | Captured `value` | Captured `_sdt` |
| --- | --- | --- |
| Object, including Date | Identifier's serialized result | Selected identifier's lookup key |
| `undefined` | Omitted by JSON | Reserved `undefined` marker |
| Supported primitive or `null` | JSON value | Absent |

Reserve the `undefined` marker so it cannot collide with an identifier lookup
key. Its exact constant and collision handling are part of the design of the
new property.

For example, a TimeSpan might be captured as:

```json
{
  "name": "duration",
  "value": { "hours": 1, "minutes": 30, "seconds": 0 },
  "_sdt": "TimeSpan"
}
```

The serialized representation is specific to the identifier; this example
does not prescribe the shape required of every serializer.

## 5. Capture and restoration

### Capture

`ValueHostBase._captureState()` prepares a separate state for the manager:

1. If `value` is `undefined`, assign the reserved marker.
2. If `value` is a non-null object, find its identifier, serialize the value,
   and assign the identifier's lookup key as `_sdt`. Throw if no
   identifier matches.
3. Otherwise, retain the supported primitive or `null` without serialization
   metadata.
4. Add the prepared state to the container. `ValueHostsManager.captureState()`
   continues to convert the container to JSON.

Capture must not change the live state, call value-change callbacks, or change
the ValueHost's change counters. The copy includes properties introduced by
interfaces extending `ValueHostInstanceState`, not just the base interface's
properties. Unsupported non-finite numbers must not be silently captured as
`null`.

### Restoration

The manager parses the captured JSON as it does today. When the ValueHost is
constructed, its captured-state `_sdt` directs restoration:

- The reserved `undefined` marker sets `value` to `undefined`, even if the
  manager's default-state merge has supplied an `initialValue`.
- An identifier lookup key selects the identifier that deserializes `value`.
- No marker means the value was passed through JSON without identifier
  serialization.

Remove the serialization metadata from the restored live state. Fresh states,
caller-supplied native states, and already restored live states do not have
this marker and their `value` must not be deserialized by the base
implementation. Restoration does not call `setValue` or trigger change
callbacks.

### Cleanup ordering to resolve

`ValueHostsManager.applyConfig()` currently calls
`ValueHostFactory.cleanupInstanceState()` before merging defaults and before
constructing the ValueHost. With constructor-based deserialization, a cleanup
hook sees the serialized value, or a missing value for `undefined`. Decide
whether to document that contract or move deserialization earlier so custom
cleanup hooks receive the native value. Either approach must preserve the
distinction between captured and caller-supplied native state.

## 6. Boundaries and verification

The serializer is responsible for the complete object it supports. It must
prepare nested objects for JSON and reconstruct them as needed; the presence
of a `Date` inside an otherwise plain object does not cause Jivs to serialize
that Date separately.

Existing state updates use `deepClone()`. It constructs custom classes without
arguments before copying their properties. Serialization alone does not ensure
that every custom class can safely participate in later state updates. Changing
this cloning behavior or supporting classes incompatible with it is outside
the scope of this feature.

### Properties added by state extensions

The state copy retains all own enumerable properties, including properties
added by interfaces such as `FieldValueHostInstanceState`. The manager's
existing JSON conversion processes those properties and the default-state
merge retains them on restoration. JSON-compatible properties therefore
round-trip normally; the base process applies `_sdt` and identifier
serialization only to `value`.

An extension property that needs more than ordinary JSON behavior needs its
own serialization and restoration. For example, a Date property needs an
explicit representation, and an `undefined` property that must override a
non-undefined default needs a marker of its own. `_sdt` is reserved for
`value`, so it cannot identify the restoration needs of extension properties.

A custom ValueHost can override the proposed state serialization and
deserialization helpers, call the base implementations, and handle its
additional properties and markers. The restoration hook must be available
even when `_sdt` is absent, since `value` can be a primitive while an
extension property still needs restoration. An override must distinguish
captured extension data from native state supplied on construction or host
recreation. It must not mutate live state: a shallow state copy still shares
references to nested objects, so copy any extension property before changing
it. Deserialization operates on the supplied state and does not depend on
other ValueHost instance members. Restoration follows the cleanup-ordering
decision in section 5.

The design should be verified with Date and TimeSpan round trips; unchanged
live state after capture; primitive and `null` values; and `undefined` with a
defined `initialValue`. Also verify unidentified objects, identifier selection,
fresh and caller-supplied native state, extension properties and their custom
restoration, and the chosen cleanup ordering.

## 7. Implementation

The members below describe the intended changes. The cleanup-ordering decision
in section 5 remains open; it affects where the restoration rules run.

### 7.1 `IDataTypeIdentifier`

In [`DataTypeIdentifier.ts`](../packages/jivs-engine/src/Interfaces/DataTypeIdentifier.ts):

- **`serialize(value)`**: Add a required method that accepts a native value
  supported by the identifier and returns a JSON-compatible representation.
  The result must retain everything `deserialize()` needs after the outer
  `JSON.stringify()` and `JSON.parse()`. It must not be `undefined`.
- **`deserialize(value)`**: Add a required method that receives the parsed
  representation and returns the native value. It is the inverse of that
  identifier's `serialize()`.
- **TypeDoc**: Explain that the methods are used for ValueHost state, that
  serializers own nested values, and that serialization must not mutate the
  native value. Explain the required registration on both sides of a
  round trip and the JSON-compatible result contract.

Use types that permit different native types and JSON-compatible
representations without requiring every identifier to have the same object
shape. The two methods are required even on identifiers for primitive types.
This changes the interface implemented by custom identifiers.

Proposed signatures:

```ts
serialize(value: unknown): unknown;
deserialize(value: unknown): unknown;
```

The interface documentation specifies the JSON-compatible result even though
`unknown` does not enforce that constraint at compile time.

### 7.2 Built-in identifiers

In [`DataTypeIdentifiers.ts`](../packages/jivs-engine/src/DataTypes/DataTypeIdentifiers.ts):

- **`StringDataTypeIdentifier.serialize()` and `deserialize()`**: Return the
  string unchanged.
- **`NumberDataTypeIdentifier.serialize()` and `deserialize()`**: Return a
  supported number unchanged.
- **`BooleanDataTypeIdentifier.serialize()` and `deserialize()`**: Return the
  boolean unchanged.
- **`DateDataTypeIdentifier.serialize()` and `deserialize()`**: Convert the
  Date to a JSON-compatible representation that retains its complete
  timestamp, then reconstruct a Date with that timestamp. An ISO timestamp
  string is one suitable representation. As recommended in section 3, reject
  an invalid Date during serialization with a `CodingError`.
- **`DateTimeDataTypeIdentifier`, `TimeOfDayDataTypeIdentifier`, and
  `LocalDateDataTypeIdentifier`**: Implement both methods with the same
  full-timestamp behavior. Share the Date conversion logic rather than
  maintaining four different implementations.

The ValueHost process bypasses the primitive methods. The Date methods must
not truncate the value even when the identifier's name describes only a
date or time portion.

### 7.3 Identifier lookup

In
[`IDataTypeIdentifierService`](../packages/jivs-engine/src/Interfaces/DataTypeIdentifierService.ts)
and
[`DataTypeIdentifierService`](../packages/jivs-engine/src/Services/DataTypeIdentifierService.ts):

- **`find(value)`**: Use the existing method for capture. It returns an
  identifier, not just its key. It checks already registered identifiers in
  order; its lazy loader runs only if none matches. Do not substitute
  `ValueHostConfig.dataType` or fallback lookup for this selection.
- **`findByLookupKey(key, caseInsensitive)`**: Use the existing exact-key
  lookup for restoration, with case-insensitive matching. The captured key
  identifies the serializer actually used; do not follow a fallback to a
  different identifier.
- **Registration**: Retain the current service, replacement, and lazy-loading
  behavior. The matching identifier must be registered when capturing and an
  identifier with the same key and compatible serialization must be available
  when restoring. Document the two-phase registration behavior and the
  compatibility requirement when a lazy registration replaces an existing
  identifier.

No new service or lookup API is needed for the proposed process. Document the
existing selection order where it is relevant to serializer authors.

### 7.4 `ValueHostInstanceState` and the reserved marker

In [`ValueHost.ts`](../packages/jivs-engine/src/Interfaces/ValueHost.ts):

- **`ValueHostInstanceState._sdt?: string`**: Add the internal serialization
  data type property. Document that it belongs to captured state and is
  removed during restoration; it is not the configured data type.
- **`ValueHostInstanceState.value`**: Update the comment to distinguish the
  native live value from its serialized representation in captured state.
- **Reserved `undefined` marker**: Define a shared constant for the string
  `undefined`. Treat it as reserved, using case-insensitive comparison
  consistent with identifier registration and lookup. If the identifier
  selected for an object uses that reserved key, capture must throw rather
  than create state that would restore as `undefined`.
- **`IValueHost._captureState()`**: Update its contract to describe the
  captured representation and the requirement not to change live state.
  Custom `IValueHost` implementations that capture state must follow the same
  representation.

The existing
[`StateContainer.vh`](../packages/jivs-engine/src/Interfaces/ValueHostsManager.ts)
can continue to hold `ValueHostInstanceState` entries. No new container or
manager configuration property is required.

### 7.5 `ValueHostBase` capture

In [`ValueHostBase.ts`](../packages/jivs-engine/src/ValueHosts/ValueHostBase.ts):

- **`_captureState(stateContainer)`**: Prepare and push a separate state
  object instead of pushing `_instanceState` itself. Preserve all other state
  properties and replace only the captured `value` and `_sdt` as needed.
- **`serializeInstanceState()`**: Add a protected helper for the capture
  rules, returning a prepared copy of the complete state, including extension
  properties. An override can call the base helper and prepare additional
  properties for JSON without mutating live state. It must not call
  `updateInstanceState()` or `setValue()`.
- **Errors**: Use the existing `CodingError` conventions for a missing object
  identifier, a reserved-key collision, and unsupported non-finite numbers.
  Include enough context to identify the ValueHost. Do not catch a serializer
  error and continue with a value that appears successfully captured.

Apply these rules in order to the live value:

1. Make a separate copy of the state. Do not use a deep clone of the native
   value as a substitute for its identifier's serializer.
2. For `undefined`, set `_sdt` to the reserved marker. The value property may
   remain `undefined`; JSON will omit it.
3. For `null`, a string, a boolean, or a finite number, retain the value
   without `_sdt`. Do not invoke an identifier.
4. For a non-null object, call `dataTypeIdentifierService.find(value)`. If no
   identifier is found, throw. If its key is reserved, throw. Otherwise call
   its `serialize(value)` and store the result in the copied state's `value`
   and the identifier's key in `_sdt`.
5. Reject `NaN` and infinities instead of allowing JSON to convert them to
   `null`. Negative zero is unsupported, but needs no special handling; JSON
   normalizes it to zero. Other values outside the supported JSON-compatible
   value contract must not be silently lost.
6. Push the prepared state. The live state, value, counters, and callbacks are
   unchanged. The identifier owns nested serialization; do not traverse the
   object in this process.

### 7.6 `ValueHostBase` restoration

- **Constructor**: Under the constructor-based design, restore the state after
  the manager reference is available and before assigning the state as the
  live `_instanceState`. Use a focused helper for the restoration rules.
- **`deserializeInstanceState(state, identifierService)`**: Add a protected
  helper for the restoration rules. Supply the identifier service from the
  manager so the helper can work on the supplied state without depending on
  other ValueHost instance members. Do not modify a caller-owned state object,
  use `setValue()` or `updateInstanceState()`, or send value-change
  notifications. Invoke the hook even when `_sdt` is absent so an override can
  restore extension properties using its own markers.
- **Subclassing**: Overrides operate on the supplied state and do not depend
  on other ValueHost instance members. This also makes the helper suitable for
  invocation from the base constructor.

Apply these rules:

1. If `_sdt` is absent, the base helper leaves `value` unchanged. An override
   may still need to restore a captured extension property; it must use its
   own marker to distinguish that property from native state.
2. If `_sdt` is the reserved `undefined` marker, explicitly set `value` to
   `undefined`. This replaces any `initialValue` introduced by the manager's
   default-state merge.
3. Otherwise, find the identifier by the saved key and call
   `deserialize(state.value)`. Store the returned native value. A missing
   identifier must surface as an error; do not leave the serialized value in
   live state.
4. Remove `_sdt` from the state that becomes live. Keep the remaining state
   properties intact.

These are the value rules regardless of the resolution of cleanup ordering.
If restoration moves before cleanup, relocate the restoration step and ensure
it runs exactly once; do not also deserialize again in the constructor.

### 7.7 `ValueHostsManager` and factory ordering

In
[`ValueHostsManager.ts`](../packages/jivs-engine/src/Validation/ValueHostsManager.ts):

- **`captureState()`**: Continue collecting hosts through `_captureState()`
  and calling `JSON.stringify()` once. Update its contract to explain that
  native object values are prepared by their identifiers.
- **`restoreState()`**: Continue parsing the container and retaining states
  for hosts added later. Do not deserialize based on the manager's
  configuration data type.
- **`applyConfig()`**: Preserve the distinction between an explicit native
  `initialState` and a state from captured JSON. Preserve `undefined` across
  the default merge by retaining the marker until it is resolved.
- **`ValueHostFactory.cleanupInstanceState()` and
  `IValueHostGenerator.cleanupInstanceState()`**: Resolve the open ordering
  decision before implementing this part. Document whether cleanup receives
  serialized or native values and keep the interface, factory, and generator
  contracts consistent with that decision.
- **`ValueHostBaseGenerator.createInstanceState()`**: Continue using
  `config.initialValue` for fresh state. Do not use it to replace a captured
  `undefined`.

The manager's existing delayed `addValueHost()` path must also restore a
captured object or `undefined` correctly. Replacing a host with already-live
native state must not deserialize that value again.

`ValueHostConfig.dataType`, `ValueHostBase.getValue()`, and
`DataTypeCheckCondition.evaluate()` do not need a serialization-specific
change. The restored native value continues through their existing behavior.

### 7.8 `TimeSpanIdentifier` and dependent implementations

In
[`TimeSpan_class.ts`](../packages/jivs-examples/src/TimeSpan_class.ts):

- **`TimeSpanIdentifier.serialize()`**: Return a JSON-compatible
  representation of hours, minutes, and seconds.
- **`TimeSpanIdentifier.deserialize()`**: Construct and return a `TimeSpan`
  from that representation.
- Update the example's explanation to show that registration also enables
  state serialization.

Update other `IDataTypeIdentifier` implementations and test doubles affected
by the required interface methods. Existing examples and test helpers must
continue to compile; introducing new behavior tests remains a separate review
step.

### 7.9 Implementation and review sequence

1. Resolve the cleanup-ordering question. Implement the interface, built-in
   identifiers, metadata, capture and restoration behavior, and TimeSpan
   example as a coherent code change. Include directly affected TypeDoc.
2. Compile the affected packages and submit the documented code for review.
   The interface change also affects custom identifiers in test code; make
   only the compatibility adjustments needed at this stage.
3. After code review, add and review tests one class at a time under
   [`Testing_Approach.md`](../docs/assets/Testing_Approach.md). Cover the
   rules in sections 7.5 and 7.6, the Date and TimeSpan implementations, and
   manager round trips, including the existing failing state-restoration case.
   Run the engine suite after the captured-state issue is addressed.
4. After test review, work on user documentation with the author's
   involvement.
