# Modular interiors on a Site

[Levels](../README.md) · [Offer and contact policy](../site-stock.ts) · [Integration tests](../../../tests/integration/settlement/wing-services.test.ts)

The same [Level graph planner](../plan/README.md) and [shell compiler](../shell/README.md) that build standalone interiors can supply a parcel in a larger World. This is not a named layout or a mode switch in the central planner. Install the pack's `./site-stock` export, ask for **rooms:Interior**, then link requested furniture or loose objects with **site:servedBy**. For example, these ordinary Site items and extra constraints ask for a workstation and storage on one measured floor:

```ts
const items = [
  { id: "venue", form: "rooms:Interior", floors: 2 },
  { id: "desk", form: "furnish:WritingDesk" },
  { id: "seat", form: "furnish:SpindleChair" },
  { id: "case", form: "props:TravelChest" },
];
const constraints = [
  author.require("use", "site:servedBy", author.ref("venue"), author.ref("desk")),
  author.require("mate", "site:servedBy", author.ref("desk"), author.ref("seat")),
  author.require("inside", "site:servedBy", author.ref("venue"), author.ref("case")),
];
```

Pass the items to `siteDraft`, append the constraints to the existing draft constraints and submit through the installed Site host. The [test](../../../tests/integration/settlement/wing-services.test.ts) includes the complete request, an additional road link, a cold journal recovery and both near and far proof joins.

## Contracts and limits

- **rooms:Gallery** requests a single room with an entrance sweep (13 × 14 m minimum reserve). **rooms:Wing** reserves 13 × 39 m for two or three rooms. The lengths are reserves, not the installed odd-cell parcel sizes. A hard **site:floors** request selects one usable elevation or a second elevation joined by a 3.2 m rise. A third elevation is not offered here. Use the [standalone graph](../README.md) for arbitrary branches and deck graphs.
- The [graph](plan.ts) evaluates addressed variation once per module. Local `period`, `richness` and `hue` govern independent low-level controls such as dressed courses, profile, glazing, panel density, worn finish, metal trim and light channels. Placement and detail tiers do not reseed those choices.
- The [projection](project.ts) uses the actual room cuts and stair sweep, not an overlapping ramp. Upward treads meet the Site pedestrian's step limit, and the final apron shares the live road cross section. Each single-sided wall or window has an outward render face without a second collider. Interiors use the Site batch palette, not all standalone material effects.
- **site:Work**, **site:Rest**, **site:Storage**, **site:Sleep** and **site:Light** are possible dependent services. The [host](../../settlement/site/interiors.ts) fits them to the core floor, maintaining a 1.14 m aisle, 0.48 m perimeter margin and 2.26 m clear height. The upper landing is not a second furniture bay. [Furniture](../../furniture/README.md) and [indoor props](../../indoor-props/README.md) are separate optional providers; there is no implicit furniture list.
- [Readback](readback.ts) intersects the actual walk triangles on the centreline and both sides of the pedestrian envelope, rejects gaps, steep steps, blocked headroom and missing elevations, then checks the shared entrance seam. It proves this constrained through route, not arbitrary off-axis navigation, multi-storey evacuation or mobile performance.

## Interior and exterior survey

![A connected wing, through aisle and stairs, three installed furnishings, street entrance, core floor and upper landing](wing.jpg)

These Chromium/Babylon captures use the actual recovered near Site batches from the seed 387 integration request above, including the road to the well. They use the production mesh upload, glass and material-detail shaders with fixed inspection cameras and lights. The test harness does not attach input devices or render the full player environment. They are not mobile performance evidence.

The **rooms 1.1.0** edition fits each facing to the actual wall heights. A large dressed block no longer stretches from the foot of an arch to its crown as a free-standing diagonal slab. Both banks face the aisle. The named `legacyRoomsV1` export retains **1.0.0** geometry for existing pins. The mesh regression measures the transverse offset of every stair masonry and dado triangle centroid against the structural wall, checks winding on both banks and verifies the original surface stream's digest.

## Structural branching

A floor count, a service relationship and a circulation requirement are independent. In **rooms 1.2.0**, append this constraint to an ordinary Interior request without naming any builder, module or room positions:

```ts
author.require("split", "rooms:use.Branching", author.ref("venue"));
```

Or request **rooms:Branching** directly. The solver can fit a **rooms:ThreeWay** landing (arrival and two lateral connectors, minimum 27 × 39 m) or **rooms:FourWay** (additional through connector, minimum 27 × 60 m). Both accept one or two elevations. To retain through circulation, exclude the three-way topology with `author.require("through", "site:limit", "rooms:ThreeWay", 0)`. Without a branching requirement the smaller Wing and Gallery offers remain first. The `legacyRoomsV11` export keeps the previous vocabulary and construction for prior locks.

The planner fits a rectangular hub beyond the service floor, distributes a round destination and rectangular destinations across the remaining sockets by seed and adapts their aperture profiles with native swept connectors. The [branch survey](branches.ts) recovers the actual landing and terminal floor rims from their triangles. It checks three uninterrupted routes across each pair of thresholds, upward-facing support and obstruction-free headroom at both tiers. It proves those routes only; additional branches do not promise additional furnishing areas.

