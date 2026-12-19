# Stormtrooper — private Models preview

[Character catalog](../README.md) · [Star Wars pack](../../README.md)

This isolated builder offers the **Stormtrooper · local geometry** card only in a development server after the surveyed source has been installed locally and the explicit development flag is set. The clip timeline uses the existing Scenurgy humanoid order, not an imported source skeleton. `gallery.ts` declares the local Models projection. `builder.ts` never loads a second human mesh. Classic wearable pieces, signed World assets, player entities and published material recipes have not been replaced.

## Provenance and secure local reproduction

The supplied Blender-exported GLB has no author, original-model URL or permission metadata. No GLB, original images, UVs, prerendered lighting, caps, source skeleton keys, game binaries or derived stock geometry may be added to Git or transferred as part of this patch. The version-locked importer reads only indexed positions, normals, four weights and inverse-bind landmarks. It rejects a different source fingerprint, recognizes 21 intact stock meshes and drops 12 detached-piece caps. The selected source contributes 2,729 triangles at Near before procedural detailing.

From the root of an **isolated** checkout, run only for the explicitly supplied file on the owner's PC:

```powershell
$builder = "asset-packs/star-wars/characters/stormtrooper"
$cache = ".scenurgy-local/stormtrooper"
New-Item -ItemType Directory $cache -Force | Out-Null
if (!$env:SCENURGY_STORMTROOPER_GLB) { throw "Set SCENURGY_STORMTROOPER_GLB to your authorized local GLB first." }
python "$builder/survey.py" "$env:SCENURGY_STORMTROOPER_GLB" --out "$cache/source.local.json"
git check-ignore "$cache/source.local.json"
$env:VITE_SCENURGY_ENABLE_LOCAL_STORMTROOPER = "1"
npm run dev -- --host 127.0.0.1 --port 5173
```

The import writes an unused file only, requires offline/local processing, and hashes the source before reading any draw. Only the explicitly opted-in IPv4 loopback development server serves the checked survey through its fixed private route. The cache is outside the static workspace allowlist and is not served by preview or imported into production. Never copy the local cache into a distributable folder. With the flag unset or the cache absent, no card is shown. Restart the server after materializing or removing the cache, and open `/models.html?model=star-wars%2Fstormtrooper-character`. No public provider or persistent asset recipe is claimed.

## Controls and geometry

- **Standing height**, 1.55–2.20 m, normalizes the unchanged source proportions from actual soles to helmet crown. **Lower arms**, 0–35°, reposes the original A stance around the actual humeral roots; it does not alter limb lengths or describe compatibility with arbitrary bodies.
- **Shell colour**, **liner colour**, **lens colour**, **gloss** and **wear** are independent paint, roughness and surface-detail controls; no copied source pixels or baked lighting. The material palette reuses seven draws, even though visible triangle ranges retain their individual semantic occurrence identities.
- **Near/Mid/Far** are intended distance detail, not render quality. Near retains the intact source topology. Mid/Far retire only short edges of the same rigid joint inside continuous stock, pin all boundary/split edges and keep the exact skirt rim, boots, face, collar and joint anchors. Mid retains alternate small cheek marks; Far omits them entirely while keeping both lenses and brow. Lower tiers use different bounded error/triangle policies. Measured native Models tiers on this source are 2,905 / 2,865 / 2,763 triangles with equal axis-aligned bounds. The Far reduction is conservative, not a crowd-performance claim.
- Every emitted body/segment uses right-handed metres (+X anatomical left, +Y up, +Z face). Rigid panels use one joint, while knee fabric, gloves and linings use normalized retargeted support weights. Equal-size mirrored groups use actual vertical pavement/ankle and hip bounds to distinguish left/right boots from the thigh plates. Shoulder transitions remain original geometry, and the source feet stand relatively far apart.
- Forehead band, separate lenses, split frown and cheek vents are built as exact XY-clipped pieces of each source face and follow its signed depth. The 0.6 mm viewing offset prevents raster fighting without changing the original shell or casting baked shadows. They are finishes, not claims of open optical cavities.

## Validation

`npx vitest run tests/unit/stormtrooper-lod.test.ts` exercises synthetic boundaries, skin, part ranges, cosmetic omissions and actual index reduction without using the private source.
Windows Chromium checked the documented Models card on an isolated loopback port, selected Near/Mid/Far with independent HD rendering, and advanced the existing Walk timeline before checking one side pose. The three tiers use the same 61-joint palette and 24 Walk tracks. Stock hard edges are still visible near the knee and boot plates; this is not a new high-poly body, a separate wearable, a turn-cycle validation, or a fit guarantee in other animations. The card and source cache do not exist in the normal production output, even when the local survey has been installed.
