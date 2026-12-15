# Modern world generation: verified checkpoints

This is a checkpoint, not a replacement for [the acceptance plan](URBAN_WORLDS_PLAN.md).
Changes are on `feature/urban-worlds`. The modern functional pass is recorded below;
streaming performance remains an independent open item.
The examples below are intentionally paired with what is **not** demonstrated.

| Lane | Reproducible evidence | Open limit |
| --- | --- | --- |
| Editable worlds and terrain | [Sierra Coast authored land](https://github.com/Fleynaro/Scenurgy/commit/b7c674bea49dc0daf6057dd88da707573a170d85), [mountain profiles](https://github.com/Fleynaro/Scenurgy/commit/6e71c4ac82cfebd6f3856f7a3793606e4f9937d6), independent [forest cover](https://github.com/Fleynaro/Scenurgy/commit/4e7cad7818f8f6e5dd5597aab1b96bb48ce1eb33); checks in `vector-urban-examples`, `ranges`, `plant-cover` and `island-apron`. | All six editor presets generated; these views are not proof of access across every part of the island. |
| Districts and physical access | [Courtyard links](https://github.com/Fleynaro/Scenurgy/commit/78e25bc3bf77e21196ebd0fe9b4bdd3d7ec48310), [held-out slope](https://github.com/Fleynaro/Scenurgy/commit/0ee3d7da38d9028e8afb5590150e493b7f42cbd6), planted corners in `suburb-greensward`, `terrain/README.md` for shore stitch. On Hillside 73104 the terrain changes by 1.20 m under the terrace and 0.65 m under the actual house. | Do not infer that every vacant verge should be filled. Audit exclusions, the winter yard and different access grades. |
| Roads and surface rail | [Connected routes and depot](https://github.com/Fleynaro/Scenurgy/commit/86e9574c99c632e373faf13514a74490f81cf4ac), [district street axes](https://github.com/Fleynaro/Scenurgy/commit/6e84ab5a6f4d5ea98cbe68c7a956c804296b9721), [curve paint](https://github.com/Fleynaro/Scenurgy/commit/9d4c87278a4b857f16a94559d84da71b9f8fdafd). The platform fixture spans the actual page seam in [5723a11](https://github.com/Fleynaro/Scenurgy/commit/5723a11e7ee5a52af08f7caf2bcc9e8d9898722a). | The landmark role must still match the local road and walking graph. Some local districts remain visually grid-like. A route graph is not a vehicle simulation. |
| Water, coast, night and public space | [Native shore stitch](https://github.com/Fleynaro/Scenurgy/commit/35f5b183a63e612e025cba560664e4fb0baef128), [quay pockets](https://github.com/Fleynaro/Scenurgy/commit/ec09b5240fa25fccd41904d9a4aa6bb20c23bef6), [depth-dependent shore color](https://github.com/Fleynaro/Scenurgy/commit/78e27d7019a25fa00c19f2ada973dc9070c58fb9) and [direct street lighting](https://github.com/Fleynaro/Scenurgy/commit/a3ac8af56739595dfd8b10547f0e4aec7260f53e). | By design only two nearby lights cast direct light, and small resting pockets are not continuous promenades. Surf texture and some yards are still visibly repetitive. |
| Active frontages | [Covered market](https://github.com/Fleynaro/Scenurgy/commit/79b19cb39931737d562a87109cae258972549d33), [sports centres](https://github.com/Fleynaro/Scenurgy/commit/712cba59dbba8d956aa3e04755547842c1c038aa), [seafront lodging](https://github.com/Fleynaro/Scenurgy/commit/11e32f5895d6569aefab059049867b3b16a96dbe), [office windows](https://github.com/Fleynaro/Scenurgy/commit/4926c14144b7ad8134206b82403d766071e5f3c4). Selection and physical approaches are tested on real pages, including eligible addresses and protected sites that remain unbuilt. | Seafront approach checks stop at doors; they do not establish walkable rooms. Building kits still repeat some corners and lower-storey motifs. |
| River crossings | [Road bridges](https://github.com/Fleynaro/Scenurgy/commit/b995c26dcb5fc65ef7b6863af795ff419f37fc9b), [wide span](https://github.com/Fleynaro/Scenurgy/commit/a8c026572b4860e270e78c307ee056cd7245069b), [planted landings](https://github.com/Fleynaro/Scenurgy/commit/37293646330905973880c202f7ae2af9d71b3354) and [inferred combined tram bridge](https://github.com/Fleynaro/Scenurgy/commit/1647cc16654e4c20af97f3862ba81dbcb8e77c31). Real road decks fit both sides of 18, 52 and 128 m fixtures. 160 m remains an explicit non-placement. | A [dedicated tram deck](https://github.com/Fleynaro/Scenurgy/commit/711c0fc5f4cc8c6391e9a702ef5e719a5c899731) requires a connected motor detour; otherwise the shared crossing stays. This is not support for heavy railway. Single-sided approaches and protected land still reject inference. |
| Budget and streaming | [Exact static buffer reuse](https://github.com/Fleynaro/Scenurgy/commit/359b412d5354e4afda9e131b49e01dd4f2cb3772): same Babylon pixels and exact contents, `16,771,212 → 16,166,220` bytes charged on the tight 48017 Near page. [Fixed-snapshot streaming experiments](https://github.com/Fleynaro/Scenurgy/tree/experiment/stream-critical-path) are separate. | One-page transfer savings are not a browser frame-rate claim. Early demand experiments have not passed the full-trajectory criteria. Tree and road boundaries may still be visible where the distant representation ends. |

## Modern functional closeout

[Editor QA protocol, measurements and timings](URBAN_WORLDS_EDITOR_QA.md).

The final runtime snapshot is [52c3e2f](https://github.com/Fleynaro/Scenurgy/commit/52c3e2f89e6d8570aa42b0c9630760afb3dd0e04).
Its six presets passed actual editor generation with a worker in Chromium;
32 local tests passed, including the dedicated rail bridge.
Hillside, Tram and Beachfront exercised Survey, Fly movement and Street.
The freeway preset round-tripped via export, clear and import and now
generates across five owner pages. The protected reserve had two tested
locations with terrain only. Snowbound applies both the global and sheltered
yard settings on real sampled geometry.

Peak transfer among 14 sampled Near packets was 10,775,220 bytes; peak
across the six editor windows was 20,311,722 bytes. Window bytes are not
process RSS or GPU residency. The shared and dedicated river variants were
also verified on the original 32-request bridge run, separately from the
32 local editor QA tests. No long traversal or hardware FPS is inferred from
short input checks.

Full native frames were shared: Snowbound aerial, Tram street and Beachfront
survey. Snow clearance is still too uniform, distant window repetition
remains, and shoreline decor drops out abruptly with distance. Those are
visible quality limits, not evidence that the six presets failed generation.

The modern functional checks unlock the opt-in medieval phase. Matched
long-flight timing, frame pacing, boundary waits and memory remain open in
the [separate streaming experiment](https://github.com/Fleynaro/Scenurgy/tree/experiment/stream-critical-path).
