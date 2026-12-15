# Six modern worlds in the editor

[Generation checkpoints](URBAN_WORLDS_EVIDENCE.md) · [Editor guide](../apps/client/generation/README.md) · [Tests](../tests/integration/vector/README.md)

The [runtime under review](https://github.com/Fleynaro/Scenurgy/commit/52c3e2f89e6d8570aa42b0c9630760afb3dd0e04)
has tree `c40a69f40c013bfcc071a242bb155529d77604f2`. The checks below add
no application code. The six documents are ordinary [editable examples](../apps/client/generation/urban-examples.ts).
They are a repeatable slice of the branch, not evidence for all seeds.

## Reproduce

From the checkout root, with the pinned dependencies and Playwright Chromium installed:

```sh
export SCENURGY_URBAN_QA=1
npx vitest run tests/integration/vector/urban-packets.test.ts \
  tests/unit/vector-urban-examples.test.ts \
  tests/integration/vector/suburb-grade.test.ts tests/integration/vector/suburb.test.ts \
  tests/integration/vector/tram-foundation.test.ts tests/integration/vector/shore-stitch.test.ts \
  tests/integration/vector/freeway-owners.test.ts tests/integration/vector/river-rail.test.ts \
  --minWorkers=1 --maxWorkers=1 --testTimeout=80000 --hookTimeout=80000
npm run test:browser -- tests/browser/urban-worlds.spec.ts --project=chromium-reference --workers=1
```

The last command is the ordinary repository runner. For the recorded,
generation-only run, use a disposable checkout with the tests, fetch the
[pinned test tools](https://github.com/Fleynaro/Scenurgy/tree/f31d13fc4779b282b864c80ce9c86bc0015896b5/tools/urban-flight)
and instead run these commands. Only the two listed support scripts come
from the tools revision, **not** its application or workers.

```sh
git fetch origin experiment/stream-current-urban
git archive f31d13fc4779b282b864c80ce9c86bc0015896b5 \
  tools/urban-flight/bundle.mjs tools/urban-flight/serve.mjs | tar -xf -
node tools/urban-flight/bundle.mjs browser
cat > smoke.config.ts <<'CFG'
import config from "./playwright.config";
export default {
  ...config,
  outputDir: "test-results/urban",
  projects: [{ name:"editor", use:{ ...config.projects![0]!.use, baseURL:"http://127.0.0.1:5464" } }],
  webServer: { command:"node tools/urban-flight/serve.mjs browser",
    url:"http://127.0.0.1:5464/generation.html", reuseExistingServer:false, timeout:60000 },
  reporter:[["list"],["json",{outputFile:"test-results/urban-report.json"}]],
  use:{trace:"off",screenshot:"only-on-failure"},
};
CFG
SCENURGY_URBAN_QA=1 SCENURGY_NO_GAMEPADS=1 npx playwright test \
  --config=smoke.config.ts tests/browser/urban-worlds.spec.ts --workers=1
```

The small runner compiles the [real editor](../apps/client/generation/main.tsx)
and [real worker](../apps/client/generation/generation.worker.ts) as separate
entry points. Only the worker URL suffix changes for the compiled file.
This is not a test of Vite chunk delivery, a live server or physical GPU
performance. The [Linux controller workaround](../tests/browser/README.md)
is optional on hosts with a working gamepad monitor.

## What the controls actually request

Open `/generation.html` and use the [Example selector and Preview window](../apps/client/generation/Editor.tsx).
Enter the signed page, **Single page**, **Near**, **Hour 15**, then **Generate**.
The first three rows use **Compact · 896 m** (48 distant pages); the other
three use **Detail only**. The [browser test](../tests/browser/urban-worlds.spec.ts)
verifies the real worker launch, the selected page, HD materials and the
[published scene counters](../apps/client/generation/viewer.ts). It writes
uncropped 1280 × 800 screenshots under each Playwright result. For the first
three rows it uses the normal [camera buttons](../apps/client/generation/Preview.tsx):
**Aerial → Survey → Aerial → Fly → D → Escape → Street**. The aim comes from
the application's [camera selection](../apps/client/generation/cameras.ts),
not a hand-picked object position. A movement check inside a page does not
measure fast travel through unloaded pages.

## Results on the frozen tree

Six of six Chromium runs and 32 of 32 Vitest checks (eight files)
passed. All six generated fresh windows with two worker slots and zero
cached pages. The largest individual packet was 10,775,220 B; the largest
whole window was 20,311,722 B. The camera smoke covers only a short
strafe inside the initial window. It does not measure crossing delays,
browser process memory, GPU residency or sustained flight time.

| Example · seed | Page X:Z | One Near packet (B) | Whole editor window (B) | Initial draws | Scene triangles |
| --- | --- | ---: | ---: | ---: | ---: |
| Hillside homes · 909 | -1:1 | 8,617,628 | 20,311,722 | 246 | 380,495 |
| Tram boulevard · 273 | 0:0 | 10,775,220 | 19,641,226 | 454 | 307,809 |
| Beachfront promenade · 588 | 1:1 | 4,856,322 | 13,073,600 | 92 | 279,614 |
| Snowbound neighbourhood · 6225 | 0:0 | 4,281,614 | 6,696,708 | 238 | 110,210 |
| Freeway and construction corridor · 1169 | 1:-1 | 5,250,294 | 7,935,740 | 249 | 140,270 |
| Island causeway · 1409 | -2:0 | 5,264,516 | 6,508,112 | 62 | 77,978 |

The [packet test](../tests/integration/vector/urban-packets.test.ts) checks
14 signed Near pages twice: each pair in forward and reverse order, in
fresh sessions. It compares SHA-256 over transferable buffers plus instance
identity and transforms, counts and bytes, **not** timestamps or pixel
hashes. Each sample includes hour-15 sky, a send clone and real channel
preparation. The [16 MiB cap](../asset-packs/generation/core/geometry.ts) is
per [packet](../apps/client/generation/packet.ts); it is **not** the
[96 MiB window](../apps/client/generation/gateway.ts) with visible geometry,
cropped neighbours and any horizon. Neither figure measures GPU memory.

- **Protected land.** In the [inspector](../apps/client/generation/Inspector.tsx),
  **Preserve** on Hillside homes has **Density 0**, not Auto. Pages −3:4 and
  −2:4 returned terrain alone (131,870 B each), with no buildings. Nearby inhabited page −1:1 returned five houses.
  Separate [footprint checks](../tests/integration/vector/suburb.test.ts)
  cover the boundary, not just an empty page.
- **Snow.** The global **Snow cover** is 0.86. Select **Sheltered-yard** to
  see 0.25. On page 0:0, Z = 40…92 m, average red channel in the terrain
  vertex data was 0.75145 to the west and 0.28724 inside. This compares dry-land pigment west of and
  inside the district, not a screenshot or a measurement of snow depth.
- **Freeway.** The previous district extended outside its city: one corner
  was at X = 742, Z = −435 m where the edge is at X ≈ 733.08 m. The centre
  passed alone, but owner 2:−2 rejected the window. The shipped example now
  puts that corner at X = 721. The existing validator did not change.
  The [owner regression](../tests/integration/vector/freeway-owners.test.ts)
  checks the complete neighbour list. The editor exports, clears, imports
  all five features and then generates the scene. This address checks the
  corridor, not every worksite or interchange.
- **Transit.** Indexed tram geometry is present in the urban test, but it
  is the separate [river-rail test](../tests/integration/vector/river-rail.test.ts)
  that checks a dedicated crossing, the other road deck, alternate alignments
  and rejection cases. Neither test simulates a moving train.

### Flight timing and visual review

An exploratory Tram run before the dedicated rail revision exhausted
a 15-second automation timeout. On replay, the Playwright Fly click
took 23.627 s to return. On the frozen tree the trial took 63 ms, the
real click call returned in 9.620 s, and the next host check of the eye
finished 28 ms later. These are automation intervals, not frame or worker
times. The in-page browser marks, on their own clock, tell a different story:

| Tram boulevard, seed 273 | Elapsed |
| --- | ---: |
| Observer armed → post-trial dispatch mark | 68.0 ms |
| Dispatch mark → pointer down (includes the real click’s own checks) | 57.8 ms |
| Pointer down → click | 1.2 ms |
| Click → Fly pressed state | 5.7 ms |
| Click → first published eye | 120.4 ms |

Holding **D** changed X/Z from 69.7600/84.4800 to 72.6366/83.6710 m.
**Escape** ended flight and **Street** opened, as on the other two
flight rows. The slower host return remains unexplained; these figures
do not isolate the cost of drawing a frame or indicate a missing control.


- **Hillside** shows the native driveways and an open transition to
  woodland. Two side-street ends are conspicuous in Survey; a camera
  frame alone cannot establish whether another owner continues them.
  Large angular trees remain noticeable in the more distant stand.
- **Tram** has visible rails and street-level shopfronts. At the native
  edge the continuous dark channel becomes a simpler strip, and repeated
  window grids on the proxies are easy to see behind the market.
- **Beachfront** has clustered furniture, two access pockets and a
  land-side promenade in Survey. Furniture stops outside the native
  patch. The default Street view aims inland at a row of simplified facades,
  not along the water. Detail only in **Island** shows the shore but
  just a corner of the bridge, not a complete cross-island route.
- **Snowbound** shows lighter ground and roofs but clean black asphalt.
  The single-page edge is visible near the top of the Aerial view.

These are visual limitations of a deliberately small foreground. They
do not establish that a route is impassable or that higher-detail pages
use the same simplified assets. No crowd, traffic or device FPS claim.