![Four-way upper landing with a circular destination, rectangular destination, desk, stairs and envelope](junction.jpg)

The [installed Standard test](../../../tests/integration/player/p20-branching.test.ts) uses seed 984743, two elevations, separate desk, chair and hamper requests, a street connection and the two structural constraints above. It recovers a checkpoint, proves both detail tiers, displaces a connector by five centimetres and lowers a ceiling in separate negative probes. Disallowing both eligible topologies leaves the journal untouched. The Chromium views use the same fixed inspection harness as above and the actual recovered near geometry.

## Named circulation graphs

To author one without JSON, [name and connect the rooms](../../../apps/client/player/site-editor/README.md#name-the-rooms-and-connect-them). The installed editor uses the same [tree](circulation.ts) and [circuit](circuit.ts) structural checks as the provider. A valid graph still has to pass physical fitting and readback.

Since **rooms 1.3.0**, a request can require particular connections rather than a minimum junction degree. Keep the ordinary `rooms:Interior` item and service constraints. Add a graph to the draft's existing shapes and refer to it in a hard constraint. Nothing in the graph prescribes module positions, openings or a builder.

```ts
const modules = {
  kind: "graph",
  directed: true,
  nodes: ["hall", "bay", "stacks", "loft", "balcony"],
  edges: [
    { id: "east", from: "hall", to: "bay" },
    { id: "main", from: "hall", to: "loft" },
    { id: "span", from: "loft", to: "balcony" },
    { id: "aisle", from: "loft", to: "stacks" },
  ],
};
const command = {
  ...draft,
  shapes: { ...draft.shapes, modules },
  constraints: [
    ...draft.constraints,
    author.require("paths", "rooms:circulation", author.ref("venue"), author.shape("modules")),
  ],
};
```

A directed edge means “grow this connection away from the entrance”, not “walk one way”. IDs are local labels, not direction, position or style hints. The [planner](circulation.ts) derives the root, orders subtrees by size and searches free sockets. It backtracks when a landing would be reused or fail to fit. One leaf gets a circular chamber, the remaining chambers are rectangular, and each connector mates two matching cross sections. Adjacent arms can use different profiles. The existing entrance, separate furnishing bay, room cuts and corridor sweeps remain part of the same physical assembly. Set `floors: 2` on the venue for one 3.2 m flight to the largest connected branch. It is not necessary to name that branch.

**Tree boundaries:** fresh named owner, one or two elevations, directed tree of 3–8 nodes, 2–3 children at its root and 0–3 at each other node. Use unique node and edge IDs of up to 20 ASCII letters, digits, underscores or hyphens, starting with a letter. The minimum reservation is 39 × 72 m. A five-by-three grid bounds the socket search to 512 probes; some valid trees may still not fit. An unsupported cycle, unconnected chamber, excessive degree or omitted proof cannot silently become a smaller wing. Ordinary requests without a graph keep their existing choices, and `legacyRoomsV12` preserves the previous vocabulary and recipes.

![A furnished entry, two distinct junctions, stair flight and mixed profiles recovered in one Standard World](circulation.jpg)

The [installed example](../../../tests/integration/player/p20-circulation.test.ts) uses a different seven-node tree, seed 527713 and an independent street link. Both detail tiers survive checkpoint recovery. The [physical reader](survey-network.ts) joins the named connectors back to measured floor rims, including every tread between the lower and upper hubs. Reassigning endpoints across floors or moving one tread fails verification. An odd cycle leaves the World unchanged. The image shows the recovered near tier with the same inspection lighting as above. It is not a city-density or mobile performance benchmark.

## Close one additional connection

**rooms 1.4.0** keeps the same shape, operation and 39 × 72 m reservation. You can now add one more edge without prescribing any coordinates. For example, in the tree above add `{ id: "return", from: "bay", to: "stacks" }` for **one floor**. Two independent paths now lead from the entrance to the same room. A two-floor version needs a branch leaving the entry **outside** this cycle: introduce two new nodes `porch` and `side` and two edges `porch → hall` and `porch → side`. The engine chooses which eligible edge rises, so the loop may be on either floor.

- **Input:** a connected simple graph with 4–8 nodes and as many edges. Directions must let one entrance reach every node. If a directed ring leaves the entrance unspecified, the engine tries feasible roots in seed order. Its stem occupies one of the four cardinal sockets. Odd cycles, parallel spans, detached components, excessive degree and multiple loops are unsupported.
- **Fit:** the [bounded station search](circuit.ts) picks the next chamber with the fewest available positions, intersects the free sockets of all its placed neighbours and rolls back the station on failure. It tries at most 1,024 placements across all entrances and rises. With two levels, removing the chosen flight must disconnect the graph: climbing on the cycle would leave a 3.2 m mismatch on the other path. The entire first 8 m longitudinal interval expands to 14.7 m, not just the stair edge. A valid graph may still have no fit.
- **Geometry:** the existing [Levels solver](../plan/search.ts) must mate both ends of the final passage with matching planes and empty collision volumes. A loop with no terminal uses a two-socket round room. A diameter of 5.1–5.2 m leaves the two 1.76 m half-chords of adjacent cuts disjoint, including their jambs. No passage is removed to achieve closure.
- **Evidence:** the [reader](survey-network.ts) reconstructs lattice stations from floor fans, checks unique room contacts, names and incident directions, and measures continuous support and headroom through **every** edge. An alternate path cannot hide a broken seam. The [Composer and cold transfer witness](../../../tests/integration/player/p20-circulation.test.ts) requests eight rooms with a diamond join, branches, two floors, furniture and an exterior link. Moving one return by 5 cm or lowering the other ceiling by 1.45 m invalidates both detail tiers. The separate `legacyRoomsV13` recipe still rejects these graphs when reading older roots.

Run `npx vitest run tests/integration/player/p20-circulation.test.ts -t "fits two ways"` to repeat the one-cycle witness. The 1.4 reader accepts only one loop. It does not authorize arbitrary angles.

## Connect several paths without prescribing a layout

In **rooms 1.5.0**, keep using the same named graph. The [socket fitter](circuit.ts) intersects the available stations of **all** placed neighbours. It does not detect and draw specific shapes, cut a loop into a tree, or choose a "last" edge that may be discarded. A street vestibule may now have a single inward connection before the first junction. Each passage still gets its own addressed cross section; the two seats on that passage must mate.

The packet is still limited to 8 rooms and 8 links, and search still allows 1,024 placements. Consequently the number of physically possible cycles depends on the incidence graph. Loops must be even, no two connections can reuse the same opening, and one entry must reach every chamber in the supplied directions. For two floors the entry flight must be **outside all loops**. The underlying cell solver still checks the actual cuts, sweep clearance and collision volumes. The [receiver](survey-network.ts) reuses the edition's topology predicate but recovers its own positions and measured connections. The archived `legacyRoomsV14` policy is deliberately narrower.

**What if two loops meet?** They can share just one four-way chamber or a complete stretch of floor. Try a two-level example by entering the following edges in the structured editor, without placing any rooms:

```text
stairs → west     west → mid       mid → east      west → side
mid → centre      side → centre    east → end      centre → end
```

Both routes use the mid-to-centre passage. The names have no effect on connector type: removing the entry branch leaves no legal single flight. Conversely, even a connected, even-loop graph can fail to fit: two distinct cardinal stations cannot have three different common neighbours. Neither missing passages nor partial publication are acceptable.

The [cold checks](../../../tests/integration/player/p20-circulation.test.ts) compare both end planes of every named span in both transferred meshes, including the separate stair in the shared-passage case. They open a seam on one route and lower a ceiling on the other. Run `npx vitest run tests/integration/player/p20-circulation.test.ts -t "two cycles|common neighbours"` for both non-isomorphic layouts and the geometric refusal.

## Fill the parcel without prescribing room positions

**rooms 1.6.0** accepts the same `rooms:circulation` shape in the existing
editor. It can now use every station in the 39 × 72 m reservation. The
five-by-three footprint has **15 stations and 22 adjacent pairs** (12
transverse and 10 longitudinal). This is a ceiling, not a promise that every
graph fits. The [packet limits](../../settlement/site/topology.ts) still
apply: keep labels short, especially when many paths share a junction. A
serial entrance is valid; the street already occupies one socket. A second
elevation still requires one entry branch outside all cycles. There is no
third storey, diagonal span or extra furniture bay.

The [domain pass](domains.ts) removes boundary stations from four-socket
rooms, then propagates possible neighbour stations across **all** links.
A single remaining position also prevents any other room taking that space.
An augmenting-path check rejects groups competing for too few stations.
For example, four four-way junctions need four interior cells; this parcel
has just three. These tests can only reject candidates. They do not fit a
single wall or certify a route.

`planInteriorStations` from [site-stock](../site-stock.ts) exposes this discrete
search for a preflight. Its arguments are the normalized graph, seed, floor
count, optional trial observer and optional smaller search allowance. Each
attempt starts from clean masks. At most 1,024 station decisions are allowed
across all proposed entrances, stair choices and backtracks. The active
worker pays for decisions and domain revisions from the **same** delivery
account as geometry and placement. Exhausting either budget cannot authorize
fewer rooms. The compact branching trees already supported in 1.3 keep
their original 512-probe fitter. `legacyRoomsV15` preserves both the previous
8 + 8 admission and its exact unpropagated search for older catalog locks.

[Cold measurements](../../../tests/integration/player/p20-circulation.test.ts)
use no layout hints: 12 rooms with six independent cycles, and 11 rooms
reached via a stair to a network on the upper floor. The two scenes check
34 and 28 actual passage end planes respectively on each recovered tier. Both
include an independently furnished entrance and street connection. These are
geometry checks, not measurements of frame rate or player navigation.

[Station tests](../../../tests/integration/settlement/room-stations.test.ts)
vary the names, seed and all 256 subsets of eight optional links in a
15-room floor. The full 22-link variant also builds both native meshes and
checks their measured dimensions. Reproduce the new checks with
`npx vitest run tests/integration/settlement/room-stations.test.ts` and
`npx vitest run tests/integration/player/p20-circulation.test.ts -t "measures six|measures eleven|four internal"`.

## Exact raised terminal candidate (native modules only)

Use [planRaisedTerminal](raised.ts) from `@scenurgy/levels-pack/site-stock`
when fitting a **new** landing to a level, cardinal passage. Give the ordinary
Levels intent a rectangular end room with one incoming, straight ascending
stair. Use `residentFlight.rise` (31 × 53/512 m) and a run no shorter than
`residentFlight.minimumRun`. Pinning the upper room first lets the native
solver derive the lower datum without moving a terrain surface or an
existing tread.

The second argument names the end room (`room`), an unused passage
identifier (`via`), outward `axis` (x or z), `direction` (−1 or 1), and
rectangular `width` and `height` in metres. The original wall must have
enough free space for both jambs. The result contains a closed plan
(`sealed`), a single alternate cell (`opened`) and its prospective
`socket`. Only substitute that cell after proving the other side.
Do not emit both versions or mistake the opening for a committed route.

Why not move a delivered landing by a fraction of a millimetre?
The half-mm route reader accepts only exact ticks from Float32 positions.
The dyadic coordinates shared by both representations are multiples of
1/16 m. This check concerns the new level joint and its intersecting
triangles, **not** the entire stair. Final geometry and contact streams
still need independent surveys. For example, the [paired checks](../../../tests/integration/settlement/raised-terminal.test.ts)
use different seeds for the upper chamber and the receiving module.

This API does not install a World terminal, grant a terrain cut, authorize
a free exit or claim a controller traverse. Existing room catalogs,
entrance rules and retained elevations are unchanged.

## Curved terminal approaches

To require a bend without assigning room positions, install `turningRooms`
from `@scenurgy/levels-pack/site-stock` **instead of** the normal rooms pack
in a new installation. This opt-in **1.7.0** edition retains the 1.6 offers.
Request `rooms:Interior` with `uses: ["rooms:use.Curved"]` and supply the
usual `rooms:circulation` graph. Default installations and their saved
worlds still use the same exact readers. Dropping the curved requirement
allows a straight fit; a hard requirement never straightens to save space.

The [fitter](turn.ts) reserves one free horizontal terminal distinct from
the flight. The same bounded station search places all other rooms, loops
and junctions. It selects a free approach, then moves its round receiving
room 1.6–2.1 m sideways, pointing into the parcel at the boundary. Solving
the circular arc against the receiving apothem gives both length and final
tangent; the native corridor and doorway meet on a real oblique chord.
The same 3–15 room, 22 link and one- or two-storey limits apply. Only **one**
terminal swings. A closed ring with no leaf, or a terminal consumed by the
only legal stair, cannot supply this capability.

The [receiver](read-turn.ts) measures both landing chords, every shared
corner and every intermediate heading from the indexed floor faces. A chain
of clearance prisms follows those chords rather than cutting through the
inside wall. [Native slot evidence](../../settlement/builders/site/README.md#native-verification-slots)
is required before the local verifier accepts the floor.
The [World test](../../../tests/integration/settlement/room-turns.test.ts)
checks an east-facing furnished route with eleven rooms, several forks,
two loops and a flight on both cold tiers. A Havok resident walks the bend
in both directions, not the whole network.

### Pinning individual turns

For **1.8.0**, install `directedRooms` instead of `turningRooms`. It
retains the same graph and capability. To require bends at particular
links, supply a second hard graph predicate on the same role:

```ts
author.require("span", "rooms:circulation", author.ref("courts"), author.shape("plan"));
author.require("focus", "rooms:curveAt", author.ref("courts"), author.shape("chosen"));
```

The directed `chosen` graph repeats **one or two** exact edges of `plan`,
including their IDs and orientation, and only their endpoint nodes. Both
targets must be horizontal one-socket destinations. Adding this subgraph
alone requires those curves, with no need to name a provider. Omitting it
preserves the previous choice: ordinary circulation can stay straight and
`rooms:use.Curved` still lets the engine pick one free terminal.

The [fitter](turn.ts) excludes the selected links from stair options.
Once the ordinary station search succeeds, it tries at most four local
hand combinations on the same work meter. It never reruns that search for
a bend. A pair of moved stations may need a different handedness even
when each first choice fits in isolation. The [receiver](survey-network.ts)
matches every bent link to the exact selected IDs, checks the actual
projected landing polygons for overlap and measures both swept passages.
This is not general diagonal routing through a loop.

The [integration checks](../../../tests/integration/settlement/room-turns.test.ts)
cover a furnished ten-room network with a rise and two different bend
radii. They also splice two separately legal but mutually interfering
solutions. Both emission orders refuse publication, including a mismatch
on the far tier alone.

### Walk a named graph from the street

In the Player, choose **Walkable interiors** in World composer or open
[The turning courts](../../../apps/client/player/examples/README.md#the-turning-courts).
The editable example asks for the connections and two bends, not prebuilt
surfaces, stair poses or camera stops. Standard retains its own catalog.

For **1.9.0**, install `walkableRooms` in place of `directedRooms`. The
same circulation and optional directed-turn requirements apply. A two-floor
sweep now supplies the actual two fan landings, 31 treads and 31 risers to
the [shared stair receiver](../../settlement/specialists/site/steps.ts).
Each panel keeps its original graph address. The additional mechanical
role is local verification data, not another mesh, an incline or a saved
navigation hint. A one-floor sweep has no such roles.

Why the separate edition? A 3.2 m storey split into 31 equal rises did
not survive native collision cooking within the existing foot tolerance.
The [same calculation as Buildings](../../settlement/site/fit-out.ts) now
chooses 31 rises of 53/512 m, i.e. 3.208984375 m, before fitting ceilings,
walls, bends and landings. Older offers keep their geometry and contacts.
The [round-trip test](../../../tests/integration/settlement/room-walk.ts)
drives one controller from the signed street along the furnished aisle,
over both levels and through both turns. Pushing beyond either sealed
room must stop at the real wall before reversing. This is a bounded
physical walk, not automatic pathfinding or certification of all graphs.

### Two independently landed flights

The optional `relayRooms` **1.10.0** offer is not a replacement for the
1.9.0 Player tool or its saves. It accepts the same circulation graph,
directed terminal selections and furnishing contracts, now with up to three
storeys in a 39 × 84 m reservation. The address of the first staircase
comes from an admissible entrance cut. A [low-link pass](relay.ts) then
finds possible second cuts in the upper component. They share neither a
landing fan nor a pinned terminal. [Station search](circuit.ts) narrows
those choices as it fills the same 5 × 3 lattice, under the same 1,024
trial limit. Both rise intervals are 14.7 m long across the entire floor
plan, so adjoining circuits still close.

The [receiver](survey-network.ts) recovers elevation and column from real
floor fans. It independently checks both staircases, the adjoining
clearances, tread and riser aliases, and all other seams on both details.
Two independent 31-riser flights spend 62 of the 64 shared Site risers.
A third flight, a shared landing or a bypass around a rise cannot fit.
The 65,536-face and 4 MiB optical rehearsal caps are unchanged: the
[projector](project.ts) groups at most 16 reverse faces of a single named
panel so adjacent optical spans can coalesce without losing faces.

The [held-out tests](../../../tests/integration/player/interior-relays.test.ts)
compare per-part face streams, exercise changing graph incidence and names,
and walk from a signed street through a furnished cold world and back.
They do not claim arbitrary multilevel embeddings or automatic routing.

## Sampling independent furnishings

`sampledRooms` **1.11.0** is opt-in. It reuses the 1.10 geometry and
declares [quarter-cell sampling](../../settlement/site/interior-phase.ts)
on its independent, physically bearing floor grants. The wall, entry and
centre aisle are not reduced. This is an installation contract, not an
extra Director transform or an automatic change to the Player catalogue.
The [forest walk](../../../tests/integration/player/forest-wing-route.test.ts)
replays and measures the same unpaired furnishing on a 5.3 m survey.

### Resident stairs without a terminal turn

`residentRooms` **1.12.0** is an optional replacement for `sampledRooms`
at installation time, not a new Player tool. It retains the sampled
furniture contract and swept offer. Only the existing orthogonal
`rooms:Circulation` recipe changes. Earlier catalogues keep the unmodified
1.6 straight geometry; a stepped mesh there is **not** a grant to climb.

Use `rooms:circulation` and two floors, for example with links
`a→h, h→b, h→c, b→d, c→d`. The entry link ascends once and the two
arms rejoin at the same height. No terminal is available for a bend.
The [fitter](circulation.ts) keeps the same 39 × 72 m parcel, 5 × 3
stations and search budget. Both actual landings need four-triangle
rectangular fans. If the optional round profile would occupy the upper
landing, a single bounded pass finds another free leaf or two-port cell.
No authored endpoint, opening or station moves. A missing compatible
profile, impossible cut or slot mismatch refuses this candidate.

The [named fan receipt](../../settlement/specialists/site/steps.ts)
is identical in structure to the swept case. Actual treads and risers
at the calibrated pitch are measured for each owner in both Site tiers.
A one-floor graph allocates no flight. Wing and other scalar offers
receive no new contact authority from this edition.

Reproduce with `npx vitest run tests/integration/settlement/room-stations.test.ts tests/integration/player/neighbouring-rooms.test.ts --maxWorkers=1 --minWorkers=1`.
The [mixed walk](../../../tests/integration/player/neighbouring-rooms.test.ts)
crosses a generated street between a swept flight and the elevated
circuit, using 62 of 64 shared risers. This is native headless traversal
and transfer evidence, not a new browser render or device benchmark.

### Three levels without a free terminal

`stackedRooms` **1.13.0** is an opt-in installation, not a change to the
existing [imported drafts](../../../apps/client/player/examples/README.md#import-walkable-interiors).
Use the same `rooms:Interior` requirement with three floors and
`rooms:circulation`. For example, supply these connections:

```text
a → b    b → c    c → d    d → j    j → e
e → f    e → g    f → h    g → h
```

The street occupies the only unpaired end. The graph has nowhere for a
terminal bend, but a resident can reach the top loop via two independent
flights. The new stock uses the [same low-link search](relay.ts) as swept
routes. Only a sweep reserves a horizontal leaf. Four distinct landing
rooms need rectangular fans, so the [profile pass](circulation.ts) keeps
the round room off all four, choosing a free one- or two-port chamber.
A clipped fan cannot be used in place of a landing.
The [reader](survey-network.ts) remeasures all stations, inclinations,
landing boundaries and horizontal paths. It does not consult the solver's
chosen embedding. A low lintel above the second stair base fails even
with every panel and step label present.

Only the three-storey offer reserves 39 × 84 m for these straight runs.
Compact graphs keep the earlier 72 m depth and their exact recipes.
The limit remains 1,024 station trials across all competing flights and
62 of the shared 64 risers. This does not permit three independent flights,
unrestricted floor heights or ladders. The [cold checks](../../../tests/integration/player/relay-circuit.test.ts)
include a second route with loops on two different floors and a reversed
street entrance. These are headless checks of both existing Site tiers;
no new visual builder, Player menu or mobile result is implied.

### Independently measured deck heights

[Calibrated circuits](calibration.ts) opt into the same closed floor graph
with two different structural pitches, using a separate
`calibratedRooms(lowerM, upperM)` **1.14.0** installation. The parameters
are authenticated **floor-to-floor rises in metres**, not absolute heights,
a global grade offset, or settings read from an untrusted draft. Each
must fit 31 identical whole 1/512 m risers and the existing aperture and
step limits. The installer rejects off-grid requests rather than rounding
them. Exchanging the two pitches changes the pin, not the measured top.

The director can constrain either or both absolute walk surfaces with
`rooms:middleDatum(role, length)` and `rooms:upperDatum(role, length)`.
They use the survey's vertical coordinate system. The reader first checks
all local floor fans, both riser chains and the two distinct landings in
each LOD. The survey checks the selected role's grade plus that local
height twice: in structural metres and at the actual transferred vertex
precision. A neighbouring value is not a match, even inside seam tolerance.

For example, at a hard 0.0975 m ground mark and 0.09 m entry lift, the
[walk test](../../../tests/integration/player/relay-circuit.test.ts)
uses 31 × 50/512 m and 31 × 46/512 m. Its deck surfaces are **0.1875,
3.21484375 and 6 m**. The top altitude lies on the external half-millimetre
lattice, but this confers no exterior socket, route, rock cut or second
entry. The street is still the sole exit. Existing 1.13 worlds keep their
uniform rises and pins. This is an optional installed survey contract,
not a change to the default or to an imported draft.

### Paired upper passages

Install [linkedRooms](exchange.ts) instead of the closed pack for a new
**1.15.0** World. `linkedRooms(lowerM, upperM, column)` keeps the pitch
rules above. The last argument selects a lateral station on the host's
rear boundary, in units of 8 m (−2, −1, 1 or 2). The internal solver
assigns the requested upper arrival to that column under the same 1,024
trial account. It does not infer an opening from a neighbouring parcel.

1. Give a three-storey interior the usual `rooms:circulation` graph.
   Add `rooms:upperExit(host, selection)`, where the shape is a directed
   subgraph containing **one** existing edge with the same ID and endpoints.
   Its arrival must be the second flight's upper landing. No selection
   means the original closed post-state, not a guessed outgoing link.
2. Ask for another entity of type `rooms:Annex`. This is an independently
   graded receiving chamber with no ground entrance. Place the two dry
   parcels so the raised departure (local −Z) and receiving (+Z) planes
   meet. The chamber has its own survey identity, collision and materials.
   They share no floor, wall, height offset or mutable provider state.
3. [Measured readback](read-exchange.ts) checks each real floor fan,
   the 2.5 × 2.625 m transfer's deck, roof, plinths, and three clearance
   cuts in both tiers. A mandatory survey check pairs the two outer planes
   one-to-one in the actual rigid frame. Normals oppose and the sill and
   crown match at uploaded Float32 precision and on the external 0.5 mm
   lattice. This check applies even without a requested absolute datum.

The [public command and cold walk](../../../tests/integration/player/raised-receiver.test.ts)
use 4 m stations. The 11 × 21 and 3 × 3 parcels meet at Z = −38 m,
with the chamber displaced 8 m laterally. The visitor climbs two real
flights, crosses at Y = 6 m to the second owner and returns without a reset.
An orphan, competing receipt or blocked passage rejects the candidate.
This is a parcel-to-parcel transfer in a single survey, **not** a second
street terminal, a ground cut, a cave, arbitrary routing or a change to
the default Player. Existing 1.13 and 1.14 receipts stay closed.

### Independent upper receiver

Use `linkedRooms(lowerM, upperM, column, "opposed-upper/v1")` to opt
into **1.16.0**. The sketch and selected directed edge are unchanged.
The measured aperture is now 2.5 × 3 m and the one-to-one survey check
comes from [independent stock declarations](../../settlement/site/raised-socket.ts),
not a lookup of two room names. Besides the room receiver, you can
install [Hollow's carved ledge](../../settlement/specialists/site/README.md#raised-rock-ledge)
and request `hollow:RockLedge` instead. No extra placement grant or
rear street access follows. Omitting the fourth argument retains 1.15.

### Hard chamber dimensions

Install [profiledRooms](footprints.ts) instead of `residentRooms` in a
**new**, opt-in 1.17.0 catalog. Keep the usual `rooms:circulation`
graph. Add one hard predicate per named chamber that needs an exact plan:

```ts
author.require(
  "size",
  "rooms:footprint",
  author.ref("courts"),
  "a",
  "round",
  { value: 4875, unit: "mm" },
  { value: 4875, unit: "mm" },
);
```

The two lengths are local X and Z spans before the building turns. Use
`box` for independent lengths, `round` for one diameter supplied twice.
Each span must be 4.6–5.2 m: the existing station reserve and doorway
shoulders still apply. The straight one- or two-floor solver reserves
one free, horizontal terminal for the circular room. It assigns omitted
dimensions and all positions, ducts, finish and stair sockets. A pin
cannot move a landing into that terminal or force a second drum.
Without any pins the original 1.12 builder and reader run unchanged.

[Readback](footprints.ts) checks the four actual rectangular corners
or the clipped 48-sided rim and its two chord ends in each detail.
The nominal round diameter is the distance between opposite flats
before the cut, not the post-cut bounding box. The Float32 observation
tolerance is 0.03 mm; it never reconciles two differing source values.
See the [authored and cold tests](../../../tests/integration/player/room-footprints.test.ts).
No new Player registration, exterior access or permission follows.

## Fitting a supplied shell

The [partition provider](fit-out.ts) consumes the typed
[open slab](../../settlement/site/fit-out.ts) of another owner. The
[Houses adapter](../../buildings/README.md#a-fitted-ground-floor) is one
consumer. This is orthogonal to standalone `rooms:*` graph authoring.
No Buildings symbol is required inside the Levels solver. In a compatible
local frame the door normal is +Z, and the clearance's rear edge fixes
the opening at the interior wall. The original `partitions` requires a
centred port. Its opt-in successor `offsetPartitions` (1.1.0) passes the
host's true lateral station to the first cell. It requires both shoulders
inside the façade and at least 337 mm either side of the original aisle
centre, without moving the floor, partitions or furniture reservation.
Neither supplier infers a rotated or unmatched port. The paired host
additionally [measures the entire opening](../../settlement/site/fit-out.ts)
independently of that central path.

An even number of transverse backing lines (2–14) divides the slab into
a row of cells, each at least 2 m deep. The centred cell supplies a
rectangular service floor and reserves the aisle. The standard
[chamber compiler](../shell/room.ts) emits floors and ceilings for each
cell but only one socket wall per shared edge. The host keeps its outside
walls. Supplier style controls drive the lights, inner profile and finishes.
The [independent reader](read-infill.ts) checks the actual jamb and transom
triangles, clear prism, ceiling and three continuous support sections from
the rear room to the road at both distances. See the
[replacement-host and replacement-guest tests](../../../tests/integration/settlement/native-infill.test.ts).

## Continuous links inside a host

The [vertical supplier](stack-fit-out.ts) accepts an explicit
[stack grant](../../settlement/site/fit-out.ts), not a storey count inferred
from a roof. A host supplies its doorway, walk elevations, clear heights
and bands where it permits full-height voids. Each candidate must leave a
central floor, a strip beside the glazing and flat end landings. One band
is selected deterministically before detail generation.

The longest rise determines the common run. Native Level sweeps connect
paired landing sockets and stay separate in three dimensions. There are
no duplicate decks in the well. The inclined floor itself carries the
player: neither stair-shaped visuals over a ramp nor a hidden lift. A
26.5% maximum grade leaves room for the capsule's slope correction at
the break between flat and inclined surfaces. This is a traversal bound,
not an architectural accessibility standard.

[Readback](read-stack.ts) checks projected areas, winding, actual aperture
triangles and clear continuous sections across the entrance, turns, inclines
and landings. [Cold walkthroughs](../../../tests/integration/settlement/stacked-infill.test.ts)
exercise the [Buildings host](../../buildings/README.md#fitted-storeys) at
both distances. Only the near packet is a Havok authority. The contract
does not yet distribute furniture between floors or embed arbitrary room
graphs in apartment towers.

## Discrete stairs inside a host

Use `stepped(20)` from `@scenurgy/levels-pack/stack-fit-out` in place of
`vertical` when installing [fitted storeys](../../buildings/README.md#fitted-storeys).
This changes the catalog, not the director's Housing or Habitable goals.
The supplier accepts 17–24 risers per storey. The host grants floor datums
and a through well, not a teleport destination. Each run is a native
[stepped corridor](../shell/corridor.ts): flat tread, vertical riser, then
the next tread. The last step uses the next room's floor fan as its landing.
Recessed edges use vertex colour so the treads remain readable from above.
The module adds no duplicate floor, invisible slope or secondary stair mesh.

The [independent reader](read-steps.ts) checks every signed tread and
riser triangle, dimensions, complementary diagonals, landing fans, lateral
clearance and headroom in both detail tiers. A clearance envelope rejects
unexpected intrusions; it cannot provide support. The [cold receiver](../../settlement/specialists/site/steps.ts)
then compares every indexed walking and riser corner with the approved
stock, reconstructs the rotated flight and bills the coordinate witness.
The [near walker](../../../apps/client/rendering/site/native-ground.ts) must
still inspect and sweep these very contacts in both directions. A missing
step, reversed riser or low ceiling is not a reason to substitute a ramp.

This grant is for straight axial flights, not spirals, a general route solver,
or a change to shared apartment cores. The resident checks at most eight
flights and 64 risers together, so a four-storey request with 24 steps per
storey cannot be admitted. See the [recovery, ascent and refusal tests](../../../tests/integration/settlement/stair-contacts.test.ts).

Chromium / Babylon WebGL2, restored near stock, seed 50617. Each flight
has 20 risers of 164 mm and a 342 mm going. These are static camera views
of the same checked three-storey mesh used by the walkthrough.

![From the lower room, looking up through the fitted corridor](stairs-approach.jpg)
![The upper room floor doubles as the receiving landing](stairs-descent.jpg)

## Shared circulation on retained decks

[Common access](shared-fit-out.ts) reserves a well before the host emits
any geometry. The [deck contract](../../settlement/site/fit-out.ts)
specifies actual floor heights, clear soffits, partition stations and
allowed bearing strips. The host can refuse a cut. Given an accepted
opening, Levels seats continuous inclines on its two ends, caps unused
ends and joins each landing to both banks of private cells. The same
26.5% traversal limit applies; these are modelled sloping floors, not
stair treads or an accessibility certification.

[Verification](read-shared.ts) reads the transferred geometry, including
the reverse optical faces, openings and clear room interiors. The
[apartment host](../../buildings/apartments/README.md#site-shared-core)
keeps responsibility for the exterior and every deck. No private
furnishing surface or arbitrary interior graph is implied.

### Stepped common core

[steppedCells](shared-fit-out.ts) takes an explicit riser count and uses
the same straight flights as the discrete house supplier. In a
[shared apartment wing](../../buildings/README.md#stepped-apartment-wings)
the guest instead requests a seat on the host's own floor panels.
Levels fills the approach tread left out by the ground finish. The first
and last bearings are existing slab ends; subsequent flights use the
retained upper plate, never a second floor. No incline is emitted.

[Shared readback](read-shared.ts) still checks partitions, room access and
the sides of the well. The [stair probe](read-steps.ts) measures the
rectangular bearings and every intervening tread and riser in both tiers.
A missing, doubled or optical-only bearing fails before publication.
`commonAccess` and `privateCells` retain their incline contracts.

### Static private doors

[The optional supplier](shared-fit-out.ts) takes an explicit installation
schedule, not a second command writer. `gatedCells(entries, risers = 18)`
fits an existing stepped wing. Each of up to eight entries selects a
[unit](#local-room-addresses), a native `door` (`split`, `iris`, `shutter`
or `swing`) and a required boolean `open`. Order is irrelevant. Duplicate
or missing addresses fail. An empty list requests stricter frame checks
with no extra door geometry. See the [host example](../../buildings/README.md#installing-static-private-doors).

The normal passage gate sits 14 mm inside a corridor. A bank partition
is a single wall: here the same leaf fan is flush to its real arch or
chamfer. Each closed profile has 22 structural triangles and 22 reversed
render-only triangles. [Readback](private-doors.ts) checks the opposed
windings and exact indexed profile, spandrels, owner and slot policy at
both Site detail tiers. The opening retains both control pads. Closing
omits only the through lane and furnishing grant of that unit; the bank
aisle must reach a point 560 mm outside. Opening requires the usual
through lane plus a metre of clear width across the central 480 mm
recess at walker height. Other shared panel faces must also retain
physical frontage and opaque reverse visibility.

This is static access geometry, **not** a live lock, key, animation, door
sweep or authorization for a new gameplay action. The schedule belongs
to a trusted installed edition, not to per-entity text in a saved world.
Older editions still assess the historical openings without this gate
policy. [The cold traversal](../../../tests/integration/settlement/unit-doors.test.ts)
checks a closed/open pair and failure controls.

### Local room addresses

[privateCells](shared-fit-out.ts) extends the common access supplier with
a local address reader. For example, `2.left.1` means the second storey
(street = 1), the negative-X bank in the host frame, and the first cell
starting at the rear (negative Z). The right bank is positive X. Rotation
of the whole wing and reflection of the access well do not rename a cell.
Indices must refer to existing storeys and station intervals.

The supplier emits no extra floor, furniture or collision proxy. It names
the original plate and matching opening transom, a legal private region
and a clear cross-lane. [Site](../../settlement/site/README.md#scoped-socket-floors)
must measure the grant against both real detail tiers before it can seat
an independent furnishing. [Buildings](../../buildings/README.md#furnishing-a-private-cell)
shows the two required author operations.
