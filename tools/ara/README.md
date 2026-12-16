# Ara 3D Gen · standalone character reference

[Scenurgy tools](../README.md) · [Asset Browser](../../apps/client/gallery/README.md) · [Official self-hosting](https://ara3dgen.com/docs/self-hosting/) · [Pinned source](https://github.com/olatunde85/3d-gen/tree/dffcad4e301f887a38b9631360f476deb87a7da3)

Use Ara's original builder to explore characters and save a reference recipe. This is a separate
local origin, **not** an engine renderer, a new npm dependency or an automatic asset import.
Runs on Windows, macOS and Linux with Git and Scenurgy's Node 22.16+ and npm.

1. At the Scenurgy root, run `npm run ara:setup` once (needs GitHub and npm access).
2. Run `npm run ara:viewer`. After the builder page and body/wardrobe catalog answer, open
   [the local app](http://127.0.0.1:5187/app/). Stop with Ctrl+C. No login, account proxy,
   automatic installation, public host, separate media download or game server is needed.
3. Explore presets and body controls. A standard Ara export ZIP includes its own `params.json`;
   this is not a Scenurgy settings file. No engine bundle imports Ara, Three, Vite 8 or its data.

To change port, set `SCENURGY_ARA_PORT` to an integer from 1024 through 65535; an occupied
port is an error. To choose a different **external** install location, set
`SCENURGY_ARA_HOME` to an absolute path before both commands. Example in PowerShell:

```powershell
$env:SCENURGY_ARA_HOME = "D:\Art tools\Ara"
$env:SCENURGY_ARA_PORT = "5190"
npm run ara:setup
npm run ara:viewer
```

## Reproduction and limits

[Launcher](launcher.mjs) installs in a revision directory under the platform cache
(`LOCALAPPDATA`, `~/Library/Caches`, or `XDG_CACHE_HOME` / `~/.cache`, then `scenurgy/ara`).
It fetches a single upstream commit (CLI 0.29.1), checks the Git identity and exact lock blob,
and runs the invoking npm's `ci --ignore-scripts` with the upstream lockfile and isolated npm cache.
All dependencies including platform binaries live outside the project. It never updates an existing
checkout in place. Choose a fresh cache to recover from manual edits, corruption or a platform change.
After stopping the viewer, removing that tool's cache does not uninstall any Scenurgy asset.

[Data preparation](prepare.mjs) runs only in a new setup directory. It uses the upstream
[archive pin](https://github.com/olatunde85/3d-gen/blob/dffcad4e301f887a38b9631360f476deb87a7da3/packages/cli/src/data-version.json)
for the 74,279,770-byte CC0 release instead of cloning unpinned MakeHuman sources and rebuilding
roughly 420 MB. With an existing copy of the exact CLI ZIP, set `SCENURGY_ARA_ARCHIVE` to its
absolute file path for setup. The same byte count and SHA-256 must match; source and dependency
installation still require Git and npm. Full body shapes, clothing proxies and actual 3D textures are preserved. Website-only
thumbnail pictures are absent in that release; the selector uses Ara's text fallback for these buttons.
The pinned source's web slicer rebuilds the worker's target index and reduced-resolution maps.
Setup verifies the staged tree before publication. A local SHA-256 receipt detects later partial copies;
it is not a signature or a substitute for trusting this user's cache. Upstream MIT and asset notices
stay with the separate checkout. No changes to the remote upstream are needed.

Run `npm run test:ara` for network-free launcher tests. For a live acceptance check use the
two package scripts, select a second outfit, change proportions, verify mesh updates and export
a recipe. HTTP readiness alone is **not** a WebGL, export or visual quality test.
