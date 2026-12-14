# Utilities · standalone service fixtures

[Asset packs](../README.md) · [Organization](../ORGANIZATION.md) · [Authoring gates](AGENTS.md) · [Asset SDK](../../packages/asset-sdk/README.md)

Eight independent metre-scale exterior props. The [Models tests](../../tests/integration/assets/utility-interactions.test.ts) cover retained controls on six designs; pipe sections and poles have no moving part. Static Site and SDK editions have no new runtime obligations. A request constructs **one object** with its own supports, external reference frames and physical parts. The pack neither selects locations, cuts pavement, generates streets, connects systems nor registers a city or World generator. The existing building and level packs retain their own integrated roof and corridor details.

| Models key                  | Builder and editable examples                  | Construction                                        |
| --------------------------- | ---------------------------------------------- | --------------------------------------------------- |
| `utilities/drain-grate`     | [Storm drain grate](drain-grate/README.md)     | Perforated frame, crossed bars, missing slat        |
| `utilities/access-cover`    | [Utility access cover](access-cover/README.md) | Seat, gasket, radial relief, bolts                  |
| `utilities/service-pole`    | [Utility pole](service-pole/README.md)         | Timber, concrete or metal shaft, crossarms, studs   |
| `utilities/service-cabinet` | [Service cabinet](service-cabinet/README.md)   | Plinth, adjacent doors, indicators, angled louvers  |
| `utilities/hydrant`         | [Hydrant casting](hydrant/README.md)           | Tapered bonnet, sealed stubs and link chain         |
| `utilities/pipe-section`    | [Pipe section](pipe-section/README.md)         | Independent end fittings, open bore, blank caps     |
| `utilities/water-stand`     | [Water stand](water-stand/README.md)           | Fluted post, one or two taps and actual bowl recess |
| `utilities/condenser`       | [Condenser housing](condenser/README.md)       | Fan matrix, guard rings and separate side fins      |

## Entry points

- [index.ts](index.ts) exports `utilities` and its data-only `utilitiesManifest` (edition 1.0.0). A trusted host can link `utilities.current.link(pin)` and open a specific `utilities:make.<id>` operation. The provider returns a pinned construction for the requested `utilities:kind.<id>`; it does not publish or activate anything. Physical stock and inspection appearance are distinct registered symbols.
- [gallery.ts](gallery.ts) exposes the same operations through Models discovery. Run `npm run dev` and open `/models.html?model=utilities%2Fpipe-section`, for example. Choose one of four named starting points and change individual dimensions, materials, fittings or wear; no style or example key enters geometry. A fitted section with a plain rear and flanged front can be changed to a blank front without changing the rear.
- [Construction](construction/README.md) owns control validation, output budgets, oriented stock, bored profiles, stable pick ranges, support frames and deterministic replay. This is pack-private, not an import surface for other packs. There are no dependencies on another pack's internals.

## Reproduction and boundaries

From the workspace root after dependency installation, run `npx vitest run tests/integration/assets/utilities.test.ts`. These [focused checks](../../tests/integration/assets/utilities.test.ts) exercise the public gallery and SDK, all four presets and independent control boundaries for every fixture, actual triangle probes, finite constraints, forged-but-rehashed evidence, cancellations and resource refusals. The editor labels and README tables use the same domain and first example settings.

Each leaf README embeds two compressed sheets made from actual Models **Save PNG** output: four near examples, then four orthographic sides and three perspective levels. The former doubles as the Models preset atlas. Capture conditions: Chromium software WebGL, 1240 × 872 window, Day, intensity 1, Grid off, Fit model and the first preset unless specified. These are inspector views, not art references, a World screenshot or a mobile benchmark. No simulated distribution, water, electricity, thermal behaviour, breakage, actuation or device performance is implied.

## Use in a generated world

The [Vector World asset catalog](../generation/resolver/README.md) adapts independent
native fixtures by class. Builders own real geometry, fit controls and LOD. The caller
supplies available space and verifies the placement; a Models preset does not select a
world layout or grant physical support.

## Geometry comparison

**Geometry → High or Ultra**, with Near LOD, adds fitted bevels, rolled and
cast contours and deeper relief. Standard and the existing distant stock do
not change. Material quality stays independent of the geometry selector.

![Matched Babylon renders of hydrant and access cover, Standard and Ultra geometry](geometry-quality.jpg)

See the [construction tiers and budgets](construction/README.md) for measured
triangle counts and unchanged stock checks.
