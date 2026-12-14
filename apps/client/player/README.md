# Player World entry

[Browser client](../README.md) · [Capabilities](capabilities/README.md) · [Checkpoint storage](../world/README.md)

[WorldScreen](WorldScreen.tsx) mounts the form, [requirement dialog](RequirementDialog.tsx) and [viewport](FlightViewport.tsx). [The player controller](entry.ts) owns draft validation, admission and the active World. React owns navigation and the overlay. Existing controls for spatial and semantic input stay mounted through camera changes.

## Choosing a Composer tool

Choose **World composer** under World type. The [requirements form](form.ts) starts on **Standard**, with the full current stock and signed map controls. Choose **Measured walks** for a local stock survey where several bridges can cross one river and an entrance-to-entrance walk must use an ordered stretch of a road. Choose **Layered regions** to keep that walk and add editable polygon defaults. For example, paint a single elevation above the surrounding plateau and move the plateau without moving the point. These local tools do not import Standard’s signed expansion or building and vehicle providers. See the [drawing and selection guide](site-editor/README.md). The walking proof requires actual native contact even if you plan only to look at the result.

Switching tools parks the previous field controls, undo history and any linked requirements for this editing session. The drafts share the visible seed, but only the active one submits. Nothing is copied between incompatible catalogs. A new file, prompt handoff or world type replaces the session. Historical imports reopen on their original grant without a migration selector. For new prompts the [selection](capabilities/registry.ts) replaces only the chosen type's grammar; other world types keep their normal entry. A prompt proposal still needs explicit handoff.

## Author a dense signed district

Under **World composer tool**, select **Dense signed districts** explicitly. Draw a dry road to the map boundary and set the outside region, building type, and count. You do not have to choose individual building positions. This tool can place two premises on a signed page when their foundations and the shared geometry and contact budget fit. It does not add a missing access road. After generation, use **Free flight** and **Extend terrain** (**G**) to see the district beyond the initial survey. **Standard** remains the default and its unsaved draft stays separate. Presets, linked map and Director requirements, and **Continue** keep the selected catalog; an unavailable edition will not substitute Standard. The [headless integration](../../../tests/integration/player/dense-district-composer.test.ts) checks the map/requirements round trip, publication and cold recovery.

For several uses in the same block, select **Mixed-use signed blocks**.
Enter separate names, types and counts with identical outside corners in
**Street districts beyond the map**. For example, ask for two dwellings and
two shops within one rectangle along a dry street, without assigning lots or
splitting the block. The ordinary solver chooses distinct measured sites for
the groups within the same page and work budgets. Partial overlaps are still
unsupported. Standard and earlier Dense worlds keep their own editions and the
tool does not draw an omitted street. See the [mixed-use World check](../../../tests/integration/player/mixed-frontage.test.ts).

## Build or inspect one signed upper crossing

Choose **Signed road survey**, draw a paved course that reaches the map boundary,
and generate. When the survey has a signed outlet, open **Plan an upper road
crossing**, leave the outlet automatic (or pin one) and set the maximum grade.
**Review crossing** checks the bounded list in stable order when no outlet is
pinned. Outlets where the fixed span cannot even fit in its one signed page do
not spend a measurement slot. Up to four of the remaining outlets get actual
clearance and support checks, with footing preparation on the existing worker.
Review names the verified outlet next to the exact request before any write.
If no checked option verifies, the bounded search is unresolved; it did not
prove that no crossing can fit elsewhere. A pin never changes
outlets, and neither does Apply. Editing a field retires the review. **Apply reviewed crossing**
uses the installed transport writer once; a candidate is not visible or saveable
until the journal and the new optical view both verify. Save or replace the
checkpoint explicitly. If the solver cannot verify a span, the original survey is
reopened only after the command is closed, with no new geometry. It can then be
saved or reviewed again. This is one elevated span, not ramps, walking or traffic.
[Browser coverage](../../../tests/browser/road-crossing-authoring.spec.ts) starts
from the ordinary Composer controls without injecting a journal.

### Review a signed road outlet in a checkpoint

**Continue** can open an original road survey saved under the exact measured-road
reader. If that survey has a published boundary road, open **Review a signed road
outlet**, select it, set the maximum grade and choose **Measure and review crossing**.
The outlet width and elevation come from real pavement in both the indexed drawing
and collision data. The optional local 3 m traffic envelope and terrain ceiling are
observations, not a crossing fit or approval. When review succeeds, the panel shows
the exact admitted request and hash as text. Changing the outlet or grade retires
that review; closing the world cancels the read.

