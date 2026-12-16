# EF76 Nebulon-B frigate

Open **Models → Star Wars → EF76 Nebulon-B Frigate** (`star-wars/ef76-nebulon-b`).
The Rebel fleet used this narrow-waisted escort for convoy and medical duties.
The long exposed spar, stepped forward keel, port observation tower and bank
of seven engines distinguish its silhouette. The [Databank](https://www.starwars.com/databank/nebulon-b-frigate)
describes the escort and medical roles: Luke recovered aboard one of
these ships after Cloud City.

[SpaceSim](../../battle/README.md#rebel-alliance) uses the 300 m Fleet escort
exterior in a Rebel capital slot, not a scaled-up copy of a cruiser. Its spar
forms the structural root. All seven optical surfaces feed one engine circuit.
There is no interior pilot station or boarding simulation.

## Configuration

The four presets set independent fields rather than switching executables:
**Fleet escort** matches the 300 m source adaptation, **Medical refit** is a
broader light hull with red markings, **Long patrol** is a worn and narrower
326 m ship, and **Survey vessel** has a deeper 268 m profile. These are
illustrative appearances, not four historical hull claims.

Adjust length (220–420 m), beam (80–120%), vertical profile (85–115%),
enamel and marking colours, weathering, aft glow and Mesh LOD separately.
The inverse transpose preserves the original normal directions under stretch.
**Interact → engines / Engine power** varies the seven real optical surfaces
as one cosmetic circuit. Their individual local UVs are generated from the
transformed apertures and share one procedural 128² emission mask. No glow
is painted on surrounding plates. The gallery material quality setting is
independent of the selected geometry tier.

| Mesh LOD | Triangles | Mesh sections | Unpacked geometry bytes including directory |
| --- | ---: | ---: | ---: |
| Near | 63,769 | 38 | 2,150,599 |
| Mid | 25,470 | 36 | 979,658 |
| Far | 6,484 | 29 | 267,214 |

Near retains every triangle from all 29 original mesh primitives. Independent
source normals remain split. In the reduced tiers an offline edge-collapse
pass simplifies individual regions, retaining complete load paths instead
of just the highest and lowest points: the observation tower assembly and
the lower keel support preserve 418 and 510 original triangles respectively.
At Far the small keel window frames and their glass are removed together;
the broadside rows remain. Fine plating, tubes, rib density and curved edges
are visibly simpler at that tier. Only the requested compressed tier is loaded;
the worker checks its byte budget and SHA-256 before making transferable arrays.

## Attribution and rebuilding

Geometry adapted from [Star Wars: Nebulon B Frigate](https://sketchfab.com/3d-models/star-wars-nebulon-b-frigate-1986f7b0dee647b3b2374eb80dbd1faf)
by [Daniel (DanielAndersson)](https://sketchfab.com/DanielAndersson),
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), as identified in
the supplied GLB metadata. Changes: transforms applied, recentered and
scaled to metres, semantic group and plate assignments, two reduced LODs,
new procedural finishes and optics. This is an adaptation, not an official
production or a claim of endorsement.

The offline pass takes one locally supplied GLB with SHA-256
`e96fc10a0dff5c8e869ec7ce687863c1dc4d38eda8236327492419b362c09151`.
It retains geometry and semantic finish assignments only. Neither the GLB
nor its images, source UVs or texture data are shipped. From the project
root, with Node 22 and the normal development dependencies installed, run:

```sh
node asset-packs/star-wars/spacecraft/ships/nebulon-b/author/generate.mjs <local.glb> <empty-output-directory>
npx vitest run tests/integration/assets/ef76-nebulon-b.test.ts
```

Compare the generated `near*.ts`, `mid*.ts` and `far*.ts` modules against
the checked-in tier files. Generation refuses to overwrite existing files.
The integration tests use the registered Models card with all four presets
at three LODs, check the oriented triangles in both support chains against
Near, guard the optical atlas and verify that transferring an instance's
geometry does not detach another instance's buffers.
