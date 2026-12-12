# Timed signal compilation

[Animations](../README.md) · [Wire contract](../../../packages/asset-sdk/motion.ts)

[Admission](admission.ts) owns bounded JSON decoding, forward marker references and a directed graph of attachment frames. Each track has an ID unique across tracks and events. A sync names an event instant or another track's end. A start offset adds seconds to it. A missing duration uses all remaining time. A cycle or a window that runs past the score is an error. At most 256 tracks, 128 props, 4 partners at one level and 1,024 markers share a 600 s score. The raw input budget is 65,536 values at depth 24. Names use letters, digits, underscores, dots, colons and hyphens and cannot shadow prototype properties.

[Signals](signals.ts) compile exact constants, automatic defaults, uniform ranges and normalized paths. Keys are strictly increasing pairs of phase in [0,1] and value. Outside the keyed region the nearest value holds. Choose linear, hold, smooth (default cubic) or smoother (quintic, zero velocity and acceleration at both ends). Range samples depend on seed, track ID and channel. Stable names preserve unrelated draws when a new track is inserted. Frequency curves use bounded midpoint integration, up to 4096 intervals per pass. There is no simulation history to restore.

Run `npx vitest run motion-admission` at the repository root. Cases include malformed external input, dependency cycles, phase integration and seed independence.