The checkpoint view cannot start a new road survey, apply a crossing, or modify a save.
This signed-outlet panel does not appear on Standard, other editions, or a survey without a signed outlet.

**Continue** can also show one already published crossing on that exact survey.
It independently reopens the original receipt and every bound owner, then frames
the rebuilt stock and its signed page for visual inspection. The view offers no
walking, frontier extension, authoring, or save. A missing footing or an otherwise
incomplete group fails closed; it is not shown as a bare survey.
[Browser coverage](../../../tests/browser/road-outlet-review.spec.ts) uses the normal
Continue route and real Site and crossing commitments saved in IndexedDB.

## Author and save one graded road

Choose **Graded road survey** in the existing Composer tool selector. Draw a
cardinal dry road with a free interior end on level ground, and generate the
ordinary survey. **Plan a free road terminal → Review terminal** verifies the
unchanged original pavement and terrain. Leave its cell automatic when there
is one eligible end, or enter both coordinates. A boundary through-mouth,
junction or ambiguous result is not a grant. **Apply reviewed terminal**
adds only a short splice and supported landing. Save before this approval
if you want to keep just the original survey.

On that same live World, **Plan an elevated approach → Review grade** sets
the rise and maximum grade; optional run lengths are hard pins. Review shows
the exact proposed dimensions and four independently measured supports before
another **Apply**. Editing a field discards its review. Both edits keep the
same World, publish through its ordinary coordinator, and replace the viewport
only after independent readback. Save or replace the checkpoint explicitly
after either edit. Stop keeps the prior unchanged revision saveable if the
reviewed command closes without publication. **Continue** can show a saved
approach or full grade but cannot authorize another edit or replace the saved
root. This one-page profile supports visual inspection, not driving or
general interchanges.

To cross a real lower street in the same survey, draw it separately from the
initial road and its terminal. In the second review choose **Lower road →
Cross above an existing lower road**. Leave **Upper length** blank so the
engine can try a few lengths with different support positions. An entered
length is fixed and can be refused. Review verifies the chosen ramp, upper
span, ground supports and lower traffic clearance before any write. A
missing lower road, insufficient height or a column in the lower street
cannot pass; the original lower street is not moved or connected to the
upper span. The [protected crossing browser check](../../../tests/browser/graded-road-crossing-authoring.spec.ts)
uses the normal editor and actual saved World, not a preset witness.
The [browser proof](../../../tests/browser/graded-road-authoring.spec.ts)
uses the ordinary controls and production save slot without a preloaded World.

## Review the next region during free flight

Choose **Reviewed regional expansion** in World composer and use Director
JSON to add one hard `continuation:region` requirement to an ordinary
terrain request. Its operands are a common named `volume` shape in centred
logical metres, a registered abstract dry-frontage type, inclusive plot and
floor ranges, and native pavement width in millimetres (2,000–4,000, in
250 mm steps). For example:

```json
{
  "id": "continue.housing",
  "op": "continuation:region",
  "args": [{ "shape": "approved.country" }, "built:Housing", 2, 2, 1, 2, 2500]
}
```

The volume uses vertical bounds −64 and 256 m and exact coarse-region
edges in the initial survey chart. For original side `size` and spacing
`pitch` in metres, edge `n` is `(-size / 2 + n * 16) * pitch`. The
finite envelope must cover 2–4,096 whole regions but does not expand the
first committed site's footprint. The optional hard
`continuation:retaining` supplies five numbers: maximum exposure and
burial in millimetres for the road, maximum exposure and burial for the
lot, and maximum walking grade in per mille. Omission leaves the existing
level dry-bearing check; the system does not silently flatten a slope.

During **Free flight**, press **Review next region**. This button samples
the logical camera coordinate once and reads one deterministic neighboring
pair inside the original verified scope. It uses the existing shared Site
Worker with at most 1,024 station reads, four distinct candidate pages
and 3 MiB of combined allowance per request. **Cancel regional review**, exiting flight, or replacing the view
retires the attempt. **G / Extend terrain** remains presentation-only.
The result distinguishes provisionally planned plots from the one physically
measured provider. A review does not reserve land or create a building. An
old finite population or frontage is not a repeatable rule, and **Standard**
worlds do not gain a continuation control.

