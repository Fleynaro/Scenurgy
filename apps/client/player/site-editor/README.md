# Site sketch editor

[Player](../README.md) · [Spatial layout contract](../../../../docs/SPATIAL_LAYOUT_PLAN.md)

The [occupied-survey editor](addition.ts) is separate from the creation sketch. It takes one verified local survey, reads the installed dry entrance choices and exact retained owners, binds the original surface and selected owner as existing-only, and requests one new role with a hard road connection. It does not reissue the original terrain generator. The [player](../amendment.ts) receives reviewed data, never a writer grant. Signed frontages, typed genesis-only tools and checkpoint forks do not open this port.

The [compound field](index.ts) authors a square survey, independent named role requests, hard directed relationships and sparse painted layers. It supplies the same `sketch` basic-form value to ordinary generation, Director draft creation, translation review and preset download. It owns only an uncommitted draft and up to 32 undo snapshots. It starts no worker. The [installed player capability](../capabilities/site.player.ts) decodes the field through the [bounded reader](read.ts), compiles it to public requirements and requests admission against the host-issued root.

The [grid](grid.ts) uses one keyboard focus target and individually labelled cells. Arrow keys move the cursor. Space or Enter applies the current tool. A drag is one undo step, including a face-connected sequence of cells between pointer samples. Diagonal strokes mark the same coordinates in either direction. Cancelling a pointer or pressing Escape restores the previous data. X increases east, Z south, and coordinates start at zero. Paint multiple properties on one cell; the cell readout includes every specified channel. Use value 0 for an explicit absence; **Eraser** removes samples at the cell so it becomes unspecified. In the **Clearing** layer a positive value removes both forest and rock cover. Zero requires at least one positive density. A zero on both density channels then conflicts with the mark. An exact centre pin belongs to one named item and can be moved or released. Choose **Footprint area** and drag a rectangle for the selected object, or press Space at each opposite corner. Its outlined extent constrains the entire footprint.

The [visual projection](vector-review.ts) retains exact ordered overlap lists while the immutable vector arrays, grid size and metre pitch are unchanged. The [grid](grid.ts) compares only the sparse sources of its cell labels and markers: direct paint and pins, inherited values, overlap ordering and conflict diagnostics. A moved shape or pin invalidates both its former and current cells. The focus target, current coordinates and active footprint stay independently synchronized. Changing site width necessarily rebuilds the grid; changing metre pitch invalidates vector coverage even with the same cell count. Preview makes no feasibility claim. [The large-site witness](../../../../tests/browser/site-large-preview.spec.ts) uses ordinary edit and Save on a 48 × 48 survey; a palette-only edit needs no cell-label reads and a one-cell paint redraws that cell. Browser handler timings are indicative only, not a device performance result.

[Objects and relationships](objects.ts) can add individually named services or explicit forms, singly or in batches. Select an object to pin it. Object settings can rename it, constrain its footprint, request storeys or override world appearance. Expand **Functional uses**, check each activity required of this particular object, then choose **Apply object settings**. An explicit table can stand idle or serve as a work surface. A shelter can be required to support gatherings. Each checked activity becomes a hard unary `site:use.*` requirement on the named role. The editor preserves combinations so the planner can explain any incompatibility. Renaming preserves relationship endpoints. Removing an object also removes its incident links; Undo restores them in the same step. Links can require a walkable route, direction or centre distance in cells. Use **Served by** to bind a particular provider to a use. For example, link a work surface to its intended seat or two vendors to a shared light. A separate distance constraint can narrow that service. The [host](../../../../asset-packs/settlement/specialists/site/README.md) derives any missing obligations and checks the physical interface. Fractional cell sizes are editable in centimetre steps. **Start empty** clears marks, objects and relationships while retaining the landscape parameters. Reducing the survey width refuses any edit that would crop a known mark or footprint region.

[Sketch operations and vocabulary labels](sketch.ts) handle local authoring only. The default creek and named goals are editable example data. Providers, derived dependencies, transformed geometry, authorizations and acceptance are owned by the installation. The basic control covers the exposed site vocabulary; other admitted expressions remain available through the structured and JSON editors. Opening an advanced draft retains its exact bytes in the ordinary player lifecycle. **Edit spatial sketch** reconstructs a [candidate form](from-command.ts), readmits the compiled result under the same authority and command identity, and only opens it when the complete semantic hashes match. The exact matching edition also supplies the reviewed field vocabulary. An older preset cannot see newer providers just because the menu entry is the same.

