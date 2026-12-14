# Offline Gallery covers

These are **CPU renders**, not screenshots or hand-drawn stand-ins. They cover
manual cards with neither an explicit pack picture nor a valid first-preset
sheet. The [manifest](manifest.json) records the exact card key, visible title,
first preset and controls, the SHA-256 of the complete resolved look (including
provider versions and the wearer's settings), delivered triangle count, original
RGBA digest, PNG digest and encoded size. Filenames are local to this folder.

| Model                                      | On the installed wearer                                                         | Surveyed site                                                                     |
| ------------------------------------------ | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| ![First feline preset](animals--felid.png) | ![Union jacket fitted to the default human](wardrobe--wear-wardrobe-jacket.png) | ![First site preset with a dwelling, path and well](settlement--site-surface.png) |

## Regenerate

From the repository root, with the project's locked Node 22 toolchain:

```sh
npm run gallery:previews -- --write
npm run gallery:previews -- --check
```

The [entry point](../../../../tools/gallery-default-previews.ts) runs an isolated
Vite module graph, not a browser. The [producer](../../../../tools/gallery-default-frames.ts)
follows the [Gallery worker](../gallery.worker.ts): discover the installed
builders and wardrobe, resolve the **real first look** through
[buildPreview](../wardrobe-registry.ts), validate with [measure](../catalog.ts)
and call the [same CPU projector](../rendering/thumbnail.ts) at zero rotation
offset, 384 × 240. The PNG retains the original transparent pixels before the
worker's interactive WebP compression. No canvas, turntable job, alternate
pose, backdrop or additional geometry is used.

A garment is **shown on the default fitted body**, not in isolation. The
ordinary slot rules add or replace compatible starter layers. In particular the
[starter vest](characters--wear-characters-base-top.png) and
[starter shorts](characters--wear-characters-base-bottom.png) legitimately
show the same complete look. Small accessories can occupy few pixels. Open
the model to inspect details. The [star sky](cosmos--star-sky.png) is the
authored exterior overview of its sky geometry, not an immersive skybox view.

The check rebuilds all eligible keys and compares the full PNG bytes and
manifest. A missing provider, invalid stream, empty preview, stale file or
interrupted async build fails the command. Review obsolete files manually when
a pack grows its own picture or renames a card; the command does not delete
them. Run the check after changing pack geometry, starter outfits or the
rasterizer, even if the exposed first-preset controls didn't change.
