# Frame-local terrain relief

[Nature pack](../README.md) · [Stage 1 base surface](../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#relief-watersheds-and-surface-composition) · [Seed contracts](../../../packages/contracts/README.md)

[ReliefSampler](relief.ts) prepares a pinned seed, frame, stable relative feature key, datum and zero to eight ordered bands. Each band contributes a centred smooth value or a positive ridge to the datum. Zero bands is a genuinely flat valid surface. All elevations are in integer millimetres; the input sample lattice uses signed whole metres. Its ±4,000 m vertical envelope keeps subsequent local float-buffer coordinates within half a millimetre. Decode or edit constraints before sampling, never derive the seed from a job, cell or writer ID.

The mixer reads the first four SHA-256 digest bytes big-endian. It folds the band index and the low and high two's-complement 32-bit words of signed X and Z lattice indices, in that order, then divides the unsigned result by 2^32. It is a dense visual draw, not an entity identifier. Interpolate corner draws with cubic smoothstep on each axis; ridge mode uses 1 − |2n − 1|. Sum in declared order and round the final height once, ties towards positive infinity. The receipt digest also binds the frame and precise parameters; the draw seed does not change merely because the frame instance or datum changes. Tests pin known positive/negative-coordinate heights and compare flat relief, translations of the datum and seed variation. Run `npm exec vitest run tests/unit/relief.test.ts`.

Sampling one point costs four corner hashes per band with constant temporary storage. This module does not claim downhill drainage, terrain cuts, visual quality or release evidence.
