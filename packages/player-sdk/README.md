# Player SDK

[Engine packages](../README.md) · [Installing a player presentation](../../apps/client/player/capabilities/README.md)

`@scenurgy/player-sdk` is the public TypeScript contract for a bundled player presentation. The [registration and capability](index.ts) describe menu order, editable fields and Director prompt codecs, independently granted catalog editions, command admission, activation and disposal. A pack can use `allocatePlayerDraft` and `playerGenesis` to follow the shared host address convention. A restored source supplies the recovered journal and optional viewpoint. It grants no new generation command.

The [view contracts](view.ts) expose flight controls, inspection values and saved viewpoints independently of the renderer. Keep renderer and worker initialization in `open` and dispose resources when an attempt ends. Import the registration from the player bundle only. A pack's headless installation continues to expose its own catalog and specialists.

An optional `editFields.link` may attach exact extra requirements to an otherwise editable form. The registration must verify the complete semantic hash before exposing a `LinkedPlayerFields` author. Its optional parameter views can disclose dependent values but must not duplicate them in field snapshots. Re-author with a fresh identity and the independently resolved edition. When a lossless round trip is impossible, keep the original advanced command active instead. See [the site presentation](../../apps/client/player/capabilities/site.player.ts).
