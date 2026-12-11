# Pinned World compatibility

[Headless World host](../../../apps/world-host/README.md) · [Composition ADR](../../../docs/adr/0003-demand-led-composition.md)

Retains exact normalized requests, editions, role bindings and readback for historical saves.
These adapters can feed the same checked command path, but their finite evidence and context
must not become design defaults for unrelated requests. Publishing a new capability never
redirects a recorded catalog lock.

- [Surveyed parcel and cottage editions](river-site/README.md): four-role and five-role
  reference Worlds. Tests exercise both and reconstruct recorded evidence without writing.
