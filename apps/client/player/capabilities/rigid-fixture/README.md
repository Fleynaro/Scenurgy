# Operate a single installed fixture in World

[Player capabilities](../README.md) · [Fixture contract](../../../../../packages/generation/rigid-fixture/README.md) · [Motion and bookmarks](../../mechanism-motion.ts)

An installed pack exposes a field schema, a catalog hint and a lazy scenario
loader. A small, trusted `*.player.ts` registration passes those declarations
to [the editor](editor.ts). No object names or asset-type dispatch table are
needed in the session, renderer or [registry](../registry.ts).
[The furniture menu](../furniture.player.ts) retains its original top-level
handle, with one independent editor per certified piece.

The registry can route a bookmark by its declared catalog, but that hint is
not a grant. The selected scenario must independently reproduce both the
catalog digest and its field schema. Numbers must use decimal notation, be
within the published limits and lie on the stated step grid. Negative dials
are allowed only inside a signed range. Those fields use a text keyboard so
that a minus key remains available on mobile devices. Authoring and raw JSON review use
the same World gateway; malformed or cross-catalog input is refused.

[The session](session.ts) verifies the committed or restored binding before
mounting the retained mesh ranges. The inspector fits the complete travel,
not just the initial pose. Commands address child occurrences; pose changes
reuse the same buffers. Closing or aborting the view retires its clock,
panel, subscriptions and GPU resources. A continuous control can offer named
landmarks and signed units without constraining playback or writes to those
values. A real detent manifest always takes priority over those shortcuts. An inspection does not grant a walk
lease, author a wider layout, or imply working interactions in older saves.

Check [catalog isolation, recovery and native geometry](../../../../../tests/integration/world/player-furniture.test.ts)
with `npm exec vitest run tests/integration/world/player-furniture.test.ts`.