### Mix structured predicates with map edits

Draw a region and add an abstract role, e.g. `shelter`. In **Edit structured requirements**, add `site:inside` with the role and the named polygon. Add `site:provide.work` for an unrelated site-wide need. Each successful **Apply requirement** returns to the map when the full request round-trips. The additional rows stay active while painting cells, editing a shape or adding ordinary goals. An exact Director path or polygon that cannot be drawn on the grid stays in the read-only linked layer. Its original coordinates and constraints remain in force while you edit any representable role or shape. The sketch does not draw a snapped approximation. A hard field with a different origin, cell size or bounds also stays in that linked review: its sample indices belong to its own raster, not to the local grid. The solver still applies the covered cells at the authored scale. The compiler re-admits the joined request, and generated shape names cannot overwrite a linked name. Fine paint on another channel or in a distinct non-conflicting field does not erase the retained geometry. An exact `site:inside` volume also stays linked if its edges fall between grid cells or its bounds overhang the local survey within an authorized signed scope. The map does not snap it to a rectangle or substitute its clipped cells. Other editable footprint rectangles, palette and individual pins stay independent. The [volume acceptance checks](../../../../tests/integration/player/director-precise-volume.test.ts) combine both representations with independently planned frontage districts and verify the entire committed footprints after recovery. The [mixed-scale check](../../../../tests/integration/player/director-shifted-field.test.ts) uses actual committed cells for both cases. Expand **Linked requirements** to inspect exact operands; edit them in the structured editor or Director JSON. Reviewed Director or prompt-generated commands can also use **Edit spatial sketch** explicitly.

- A named population's quantities and explicit membership stay together when any row of that group cannot round-trip through the form. The exact density, count and membership are visible in **Linked requirements** and authored there, not converted to a second group or an editable approximation. The included table remains the same typed object and its ordinary pin is shown on the sketch; unrelated objects, paint and palette can still change. The editor refuses deleting or rebinding a participating role under the linked group. The normal planner still checks the entire group and may reject a pin moved outside its region.
- Direct, hard regional assignments from a linked row appear in the outline, object summary, pin and intersection diagnostics. Edit the predicate itself to release it. The sketch never authors a second copy. Soft weights, rules and graphs do not turn into hard assignments.
- The [joint author](../capabilities/site.player.ts) compares the recompiled and [rejoined](../../../world-host/request-editor/linked.ts) command hash under the same grant. A changed seed starts a fresh grant, not a replay of the uploaded World. An extra revision assertion, unknown role, off-grid representation or unrepresentable base stays in the advanced editor if lossless reauthoring cannot be proved. New name collisions, dangling roles and redirected positional shapes fail closed at the editor or admission boundary. The same Site author reuses its private immutable admission of the exact original only when that object was just issued through its own gate. Copied, foreign or edited payloads go through the gate again. The candidate recompile, full rejoined hash and final World writer remain independent.
- **What if?** A linked predicate reads `pin0` and editing moves that pin to another role. Admission could accept the type alone, so the editor also verifies the original role binding. [Integration tests](../../../../tests/integration/player/site-sketch.test.ts) cover this, a weighted graph, exact decimal spelling, fresh authority, actual placement and cold recovery. Run `npx playwright test site-editor.spec.ts --grep "stay live together"` for catalog → overlay → conflict → local brush → one JSON command. The map reviews direct assignments, not arbitrary nested logical expressions or route feasibility.

### Name the rooms and connect them