A successful raised-profile review in the original **live** World offers
two deliberately separate actions. **Reserve this land** records only the
checked footprint. **Build verified road and building** then independently
rechecks the same ground, retained hold, port and both native constructions
and records their two owners in one ordinary F11 commit, or neither. The
planned remainder is not built. A level-only review and a read-only
**Continue** never offer these actions. Moving to another coarse region,
closing flight, changing the World or cancelling retires the current
approval. A previously confirmed reservation remains. **Review recorded
reservation** can reopen that exact visible-session hold at the same
domain revision and epoch; it performs no writes and a later Build click
is still required. It cannot resume a closed or forked World.

The open flight scene does not load the newly recorded owners. The status
shows the authored revision separately from the earlier displayed survey.
Choose **Save checkpoint**, then **Continue → Free flight → G** to request
the bounded 25 native pages around the verified building bookmark. The
ordinary Continue reader independently recovers both co-born owners, the
pitched apron and the retaining foundation before displaying them; it does
not re-run placement or grant authoring on the fork. If it cannot recover
the complete pair and original signed terrain/ownership evidence, Continue
shows the earlier survey rather than making up or displaying half a pair.

The [flight integration](../../../tests/integration/settlement/site-flight-region.test.ts)
uses a real scoped Director charter at over 7,700 km from the original
survey, checks read-only cold Continue, reserves independently, publishes
both verified residents and reopens the native threshold. It also cancels
and crosses a viewport region during real Worker readback without partial
construction. Cold preview is limited to 16 retained batches and terminal
receipts; it never resurrects write permission. The [browser smoke](../../../tests/browser/site-flight-region.spec.ts)
submits real Director JSON and checks cancellation, out-of-scope status and
unchanged G controls at the actual camera, not positive far publication.

### Approve one scoped sparse expansion

Select **Scoped regional expansion (experimental)** from the Composer's
Tools and submit Director JSON with a hard `continuation:region` and
`continuation:retaining`. Optional non-overlapping `continuation:override`
volumes refine the same original charter. World coordinates and retaining
limits use the units above. Neither an ordinary **Standard** world nor a
previously saved v2 preview is converted to this exact edition.

In **Free flight**, select **Review next region** inside the authored
scope. An explicit review asks one Worker for at most four incident
boundary hints of that coarse cell (eight signed terrain samples), then
checks one eligible edge with the native regional bearing and entrance
solver. The result shows the actual measured crossing and selected
provider, not just the coarse hint. No intermediate map cells are
generated. A refusal is not evidence that every possible edge is blocked.

**Approve reserve and build** is a separate explicit action that pins the
displayed provider and transverse station to the current World and
coarse region. It does not use the legacy reserve/build controls. The
ordinary writer records the checked hold, then revalidates it before
committing the road and dwelling together. Cancellation or movement before
Reserve leaves the original survey alone. After Reserve it can leave that
hold but never one half of the pair. This edition does not resume a held
release from a checkpoint or offer another pair. **G** never writes.

After a successful commit, **Save checkpoint → Continue → Free flight → G**
opens the building bookmark if available. Continue independently verifies
both retained owners and their signed optical and native-contact pages;
it does not restart placement or authoring. It shows the old survey
without an added pair when the native evidence cannot be recovered.
The [headless Player integration](../../../tests/integration/settlement/site-regional-window-flight.test.ts)
uses the normal Composer admission, exact saved recipient, signed pages
and native Havok. No Chromium or phone performance check is implied.

### Review two regions in one live World

Choose **Reviewed two-region expansion (experimental)** in **World
composer**, then author **Director JSON** with one explicit continuation
scope covering both regions and a retaining profile. The normal **Review
next region → Reserve this land → Build verified road and building**
needs separate approvals for the first and the second pair. The latter
review verifies the previously committed pair and both unspent and used
areas before considering another site. Review is read-only. The camera
does not approve or write anything.

Stay in the same live World after the first pair. Move to another
authorized region and select **Review next region** there. If the old
signed terrain window is blocked after a commit, turn **Extend terrain**
off to move in ordinary free flight. The original live survey does not
silently switch to the newly authored scene.

