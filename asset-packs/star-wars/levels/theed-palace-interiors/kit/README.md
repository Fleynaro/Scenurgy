# Room construction and finish

[Interior kit and controls](../README.md) · [Geometry](stock.ts) · [Join checks](join.ts) · [Contact and budget](resident.ts)

`PalaceKit` owns one build. Place local stock with a translated, yawed `Jig`; keep IDs stable even when trim is omitted. Structural bay and stair end faces have local +Z outward, unlike Levels' +X passage axis. Match type, pose, section and opposing normals, not just names. The [installer](install.ts) transforms independently generated furniture, checks real wall/foot mounts and re-parents semantic evidence. Solid props use conservative contact proxies, not visual triangles for tiny ornament.

Room batches group by section and finish; indexed ranges identify the actual component and surface slot. The complete contact triangle soup is hashed before publication. Visual simplification removes fine trim, shaft and vault tessellation and finally mineral maps without changing the physical interfaces. The room guards are 220,000 triangles, 32 MiB and 65,536 records.

[Stone finish](materials.ts) maps face-local dominant axes in room coordinates. Six [seeded mineral maps](marble.ts) at one palette cost up to 3 MiB near and 768 KiB mid plus 8 bytes per mapped vertex. Far or `veinStrength: 0` uses flat PBR. Pass one `PalaceStoneAtlas` from the public `/materials` subpath as the third argument to `buildPalaceInterior` for rooms in the same transfer. Cache keys include mineral, tint, gain, seed and LOD; never retain detached pixels across worker jobs.
