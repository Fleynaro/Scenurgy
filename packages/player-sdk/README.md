# Player SDK

[Engine packages](../README.md) · [Installing a player presentation](../../apps/client/player/capabilities/README.md)

`@scenurgy/player-sdk` is the public TypeScript contract for a bundled player presentation. The [registration and capability](index.ts) describe menu order, editable fields and Director prompt codecs, independently granted catalog editions, command admission, activation and disposal. A pack can use `allocatePlayerDraft` and `playerGenesis` to follow the shared host address convention. A restored source supplies the recovered journal and optional viewpoint. It grants no new generation command.

The [view contracts](view.ts) expose flight controls, inspection values and saved viewpoints independently of the renderer. Keep renderer and worker initialization in `open` and dispose resources when an attempt ends. Import the registration from the player bundle only. A pack's headless installation continues to expose its own catalog and specialists.
