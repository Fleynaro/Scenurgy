# Classic stormtrooper

In a humanoid's Outfit editor select **Classic stormtrooper**. Remove **Classic stormtrooper • helmet** to see the same face and hairstyle; the other eight pins remain editable. The preset is not a full-body mesh. It selects the following independent `star-wars.classic.*` providers, separate from the saved Polar patrol recipes:

- `undersuit` supplies the black, skinned neck and knit, with separate torso and sleeve dyes.
- `helmet` alone reserves headwear and eyewear and masks head, ears, hair and beard. A measured crown exceeding the closed envelope fails explicitly; leave this item off instead. This includes the full Drake and the sampled saurian/lynx/reef blend. No species names participate in the fit.
- `cuirass` carries the smooth upper plate, straps, rear relief and articulated abdominal bands. The real carapace is a mounting barrier. The independently removable `belt` follows a pelvic ellipse.
- `pauldrons`, `gauntlets` and `gloves` own the shoulder and bicep cuts, forearm rails and dorsal hand panels respectively. Fingers keep the wearer's weights.
- `greaves` owns the two thigh flanges, tapered pelvic panel, left shin cap and right thigh strip. `boots` use the shared ankle blend with foot-rigid soles.

## Live helmet removal

| All nine equipped                             | Only the helmet removed                                          |
| --------------------------------------------- | ---------------------------------------------------------------- |
| ![HD front view with helmet](refit-front.jpg) | ![HD front view showing the original face](refit-helmet-off.jpg) |

These are native Babylon HD frames from the [same browser session](../../../../tests/browser/classic-stormtrooper.spec.ts). The triangle count rises when the more detailed head returns. The test also re-equips just the helmet, checks that the mouth disappears from **Inspect** again and compares the restored provider list with the original nine.

## Construction

This is a cosmetic interpretation of the supplied front costume reference. No imported geometry, prop, baked mannequin or original image is required at runtime. All points are in right-handed bind metres, +Y up, +Z forward, +X the wearer's left. [Helmet](helmet.ts) uses a measured head frame centred on actual cornea height, with a raised brow, separate dark lenses, tapering cheek tubes and sloped grille bars. Choose lens tint, cant in degrees, number of grille bars and cheek vents per side. [Armor](armor.ts) wraps horizontal sections of the fitted liner; chest depth and lengths are percentages, belt width and boot rise are millimetres. Vary the independent panel, trim and lining colours, wear and gloss in each piece.

Local surface IDs, e.g. `left.lens`, `left.port`, `left.knee` and `tile.0`, follow their owner's prefix through batching. Fine shoulder seams, ear marks and forearm ribs disappear after near; far omits small grille bars, colored switches, vents, forearm rails and optical trim, retaining the primary silhouette, lenses and paired ports. Circumferential samples decrease from 24 to 16 to 8. All LODs build directly from the requested wearer, not a cached near mesh.

## Reproduction and cost

Run `node_modules/.bin/vitest run tests/integration/assets/equipment-classic.test.ts --minWorkers=1 --maxWorkers=1` from the repository root. Compare the complete preset with the same actor minus the helmet. The integration checks the actual indexed owners, restored anatomy, unchanged positions and colours, resolution reduction, independently tuned visor and an unsupported crest.

Stock Human, default controls, nine equipped pieces only (not the remaining body). Bytes include positions, normals, indices and the four-lane skin index/weight streams, excluding object metadata and morphs.

| LOD  | Vertices | Triangles | Named ranges | Mesh batches | Stream bytes |
| ---- | -------: | --------: | -----------: | -----------: | -----------: |
| Near |   34,582 |    50,192 |          202 |           48 |    2,237,744 |
| Mid  |   18,678 |    26,804 |          166 |           48 |    1,206,792 |
| Far  |    5,954 |     8,024 |          115 |           41 |      381,568 |

These are bind-pose mesh measurements, not a mobile frame-time guarantee, a universal articulated collision proof or a protective-equipment simulation.

## Native Models review

![Classic stormtrooper • black undersuit · Default · native Babylon HD](context-undersuit.jpg)

**Classic stormtrooper • black undersuit · Default** · 37,020 triangles.

![Classic stormtrooper • helmet · Classic stormtrooper · native Babylon HD](context-helmet.jpg)

**Classic stormtrooper • helmet · Classic stormtrooper** · 30,632 triangles.

![Classic stormtrooper • breastplate and abdominal bands · Classic stormtrooper · native Babylon HD](context-cuirass.jpg)

**Classic stormtrooper • breastplate and abdominal bands · Classic stormtrooper** · 44,316 triangles.

![Classic stormtrooper • shoulder cups · Classic stormtrooper · native Babylon HD](context-pauldrons.jpg)

**Classic stormtrooper • shoulder cups · Classic stormtrooper** · 38,460 triangles.

![Classic stormtrooper • forearm cuffs · Classic stormtrooper · native Babylon HD](context-gauntlets.jpg)

**Classic stormtrooper • forearm cuffs · Classic stormtrooper** · 41,532 triangles.

![Classic stormtrooper • leg plates and asymmetric knees · Classic stormtrooper · native Babylon HD](context-greaves.jpg)

**Classic stormtrooper • leg plates and asymmetric knees · Classic stormtrooper** · 41,628 triangles.

![Classic stormtrooper • segmented belt · Classic stormtrooper · native Babylon HD](context-belt.jpg)

**Classic stormtrooper • segmented belt · Classic stormtrooper** · 39,324 triangles.

![Classic stormtrooper • gloves · Classic stormtrooper · native Babylon HD](context-gloves.jpg)

**Classic stormtrooper • gloves · Classic stormtrooper** · 37,788 triangles.

![Classic stormtrooper • boots · Classic stormtrooper · native Babylon HD](context-boots.jpg)

**Classic stormtrooper • boots · Classic stormtrooper** · 35,652 triangles.

[HD settings and reproduction](../README.md#native-models-review)