After the second pair, leave flight and **Save checkpoint** (or **Replace
checkpoint**). **Continue → Free flight → G** reopens the latest checked
building's window with its road and retaining foundation. Before both
pairs are recorded, a saved intermediate sequence opens only its
original survey. Continue never resumes this writer. A completed archive
must prove both groups; if it cannot, the renderer does not show half a
sequence. A third region and wider road seam layouts are not supported
by this experimental edition.

## Preview a regional crossing without saving it

On an eligible ordinary **Standard** survey with a river and no placed or
signed district stock, open **Preview a regional crossing**. Enter both
signed station coordinates of the exact dry entrance, select X or Z, and
enter the shared boundary station (a multiple of 16). These choices limit
the search to its two incident regions. An optional maximum grade can make
the check stricter. The camera, an exploration bookmark and pressing **G**
do not fill in or approve any of these values.

**Review regional request** shows a pinned application requirement and its
hash without making a candidate. Editing a field discards that review.
**Open reviewed preview** borrows the same bounded Worker queue as ordinary
terrain streaming. The Worker checks the exact retained terrain recipe and
proposes a crossing against its real river. The application independently
checks the selected route and packet, then walks the exact projected road
and deck in both directions with Havok before showing those same batches
in the normal Site renderer.
The capsule is a verification tool, not a new player position or actor.
Close the modal or leave the World to cancel and discard everything from
this preview. The original viewport stays mounted, and neither the World
checkpoint nor its ordinary signed pages include the proposal.

The [browser check](../../../tests/browser/site-regional-discovery-preview.spec.ts)
extends the real Standard view after preview, verifies identical saved
World hashes, and reopens a fresh preview against a cold retained World.
The [preview recipient](../composition/site-preview.ts) never submits a
World command; this is not new watershed siting or durable road authoring.

![The native crossing preview at an inspected remote river in Chromium](regional-crossing-preview.jpg)

## Adding to an open survey

On an eligible fresh **Standard** survey, open **Add a connected parcel**, choose an existing entrance and a new building type, and optionally specify both cell coordinates. Review the actual request before applying it. The [owner](amendment.ts) can submit this approval once. Changing a field discards it. A failed or stopped attempt can retry only the original request; saving stays disabled while its command is outstanding. Save before applying if you need the old version.

A successful command advances the same World and timeline. The player verifies a replacement view before reopening flight, saving to the original slot or offering another review. The next review can target an entrance committed by an earlier addition. **Retry display only** reopens the committed revision. **Continue** opens a read-only fork of the saved owners and connections. Each addition is limited to the existing survey and leaves its terrain policy in force.

### Add an independently supplied furnishing (opt-in)

1. Open **Custom presets → Open preset file**, load
   [Joined Workroom](examples/joined-workroom.json), and choose **Generate world**
   without changing the seed or requirements. This uses one exact optional
   installation, not Standard.
2. In the live view open **Add a supported furnishing**. Open the
   [worked amendment JSON](examples/joined-workroom.amendment.json) as text, not as
   a preset. Replace only the two placeholder values in `world` and `timeline`
   with the exact values shown below the panel heading. Leave revision 1,
   `worldRef: "site:cabinetmakers"`, the seed and the measured volumes as written.
   Paste the result into **Joined furnishing JSON**.
3. Choose **Review furnishing**. It should report four measured contacts and no
   changes. Inspect the exact JSON, then choose **Apply reviewed furnishing**.
   **Save checkpoint → Continue** opens a read-only view of the result.

For a different native room, write one ordinary `World.Generate` JSON command
against its live World, timeline and revision, retaining the same catalog. This
edition accepts an existing `workable:Interior` role with the room's actual
`worldRef` and a new `interior:Seating` role. Give it three hard
requirements: directed `site:servedBy(room, seat)`, `site:inside(seat, body)` and
`interior:keepUseClear(seat, aisle)`. Body and aisle are absolute metre volumes
inside the command scope, starting on the same measured floor. An obstructed
aisle, absent point of support or stale revision cannot publish.

Review checks the actual provider mesh, all required foot contacts, and the
remaining native aisle without writing. Apply uses the same World coordinator and
publishes the new actor, its binding and the incoming link together. The
completed view shows the independently reconstructed furnishing in the original
room and exposes the verified relation and contact IDs under **World details**.
**Save checkpoint → Continue** rechecks both original providers and the link
against the event and receipt prefixes. A recovered archive never gets authoring
authority. This projection is optical only: the chair and base room draw, but
walking, exterior flight, and physical activation are disabled in this view.
See [the focused Player test](../../../tests/integration/player/p20-joined-floor-player.test.ts)
for a complete reviewed request and cold proof.

