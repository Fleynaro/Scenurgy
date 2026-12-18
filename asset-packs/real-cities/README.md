# Real Cities

Measured, individually identifiable objects from real streets, kept separate from the fictional Russia world generator. The native Models worker discovers this pack through [gallery.ts](gallery.ts). Select **Real Cities → Пермь / Кондратово** or open the [Карла Маркса street model](/models.html?model=real-cities%2Fperm-kondratovo-karl-marx). No panorama is used as a texture. Distinct buildings have separate builders; confirmed identical physical types can share geometry but not instance IDs. Locality collections: [Perm](perm/README.md).

### Touring the first Kondratovo area in Models
On the development branch, start the usual client on Windows with
`npx --no-install vite --host 127.0.0.1 --port 4198 --strictPort` from the checkout.
Open the single [Kondratovo area](http://127.0.0.1:4198/models.html?model=real-cities%2Fperm-kondratovo-karl-marx).
Use the preset “Исходная панорама” for the matched public street viewpoint.

The native switch **Чанки: вкл.** defaults on for this composite; regular single model cards do not use it.
Local ground-level work uses independent 96-metre game cells; the four archive tile IDs remain provenance only.
Near, Mid and Far bands start at 0, 66 and 144 metres. After 236 metres no new cell is requested, with
10 metres of hysteresis to avoid chatter. Distance uses the closest geometry-owner bounds, not just its centre.
A high aerial camera shows a separately compiled lightweight plate. Its tinted archive proxies identify reviewed owners,
not full-resolution facades or a claim that every building is reconstructed.
Disable the switch to load the complete district and use the manual Mesh LOD selector. The choice persists in this browser.
The active source files stay local to this checkout, not in a hosted basemap.

To refresh local data after promoting a surveyed address:
1. Add its own source builder (do not move an existing parcel or clone an existing instance).
2. Regenerate `perm/kondratovo/stream/owners.generated.ts` with that directory's `capture-owner-loaders.mjs`.
3. Rebuild the public descriptors with `npx --no-install vite-node asset-packs/real-cities/source/snapshot-catalog.ts`.
4. Check the source/game ownership and descriptor suites. The external cap on map coverage and the existing slug stay fixed.
