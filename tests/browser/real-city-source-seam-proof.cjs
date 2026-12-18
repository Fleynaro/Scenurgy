/** Operator regression: start this checkout's local Models viewer on port 4198, then run
 * node tests/browser/real-city-source-seam-proof.cjs. This opens a disposable browser,
 * never reads a personal profile and never requests external street photographs.
 * Inspect actual uploaded road triangles around a source-page seam. Babylon may pick
 * an adjacent horizontal triangle within its ray-intersection tolerance, so compare
 * the precise projected coverage separately from a physical downward pick.
 */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({
    channel: "chrome",
    args: ["--use-angle=d3d11", "--disable-background-networking"],
  });
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 820 } });
    await p.addInitScript(() => {
      window.partRanges = new Map();
      const Base = window.Worker;
      window.Worker = class extends Base {
        constructor(...a) {
          super(...a);
          this.req = new Map();
          super.addEventListener("message", ({ data: m }) => {
            if (m.kind !== "cell" || !m.model?.meshes) return;
            let id = this.req.get(m.token ?? m.serial ?? m.requestId);
            if (!id) return;
            for (const mesh of m.model.meshes) {
              let s = (mesh.surfaces ?? []).filter((row) => row.part.includes(".f2293416.road."));
              if (s.length)
                window.partRanges.set(
                  "grid/" + id + "/" + mesh.part,
                  s.map((row) => [row.firstIndex, row.firstIndex + row.indexCount, row.part]),
                );
            }
          });
        }
        postMessage(d, ...r) {
          if (d.kind === "cell") this.req.set(d.token ?? d.serial ?? d.requestId, d.cellId);
          return super.postMessage(d, ...r);
        }
      };
    });
    await p.goto(
      "http://127.0.0.1:4198/models.html?" +
        new URLSearchParams({
          model: "real-cities/perm-kondratovo-karl-marx",
          preset: "Восточная улица · дома №3 и №4",
        }),
      { waitUntil: "domcontentloaded", timeout: 95000 },
    );
    await p.waitForFunction(
      () => {
        const s = document.querySelector("[data-game-chunks]")?.dataset,
          c = document.querySelector('canvas[aria-label="3D model"]')?.dataset;
        return (
          s?.gameChunks === "on" &&
          s.streamQueued === "0" &&
          s.streamErrors === "0" &&
          c?.streamUploadQueued === "0" &&
          +s.streamNear > 0 &&
          window.partRanges.size > 0
        );
      },
      {},
      { timeout: 90000 },
    );
    const result = await p.evaluate(async () => {
      const canvas = document.querySelector('canvas[aria-label="3D model"]'),
        src = await fetch("/gallery/rendering/index.ts").then((r) => r.text());
      const path = src.match(/import\s*\{\s*Engine\s*\}\s*from\s*["']([^"']+)["']/)?.[1];
      const mod = await import(new URL(path, location.origin).href);
      const sc = mod.Engine.Instances.find((e) => e.getRenderingCanvas() === canvas).scenes[0];
      await new Promise((r) => requestAnimationFrame(r));
      let out = [];
      for (const { e, n } of [
        { e: 243.58, n: -232.51 },
        { e: 243.58, n: -232.31 },
        { e: 243.58, n: -232.71 },
        { e: 243.53, n: -232.51 },
        { e: 243.63, n: -232.51 },
        { e: 243.58, n: -232.11 },
        { e: 243.58, n: -232.91 },
      ]) {
        const ray = sc.createPickingRay(0, 0, null, sc.activeCamera);
        ray.origin.copyFromFloats(e, 3, -n);
        ray.direction.copyFromFloats(0, -1, 0);
        ray.length = 5;
        const hit = sc.pickWithRay(ray, (m) => m.isEnabled() && m.isVisible && m.isPickable),
          mesh = hit?.pickedMesh,
          face = hit?.faceId,
          part = window.partRanges
            .get(mesh?.name)
            ?.find((v) => face * 3 >= v[0] && face * 3 < v[1])?.[2];
        // Centimetre-scale seam: the large adjacent face may win Babylon picking tolerance.
        const strict = new Set();
        for (const [name, ranges] of window.partRanges) {
          const m = sc.getMeshByName(name);
          if (!m || !m.isEnabled() || !m.isVisible) continue;
          const a = m.getVerticesData("position"),
            norm = m.getVerticesData("normal"),
            I = m.getIndices();
          if (!a || !I) continue;
          for (const r of ranges)
            for (let j = r[0]; j < r[1]; j += 3) {
              const v = [I[j] * 3, I[j + 1] * 3, I[j + 2] * 3];
              if (norm && norm[v[0] + 1] < 0.9) continue;
              const cr = (i, k) =>
                (a[v[k]] - a[v[i]]) * (-n - a[v[i] + 2]) -
                (a[v[k] + 2] - a[v[i] + 2]) * (e - a[v[i]]);
              const c = [cr(0, 1), cr(1, 2), cr(2, 0)];
              if (Math.min(...c) >= -1e-6 || Math.max(...c) <= 1e-6) strict.add(r[2]);
            }
        }
        out.push({ e, n, y: hit?.pickedPoint?.y, ray: part ?? mesh?.name, uploaded: [...strict] });
      }
      return {
        hits: out,
        queues: [
          document.querySelector("[data-game-chunks]").dataset.streamQueued,
          canvas.dataset.streamUploadQueued,
        ],
      };
    });
    console.log(JSON.stringify(result));
    const main = result.hits[0],
      before = result.hits[3],
      after = result.hits[4];
    if (
      !main ||
      main.uploaded.length !== 1 ||
      !main.uploaded[0].endsWith(".geoSeam") ||
      !before?.uploaded.some((p) => p.startsWith("source.t15.21490.9903")) ||
      !after?.uploaded.some((p) => p.startsWith("source.t15.21491.9903")) ||
      !result.hits.every((h) => h.ray?.includes("f2293416.road.") && Math.abs(h.y - 0.025) < 0.0001)
    )
      throw new Error(
        "The installed model did not continuously cover both source tiles and their narrow asphalt joint.",
      );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
