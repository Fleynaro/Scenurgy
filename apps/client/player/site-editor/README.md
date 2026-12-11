# Site sketch editor

[Player](../README.md) · [Spatial layout contract](../../../../docs/SPATIAL_LAYOUT_PLAN.md)

The [compound field](index.ts) authors a square survey, independent named role requests, hard directed relationships and sparse painted layers. It supplies the same `sketch` basic-form value to ordinary generation, Director draft creation, translation review and preset download. It owns only an uncommitted draft and up to 32 undo snapshots. It starts no worker. The [installed player capability](../capabilities/site.ts) decodes the field through the [bounded reader](read.ts), compiles it to public requirements and requests admission against the host-issued root.

The [grid](grid.ts) uses one keyboard focus target and individually labelled cells. Arrow keys move the cursor. Space or Enter applies the current tool. A drag is one undo step, including a face-connected sequence of cells between pointer samples. Diagonal strokes mark the same coordinates in either direction. Cancelling a pointer or pressing Escape restores the previous data. X increases east, Z south, and coordinates start at zero. Paint multiple properties on one cell; the cell readout includes every specified channel. Use value 0 for an explicit absence; **Eraser** removes samples at the cell so it becomes unspecified. In the **Clearing** layer a positive value removes both forest and rock cover. Zero requires at least one positive density. A zero on both density channels then conflicts with the mark. An exact centre pin belongs to one named item and can be moved or released. Choose **Footprint area** and drag a rectangle for the selected object, or press Space at each opposite corner. Its outlined extent constrains the entire footprint.

[Objects and relationships](objects.ts) can add individually named services or explicit forms, singly or in batches. Select an object to pin it. Object settings can rename it, constrain its footprint, request storeys or override world appearance. Expand **Functional uses**, check each activity required of this particular object, then choose **Apply object settings**. An explicit table can stand idle or serve as a work surface. A shelter can be required to support gatherings. Each checked activity becomes a hard unary `site:use.*` requirement on the named role. The editor preserves combinations so the planner can explain any incompatibility. Renaming preserves relationship endpoints. Removing an object also removes its incident links; Undo restores them in the same step. Links can require a walkable route, direction or centre distance in cells. Use **Served by** to bind a particular provider to a use. For example, link a work surface to its intended seat or two vendors to a shared light. A separate distance constraint can narrow that service. The [host](../../../world-host/site/README.md) derives any missing obligations and checks the physical interface. Fractional cell sizes are editable in centimetre steps. **Start empty** clears marks, objects and relationships while retaining the landscape parameters. Reducing the survey width refuses any edit that would crop a known mark or footprint region.

[Sketch operations and vocabulary labels](sketch.ts) handle local authoring only. The default creek and named goals are editable example data. Providers, derived dependencies, transformed geometry, authorizations and acceptance are owned by the installation. The basic control covers the exposed site vocabulary; other admitted expressions remain available through the structured and JSON editors. Opening an advanced draft retains its exact bytes in the ordinary player lifecycle. **Edit spatial sketch** reconstructs a [candidate form](from-command.ts), readmits the compiled result under the same authority and command identity, and only opens it when the complete semantic hashes match. Graphs, extra preconditions or rules outside these controls stay in the advanced editor.

### Create a site from a description

The [prompt field](prompt.ts) accepts one JSON object. An empty object describes a flat, unmarked 25 × 25 survey at 4 metres per cell, with zero vegetation, rivers and lakes. The field guide lists the footprints, storey limits and functions of the [installed stock](../../../../asset-packs/settlement/site/policy.ts). For example, this input requests two reading tables and a separate working surface. The planner chooses the working surface and supplies its seat.

```json
{
  "items": [{ "form": "table", "id": "reading", "count": 2 }, "work"],
  "links": [{ "kind": "near", "from": "reading-2", "to": "work-1", "distance": 4 }]
}
```

All ordinary sketch fields are available. A batch shares its declared uses, parcel and finish, and receives the same numbered IDs as the manual editor. Partial item styles inherit the site palette. A spatial link defaults to one cell. A service link runs from consumer to supplier and takes no distance. Samples may extend from `at` to a `lineTo` endpoint with the editor’s cardinal stroke, or to the opposite `fillTo` corner for an inclusive rectangle. Strokes sharing a cell and layer must agree on its value. A total of 4,096 cell visits bounds paint expansion even when strokes overlap. The sketch accepts up to 80 authored items and 4,096 links. Derived supports count towards the planner’s 80-item budget.

The field expands these shorthands to ordinary sketch bytes. The [reader](read.ts), [site draft compiler](../../../world-host/site/catalog.ts) and [generation gateway](../../../world-host/site/generation.ts) then follow the manual form path. Unknown fields, invalid cells and missing link endpoints fail before admission. The planner checks physical feasibility. Run `npm exec vitest run tests/unit/site-prompt.test.ts` for [format tests and real generation](../../../../tests/unit/site-prompt.test.ts), including measured work/seat contact, a constrained multi-storey shelter and rejection of a reversed service edge.

Run `npm run test:browser -- --grep "site sketch"` for pointer, keyboard, narrow-layout, draft and launch coverage. The [headless sketch tests](../../../../tests/unit/site-editor.test.ts) exercise local edits and malformed form data. [Form recovery](../../../../tests/integration/player/site-sketch.test.ts) checks exact semantic hashes and advanced requests that must stay in the JSON editor.

![Editable survey with two pinned locations and a painted river](composer.png)

This [Playwright capture](../../../../tests/browser/site-editor.spec.ts) shows the starting sketch before any submission. After generation, expand **World details** to see the requested interfaces, resolved forms, explicit assignments and [rule origins](../../../world-host/site/decisions.ts) of additional objects. The explanation survives a checkpoint reload.

### Reproduce a named use

Start empty, choose Table, enter a quantity of two and add the pair. Select the second table. In **Object settings → Functional uses**, check **Request Work** and apply the settings. The [browser test](../../../../tests/browser/site-editor.spec.ts) round-trips this requirement through Director JSON, then generates three owners. The second table acquires a seat. The first stays idle. Selecting **Work** in the original functional goal list delegates both the implementation and the additional support to the planner.

![Request Work on the second of two tables in World composer](functional-uses.png)
