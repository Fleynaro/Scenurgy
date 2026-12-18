# Selected Kondratovo area, real map baseline

One local Scenurgy Models card, [Кондратово](http://127.0.0.1:4198/models.html?model=real-cities%2Fperm-kondratovo-karl-marx), now builds the entire red-outlined selection in the same fixed ENU frame (not four separate previews). The first saved view fits the complete area. The starting camera photograph and its archive-height alternative remain separately selectable; switching presets does not move a building.

## What is and is not modelled

Four archived z15 geographical tiles intersect the approximate 0.518 km² selection. We used the approximately 13 m boundary uncertainty only to document the hand-drawn red line, never to enlarge the surveyed set. The 342 source building groups that *actually intersect* it appear once; 38 possible neighbors lying entirely outside do not. An actual building that intersects the boundary is kept whole rather than chopped off at an arbitrary line. White/gray comparison volumes are map inventory, not finished architecture. Parts with missing/unusable vertical data are drawn as flat footprints, never as invented floors.

The overview distinguishes dedicated address builders and photo-verified fixtures (warm) from provisional source-aligned exteriors (muted). The small source group 4165200289 is a real public advertising/service drum on a raised paver pocket, verified from three street perspectives; count it as a fixture, not a finished residential address. Each promoted group ID replaces one, and only one, unmoving archival object. Each fully authored house has its own source builder and separate Models entry. Copied photos, downloadable archive panoramas, people and cars are absent. Polygon parking surfaces come from mapped parking facilities: the number of facility polygons is **not** a spot count. The four initial individually identified virtual parking transforms in the starter street remain separate and invisible. Standard street widths without a source curb footprint are inferred profiles around exact map centrelines.

For the separate area-wide label/lot registry, actual individual parking poses and optional Models QA view see [parking and regulators](PARKING-AND-REGULATORS.md).

## Rebuild and extend

The Maps HTTP service exports WGS84 GeoJSON (lon,lat). With its sanitized area and four tile responses already saved locally, regenerate with Python 3, NumPy and Shapely 2.1+:
```powershell
python asset-packs/real-cities/perm/kondratovo/area/capture-area.py --manifest <local-area-public-v1.json>
```
No network, Python, GIS package, or panorama is required to run Scenurgy. Only the compact per-tile geometry and ownership index are consumed by the TypeScript runtime. Newly selected areas use the same ENU origin and stable `owners.json`: unseen fragments of the same part are unioned before roofing/walls; holes/concave courts are constrained-triangulated (not filled by a fan). Centimetre quantization is a storage precision, not a survey accuracy claim. Each deterministic group/part is selectable without a GPU draw call for each window or house.

1. Select the next block from the local HTTP map inventory; link source group and address marker without inferring a street from location alone.
2. Compare multiple public panoramas and record which roof, facade and garden faces are observed. Use distinct fixed building files for genuinely different houses; repeated standard street furniture uses identical reusable builders.
3. Add that group's unique builder, exclude its source ID from context, and check both the whole area and the registered street camera. A wall unseen in photographs is identified as inferred rather than claimed as observed.
4. Preserve original source elevation and horizontal geometry; emit a separate panorama-supported roof correction only where independent views support it.
5. Commit reviewed increments to the owner-designated feature branch. Its authored and derived scene geometry is permitted; never include source panorama images, source databases, credentials, or backup files.

## Six-sector initial exterior pass

All 342 selected source groups have one owner: 94 detailed address groups, one partial address, one fixture and 246 new provisional builders. Draft ownership is shared by the full and streamed Models views but remains separate from reviewed counts. Archive mode preserves the comparison surface and unknown source heights. A draft can have documented public-panorama corrections; it is not a claim that every side, courtyard, roof or approach was photographed. Street centrelines and ownership of existing fixtures remain unchanged.
