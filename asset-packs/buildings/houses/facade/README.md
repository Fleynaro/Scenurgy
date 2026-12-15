# Residential walls and openings

[Residential construction](../README.md) · [Facade pass](index.ts) · [Wall frame](wall.ts) · [Pure aperture planner](schedule.ts) · [Joinery](joinery.ts) · [Interior plan](../interior/plan.ts) · [Vector World design](../../../../docs/VECTOR_WORLD_GENERATION_PLAN.md)

The residential provider calls `facade(d,p)` once for a requested representation. The helper appends geometry to the caller's [Draft](../draft.ts) and retains no state. It never parses scene requirements, mutates the World, batches GPU objects or chooses a lot. [Parameters](../parameters.ts) owns the public schema and all inclusive limits. The straight walls belong to one rectangular main block. The optional wing owns its own outer envelope.

## Construction invariant

Use the same disjoint interval partition for the structural shell, glazing and siding. Every cut has an owner, a sill and a head. No bearing span, brace or course covers a rough opening. For a wall with local horizontal axis **u**, up **Y** and outward normal **n**, **u** = **Y** × **n**. Positive stations therefore point along +X at the front, −Z at the right, −X at the back and +Z at the left. The origin is at the centre of each outside face on its walking level, in metres. The front and rear own the corners. Side walls stop 0.24 m short at each end, equal to the thickness of a wall.

1. Project the stair and partition contact intervals from the common interior plan. Subtract the wing contact on the ground floor, and reserve the front door wherever a threshold is required. Its station defaults to zero. The lower threshold always exists. The next floor has one when a balcony is present. A folded leaf also needs its own clear pier.
2. Merge blocked intervals in sorted order. Divide each free span of at least 1.22 m into bays and reserve at least 0.26 m either side of each window. Emit full-height piers, spandrels below windows and lintels above openings. The door's jambs lie outside its full requested width and 2.25 m height.
3. Place actual sash pieces in the cut and independently bind each pane. For clear span L, bar width b and n lights, the cell pitch is (L + b) / n. Subtract b from each cell to leave exactly n − 1 bars. A hashed pane key selects abandonment damage consistently at all levels. Broken lights contribute neither triangles nor pane colliders.
4. Clip cladding courses at both vertical and horizontal edges of each cut. Stagger masonry joints by half a unit between rows. The darker substrate is exposed at joints. Relief on shutters, mouldings, corner quoins and braces follows the same projected aperture coordinates.

## Clear-run survey prototype

The native façade emits each bay from the pure [interval schedule](schedule.ts), without making the measurements depend on a Draft or a geometry tier. The private [entry chart](entry-chart.ts) can reuse the two regular runs around a real front threshold on floor zero and the next floor's optional balcony threshold. It does not presently feed the vector world shader or transferred packets. A missing chart or an unsupported run count uses the old grid only where no supplied true doorway guard would be violated. If the guard is unknown, the legacy grid cannot certify the doorway. Other storeys and families, pane fracture, trim relief and GPU budgeting are outside this proof.

## Controls and variation

`glazing` and `rhythm` in [0, 1] start at 0.5 and control glass fraction and preferred spacing. `ornament` starts at 0.65, `shutters` at zero. These are preferences subject to available clearance. Explicit wood, plaster, brick, stone or metal overrides the automatic cladding choice. Other influences stay independent. Russian transoms and crowns, industrial grids, Gothic lancets, Mediterranean shutters, high-tech fins, timber framing and planted corner masonry can share a building. An open shutter is omitted where the pier is too narrow. `abandonment` controls probabilities of worn or missing courses, broken lights and protective boards. All samples are addressed by feature ID and seed.

The visual targets include the user's modern ribbon glazing, boarded timber houses, weathered painted siding, stone-and-plaster cottages and pointed glazing, plus the [settlement references](../../../../docs/images/README.md#3-settlements-and-cities). The lancets are tracery inside a rectangular opening. The static entry leaf folds outward when the interior is enabled and closes otherwise. The pack does not animate a door, certify a sweep, simulate weathering or promise dynamic glass fracture. Structural spans, panes and leaves request solid stock. Narrow frame members and decorative joinery are visual details. The provider owns the final material bindings, optical response, collision policy, budgets and presentation.

## Cost and checks

For S blocked intervals, B bays and R cladding rows, each wall uses O(S log S + RB + emitted pieces) work. The upper floors of large blocks use picture windows to bound metadata. Individual masonry units give way to continuous courses above 100 m cumulative wall length. Above 140 m the pitch increases and small decorative details concentrate at street level. Above 240 m or from six storeys onward, upper levels keep openings, glass and the principal edge trim. Dimensions and opening positions are fixed before choosing LOD.

Near includes applied courses, crowns and door panels. Medium retains sills, shutters, major framing and lancets. Far retains all cuts, sash grids, panes and leaves. A default facade at seed 41 produces 234, 226 and 192 boxes. At the same seed with medieval 1, Gothic 0.65 and shutters 0.5 it produces 1173, 475 and 288 boxes, each with 12 triangles. These figures exclude the roof, foundation, wings, balcony and interiors. Whole-asset evidence belongs to the parent provider.

Run `npm exec vitest run tests/unit/house-facade.test.ts` at repository root. The [tests](../../../../tests/unit/house-facade.test.ts) project actual solids against panes across 100 dimension/style combinations, compare level identities and exercise a narrow three-storey hybrid with a left wing, mirrored stair and balcony. An intentionally shut door must fail the open threshold probe. These local checks do not establish a navigable route through the whole building or a mobile performance result.
