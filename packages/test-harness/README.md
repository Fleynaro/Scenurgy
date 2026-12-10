# Test harness

[Packages](../README.md) · [Testing plan](../../docs/TESTING_PLAN.md)

The [initial helpers](index.ts) validate fixture IDs and uint32 seeds, compare a reply against independent input, and expose a monotonic manual clock. Invalid input throws instead of becoming a random seed. The oracle returns explicit failure evidence. [Unit tests](../../tests/unit/harness.test.ts) cover boundary and negative controls; [property tests](../../tests/property/fixture.test.ts) preserve seeds through JSON. Full fixture manifests, report/repro CLI, geometry oracles and visual comparison are not yet implemented.

[Versioned echo reports](report.ts) contain exact fixture input, observed value and independent verdict. Replay recomputes rather than trusting a stored pass. The first CLI is oracle-only; it does not recreate the original browser or full future generation schedule.

[Preset fixture manifest](presets.ts) indexes the ten required examples by ID, default seed, expected producer responsibilities and independent evidence. These records are test metadata only; concrete capability pins, executable requests, geometry witnesses and positive/negative provider bindings are still pending. No runtime provider imports this file.
