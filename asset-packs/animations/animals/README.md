# Animal motion

[Animations](../README.md) · [Asset rig](../../../packages/asset-sdk/rig.ts) · [Quadrupeds](quadrupeds/README.md)

The [score compiler](score.ts) reuses the same typed, bounded motion decoder,
timing, synchronization, deterministic authored values and geometry math as
human animation. Providers advertise compatible rig landmarks; rendering
does not dispatch on species. Local pose, additive oscillation, impulse,
relative root paths and facial layers combine with an anatomy-specific gait.
Unsupported constraints are rejected. A sample is a pure function of its
absolute cursor. [Inspector clips](index.ts) resample the first three looping
scores onto the actual bind skeleton. The separate Motion editor preserves
the original score with expressions and diagnostic markers.

[Avian movement](./birds/README.md) includes flight and foot contact.

[Snakes](./snakes/README.md) motion layers.

[Crocodilians](./crocodilians/README.md) motion layers.
