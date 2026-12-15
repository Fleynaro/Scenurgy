# Offline AT-AT polygon survey

[Tools](../README.md) · [Builder](../../asset-packs/star-wars/vehicles/ground/at-at/README.md) · [Artwork licence, attribution & changes](../../asset-packs/star-wars/vehicles/ground/at-at/LICENSE.mesh.md)

This tool is **not** an importer of arbitrary models. Use Python 3 + NumPy on the
owner-provided edition of *ATAT Elite (free)* by Don Flexxeo (Viralis), CC BY-NC-SA
4.0. The unmodified input remains outside the repository. Its digest is checked
before parsing; an unrelated or re-exported file cannot inherit this survey.

```sh
python tools/at-at-remake/extract.py /path/to/atat_elite_free.glb result.ts
```

Inspect the summary and compare against the [stock](../../asset-packs/star-wars/vehicles/ground/at-at/stock.ts)
before replacing it. Compression bytes can vary across zlib implementations.
The reader requests POSITION and indexed triangles only. It aligns the diagonal
object, joins coincident positions for **ownership only** (so normal splits are
not mistaken for joints), and finds 232 disconnected islands. The large face
is split again around its red slit. Hinges use the measured centres of circular
rings and bearing pins in this particular edition.

The red viewport follows all six complete recessed quads; the bevels retain their base enamel.

The source freezes a mid-step pose. We level the lifted pad using the principal
axis of its long connecting rod, preserve links under rigid transforms, clamp
nothing to the ground, and solve the forward-knee intersection at each updated
foot. Slight outboard cant separates the otherwise intersecting footprints.
The reference scale is 22.5 m at the default parameters. The maximum of the
absolute differences in **all** triangle-edge lengths after levelling and
Float32 storage was **0.001142 mm**; the survey fails above 0.005 mm. The
viewer generates brand-new normal, UV and pigmentation data, mechanical
animation and cabins. The original six texture maps do not ship.
