# Cosmos asset pack requirements

Inherits [repository AGENTS.md](../../AGENTS.md) and [asset pack AGENTS.md](../AGENTS.md).

- Document mathematical construction in English, including coordinate frames, units, constants, equations and tolerances.
- Preserve physical meaning: distances in metres unless stated, temperatures in kelvin, periods in seconds and stellar quantities in solar units. Keep normalized artistic controls separate from physical measurements.
- Every visual provider must expose semantic parts, material slots, truthful collision/optical behavior and three genuinely different LODs through the public Asset SDK. A math kernel is not an installed provider.
- Keep deterministic seed addressing independent of iteration order. No ambient randomness or global mutable state.
- Bound tessellation and particle counts before allocation. Reject invalid inputs rather than silently clamping them.
- Commit cohesive increments and publish each checkpoint immediately. Never claim unrun tests or visual inspections.
