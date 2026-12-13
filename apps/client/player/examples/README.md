# Playable inputs

[Player](../README.md) · [Preset codec](../../../world-host/request-editor/README.md) · [Browser checks](../../../../tests/browser/player-examples.spec.ts)

On `/world.html`, choose **Browse world presets**. From Models, **World presets** opens the same library. Search by subject and combine **Scene type**, **World scale** and **With previews**. Select a picture to enlarge it. **Esc** returns to the shelf or closes it without changing the current draft. **Load draft** replaces the requirements after the original file passes normal import checks. Edit them, then choose **Generate world**. Browsing never starts a World.

Search also recognizes Russian scene terms and selected subject aliases, such as
`квартал высотки`, `лес озеро`, `пещера` and `диван`. These aliases affect only
which cards are shown; the original Director instructions are unchanged.

The [illustrated library](result-manifest.ts) includes the original examples plus [Turned district](linked-turned.json), [Thicket trail](thicket-trail.json), [Native lounge](native-lounge.json), [West-facing gallery](west-gallery.json), [Rock ledge](rock-ledge.json) and [Mountain cleft](metric-rift.json). These are inputs, not new World types. [CPU results and measured plans](results/README.md) are labeled separately from Player images. The lounge view isolates two sofas from different homes. The observatory and [four other Levels](../../../../asset-packs/levels/world/README.md#four-generated-worlds) show one documented frame per draft. Historical pictures from other catalogs are not reused. Missing pictures never disable editing.

For the original list, choose **Ready-made examples**, select a card under **World drafts**, then **Generate world**. The same draft can be edited, inspected as Director JSON or downloaded. Each [catalog entry](catalog.ts) carries a version, title, description and a plain, downloadable generation preset. Only the catalog digest and setting resolve an installed capability. The browser allocates a fresh address before re-admission. These small exercises are independent of the full P01–P10 release compositions.

- [The turning courts](#the-turning-courts) supplies ten connected rooms on two floors, two directed terminal turns and a bookcase inside.
- [A seated workspace](seated-workspace.json) supplies only `layout:seatedWork()` in a bounded volume. The installed rules derive both a usable surface and a seat. The two older furniture examples keep the original catalog digest.
- [Two worktables](workshop.json) assigns four seats across two distinct stations, leaves a fifth spare and requires one explicit orientation. Version 2 uses two [local rules](../../../../asset-packs/interior/specialists/furnishing/README.md#construction-choices-for-a-functional-group). All seats assigned to the eastern station require walnut. Those assigned to the western station require upholstery. Reassigning a seat changes its construction obligations without editing either rule. The separate facing request still names its exact directed pair.
- [One seat turned away](joinery.json) uses nested parameter contexts. The workshop supplies oak and the seating group supplies upholstery. A direct walnut requirement and one authorized orientation replacement belong to the same named chair. Version 2 keeps the original catalog lock.
- [Through the rock](passage.json) uses a directed path and measured width and headroom.
- [Upland traverse](upland.json) expresses relief in metres for the existing streamed view.

To add an input, export a checked player draft, add the exact JSON and its display metadata, then exercise it through the shared browser test. Changing the catalog lock by hand can change the interpreted obligations. Re-author and review the input if a required edition changes. Do not add an example switch to the gateway or a provider.

The [reviewed two-station view](workshop.png) comes from the production browser test at seed 41031. It shows the two timber families, four assigned seats and one independently parked spare. The visible slot alone does not establish an assignment. Select the tables to query their published lists.

## Import walkable interiors

Save one of the linked JSON files, then open **Custom presets → Open preset
file** on `/world.html`. Review the import and choose **Generate from JSON**.
After the World opens, use **Save checkpoint** and **Continue** from the
home screen. With an existing checkpoint the button instead reads
**Replace checkpoint**. This replaces the current bookmark.

- [Forest wing](forest-wing.json) keeps a 31 × 31 survey at 5.3 m pitch,
  an east-facing shop at [6,14], two dwellings and an unpinned modular
  interior with a loose chair. The road is not prescribed. **Edit spatial
  sketch** reopens this entire request directly.
- [Three decks](three-decks.json) links a street-facing interior to a
  second fixed station. A nine-room graph and two directed terminal turns
  constrain the layout; two stair flights lead to the upper decks. Use
  **Edit spatial sketch** before changing form values so the map keeps
  the linked graph and furnishing requirements, then **Generate world**.
  Returning to the basic form instead starts a different draft.
- [Ridge courts](ridge-courts.json) connects two two-storey venues.
  Enter the east-facing hall past the desk and chair to climb towards
  two curved side rooms. Follow the street to the north-facing annex:
  its upstairs passages join back together without a spare terminal.
  A painted outcrop lies beside the graded approaches. The road and
  the room positions are generated, not supplied as a route.
  **Edit spatial sketch** preserves both room graphs and the selected
  turns. To change their connections use **Edit structured requirements**.
- [Rock ledge](rock-ledge.json) has a street-facing entrance to a
  three-storey interior and a separate rock gallery. Follow the hall,
  climb the first flight, turn right across the landing and take the
  second flight to the upper landing. The narrow shelf leads into the
  rock, not to another street. The passage ends at a closed stone wall.
  **Edit spatial sketch** preserves both the full circulation graph and
  the selected arrival. Under **Edit structured requirements** keep
  `rooms:upperExit` a single directed edge of `rooms:circulation` with
  identical ID and endpoints. Moving only the rock or changing its
  grade can separate the two halves and prevent generation.
  The [measured section](../../../../tests/integration/player/rock-section.svg) shows
  the climb and the covered walk, not a camera view.

The first two files retain the [sampled edition](../../composition/site/sampled-rooms.edition.ts).
The third uses the [resident edition](../../composition/site/resident-rooms.edition.ts).
The fourth has a [separate recipient](../../composition/site/rock-ledge.edition.ts).
These are import files, not new menu tools. The **Walkable interiors** tool and **The turning
courts** keep their original catalogue. Use **Download custom preset**
after editing; do not replace the digest in a file.

## Import a two-storey furnished apartment building

Download [Fitted room contacts](fitted-room-contacts.json). At `/world.html`, choose
**Custom presets → Open preset file**, review the draft, then choose
**Generate from JSON**. The freestanding clock marks the other end of the
dry road. The chest is in the first-floor room, and the hamper is one
flight up. They share a horizontal pin, but not a floor.

**Edit spatial sketch** retains both room requirements alongside the map.
To edit either room address, use **Edit structured requirements**:
`built:inUnit(host, ground, "1.left.1")` and
`built:inUnit(host, upper, "2.left.1")` select exact rooms on the building.
Keep the matching `site:servedBy` relations. An explicit `site:near`
is still an independent ground-distance requirement.

Choose **Save checkpoint**, then return home and choose **Continue**.
This file selects the [exact fitted-room edition](../../composition/site/fitted-contact.edition.ts)
for a fresh World. It does not change Standard or add a menu tool. The
[headless import test](../../../../tests/integration/player/fitted-room-import.test.ts)
checks the same native contacts at both detail levels after Continue.

## Walk the upper loop

[West-facing gallery](west-gallery.json) is an editable import, not a separate World
type. On `/world.html`, choose **Custom presets → Open preset file → Generate
from JSON**. Use **Save checkpoint**, return home, then **Continue → Walk on
ground**. Move with WASD and drag to look. At seed `421711`:

1. You face the annex door. Go straight through the hall to the first
   fork (`z`). The left branch ends at `b`; straight on, turn right at
   `c` for the other end, `e`. Return to the street.
2. Facing out, turn left and follow the paved bends. At the far end turn
   left into the gallery. Pass the desk and chair and climb the 31 steps.
3. At the landing `j` either side leads to `u`. The short spur off `t` ends
   at `k`. Return down the same stair.

Letters refer to the two graphs under **Edit structured requirements**.
**Edit spatial sketch** retains them together with the furnishing requests.
The [native test](../../../../tests/integration/player/west-gallery.test.ts)
reopens the [original resident edition](../../composition/site/resident-rooms.edition.ts)
and walks both branches each way without a second spawn. It does not give
ordinary Standard stairs new movement permissions.

![West-facing gallery, measured floors and street after Continue](../../../../tests/integration/player/west-gallery.svg)

This is a CPU projection of actual floor and street triangles after Continue,
not a camera screenshot. Rebuild it from the repository root with
`SCENURGY_WRITE_GALLERY_PLAN=1 npx vitest run tests/integration/player/west-gallery.test.ts --maxWorkers=1 --minWorkers=1`.

## Import two off-centre homes

Download [Shifted homes](shifted-homes.json). At `/world.html`, choose
**Custom presets → Open preset file** and then **Generate from JSON**.
Use **Edit spatial sketch** to move a house, change the direction of its
entrance or alter its period and cost before generation.

The waiting seats mark the eastern street stop. Follow the generated
street to the north-facing house with the chest, then to the east-facing
study with a writing desk. Both have three connected rooms. The doors are
already folded open, each 217 mm off centre in its own façade. That
dimension is fixed by the [installation](../../composition/site/shifted-homes.edition.ts),
not by a per-object control in this file. **Save checkpoint** and
**Continue** preserve this edition. **Fitted dwelling** still creates
centred entrances.

## Connected interiors

The first five [Levels](../capabilities/levels/README.md) inputs are real World drafts, not links to Models. Try [Meridian observatory](level-1.json), [Keel to bridge](level-2.json), [Green tide](level-3.json), [Vault chain](level-4.json) or [White spindle](level-5.json). Their human-readable [intent documents](../../../../asset-packs/levels/examples.ts) carry no layout-specific execution code. Re-export a changed draft through the player rather than editing a retained hash.

The next four Levels drafts use the same installed contract: [Karst descent](level-6.json) has a natural branch and a deep flight; [Under the cloister](level-7.json) links cut stone to a burial gallery; [North ward](level-8.json) joins a glazed medical wing to a reclaimed annex; [Converted mill](level-9.json) combines exposed services, a residential flight and a warm office. The [editable parameters](../../../../asset-packs/levels/plan/README.md#material-and-construction-channels) describe physical choices, not names like “hospital”.

## Import a mountain cleft

Download [Mountain cleft](metric-rift.json). In `/world.html` select
**Custom presets → Open preset file → Generate from JSON**.
**Edit spatial sketch** can change the terrain, pinned house or western
entrance before generation. These directions apply to the unedited file.

1. Choose **Save checkpoint**, then **Continue → Walk on ground**. You
   start on a dry road facing east, towards the cleft. The river and the
   house elsewhere on the survey are not waypoints.
2. For the outside leg, use **Prepare road → Continue on foot**. Once
   ready, back up about 8 m with **S** to cross the western boundary.
   Walk forwards with **W** to return. **Return to survey** works on the
   original ground, not on the neighbouring page.
3. Walk east down the ramp to the first bend, about 55 m from the start.
   Follow three right turns, roughly 9 m per leg. With the original camera
   heading unchanged, these are **D**, **S**, **A**. The blind end lies
   4.5 m below the path you crossed on the way in. Retrace the route.

[Section and plan](../../../../tests/integration/player/rift-section.svg)
show measured positions, not a camera view. The [imported edition](../../composition/site/metric-rift.edition.ts)
cuts the local hillside only. The optional signed road extends walking
coverage, not the excavation or the house.

## Import the thicket trail

Download [Thicket trail](thicket-trail.json). In `/world.html` choose
**Custom presets → Open preset file**, then **Generate from JSON**.
Use **Edit spatial sketch** first to change the terrain or trace a different
path. These directions apply to the original file.

**Save checkpoint → Continue → Walk on ground** starts you partway along
the trail, facing east. Keep that heading. Hold **D** for about 23 m to the
last dry patch next to the lake. **A** takes you back up the slope; continue
about 19 m past the start to the other end. The thicket shown in the
[measured leaf section](../../../../asset-packs/settlement/builders/site/thicket.png)
is northwest of that end.

This 102.87 m square uses [habitat 1.18](../../composition/site/thicket-trail.edition.ts)
and district constraints. Twelve painted cells mark a path in the terrain,
not a separate Roads asset. There is no crossing into the water or into a
neighbouring district.

## Import a highland survey

Download [Highland brook](highland-brook.json). In `/world.html` choose
**Custom presets → Open preset file**, review the import and choose
**Generate from JSON**. Use **Edit spatial sketch** to change it first.
The 107.25 m square contains a lake, a brook, a wood near the brook and
a rocky ridge. The requirements constrain three regions and a few samples,
not the shoreline, trees or grass positions.

Choose **Free flight → Extend terrain (G)** near the northern river outlet.
Leave flight and save a checkpoint. **Continue → Free flight → G** reloads
the checked field and camera. This [opt-in edition](../../composition/site/rooted-habitat.edition.ts)
uses the actual dry facets to position eligible grass blades. It is not a
new menu entry or an upgrade to an existing save.

## Import an upland crossing

Download [Upland crossing](upland-crossing.json). In `/world.html` choose
**Custom presets → Open preset file**, then **Generate from JSON**.
**Edit spatial sketch** lets you move the western shop or change the
wood, ridge and river constraints before generating. The paved route,
bridge position, furnished room and both homes are not pinned.

Walk from the room approach through the trees to the shop across the
brook. Use **Save checkpoint → Continue**, then **Free flight → Extend
terrain (G)** near the northern outlet to inspect the upstream bend.
This [optional edition](../../composition/site/bend-settlement.edition.ts)
does not change Highland brook or Forest wing. It extends terrain and
water outside this survey, not the local pedestrian road.

## Import a shaded walk

Download [Shaded walk](shaded-walk.json). In `/world.html` choose
**Custom presets → Open preset file**. Choose **Edit spatial sketch** if
you want to change the finish or footprint constraints, then **Generate
world**. **Generate from JSON** accepts the original reviewed draft as-is.
The 125 m dry survey contains a shop, a sheltered place and a seat. The
draft constrains their connections and supplies two pins, not the route
or any collision or render geometry. The planner finds a site for the
shelter in the indicated region.

Choose **Walk on ground** to inspect the entrance from the paved path.
Use **Save checkpoint**, then **Continue** to recover the same site.
A new [exact edition](../../composition/site/walk-approach.edition.ts)
verifies the shallow dry approach before publishing. Standard,
all examples already on the menu, and older checkpoints are unchanged.

## Import a plaza target

Download [Plaza target](plaza-target.json). Under **Custom presets → Open
preset file**, choose **Generate from JSON**, or **Edit spatial sketch**
to change the draft first. The draft requests a static ball target beside
a seat and a shop. The 5 m square parcel selects the smaller supported
hoop rather than naming a builder. Save a checkpoint and **Continue**
to recover that exact independent stock.

This uses the [explicit Civic 1.2 catalog](../../composition/site/plaza-target.edition.ts).
Standard and earlier Civics stay unchanged. The example is not a new
menu item and contains no sports or traffic simulation.

## Swap the core across two linked streets

Download [East core](linked-east.json) or [West core](linked-west.json). In
**Custom presets → Open preset file** choose **Generate from JSON**, or
**Edit spatial sketch** to review the Director requirements first. Save a
checkpoint and **Continue**. Follow either public lead north (negative Z)
from the original small survey. At signed row −35 the 87.5 m transversal
joins both streets; the editor's local grid is not the limit of the world.

Both files use seed 34921. Each keeps the same two pinned local objects and
eighteen regional addresses. What moves is permission for the taller offices,
apartments and shops. Each catchment must independently grant its end of the
connection. Compare the [measured plans and native floor areas](../../../../asset-packs/settlement/site/regions/images/urban-link.png);
substantial gaps remain between buildings. These are editable inputs to the
[exact linked-street installation](../../composition/site/urban-seam.edition.ts),
not ready-made geometry, a new menu item or a change to Standard.

### Follow the cross street on the other axis

Open [Turned district](linked-turned.json) the same way. At seed 729 follow
either road west (negative X) from the local survey. Column −32 connects
rows 4 and 18. The high side is now towards **positive Z**: the original
logical group names survive the turn. Each side of town asks for five
houses, two apartment buildings, three shops and an office. The taller
office has twelve floors; the other has three.

This separate 1.12 import requests at least 25% occupied street wall per
side and gaps no longer than 55 m along the two oblique tangents. It is
not a claim of uninterrupted frontage. See the [measured gaps and walk](../../../../asset-packs/settlement/site/regions/README.md#more-requested-addresses-unchanged-station-clearance-112-only)
and the [Player round-trip test](../../../../tests/integration/player/linked-cores.test.ts).

## Import a street with two building widths

Download [Sized frontage](native-footprints.json). On `/world.html` choose
**Custom presets → Open preset file**, review the draft, then choose
**Generate from JSON**. Follow the public road north from the local survey
to a slanted walking street. Its six premises include two detached homes,
two wider apartment buildings and two shops.

In **Edit structured requirements**, select `court-footprint`,
`terrace-footprint` or `trade-footprint`. Each `urbanrims:footprint` row
accepts a group key, minimum and maximum façade width, then minimum and
maximum depth, in integer millimetres. For example, try tightening
`terrace-footprint` from **22,700** to **22,150** maximum width. These limits
select existing native shapes, not a different parcel size or a rescale.
**Edit spatial sketch** preserves these linked requirements. Keep their
group keys aligned with the named frontage groups.

Choose **Save checkpoint**, then **Continue** from the home screen. The
[exact import](../../composition/site/urban-footprint.edition.ts) creates a
fresh World only. It does not change Standard, Turned district, or the menu.
An impossible native footprint cannot be substituted to make a draft pass.

## Editable asset previews

In `/world.html`, open **Ready-made examples → Cosmos → Solar System**. This opens a terrain-free 3D scene in a separate [Asset Browser](../../gallery/README.md) tab. Edit the layout there and choose **Regenerate** if live updates are off. **Save settings** exports model controls, not a World checkpoint. Your existing world draft stays in its original tab.

[PreviewExamples](PreviewExamples.tsx) reads only trusted build-time `asset-packs/*/gallery-previews.ts` display metadata. Each export is a default array of local builder IDs with a heading (`name`), description and named preset descriptions. The [Cosmos contribution](../../../../asset-packs/cosmos/gallery-previews.ts) shares names with its builder. Keep geometry and layout values in the gallery worker. No callable builder, world grant or generated preset data travels in a link. Run the [route tests](../../../../tests/unit/gallery-preview-links.test.ts) and [browser check](../../../../tests/browser/gallery-previews.spec.ts) when adding a contribution.

## Editable site worlds

[World composer](../site-editor/README.md) provides twenty-two independent portable inputs. Each uses the same [site installation](../../../../asset-packs/settlement/specialists/site/README.md). The menu can recover a sketch when its round trip preserves every admitted requirement. Inputs with additional goals stay available through the structured editor and Director JSON.

| Input                                 | What to inspect                                                                      |
| ------------------------------------- | ------------------------------------------------------------------------------------ |
| [A place to make things](makers.json) | Three functional requests with no declared stock. Inspect the additional seat.       |
| [The woodland crossing](coppice.json) | Authored water, a cabin, a well and a bridge selected by routing.                    |
| [High country](divide.json)           | Relief, lake, stream, painted stone, a walk-in gallery and a shelter.                |
| [Market commons](commons.json)        | Relationships between a meeting place, vendors, water and homes.                     |
| [City on two banks](quays.json)       | Twelve urban buildings, a separate lodge, mooring, bounded plots and water crossing. |
| [House on the hill](estate.json)      | A hall, detached accommodation and a single contrasting finish.                      |
| [Three hollows](hollows.json)         | A cycle of exterior paths connecting three sloping underground galleries.            |
| [Glass and greenery](terraces.json)   | Tall buildings of different heights around a protected grove.                        |
| [Orbital relay](station.json)         | A futuristic landing platform, technical buildings and an accent light.              |
| [The far bank](boundary.json)         | An exclusion, two settlements and a long route within a 180 m survey.                |

The [browser tests](../../../../tests/browser/player-examples.spec.ts) use the ordinary menu and retain a view of each world. The release plan has further requirements for interiors, hydrology, authored ships and the 100 km frontier.

![All ten site inputs rendered in the production player](sites.jpg)

The original ten inputs now use edition 7 with regional terrain and subterranean services. Edition 6 introduced building and vehicle suppliers. Edition 5 used stock site 1.4. Edition 4 used the 1.3 site catalog. The three hall requests retain their exact form and now explicitly require gathering there. All ten examples keep their original default seeds. The historical gallery above shows edition 3 and can differ in terrain and placement from a fresh run. These are reduced Chromium canvas captures for the ten site inputs in the order listed above. The caption gives the catalog title and seed. Run `npm run test:browser -- player-examples.spec.ts --project chromium-production` and inspect the corresponding `world.png` attachments. Check the [grid editor](../site-editor/composer.png) and [three period variants](../../../../asset-packs/settlement/builders/site/stock-styles.webp) separately. These views document the implementation checkpoint and do not grant visual release approval.

## Ten mixed-scale inputs

The first ten cards in the 27-card menu are edition 3 [mixed-scale requests](mixed-intent.md). The table links each portable file, in the same order as the contact sheet below. The ten earlier site examples keep their original seeds. High country refers to a named lake. Market commons links one group of seven to the well. City on two banks applies the same parcel and route requirements to eleven houses. Orbital relay requests a population of eight rocks and can reuse its declared light. [Shift change](shift.json) adds three linked building and transport pairs. It requests functional roles and uses, never constructor IDs; the road freight berth and passenger bus have different clearance requirements. [Below the pines](reach.json) adds an unpinned cluster of houses, a crossing and a measured route underground. The remaining five examples belong to other installations.

The first twenty site files preserve their existing seed, dimensions and intent. They have been re-admitted and re-exported for the new site catalog with [building](../../../../asset-packs/buildings/site.ts) and [transport](../../../../asset-packs/vehicles/site.ts) providers. For example, Market day may use two larger dwellings rather than seven small footprints while keeping its requested 6–13% coverage. Older portable files and saves still resolve the unextended supplier set with their original content lock. Historical images below are not snapshots of the new catalog.

![Production Chromium captures of the ten mixed-scale worlds in menu order](mixed-sites.jpg)

Read left to right, top to bottom. These are actual canvases from seeds 50201 through 50210. For exact distances, group membership and directed services inspect the retained evidence through **World details**. A small render cannot certify them. A saved site from the older 1.3 catalog needs its matching application version. Importing a preset with an old lock does not migrate its geometry.

## Four linked districts

[Exported intent](four-districts.json) · [cold physical street and stock tests](../../../../tests/integration/settlement/site-block-streets.test.ts)

The ordinary preset defines a public spine, four district areas, floor ranges
and two separate housing palettes. It does not list a building or street pose.
At seed 41208 the pinned edition returned 110 different premises: 20 apartment
buildings, 24 shops and 33 homes in each of the two outer quarters. In free
flight, enable **Extend terrain** and move toward the signed districts. Loading
their pages doesn't add or reroll a district. This seed is a finite request, not
a minimum density or size promised by every catalog or every edit.

## Regional catalog edition

The original 21 site inputs were read through their previous authorities, reviewed and exported under the regional catalog without changing their seeds or requirements. Loading a saved world or importing an older downloaded file continues to use its exact original installation, **not** this re-admission procedure. The [edition checks](../../../../tests/integration/player/site-editions.test.ts) cover stock-only, building/vehicle and regional scope grants. See [the regional controls](../site-editor/README.md#place-terrain-and-goals-together) for the new editing operations.

Edition 8 of High country and Three hollows then narrows just the exploration goals to `hollow:Subterranean`. Neither input selects a builder. The seeds, lake rules, links and point pins are unchanged. [The gallery traversal checks](../../../../tests/integration/player/gallery-examples.test.ts) recover the generated Worlds from cold checkpoints and walk the native controller from each exterior station into the excavated chamber and back.

### Below the pines

[Exported intent](reach.json) · [physical route and replay checks](../../../../tests/integration/player/valley-example.test.ts)

One 132 m survey, a six-sided district and a smaller crossing region. The request names a natural stream and a forest patch, but supplies neither a course nor a patch centre. Three or four shelters must stand near both. One member has an individual finish. Every shelter must have a walkable route to an underground destination directly beside the trees. One cell has a local rock override. No pins, supplier choices, asset recipes or bridge coordinates are supplied.

The original seed (556) delivered one measured journey over the bridge, even though its connectivity and bridge requirements were independent. After moving to sloping rivers that was no longer guaranteed. Edition 2 therefore asks for a walk over that specific river using `traverse:via`. The solver still chooses the banks, deck, route, homes and gallery. [Both releases](../../../../tests/integration/player/valley-example.test.ts) are exercised through their own grants, with the same seed, local paint and unstated details. Removing the witnessed channel must cut off **every** household in edition 2.

The other 21 Site examples kept all their requirements and seeds when re-admitted to this edition. They can still produce different scenery under the new watershed. The older galleries above are historical captures, not visual evidence for this release.

### The turning courts

In **Ready-made examples**, choose [The turning courts](turning-courts.json).
To edit the rooms, choose **Edit spatial sketch**. The
composer selects **Walkable interiors**. Open **Linked requirements** to see
the directed room network and a smaller graph that selects two of its edges
for smooth turns. Change the requirements, or generate the initial draft
with seed `9171`.

The planner chooses positions for ten rooms on two floors. It must keep
the east entrance and public connection, fit the bookcase inside, close
the upper loop and bend both selected end passages. The example contains
no stored mesh or walk instructions. Its [exact catalog](../../composition/site/walkable-rooms.edition.ts)
can be reopened without changing Standard or updating an older world.

Choose **Walk on ground** and press **W** to enter from the street.
The aisle leads past the bookcase to the foot of a 31-step flight. Walk
straight ahead to climb. The [full round trip](../../../../tests/integration/player/walkable-rooms.test.ts)
also checks both curved ends, the walls and the return to the street.

For a [browser check](../../../../tests/browser/site-turning-courts.spec.ts),
save a checkpoint, close the page, choose **Continue**, and walk from
the restored street. This is Babylon.js rendering the near foreground in
Chromium at 936 × 684 CSS pixels (842 × 445 drawing buffer, DPR 1, SwiftShader).
The view faces the lower portal and stair, not a gallery piece. The
software render is not a hardware performance measurement.

![Restored ground view at the foot of the staircase, looking west through the portal](turning-courts-stair.jpg)

![Restored upper landing, looking into the branching hallway after all 31 steps](turning-courts-landing.jpg)

### Two nearby regions (custom preset)

Import [the two-region charter](two-near-regions.json) through **Custom
presets → Open preset file** on `/world.html`, then **Generate from JSON**. This optional exact edition
is not in the default menu. The editable JSON saves one two-edge quota
and two local continuations separated by a region that cannot approve
another edge. It specifies dwellings, road width and retaining limits,
not the crossing coordinates, plots or mesh recipes.

1. Enter **Free flight**. Follow the X/Y/Z position HUD in metres. In the
   southern region, near **X 198, Y 24, Z −18**, choose **Review next region**,
   **Reserve this land**, then **Build verified road and building**. Moving
   the camera or pressing **G** does not reserve or build anything.
2. Stay in this live World. Fly to the northern region, near **X 198,
   Y 24, Z 198**, and repeat the three actions. Use Shift to fly faster.
   If the old terrain window stops movement, turn off **G** first.
3. Exit flight, choose **Save checkpoint** (or **Replace checkpoint**), then
   open **Continue → Free flight → G**. The checkpoint bookmarks the latest
   pair; the earlier one remains
   available from its signed terrain window. Continue has no write controls.

Review and Reserve do not add any assets to the World. Moving to a different region or
cancelling before Build does not release land you already reserved. This
edition does not resume that pending reservation from a checkpoint.
[The headless integration](../../../../tests/integration/settlement/site-repeat-nearby-flight.test.ts)
checks a freshly rebound import, both distinct actual co-births, the
ordinary Continue recipient and both local optical/Havok windows. It is
not a Chromium run or a mobile performance measurement.

### Joined tabletop comparison

Import [powered workshop](worktop-workshop-powered.json) and
[unpowered workshop](worktop-workshop-unpowered.json) separately. They have
the same seed, fitted room and worktop; the original local electric supply
is the only change. The [worked amendment](worktop-workshop.amendment.json)
is raw JSON for the live review of either World, not a third portable preset.
Replace its World and timeline placeholders as described in the
[Player walkthrough](../README.md#compare-two-kettles-on-the-same-worktop-opt-in).
Nothing is added without explicit Review and Apply. These examples are not
menu defaults and do not open electrical or physics simulation.