### Compare two kettles on the same worktop (opt-in)

1. Use **Custom presets → Open preset file** with either the
   [powered workshop](examples/worktop-workshop-powered.json) or the
   [unpowered workshop](examples/worktop-workshop-unpowered.json).
   Generate with the original seed and requirements. Both build the same
   furnished room and real worktop. Only the local hard electric-supply fact
   is different; the other powered district remains separate in both files.
2. Open **Add a supported furnishing**. Open the
   [shared worked amendment](examples/worktop-workshop.amendment.json) as
   text, not as a preset. Replace only the two placeholder values in
   `world` and `timeline` with the exact values shown in the live panel.
   Leave revision 1, the `site:bench` donor, catalogue, metres and seed as
   written. Paste the result into **Joined furnishing JSON**.
3. Choose **Review furnishing**. The same abstract kettle should review as
   an electric dock with one verified support in the powered workshop, or
   three hearth feet in the unpowered one. **Apply reviewed furnishing**,
   then **Save checkpoint → Continue** to compare the retained results.

This uses the same one-shot review and the ordinary World writer, not a
separate player tool. To author a different worktop, use its real measured
datum and the explicit `cookware:keepUseClear` work box. A concrete electric
request cannot borrow power from the adjacent district or silently substitute
a hearth kettle. The published view is optical only: selections carry actual
material and part semantics, but there is no kettle physics, walking or
electrical simulation in this view.

[Focused native test](../../../tests/integration/player/p20-joined-tabletop-player.test.ts):
one worker opens both imported worlds, and Babylon's CPU NullEngine checks
the real retained worktop (1,120 triangles at the 0.955 m bearing datum) and
the kettle (5,944 triangles docked, 5,032 on hearth feet). Both select the
actual carry grip; the adapter verifies native enamel and glass factors
without silently replacing missing appearances. This is not a WebGL
screenshot or a mobile measurement.

![CPU comparison of the two cold-restored kettles on their actual native worktops](../../../tests/integration/player/tabletop-plate.svg)

