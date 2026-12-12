# Static placement and surface demand

[Parent module and public entry](../README.md)

Measures independent placement, closed exclusions and boundary samples. Owns reusable spatial evidence, not renderer or native collision handles.

**Start here:** [static-placement.ts](static-placement.ts). The parent guide links the public contracts and the relevant tests; external callers should use the package’s existing exports.

[Framed planar projection](framed-planar-evidence.ts) adapts an exact measured rectangle
to an existing semantic region property without expanding its shape or admitting a foreign
frame. A specialist first proves the pad or envelope; a logical field predicate can then ask
about that same region instead of a preferred anchor or an arbitrary bounding box.

[Mesh witness sealing](mesh-witness.ts) is common to headless World publication and client adapters. It snapshots bounded, independently verified render and contact streams as typed little-endian SHA-256 digests including material and surface metadata. It does not choose a provider or prove topology; moving it here preserves existing persisted bytes.

[Detail-unit demand and leases](detail/README.md) extend explicit surface demand with independently addressed interior, support or underground resources. Consumers share exact pinned jobs while retaining separate release, priority and readiness.

The [static placement probe](static-placement.ts) also accepts up to 128 horizontal surface samples in a shared frame. Each sample names its owning part and produces a boolean from reference-level triangle winding, coplanarity and projected point containment. A missing returned sample stays unknown to the consumer. The same work and cancellation limits cover ground contact and requested surface samples.

[Primitive placement](primitive-placement.ts) measures the solid SDK box, sphere
or capsule in the exact authoritatively supplied placement frame. It resolves
the entire part ancestry and accounts for the projected extents inside the
authorized volume. A proven lowest point in the measured floor rules out
penetrating primitives, even when the visible stock is unchanged. An ambiguous
partial bounding overlap stays unknown, and a mesh digest without its indexed
contact resource never substitutes for the missing physical measurement.
Triggers do not occupy solid space. The same probe budget covers both checks.
This is static geometric evidence, not native activation or a load test; it
does not measure inter-asset contact or other unobserved floors.

[Joined route evidence](routes/README.md) reads final indexed geometry on the half-millimetre
lattice, clips clearance volumes and proves complete coplanar coverage. The same exported
operations serve settlement access providers, hall treads and crossing surfaces.