1. In **World composer → Standard**, choose **Start empty**. Add a `rooms:Interior` object named `venue`. For two levels, set **Object settings → Floors** to **2** and apply the settings.
2. Choose **Edit structured requirements → New requirement**. Find `rooms:circulation` in the catalog, select `venue` and keep **Hard requirement**.
3. Choose **New graph**, name it `wings`, and keep **Directed**. Enter `entry, hall, loft, study, stacks` as the nodes. Use **Add edge** four times: entry → hall, entry → loft, loft → study, loft → stacks. The node names identify rooms; they do not choose a room design or make a node the upper floor.
4. Select **Apply requirement**. Open **Linked requirements** to see the connection row and shape alongside the map. A custom preset retains both. [Levels](../../../../asset-packs/levels/site/README.md#named-circulation-graphs) decides which subtree rises, places modules and validates the portals during generation. Allow a dry parcel of at least 39 × 72 m and space in front of the entry.

![Structured requirement for a venue, five named nodes and four directed connections](named-graph.png)

A [Chromium check](../../../../tests/browser/graph-editor.spec.ts) captures this dialog (shown with the rooms 1.3 catalog hint) and reopens the exported preset. **Edit this graph** changes a single owner's shape. When several requirements use it, choose **Copy as new graph** to change only this one. An odd cycle is not valid for this supplier. From rooms 1.4, a [single even loop](../../../../asset-packs/levels/site/README.md#close-one-additional-connection) can use two routes into the same landing. Remove the offending edge and reapply: a refused edit leaves the last draft intact. A valid graph alone does not guarantee a physical fit.

For two selected smooth turns and a walkable stair, choose **Walkable
interiors** under **World composer tool**. Open [The turning courts](../examples/README.md#the-turning-courts)
and choose **Edit spatial sketch** to inspect the linked room graph.
The second directed graph supplied to `rooms:curveAt` is a selection of
one or two horizontal terminal edges, identified by the original edge ID
and both endpoints. Keep it consistent with `rooms:circulation` when editing.
Neither selection relaxes the geometry or placement checks.

### Create a site from a description

The [prompt field](prompt.ts) accepts one JSON object. An empty object describes a flat, unmarked 25 × 25 survey at 4 metres per cell, with zero vegetation, rivers and lakes. The field guide, object picker, activity checkboxes, group limits and recovery form read the same [pinned vocabulary](vocabulary.ts) as the generator. Separate site packages supply qualified type and activity IDs plus their own catalog labels. Two providers for one type create one choice. The compact guide keeps at most 600 extension characters, visits independent namespaces in rounds, and introduces their functional roles before detailed variants. The [stock guide test](../../../../tests/integration/player/site-stock-prompt.test.ts) checks that a late fixture pack can still be named. Full catalog discovery retains every remaining valid choice. For example, this input requests two reading tables and a separate working surface. The planner chooses the working surface and supplies its seat.

```json
{
  "items": [{ "form": "table", "id": "reading", "count": 2 }, "work"],
  "links": [{ "kind": "near", "from": "reading-2", "to": "work-1", "distance": 4 }]
}
```

All ordinary sketch fields are available. A batch shares its declared uses, parcel and finish, and receives the same numbered IDs as the manual editor. Partial item styles inherit the site palette. A spatial link defaults to one cell. A service link runs from consumer to supplier and takes no distance. Samples may extend from `at` to a `lineTo` endpoint with the editor’s cardinal stroke, or to the opposite `fillTo` corner for an inclusive rectangle. Strokes sharing a cell and layer must agree on its value. A total of 4,096 cell visits bounds paint expansion even when strokes overlap. The sketch accepts up to 80 authored items and 4,096 links. Derived supports count towards the planner’s 80-item budget.

The field expands these shorthands to ordinary sketch bytes. The [reader](read.ts), [site draft compiler](../../../../asset-packs/settlement/specialists/site/catalog.ts) and [generation gateway](../../../../asset-packs/settlement/specialists/site/generation.ts) then follow the manual form path. Unknown fields, invalid cells and missing link endpoints fail before admission. The planner checks physical feasibility. Run `npm exec vitest run tests/unit/site-prompt.test.ts` for [format tests and real generation](../../../../tests/unit/site-prompt.test.ts), including measured work/seat contact, a constrained multi-storey shelter and rejection of a reversed service edge.

Run `npm run test:browser -- --grep "site sketch"` for pointer, keyboard, narrow-layout, draft and launch coverage. The [headless sketch tests](../../../../tests/unit/site-editor.test.ts) exercise local edits and malformed form data. [Form recovery](../../../../tests/integration/player/site-sketch.test.ts) checks exact semantic hashes and advanced requests that must stay in the JSON editor.

![Editable survey with two pinned locations and a painted river](composer.png)

This [Playwright capture](../../../../tests/browser/site-editor.spec.ts) shows the starting sketch before any submission. After generation, expand **World details** to see the requested interfaces, resolved forms, explicit assignments and [rule origins](../../../../asset-packs/settlement/specialists/site/decisions.ts) of additional objects. The explanation survives a checkpoint reload.

### Reproduce a named use

Start empty, choose Table, enter a quantity of two and add the pair. Select the second table. In **Object settings → Functional uses**, check **Request Work** and apply the settings. The [browser test](../../../../tests/browser/site-editor.spec.ts) round-trips this requirement through Director JSON, then generates three owners. The second table acquires a seat. The first stays idle. Selecting **Work** in the original functional goal list delegates both the implementation and the additional support to the planner.

![Request Work on the second of two tables in World composer](functional-uses.png)

## Mixed detail in a single request

Open **Terrain features & groups** to name natural features, set a range on the selected object, count specific individuals within it, add distance or containment requirements, or cap a type across the site. **World details** shows the chosen counts, membership, terrain areas and service edges after generation. The same fields are available to the translator.

For example, this is a complete `sketch` value. A forest covers the background. Both the course and the glade are free to move. One house must fit entirely inside the glade and have a river cell immediately beside it. No actor has to supply a polyline or position.

```json
{
  "vegetation": 0.72,
  "features": [
    { "id": "bend", "kind": "river" },
    { "id": "green", "kind": "clearing", "near": { "feature": "bend" } }
  ],
  "items": [
    {
      "id": "home",
      "form": "house",
      "terrain": [
        { "kind": "inside", "feature": "green" },
        { "kind": "near", "feature": "bend" }
      ]
    }
  ]
}
```

![Editor after a prompt review with a named course and a two-member housing group](features.png)

A request for a separate clearing and a house near a river only needs the second item predicate. Omit the patch's own `near` to leave its position free. A named river or lake adds one course or basin. The numeric `rivers` and `lakes` count extra anonymous features. Up to 16 named features fit in one survey, subject to three rivers and three lakes total. Dry `forest`, `rock` and `clearing` support an optional exact `area` in cells. Forest marks density. Use a tree population for a count of individual trees.

A second independent example asks for two to four useful work surfaces, including a table in a particular place. Each needs an available rest point. Only one table needs the warm finish. No additional table is implied by naming it.

```json
{
  "items": [
    { "id": "stations", "form": "work", "amount": [2, 4], "include": ["solo"] },
    { "id": "solo", "form": "table", "pin": [9, 10], "style": { "hue": 32 } }
  ],
  "limits": [{ "form": "light", "max": 0 }]
}
```

| Field                  | What is measured                                                                                                                                                            |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `amount: [min, max]`   | Inclusive whole-group count, from 1 to 80. Equal bounds require an exact count.                                                                                             |
| `density: [min, max]`  | Group members per hectare of the declared region or entire survey. A 20 × 20 site with 5 m cells is one hectare.                                                            |
| `coverage: [min, max]` | Fraction of the parcel occupied by this group's non-overlapping foundations, from 0 to 1.                                                                                   |
| `include`              | Names of compatible individual roles counted once within this group. Give them their own pins, styles or roles.                                                             |
| `limits`               | Site-wide maxima across concrete suppliers of each form or function, including helpers. A maximum of zero prohibits them.                                                   |
| `terrain`              | For `near` and `apart`, an upper or lower bound on minimum four-neighbour distance in cells, default 1. For `inside`, every occupied cell must belong to the named feature. |

To repeat one quantified requirement in several independent polygons, open **Terrain features & groups**, enter one range, pick a **Population type** and select the regions under **Regions for separate populations**. **Add one population per region** creates one normal group role in each polygon as a single undoable action, not a member list. With the same density, a larger region may acquire more members. To request one group inside the intersection instead, assign multiple regions to that _one_ group as before. Neither option grants access outside the existing survey.

The compact text form uses `{"form":"work","density":[10.1,12.6],"eachZone":["weir","limeyard"]}`. Use an `amount`, `density` or `coverage` range on the item. `eachZone` requires distinct existing region names; it is not combined with `zones`, numbered `count`, a pin or a named member that would be copied into every group. Give individual hard exceptions their own ordinary role and group instead. The shorthand does not appear in saved form data or World receipts: both authoring surfaces use [one bounded role allocator](sketch.ts), then submit ordinary region and quantity requirements. The [installed Standard acceptance test](../../../../tests/integration/player/regional-populations.test.ts) compares the compact request with explicit scopes, then changes only one shape and measures the different number of chosen owners.

The measures intersect. Narrowing one cannot erase another. Every group member inherits its hard predicates. Use the site palette for a replaceable default. A finish required on the whole group also applies to named members. Links across two populations require every pair. Numeric `count` remains a convenience for separately addressable numbered copies. Prefer a single group if members are interchangeable. See [ten editable examples](../examples/mixed-intent.md) and the [control implementation](composition.ts).

## Live local defaults

Select **World composer → Layered regions** before drawing. This tool also supports the distinct bridges and ordered walk described below. An independent author with the [regional field supplier](../../../../asset-packs/settlement/specialists/site/README.md#live-regional-fields) accepts `zoneFields` in the same sketch and prompt grammar. For example, assign `[{"zone":"cape","layer":"forest","value":0.35},{"zone":"yard","layer":"forest","value":0}]` to two declared polygons. If the yard's cell centres form a strict subset of the cape's, they remain free of forest as the yard moves within the cape. An explicit forest sample stays where painted. A separate height mark does not cancel the forest default. Equally specific or incomparable defaults must agree in the overlap unless a finer declaration or direct mark resolves it. Required paths remain independent.

The review lists regional requirements separately from direct paint. Reopening recovers polygon references and full-precision scalars, not flattened generated values. Renaming follows the references. The [combined tests](../../../../tests/integration/player/live-fields.test.ts) cover a moved field and a measured trip. Standard, Measured walks and retained grants do not gain this operation by name.

In an editor with this grant, select a polygon, open [Region defaults](zone-fields.ts), choose a layer and value, then choose **Set region default**. A dot on a cell indicates one or more inherited values. Move the cursor there to see the exact layers with source region names. **Release region default** removes that rule alone. **Release cell layer** removes just the selected point exception, which may reveal a default or an unresolved overlap. In contrast, **Fill with brush** writes ordinary stationary points. A hard regional field from the linked structured editor is displayed but remains read-only there.

## Shared polygons and courses

A sketch can include named vector geometry alongside global goals, per-cell fields, local finishes and object relationships. The manual field and optional translator accept the same values. For example:

```json
{
  "size": 18,
  "cellSize": 2.7,
  "zones": [
    {
      "id": "bank",
      "vertices": [
        [1, 1],
        [12, 1],
        [12, 5],
        [6, 5],
        [6, 12],
        [1, 12]
      ]
    },
    {
      "id": "inner",
      "vertices": [
        [3, 3],
        [8, 3],
        [8, 8],
        [3, 8]
      ]
    }
  ],
  "courses": [
    {
      "id": "bend",
      "layer": "water",
      "vertices": [
        [14, 0],
        [14, 11],
        [16, 11],
        [16, 17]
      ]
    }
  ],
  "items": [{ "id": "lights", "form": "light", "amount": [2, 2], "zones": ["inner", "bank"] }],
  "samples": [{ "at": [1, 14], "layer": "forest", "value": 0.6 }]
}
```

- Zone vertices are ordered grid **corners** in 0…size, with implicit closure. Self-intersections, touching rings and degenerate edges fail the [shared exact polygon check](../../../../packages/contracts/spatial/polygon.ts). A region without an assignment is just a shape. Assign its name to an item, functional goal or population to constrain every occupied cell centre via `site:inside`. Nested and overlapping assignments, rectangular bounds and pins all intersect. No region is reduced to its bounding box.
- Course vertices identify **cell centres** in 0…size−1. Two vertices make a segment; additional vertices define bends. Each `site:course` requires water, road, clearing (`clear`) or exclusion (`exclude`) over a face-connected track. It does not generate a hydrological watershed. An explicit negative mark along the same track remains a conflict.
- Each kind permits 16 shapes of 64 vertices apiece, with unique local identifiers up to 120 characters. Topology is checked before submission, then again over actual metres at admission. The [compiler](../../../../asset-packs/settlement/specialists/site/catalog.ts) retains vector identity, order and units in `World.Generate` instead of generating a separate scene or substituting brush pixels. [Review](from-command.ts) refuses to change the semantic hash.

**What if?** [Public input checks](../../../../tests/unit/site-prompt.test.ts) exercise a light population with a named finish exception and a multi-cell shelter, then reject a pin in the cut-out, an escaping corner and a negative water mark. The editor neither selects a supplier nor infers a footprint. Any installed implementation of a requested function must still fit the selected masks. Run `npx vitest run tests/unit/site-prompt.test.ts tests/integration/player/site-sketch.test.ts`. These checks cover a bounded survey, not arbitrary volumes or unbounded world streaming.

### Draw and revise a region

1. Choose **Draw region**, name it and click the grid corners in boundary order. Keyboard users can move with the arrows and press Space at each cell’s upper left. **Exact coordinates** also reaches the far boundary. To change a vertex, select it in **Vertex to edit** and click the new location, or move or delete it numerically. Press **Save shape**; Escape cancels. The same tools draw a two-point or multi-bend **course** through cell centres.
2. Under **Add objects**, choose **Add within** to give an ordinary functional goal or explicit form a region. Use **Require inside** on an existing role to intersect another region. Each envelope stays in force until explicitly released. **Select on map** cycles through overlapping shapes. Dashed borders identify the selected role’s regions. A rename updates references atomically. Deletion refuses to unbind a dependent role.
3. **Fill with brush** writes the chosen layer or erases samples over the selected cells in one undoable operation. These are local samples, not a live procedural rule. Editing a polygon later moves its membership requirement, not previously painted samples.
4. A hatched warning marks a direct conflict. The summary locates up to four cells and lists empty intersections. These are early diagnostics only, never proof of solvability. The [reviewer](vector-review.ts) shares the specialist’s [metre projection](../../../../asset-packs/settlement/specialists/site/survey.ts) and terrain checks. Its per-control weak cache is invalidated by geometry, grid size or cell spacing changes. The [overlay](vector-overlay.ts) is pointer-transparent and the [tools](vectors.ts) keep an unfinished stroke separate from the undo history.

Run `npx playwright test site-editor.spec.ts --grep "draws nested|keyboard drawing"` after building. The [browser tests](../../../../tests/browser/site-editor.spec.ts) capture `vector-conflict.png` and `vector-phone.png`, exercising edits, a rejected deletion and correction, overlapping selections and one public command on desktop and a 390-pixel viewport. [Headless checks](../../../../tests/unit/site-editor.test.ts) compare 120 mask/course variants against independent cell oracles. This tests the local controls; it is not a physical phone performance measurement or a claim that arbitrary advanced Director rules can be reconstructed from the sketch.

### Place terrain and goals together

An installation with the [district supplier](../../../../asset-packs/settlement/specialists/site/district.ts) adds **Regional terrain** to **Terrain features & groups**. Draw a region, add an unpinned goal under **Add within**, then name a river and choose **Flow through region → Require a bridge**. Add a forest near the river and use **Contain in region**. Assign another overlapping region to narrow the search. The requirement is an intersection, not two separate patches. Neither clicking these controls nor using the prompt field supplies an exact stream, bank, foundation, bridge position or route.

The compact field accepts `zones` on named features. Only a river with a non-empty list of regions can set `crossing: true`. Whole patches, basins and both bridge supports must fit inside. The river itself continues to the map edges. A crossing does not imply every building is connected to it. Add the desired object relationships separately. A region rename updates native goal and terrain references in one undo step. Hard assignments added in the catalog are visible here but must be changed at their source. Earlier catalog editions reject these fields instead of ignoring them.

The map can rule out an empty intersection, insufficient patch capacity, a missing 2 × 2 lake nucleus or a bridge with no possible straight approaches. Feasibility still needs the world planner and measured witness. [Field integration tests](../../../../tests/integration/player/district-fields.test.ts) submit independently spelled provider and manual inputs, compare admitted command hashes, and verify the named bridge, patch and local paint after a cold restore.

With the [travel supplier](../../../../asset-packs/settlement/specialists/site/traverse.ts) installed, choose a walking relationship and set **Crossing on this route** to the river you just marked for a bridge. The equivalent field is `{ "kind": "connect", "from": "inn", "to": "gallery", "via": "tributary" }`. The solver must find opposite dry approaches and a usable shared deck for every such pair on that river. A group link applies to every member. No bank or course is pinned by this request. An odd cycle of opposite-bank links is a contradiction, even before siting. Delete dependent links before releasing their bridge. Leaving the selector empty requests ordinary connectivity, which can use a different route.

### Author a street district beyond the map

With the [regional supplier](../../../../asset-packs/settlement/specialists/site/regional.ts) installed, paint a road to an edge or draw a course that reaches it. Open **Street districts beyond the map**. Choose a side, name a district and pick either a service such as shelter or a specific stock type. The preview shows the local survey, requested roads in gold, saved districts in green and the proposed bounds in dashes. Distant districts need not fit on the preview. The numeric bounds and the list remain authoritative.

The street-type menu includes a shared semantic ancestor when installed dry, approachable stock can satisfy it. A type active only in another setting is never a valid choice or an admitted raw requirement, even when it links two eligible types in the catalogue. A broad requirement lets the planner try physically different suppliers; selecting an exact child never authorizes a sibling instead. The [signed frontage integration check](../../../../tests/integration/player/p20-frontage-hierarchy.test.ts) compares native geometry from two independent trades and a dwelling, including measured refusal of the first candidate and exact cold replay.

With the optional [feeder supplier](../../../../asset-packs/settlement/site/regions/README.md), you may also leave the edge unspecified. Connect two local destinations or mark adjacent road cells inside the map. Generation can try a dry approach to a district when no current route serves it. A matching namespace, a field in JSON or an old save cannot turn this capability on. The map still shows only the authored marks; the ready line counts any automatic approaches after generation.

For a [repeatable check](../../../../tests/integration/player/signed-fields.test.ts), start empty with seed 127, width 15, pitch 4.3 m, relief 1.2 m, vegetation 0.4, no generated rivers or lakes. Mark Road 1 at (1, 7) and (2, 7), then Road 0 on every west-edge cell. Add the single-storey housing district below. **Roads at the edge** reports the ban. Submitting the draft must refuse access, not invent a street. Choose **Edit spatial sketch**, erase (0, 7), then submit again. With the optional supplier, one automatic approach now reaches the district. In Free flight press G, fly west, inspect the building, save and reopen. Without this supplier the omitted mark is not a request for a new access: set Road 1 there explicitly for the same example.

Coordinates are signed cells, not metres. The start is included; the end is excluded. West and north of the survey have negative coordinates. East and south start at the local grid width. For a 15-cell survey, the compact equivalent of one new dwelling west of the boundary is:

```json
{
  "frontages": [
    {
      "id": "orchard",
      "type": "built:Housing",
      "min": [-14, 0],
      "end": [0, 15],
      "count": [1, 1],
      "floors": [1, 1]
    }
  ]
}
```

**Add district** saves the requirement, not a guaranteed placement. A storey range or a district palette is optional. Editing, deletion and undo use the same sketch history as local painting. The [planner](../../../../asset-packs/settlement/site/regions/README.md) must find dry land, grade, a working street connection and enough room for every minimum. Generation refuses an infeasible request instead of silently placing fewer premises. Enter **Free flight** and press **G** to see the accepted extensions as you travel. Without a district there is no permission to copy the original homes. The [field tests](../../../../tests/integration/player/signed-fields.test.ts) compare public command hashes and cold restore across manual, prompt and Director input.

**Roads at the edge** shows only the submitted boundary marks, using the same [cell projection](vector-review.ts) as the main grid. An unmarked edge is not a refusal: a route can reach it during planning. A gold dot is a request, not proof of access. Check the adjoining note for a pin, conflicting brush, or water that needs a supported crossing. Actual grade, support and frontage still require generation.

When an aligned road course stops exactly one cell from the boundary, **Extend** offers a single [endpoint edit](road-ends.ts). It never applies itself, guesses a diagonal or corner, replaces a pin, or clears a conflicting sample. **Undo edit** restores the exact previous course. Run `npx playwright test site-editor.spec.ts -g "explicit edge step"` for the phone-sized correction and reopening flow. The [estuary control](../../../../tests/integration/generation/director-translation/estuary.test.ts) compares this one explicit change with a separately authored, physically exercised request.

With the optional [finite public alignment](../../../../asset-packs/settlement/site/regions/README.md#finite-public-approaches)
edition, **Straight public approach limits** accepts two signed coordinates,
for example `-65,11; -13,11` on an existing west road at row 11. Keep
the full strip and its dry collar in one street district. This constrains
the middle of that interval, with room to meet the original course at
both ends. Leave it empty for the natural lateral variation. This is
separate from the promenade on which building entrances face.

### Connected districts

Select **World composer → Connected districts**. Define the kinds of places you want and
their counts, density, or broad areas. In **Edit structured requirements**, choose
`walknet:connect`, add an **Undirected** graph and leave its edge list empty.
Enter existing role IDs as nodes, including entire populations. The equivalent
Director JSON fragment is:

```json
{
  "shapes": {
    "districts": {
      "kind": "graph",
      "directed": false,
      "nodes": ["housing", "offices", "shops"],
      "edges": []
    }
  },
  "constraints": [
    { "id": "join-districts", "op": "walknet:connect", "args": [{ "shape": "districts" }] }
  ]
}
```

Merge these fields into the draft instead of replacing its other shapes and constraints.
Every counted member must connect. The engine places the members and chooses the routes
through permitted land and eligible crossings. A separate road course can pin part of an
alignment. A hard cut with no legal opening prevents the whole publication.

This exact tool verifies new bounded surveys and cold reads. It neither re-zones an
occupied map nor grants vehicle access or a layered interchange. Standard still uses
its own unchanged catalog. See the [real worker and cold read tests](../../../../tests/integration/player/walk-network.test.ts).

### Distinct decks and directed walks in an explicitly linked edition

A host can give the [same field factory](../capabilities/site.player.ts) an independently installed Site edition. Its lock is resolved once for the prompt, controls, admission and edits. This does not add a menu entry, widen the bundled or historical catalogs, install a worker or provide a physics scene. A host using the [optional course provider](../../../../asset-packs/settlement/specialists/course/README.md) must provision its matching worker and fresh physical reader before publication and on replay.

- With `reachSitePack`, add `decks: [{id:"west", river:"kelp", zones:["gap","shelf"]}]`. The two existing polygons intersect. The named river needs no drawn centreline. A whole new deck including both dry landings must fit. Every other named deck is a distinct physical span. On a walkable connection, `via:"west"` selects this deck, not the shared river crossing.
- With `promenadeSitePack`, a single `connect` between two individual entrances can add `along:{course:"stair",first:3,last:1}`. This requires travel on the existing road through original vertices 3 → 2 → 1, zero based, including all generated intermediate stations. It does not require the portions outside that interval. For wet travel add the distinct deck name above; the mandatory interval must include both landings. Dry paths do not need the deck provider.
- The [shared input check](../../../../asset-packs/settlement/site/sketch.ts) rejects ambiguous pairs, population endpoints, unknown roads, unbound decks, repeated indices and surveys wider than 32 cells for this operation. It cannot establish physical support. Painting alone still requests coverage only. The [integration case](../../../../tests/integration/player/course-fields.test.ts) compares independently composed Director, compact field and ordinary sketch bytes, then exercises real cooked travel and cold replay. It uses no network model.

**Installed tool.** Select **World composer → Measured walks** before drawing. This explicit authoring tool uses the [same verified catalog](../../composition/site-installation.ts) for the prompt, manual fields, public Director commands, worker pages, initial measurement and cold replay. The menu still starts with **Standard**. Switching between these tools parks your other draft; it does not copy requirements or silently reinterpret them under another installation. Complete one entrance-to-entrance trip at a time. A path to a marker with no entrance does not grant a measured journey.

The [entrance check](endpoints.ts) reads all nominal suppliers from the selected installation. If none can provide an entrance, keep the ordinary walkable route or change the endpoint. A passive object such as a bench can instead show a hint: in **Object settings → Functional uses**, choose **Request Rest**, then **Apply object settings**. The hint does not block submission: an advanced requirement can also activate a use. Neither the hint nor its absence proves a walkable solution.

**Using the optional controls.** In _Terrain features & groups_, choose **Distinct bridges**, select an existing river, name the deck and choose its first region. **Intersect region** narrows that same deck to another polygon; this is not an additional bridge. The whole crossing and both landings must fit. Renaming the bridge or a referenced polygon preserves its users.

In _Relationships_, add a walkable route, choose a distinct deck if needed, then choose **Follow a road section**. Select that walk, one existing road and its first and last vertices in the required travel order. The selectors number vertices starting at 1 like the drawing tool; each option also displays the actual cell coordinates. The encoded indices start at 0. A dashed amber line and arrow show the exact projected cells, not the straight visual chord between clicks. The named road can be longer at either end.

**Release road section** preserves both the ordinary connection and coverage drawing. Release it before deleting an endpoint or changing the indexed geometry. Removing the underlying relationship removes its qualifier too. The [map reviewer](travel-map.ts) flags a repeated station and checks whether the requested part can even contain the deck. An empty warning list does not imply an accepted assignment. [Direction and alias tests](../../../../tests/integration/player/course-map.test.ts) include 120 non-integral pitches and bend combinations. The [browser case](../../../../tests/browser/course-editor.spec.ts) compares the admitted intention with the exact input walked by the worker and native replay case above, and checks a one-field conflict, reference guards, clear and undo.