The CPU comparison uses the actual accepted and reopened indexed triangles.
It draws only the original worktop and kettle to make the feet and dock easy
to see, with the same framing for both. The room is omitted; this is not a
viewport capture. [Regeneration command](../../../tests/integration/player/README.md#retained-tabletop-evidence).

## Free flight and selection

Generate a world, **Continue** a checkpoint or open **Explore terrain demo**. Select **Free flight** above the loaded viewport. The [fullscreen controller](flight-mode.ts) expands the scene and inspector together, using the whole browser window if native fullscreen is unavailable. The [camera](../rendering/flight/README.md) starts at the current view. It passes through geometry and can leave the visible area. Flying does not move an actor. If **Extend terrain** is present, press **G** or tap the button to request adjoining terrain as you fly.

On a fresh **Upland terrain** view, tick **Ground cover** before pressing **G** to add grasses, shrubs and stones beyond the initial survey. The box starts off. Use Space while the checkbox has focus, or tap its label. This adds rendering work, not obstacles or World edits. Fly close and select a blade or twig to inspect the actual hit. An extended camera saved in a checkpoint retains its original detail edition; **Continue** does not offer to change it.

- Drag to look, fly with **WASD**, rise with **E** or **Space**, descend with **Q** or **C**, hold **Shift** for four times the speed. Touch users can hold the direction pad and drag with a second finger.
- Click or tap a visible surface to highlight it. The right panel shows its available owner, part, material and other measured or authored fields. **Surface point** is the actual hit in metres in the displayed frame. It can differ from the object's **Placement**. A miss or **Clear selection** removes the highlight. The panel starts collapsed on small screens and opens on a hit.
- **Reset view** restores the entry pose. **Exit flight** or **Esc** returns to the original orbit or walk. **Main menu** releases the World. Choose **Save checkpoint** first to open it again with **Continue**.

[City capture](flight-city.png) · [Furniture capture](flight-inspector.png) · [Browser checks](../../../tests/browser/free-flight.spec.ts)

The linked city capture is historical. To inspect the current stock, choose **City on two banks** with seed **50105**, generate, select **population.2** in **Camera target**, then enter **Free flight**. Click a roof for attribution. For a daylight check, tilt up to see the river and sky together. Set **Solar time** to 18:30 and **North bearing** to 41° under **Sun, moon and stars**. At 00:00 the same scene shows night lighting without a new generation request.

## Daylight and weather

Open **Sky** in an outdoor terrain or survey view, either before or during free flight. Scrub **Solar time** to freeze sunrise or midnight, or set **Day length** to resume. Select a cloud family and adjust coverage and visibility. Expand the lower sections for scattering, exposure, wind, cloud altitude, geographic orientation and celestial controls. **Reset sky** restores the opening sky settings and rewinds the moving cloud pattern without moving the camera. Closing the panel while flying returns input to the canvas.

These are view-only edits: they do not regenerate the World or write weather to its checkpoint. The [control surface](SkyPanel.tsx) belongs to the open viewport and goes away with its [daylight lease](../rendering/atmosphere/README.md). The [player test](../../../tests/browser/sky-controls.spec.ts) goes through the real example picker and checks both renderers, including narrow fullscreen and disposal.

## Creating a world

[Rule explorer and generation report](inspector/README.md) show the installed programs, current draft, applied effects and actual entity bindings. Try **A seated workspace** and follow the scope goal through both constructive rules to the selected table and chair.

From the cold menu choose **New world**, select **World composer**, **Upland terrain**, **Terrain passage** or **Furniture layout**, enter a seed and requirements, then **Generate world**. Alternatively open **Director JSON** → **Build JSON draft**, edit the public request and **Generate from JSON**. Both routes admit the original request against the same host-owned World, seed, catalog and frame; reviewing data creates no World, worker or renderer.

Open **Create from a prompt** to describe a fresh world in your own language. For example, try “Place a well in the middle of three houses, connect one house to it and keep a strip of forest in the south.” Choose **Review world** or Ctrl+Enter (⌘+Enter on macOS) to send the description and applicable form definitions to the [configured service](../../world-host/director-translation/README.md#configuring-the-host-transport). The current seed stays local. Manual controls work offline.

- **Auto · all world types** lets the model select one installed world type. **Selected world type** limits the context to the current editor. The composer menu and manual type changes select that narrower mode. Both allow one follow-up for requirements beyond basic controls.
- **Director · selected type** sends the chosen catalog and a fresh example directly. This exposes structured requirements such as shapes, rules, overrides and commitment groups. Each world uses one installation and remains subject to its available generation and verification algorithms.
- Inspect the [proposal and assumptions](world-prompt.png), then **Use in editor** to adjust a basic form or spatial sketch, **Edit Director JSON** for a full intent, or **Generate proposed world** to launch. Handing off a new proposal replaces the previous draft. Closing the panel discards the proposal. Editing inputs or leaving the page cancels pending work.

The [review panel](WorldPrompt.tsx) owns the request lifetime. The [form adapter](prompt-world.ts) admits a proposal through the selected capability. [Browser checks](../../../tests/browser/world-prompt.spec.ts) cover the separate approval step, sketch edits, scoped follow-up and obsolete replies.

If a launch using an admitted Director draft is refused or cancelled before the view opens, the player returns the requirements to the JSON editor. A new attempt receives fresh World, timeline and command IDs. The [retry check](../../../tests/browser/site-editor.spec.ts) exercises correction of a conflict, preserving numeric spelling, escaped keys and an explicit revision precondition. The next generation still goes through full admission and planning.

Choose **Edit structured requirements** to edit an existing condition or add one in the current scope. The [dialog](requirement-dialog.ts) obtains eligible predicates from the installed catalog. Ordered operand signatures choose [role and shape selectors, number/unit fields and other controls](requirement-operands.ts). The operation schema and catalog lock are inspectable. Hard, default and ranked soft constraints use the same public grammar. **Apply requirement** checks the full draft before accepting an edit; **Cancel editing** preserves the original. The active edited draft replaces the basic fields on screen. **Use basic form values** explicitly restores their values and drops the edited draft. A valid expression can still lack a supporting execution provider. Nested expressions that cannot be represented by a direct control retain their exact JSON.

For a direct graph argument the [connection controls](graph-control.ts) let you name nodes, add directed or undirected links and refer to an existing graph. See [the room example](site-editor/README.md#name-the-rooms-and-connect-them) for two connected junctions and a stair without drawing coordinates or writing JSON.

Open **Describe more requirements** to add intent in your own words to the form or current Director draft. In this mode **Review interpretation** sends the text and the editable part of the current draft. A configured host returns exact additions, hard/default/soft strengths, quoted source phrases and assumptions. Review these before **Generate reviewed world** or **Edit interpreted JSON**. Change the prompt to revise an assumption. Close this mode to return to form-only generation. Editing the seed, parameters, JSON or prompt invalidates an outstanding interpretation immediately. Disabled hosts, requests for clarification, unsupported clauses, conflicting requirements and transport failures leave the existing editor intact. The [review controller](text-review.ts) owns this lifetime. See [host configuration](../../world-host/director-translation/README.md#configuring-the-host-transport).

- **World composer** opens the [site sketch editor](site-editor/README.md). Paint terrain layers, request services, set object counts, pin centres and add routes or other spatial relationships. The same host admits the form and Director JSON. **Edit spatial sketch** reopens an advanced draft when every requirement survives the round trip. In the generated view, click a surface to inspect its part and owner, focus an object, or use **Walk on ground** when native contacts admit a spawn.
- **Upland terrain** streams the existing bounded relief window. Edit minimum relief in metres, centimetres or millimetres, drag to orbit, scroll to zoom, or focus the canvas and hold A/D to move horizontally. Visible and native contact readiness are measured separately.
- **Terrain passage** accepts a directed X/Z path in frame metres, clear width and headroom. Its installed host currently supports a cardinal path through a bounded 12 × 12 m surveyed section on a one-metre grid. The form defaults cross a valid transition. Another supported request runs from **(9, 2)** to **(9, 11)** with **2 m** width and headroom. A path against protected rock cannot silently move elsewhere. The orbit view shows the committed entrance. **Walk on ground** opens a first-person view once native floor and capsule checks succeed. Focus the canvas and move with W/A/S/D or use the directional buttons. Drag to look, or turn with the left/right arrows. **Inspect from outside** returns to orbit. If the native backend or spawn is unavailable, only inspection is offered.
- **Furniture layout** places one to six seats around a table. Choose the base, construction, timber and an optional exception for one seat. Orbit, switch to orthographic views or select a visible part to read its owner and finish. Director JSON can express multiple tables and spare objects on the same floor. See the [host limits](../../../asset-packs/interior/specialists/furnishing/README.md).

**Custom presets → Download custom preset** saves the active form or edited Director draft as a portable JSON file. Use **Open preset file** in another player session to find its exact installed catalog and restore the seed, local extent, requirements and commitment policy for inspection. The file carries declarative data and fresh launches allocate new World, timeline and command identities. The primary Generate action uses the active edited draft. An unknown installation or invalid file leaves the existing editor intact. To save a translated interpretation, choose **Edit interpreted JSON** first. The [file controls](preset-files.ts) and [portable codec](../../world-host/request-editor/README.md) operate independently of browser checkpoint storage and translation services.

**Save checkpoint** (or **Replace checkpoint** for an occupied slot) is offered only after a visible World and an observed local save stamp. **Continue** from the main menu replays the saved event and receipt prefixes as a fresh child timeline. The installed catalog lock identifies the matching projection, not a saved executable provider name. All installations use the original bookmark/UUID format, so older upland saves need no migration. Failed, cancelled, or merely previewed requests cannot replace this bookmark. Concurrent tab writes retain their compare-and-swap fence.

The [launch lifecycle](entry.ts) owns cancellation and disposal; [form wiring](form.ts) renders installed requirements without scenario dispatch. Camera input makes no World writes. Continued forks cannot be re-saved as if they were new roots. Full preset coverage, a complete P07 labyrinth and a general-purpose character controller remain open.

After **Continue** on an ordinary unchartered Standard survey, open **Scout terrain**
in the viewer toolbar. Enter signed coarse X and Z indices and a positive width
and depth (at most eight regions total), then select **Run Scout**. The coordinates
are not metres: a coarse region covers 16 × 16 survey stations. For a survey of
`size` stations per side at spacing `pitch` metres, index zero starts at
`-size × pitch / 2` on both axes and subsequent coarse boundaries are
`16 × pitch` metres apart. For example, a 24-station survey at 4.25 m spacing
has a coarse side length of 68 m and a first boundary at −51 m.

The dialog checks one rough sample strip per boundary and separates dry within
limit, wet, steep, retained and unknown observations. Its threshold is rise in
mm per metre (120 mm/m = 12%). **Cancel read**, field edits, Escape or closing the
view retire the old read. Opening the dialog or moving the camera does not
start a scout. Neither the dialog nor the [retained Scout control](retained-scout-control.ts)
determines land availability, grants permission, places a road or generates a
detail page. Other Scout recipients can ask for connected sample paths, not
constructed routes. The exact selected view privately recovers the admitted
terrain source and shares the existing portable Worker allowance; a camera
bookmark, copied view or externally forked journal does not restore this
capability. The [Continue recipient test](../../../tests/integration/player/scout-continue-recipient.test.ts)
checks the unchanged World and real Worker, and the [headless control checks](../../../tests/unit/scout-terrain-dialog.test.ts)
cover dialog markup and cancel/focus wiring without emulating a browser or phone.

[Grounded exploration](grounded-view.ts) binds one native capsule to the host-certified local solid set and controls an eye inside the accepted capsule. [Input](walking-input.ts) joins keyboard/touch commands on 30 Hz ticks, up to three catch-up ticks. Focus loss or hiding the page clears input. Exact head and membership fences guard movement. Held inputs stop at obstructions or unknown coverage, with no teleport, gravity, jumping or implicit cuts. Saving on foot attaches the current centre and orientation to the same checkpoint slot transaction. Continue reconstructs the pinned solids, matches the witness, and rechecks support and clearance before restoring the viewpoint. Legacy or unusable viewpoints return to inspection.

Run `npm run test:browser -- --grep "player opens a terrain passage"` for actual keyboard input, cold continuation under a roof, touch-driven wall collision and fresh/interior/restored screenshots. These desktop Chromium tests exercise the input path but do not measure physical phone performance.

The [reviewed return view](passage-return-view.png) looks back from under the 2 m roof toward the exterior of the alternate Z-directed route (seed 41027). The contrast between the roof, side walls, lit ground and sky makes the actual opening visible. The independently asserted native wall stop and cold recovery are separate evidence. Capture it again with the browser test above. This image records the inspected Chromium software render; it is not a mobile GPU baseline.

While on foot, **Look around** [samples the current eye](perception/README.md) and reports visible surface descriptions in three directions. Moving or turning clears the observation. Saving records the observer viewpoint; transient perception reports and optical indexes are rebuilt on demand.

**Ready-made examples** opens the [shipped portable inputs](examples/README.md). Select one to load its seed and intent, then edit or press **Generate world**. The gallery never dispatches a provider. Each entry is plain data in the same format as a custom download.

In **Edit structured requirements → Entity roles**, add stock by its local ID
and installed type, or select an existing role to rename or remove. Apply the
change to make new roles available as predicate operands. A referenced role
must have its references reassigned before renaming or removing it. Rejected
edits leave the current draft available.

### Furniture detail under zoom

The physical wheel or pinch gesture changes the inspection distance. The [camera detail path](../rendering/README.md#adaptive-provider-levels) replaces individual owner meshes through the same persistent worker. In the [browser scenario](../../../tests/browser/player-detail.spec.ts) at seed 41001 the [closest view](furniture-near.png) shows the tabletop bevel and grain. The [most distant view](furniture-far.png) exercises the opposite limit. Its tabletop is intentionally tiny, and the inspection ground extends beyond the viewport. Both images are actual Chromium production captures at a 1440 × 1000 page viewport. The object totals changed from 37,632 triangles to 768. Independent picks after the return still reported all four seats. These fixed-case samples do not certify phone performance.

### Continue on foot

On a survey with a dry road at the rim, choose **Walk on ground** and
**Prepare road**. The rim only nominates a request. **Continue on foot**
is disabled until the entire candidate display and native support are
verified. You can cancel instead. The same grounded eye remains in place;
use the usual keys or walking pad. A held direction cannot skip a pending
stretch. While walking beyond the survey, come back on the supported road,
then select **Return to survey** before using orbit or free flight. Leaving
from an unsupported outside pose does not reset you to the starting point.

The [reopen test](../../../tests/browser/site-ground-window.spec.ts) saves
the **World** and repeats the trip in a new page. This is an inspection
camera, not a persistent actor; no walker is reconstructed from a spectator
bookmark. The [unextended control](../../../tests/browser/site-ground-rehearsal.spec.ts)
stays stopped on the original bounded road without this opt-in.
