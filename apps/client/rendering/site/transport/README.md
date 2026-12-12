# Road source for a retained Site

[Survey viewport](../README.md) · [Physical road contracts](../../../../../asset-packs/settlement/transport/README.md) · [Independent integration probes](../../../../../tests/integration/spatial/README.md)

[openRoadSource](source.ts) is a client host read, not a command, an alternate
World reader or a renderer. It accepts a host-owned journal, the exact installed
Site kit, a selector and an abort signal. Example: use the Site owner's birth
revision, the registered dry outlet ID and the cell containing its first exterior
station. On a `Ready` reply, `source.surface(source.owner, "path")` reads the
retained paving; `source.surface(source.landId, "ground")` reads the signed soil.
`source.bearing(request)` crops only that soil, never road paint or a synthetic
plane. A patch still needs the [bearing check](../../../../../asset-packs/settlement/transport/bearing.ts).

## What the host checks

* World, timeline, catalog, unique live terrain owner, original binding and its
  birth revision precede materialization. The [Site history reader](../../../../../asset-packs/settlement/specialists/site/history.ts)
  must still restore the exact birth request and plan. A later unrelated World
  action does not reset that origin. Appended Site geometry, unresolved reserves,
  another owner in the same Site frame or any occupancy in the selected road
  frame are outside this edition. It makes **no** clearance claim about remaining
  stock or spatial relationships to other frames.
* The actual outlet, not merely a road flag, must lead into the nominated block.
  [Measurement](evidence.ts) rebuilds only the original near survey and that
  signed page. It uses the same stock checks, dry-arm obligations, [native
  contact reader](../physical-surfaces.ts) and [basis](../frontier-basis.ts)
  as signed exploration. Origins are in metres relative to the Site. The page
  is Y-up with the same axes; nonzero positions are allowed, but a feeder
  requiring an additional fractional native phase shift is not yet accepted.
* [Sheet extraction](streams.ts) keeps soil and paths separate. Each stream
  retains whole triangles in its original frame. The contact face ordinal, not
  a shared vertex number, identifies the matching draw corners. Inconsistent
  streams refuse the whole read. Both exact three-point mouth rims stay in the
  signed frame. An origin offset does not imply an exact physical join.
* A live issue is checked by object identity with `roadSourceCurrent`. Keep the
  actual journal, kit and signal alive through verification. A concurrent
  head or view change retires the source. On cold recovery repeat admission;
  the digest binds both measured streams, the recipe, originating command and
  coordinate authority, not the old session epoch. A copied receipt cannot
  authorize another read. Lookup arrays are disposable copies.

## Cost and limits

At most 100 World revisions, one complete near response plus a single 8×8
page within **5 MiB combined**, and at most 64 lookups sharing a separate
**5 MiB cumulative copy** allowance. Both limits can be lowered. A partial
response or exhausted allowance is a refusal, not an infeasibility conclusion.
The host can yield before builds and during contact readback. Abort during open
throws; after issue it retires the lease. No live render loop, worker, body or
World events are created. Drop the receipt after use.

Run `npm exec -- vitest run tests/integration/spatial/road-source.test.ts`.
The [tests](../../../../../tests/integration/spatial/road-source.test.ts)
compare against the independent signed road fixture, exercise real flat and
tilted bearing contacts, and check cold reissue, changed writers, missing
streets, occupancy and resource refusals. No placement grant, automatic turn,
load rating, traffic simulation or game activation follows from this read.

## Opening a continuation

The [checkpoint store](../../../world/root-checkpoint-store.ts) restores a
verified root and forks a new writer. A selector alone on that child cannot
read an inherited Site: its active `timeline` differs from the original
publication. Do not stamp the old survey with the child's name or pretend the
parent is the current writer. The trusted host first pins the original
publication to the chosen descendant; the pin never enters selector data:

```ts
const scope = { ...selected, timeline: child.head().timeline };
const pin = inheritedRoadOrigin(child, kit, scope);
const result = await openRoadSource(child, kit, scope, signal, {}, pin);
```

[Origin verification](origin.ts) joins the terrain birth event, revision index
and matching terminal receipt from that [journal's history](../../../../../packages/world/history/journal.ts).
The receipt cursor can differ from the revision. A nested fork uses the
original issuing timeline, not necessarily the immediate parent. The verified
parent prefix must include the event, sequence and receipt cursor. A sibling,
a stale writer, a copied pin, or even another outlet on the same page cannot
reuse this host-only observation. Reissue after any cold restore. A root
reader needs no pin. The [installed Site protocol](../../../../../asset-packs/settlement/specialists/site/generation.ts)
does not authorize a continuation to generate a new Site.

The resulting `source.timeline` names this reader's timeline;
`source.sourceTimeline` names the original terrain publisher. The terrain's
v1 digest stays anchored there. This confers no authority to publish roads,
ignore new occupancy or reuse an ancestor's live lease. The [lineage
tests](../../../../../tests/integration/spatial/road-source-lineage.test.ts)
cover two rotated surveys, late receipts, nested recovery, independent sibling
reissue and refusal to generate a new Site on a continuation.

## Publishing one measured local crossing

[Layered road execution](execute.ts) connects a host-linked transport plan to
the ordinary World coordinator. The separately installed road edition has
exact measured stock providers, not flat Site cell recipes. Do not infer an
executable layout from the catalog name alone. The runner needs a real
installed plan projector and survey/clearance port for the chosen region.

Before planning, the host grants complete finite member assignments for one
retained Site, page and package. It cannot combine the roles of separate
alternatives. The candidate binds distinct lane and support assets and a
single compact appendix on the original terrain owner. That record preserves
the typed command, original survey authority, selected topology and per-owner
recipe digests. Geometry arrays are not written into World history. At the
publication barrier a fresh source lease must reproduce the exact selection
and resulting bindings. A candidate with a missing footing cannot advance
the World revision.

The [publication checks](../../../../../tests/integration/spatial/layered-road-publication.test.ts)
use two real signed surveys and ordinary World admission/commit. They verify
logical recovery of separate owners and terrain after a checkpoint. This is an
opt-in execution port, not a full city layout strategy or a player command.
The fresh-placement reader still refuses an occupied page; cold geometric
activation of newly committed members requires a separate exact group reader.
