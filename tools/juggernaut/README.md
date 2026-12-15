# Rebuilding the HAVw A6 coordinate stock

[Builder and usage](../../asset-packs/star-wars/vehicles/ground/juggernaut/README.md) · [CC BY-NC artwork notice](../../asset-packs/star-wars/vehicles/ground/juggernaut/LICENSE.mesh.md)

Python 3.11+ and NumPy 2; no DCC, networking or image library. Retain the private user-supplied 2,884,226-byte USDZ outside the checkout. Only the exact SHA-256 `80cf3c576c8bf670727399c07147b292c6be21774d403dcd59a9ddb3a905aadf` is supported.

```sh
python3 tools/juggernaut/convert.py /path/to/Star_Wars_HAVw_A6_Juggernaut.usdz > /tmp/juggernaut.ts
cmp /tmp/juggernaut.ts asset-packs/star-wars/vehicles/ground/juggernaut/stock.ts
```

The small read-only crate decoder is not a general USD loader. Only the approved embedded scene is read; no composition, extraction, auxiliary assets, images or UV sampling. The converter applies node transforms and inverse-transpose normals, removes the studio plinth and partitions original triangles in vehicle space. Opposed wheel shapes are stored once per side, then installed at the five measured longitudinal positions. Hub ornaments retain their original orientations. Original face fragments outside the cut openings are kept. Nine bytes per distinct corner carry signed millimetre positions and signed normalized XYZ normals, followed by 16-bit local indices. Authoring settings and chart sampling live in the builder, not in this offline stream.
