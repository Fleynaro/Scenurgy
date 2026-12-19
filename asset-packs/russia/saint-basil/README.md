# Saint Basil’s Cathedral · Покровский собор

**Models → Russia → Sacred architecture → Saint Basil’s Cathedral**. This is the `russia:saint-basil` exterior provider, not a preset of the [general Orthodox church](../church/README.md). Its [editable dimensions, finishes and occupancy](controls.md) are separate from seed, distance, inspection geometry, renderer quality and damage. Each [example](gallery.ts) is a set of those values, not a branch in geometry.

![Intercession Cathedral: polychrome heads above the gallery and the two western approaches](square.jpg)

### How to read the drawing

- [The State Historical Museum’s architectural history](https://shm.ru/kollektsii-i-muzeynyy-kompleks/museum_history/pokrovskiy-sobor/history/) and its [heritage description](https://shm.ru/kollektsii-i-muzeynyy-kompleks/yunesko/) guide the arrangement of the centre and eight churches. Three reference views inform the architectural proportions, colours, stair arches and contrasting fluted heads. This is an authored, parametric exterior, not a surveyed replica. It includes no borrowed photographic texture, surrounding square or monuments. The optional gallery and undercroft are an original interpretation.
- [Survey](survey.ts): metres, +Y up, origin at grade under the central church. In this local drawing +Z faces the blue and ivory head. Two stair flights meet separate vaulted porches; the landings follow the actual riser count. The default red podium and gallery are closed stock. Occupancy replaces their cores with masonry around clear passages. The exposed porch arches and the bell stage are genuinely open. The model’s reported floor area is the podium footprint, not usable room area.
- [Chapels](chapels.ts): four taller axial churches alternate with four shorter diagonal churches. `spacing`, `diagonal` and `breadth` edit axis lengths and wall envelopes. The fit reserves the neighbours’ projecting courses first. The west and east offsets act only on their church’s spring. `chapel` installs the lower church of St Basil and `belfry` the separate tented tower. Both are independent of the eight original positions. With the default assembly, the crosses belong to nine main churches, one lower addition, one bell tent and two entrance roofs, **not thirteen main domes**.
- [Crowns](crowns.ts): true spun profiles, chevrons, diagonal lozenges, helical ribs and radial gores follow the same meridian sockets. Change shoulder swelling, fluting, twist, seam count, aspect, colours and tent enamel separately. The stacked brick gables are raised over clerestory walls. At Near, Standard and above, exposed metal receives smooth normals within each pigment, without changing any pick ranges.
- [Stock](finishes.ts): brick, limestone, lime plaster, timber, ceramic, glazing and metal use the shared procedural materials. Fading, grime and missing panes are independent from actual runtime damage. There is no painted illumination. The shared sacred-window program applies to glazed lights, not to the open bell stage.

| Southern elevation · Standard                                   | Porches and gallery · Ultra                                     |
| --------------------------------------------------------------- | --------------------------------------------------------------- |
| ![Red and white chevrons and the detached bell tower](east.jpg) | ![Double arch above real steps and a closed entrance](gate.jpg) |

![Gilt, radial, quilted and spiral enamel at Near / Ultra](enamel.jpg)

### Examples and controls

**Red Square** is the default compound. **Nine churches** isolates the principal churches by disabling the lower addition and belfry; it is a massing study, not a dated restoration. **Patina** increases axis spacing and the central tent rise and changes ageing, metal corrosion and glass loss. Changing the seed varies condition, not the ground plan.

Two doors open in pairs in Models. Four independently suspended bell clappers can swing if the tower is installed. Opening a door is an inspection capability, not an access claim. Fracture is opt-in: the podium, octagonal masonry shafts and drums receive continuous occupied sections, glass breaks separately and actual openings remain empty. Only foundation stock is fixed. The signed SDK path requires level-site support. Access ports are reserved for occupied recipes. Four opposing-facet contact boxes represent each upright octagon. Tapered upper shoulders use an inscribed contact, not individual decoration proxies.

### Costs and checks

Raw Models triangles before runtime interactions or optional damage. Bytes cover Near / Ultra geometry, not renderer textures, transient construction memory or the context stage. The ordinary LOD schedule remains independent of renderer material quality. Profile device budgets separately; no mobile FPS or automatic city placement is implied.

| Example       | Near Eco | Near Standard | Near High | Near Ultra |    Mid |    Far | Ultra bytes | Base batches |
| ------------- | -------: | ------------: | --------: | ---------: | -----: | -----: | ----------: | -----------: |
| Red Square    |   58,466 |        83,350 |   140,394 |    165,582 | 26,106 | 11,498 |  14,156,484 |           16 |
| Nine churches |   51,366 |        73,290 |   123,118 |    144,386 | 22,502 |  9,654 |  12,379,484 |           16 |
| Patina        |   58,466 |        83,350 |   140,394 |    165,582 | 26,106 | 11,498 |  14,152,068 |           16 |

[Camera recipes](views.json) use the ordinary Babylon landscape stage in Chromium at 1248 × 702. The Near / Ultra overview measured 16 geometry batches, 18 total draws including the stage, three enabled lights, 16× filtering, a 2,048 pixel shadow target and 32,760 bytes of probe stock. No dedicated image maps were uploaded; the materials use shared procedural stocks. This is not a complete GPU memory measurement. The test exercises native catalog discovery, all three sealed SDK drawings, condition overrides, registered picks, geometry tiers, mechanisms and two successive intrusions through a glazed light into the masonry behind it. The physical response of every joint and the inside of the entire building are not simulated.

```sh
npx vitest run tests/integration/assets/russia-saint-basil.test.ts
SCENURGY_REVIEW_WIDTH=1248 SCENURGY_REVIEW_SCOPED=1 node tools/provider-fixtures/asset-review.mjs ./test-results/saint-basil asset-packs/russia/saint-basil/views.json
```

## Occupied gallery

[Russia](../README.md) | [Controls](controls.md) | [Urban projection](../urban/README.md)

Set `interior: true` on a modern church pin using `russia.saint-basil`, or enable **Build walkable interiors**. Disabled is the compatible exterior setting. The occupied drawing requires Russia 1.1. [Survey](survey.ts) owns the dimensions and porches. Each entrance cuts a corresponding opening around the measured double door. Each gallery window keeps solid masonry behind the upper fan only. The two exterior approaches, and the bell vestibule when enabled, have separate measured threshold ports.

[Gallery construction](interior.ts) follows the nine axes, preserving an outer walk and two opposing openings in each satellite. Ceramic inlays, limework and brick use the church material library. A 2.52 m stairwell cut from four disjoint pieces of the upper floor gives access to the undercroft at 180 mm above grade. A four-by-four pier grid supports the return aisles below. The stair rises in two equal flights with risers at most 190 mm. The independent porch riser limit is unchanged. Domes, upper shafts and bell loft are architectural stock above the occupied levels. There is no route into the roof.

The simple bounds are eight walls per octagon, at most 15 external window bays per side and a constant number of vaults. Per-facet ornament and radial crown detail fall with distance independently from material quality. The foreground contact pass uses the actual wall and floor boxes. The detector approximates curved overhead trim. Large neighbouring placements must still pass the page budget.

Run `npx vitest run tests/integration/assets/russia-saint-basil.test.ts tests/integration/vector/building-walk.test.ts` for signed extreme controls, old recipes, part identity, damage and the route from the porch down to the crypt at every tier. Start Vite with `npm run dev -- --port 5186 --strictPort`, then run `node --experimental-strip-types tools/provider-fixtures/interior-views.mjs russia saint-basil 0` and repeat with 2. The HD studio review of the occupied default measured 108684 / 43020 / 20754 triangles, 9147600 / 3432184 / 1654636 source bytes and 17 / 16 / 16 draws from Near through Far.

| [Crossing](crossing.png) | [Vaulted undercroft](crypt.png) |
| --- | --- |
| ![Central chamber and enamel pavement](crossing.png) | ![Stone undercroft under the gallery](crypt.png) |
