# How this district grows without moving the previous street

1. Work inside the selected geographic extent. Keep the WGS84 origin and existing source group IDs. A source map tile owns archived fragments; a 96 m game cell streams a whole finished address without creating a second owner. The two grids are not interchangeable.
2. Look up the mapped building group, full footprints and height presence in the local MapToGame archive. Use street photographs to identify the same actual outline from one or more stations. Distinguish the resolved street-facing wall from hidden walls; leave an unconfirmed address as a neutral archive shape. Private houses are exterior only. Other bystanders and their cars are not source assets.
3. Create a separate pack-local house module and its original geometry record under `chunks/<map-tile>/<group-family>/`. A source-identified exact repeat can share reusable components; a new survey must not change old independently identified houses. Correct roof/visible facade in panorama mode, keeping the source plan and unmodified archive-comparison mode separately.
4. For newly accepted conventional modules, append `[sourceGroup, tilePath, exportedBuilder]` once to `source/accepted-addresses.json`. Run the compiler below and snapshot the Models manifest. It checks real group, existing module/export and uniqueness before emitting both whole-scene and independently lazy registries. The previous accepted owners and immutable checks remain untouched.
   A fourth field `"partial"` is for a lone verified exterior fragment: it replaces its own map shell but never increments the confirmed group count. Do not call other sides of a street-reviewed address surveyed either.
5. Open the existing Models district card, choose its actual street/camera preset, validate that both the whole build and the 96m owner pick the same component, inspect the unmodified capture and the layout, and only then count that owner as detailed. Approximate camera elevation, occluded doors/walls and border uncertainty are kept explicit. Native screenshots contain only generated meshes and materials.

From the local Scenurgy checkout:

```powershell
node asset-packs/real-cities/perm/kondratovo/source/emit-accepted-addresses.mjs
.\node_modules\.bin\vite-node.cmd asset-packs/real-cities/source/snapshot-catalog.ts
node asset-packs/real-cities/perm/kondratovo/source/emit-accepted-addresses.mjs --check
.\node_modules\.bin\vitest.cmd run tests/integration/real-cities-owners-parity.test.ts tests/integration/real-cities-append-contract.test.ts
```
