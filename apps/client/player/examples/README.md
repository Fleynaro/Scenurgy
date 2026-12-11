# Playable inputs

[Player](../README.md) · [Preset codec](../../../world-host/request-editor/README.md) · [Browser checks](../../../../tests/browser/player-examples.spec.ts)

Choose **Ready-made examples** and select a card, then **Generate world**. The same draft can be edited, inspected as Director JSON or downloaded. Each [catalog entry](catalog.ts) carries a version, title, description and a plain, downloadable generation preset. Only the catalog digest and setting resolve an installed capability. The browser allocates a fresh address before re-admission. These small exercises are independent of the full P01–P10 release compositions.

- [A seated workspace](seated-workspace.json) supplies only `layout:seatedWork()` in a bounded volume. The installed rules derive both a usable surface and a seat. The two older furniture examples keep the original catalog digest.
- [Two worktables](workshop.json) assigns four seats across two distinct stations, leaves a fifth spare and requires one explicit orientation. Version 2 uses two [local rules](../../../world-host/furnishing/README.md#construction-choices-for-a-functional-group). All seats assigned to the eastern station require walnut. Those assigned to the western station require upholstery. Reassigning a seat changes its construction obligations without editing either rule. The separate facing request still names its exact directed pair.
- [One seat turned away](joinery.json) uses one replaceable orientation in an otherwise coordinated set.
- [Through the rock](passage.json) uses a directed path and measured width and headroom.
- [Upland traverse](upland.json) expresses relief in metres for the existing streamed view.

To add an input, export a checked player draft, add the exact JSON and its display metadata, then exercise it through the shared browser test. Changing the catalog lock by hand can change the interpreted obligations. Re-author and review the input if a required edition changes. Do not add an example switch to the gateway or a provider.

The [reviewed two-station view](workshop.png) comes from the production browser test at seed 41031. It shows the two timber families, four assigned seats and one independently parked spare. The visible slot alone does not establish an assignment. Select the tables to query their published lists.

## Editable site worlds

[World composer](../site-editor/README.md) adds ten independent portable inputs. Each uses the same [site installation](../../../world-host/site/README.md). The menu can recover a sketch when its round trip preserves every admitted requirement. Inputs with additional goals stay available through the structured editor and Director JSON.

| Input | What to inspect |
| --- | --- |
| [A place to make things](makers.json) | Three functional requests with no declared stock. Inspect the additional seat. |
| [The woodland crossing](coppice.json) | Authored water, a cabin, a well and a bridge selected by routing. |
| [High country](divide.json) | Relief, lake, stream, painted stone, exploration and a shelter. |
| [Market commons](commons.json) | Relationships between a meeting place, vendors, water and homes. |
| [City on two banks](quays.json) | Twelve urban buildings, a separate lodge, mooring, bounded plots and water crossing. |
| [House on the hill](estate.json) | A hall, detached accommodation and a single contrasting finish. |
| [Three hollows](hollows.json) | A cycle of exterior paths connecting three cave entrances. |
| [Glass and greenery](terraces.json) | Tall buildings of different heights around a protected grove. |
| [Orbital relay](station.json) | A futuristic landing platform, technical buildings and an accent light. |
| [The far bank](boundary.json) | An exclusion, two settlements and a long route within a 180 m survey. |

The [browser tests](../../../../tests/browser/player-examples.spec.ts) use the ordinary menu and retain a view of each world. The release plan has further requirements for interiors, hydrology, authored ships and the 100 km frontier.

![All ten site inputs rendered in the production player](sites.jpg)

Edition 4 uses the 1.3 site catalog. The three hall requests retain their exact form and now explicitly require gathering there. All ten examples keep their original default seeds. The historical gallery below shows edition 3 and can differ in terrain and placement from a fresh run. These are reduced Chromium canvas captures for the ten site inputs in the order listed above. The caption gives the catalog title and seed. Run `npm run test:browser -- player-examples.spec.ts --project chromium-production` and inspect the corresponding `world.png` attachments. Check the [grid editor](../site-editor/composer.png) and [three period variants](../../../../asset-packs/settlement/site/geometry/stock-styles.webp) separately. These views document the implementation checkpoint and do not grant visual release approval.
