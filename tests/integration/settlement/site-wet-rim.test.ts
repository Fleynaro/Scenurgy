import { SurveyPigment } from "./survey-pigment";
import { it, expect } from "vitest";
import { installSiteProviders, riparianSitePack } from "@scenurgy/settlement-pack/specialists";
import type { Cell, SiteBatch, SiteGeometry } from "@scenurgy/settlement-pack";
import { wetRim } from "./wet-rim";

const top = new Set(["bank", "ground", "water", "shallows", "cascade"]);
/** @param g - Transferable geometry. @param visit - Only measured, indexed
 * top faces. Perimeter walls, flora and signed decorations do not cover land. */
function triangles(g: SiteGeometry, visit: (batch: SiteBatch, start: number) => void) {
  for (const b of g.batches)
    for (const p of b.parts) {
      if (p.owner !== null || !top.has(p.part)) continue;
      for (let i = p.firstFace * 3; i < (p.firstFace + p.faceCount) * 3; i += 3) visit(b, i);
    }
}

/** @param g - Whole retained square. @returns Area covered by actual
 * Float32 horizontal projections. A dropped sliver is not a valid fix. */
function coverage(g: SiteGeometry) {
  let double = 0,
    faces = 0;
  triangles(g, ({ positions: v, indices: t }, i) => {
    const a = 3 * Number(t[i]),
      b = 3 * Number(t[i + 1]),
      c = 3 * Number(t[i + 2]);
    const ux = Number(v[b]) - Number(v[a]),
      uz = Number(v[b + 2]) - Number(v[a + 2]);
    const vx = Number(v[c]) - Number(v[a]),
      vz = Number(v[c + 2]) - Number(v[a + 2]);
    const area = uz * vx - ux * vz;
    if (!(area > 0)) throw Error("Folded or collapsed top face " + String(i));
    double += area;
    faces++;
  });
  return { faces, area: double / 2 };
}

type Edge = readonly [number, number, number, number, boolean];
/** @param g - Retained or local exterior draw streams. @param origin - Block centre.
 * @param axis - Coordinate fixed by the cut. @param cut - Boundary plane in metres.
 * @param step - Survey pitch, also a scale for Float32 positioning.
 * @returns Real edge segments lying on the rim, with material and endpoint heights. */
function border(g: SiteGeometry, origin: Cell, axis: 0 | 1, cut: number, step: number) {
  const edges: Edge[] = [];
  const cross = axis === 0 ? 1 : 0;
  triangles(g, ({ positions: v, indices: t, material }, i) => {
    for (let j = 0; j < 3; j++) {
      const a = 3 * Number(t[i + j]),
        b = 3 * Number(t[i + ((j + 1) % 3)]);
      if (
        Math.abs(Number(v[a + 2 * axis]) + origin[axis] - cut) > step * 2e-6 ||
        Math.abs(Number(v[b + 2 * axis]) + origin[axis] - cut) > step * 2e-6
      )
        continue;
      const x = Number(v[a + 2 * cross]) + origin[cross],
        z = Number(v[b + 2 * cross]) + origin[cross];
      const y0 = Number(v[a + 1]),
        y1 = Number(v[b + 1]);
      if (x !== z)
        edges.push(
          x < z ? [x, z, y0, y1, material === "water"] : [z, x, y1, y0, material === "water"],
        );
    }
  });
  return edges.sort((a, b) => a[0] - b[0]);
}

/** @param edges - Extracted rim. @param x - Requested world coordinate.
 * @returns Height and material membership, refusing a missing segment. */
function sample(edges: Edge[], x: number) {
  for (const [a, b, h, k, wet] of edges)
    if (x >= a && x <= b) return { y: h + ((k - h) * (x - a)) / (b - a), wet };
  throw Error("Uncovered boundary at " + String(x));
}

it("keeps every indexed cut upward and every wet rim continuous over the 72 original and 24 disjoint surveys", async () => {
  const { stock, metadata } = await installSiteProviders([riparianSitePack]);
  expect(metadata.lock).toBe("1d529b97f805baa17efdfcc7b30892ac59579ea625f7090dc85da03795a59d74");
  let faces = 0,
    checks = 0,
    high = 0,
    seams = 0;
  // Original 1.2.1 pre-uplift receipt: include every signed port block.
  const all = new SurveyPigment();
  for (let k = 0; k < 96; k++) {
    const { plan, geometry, rims } = wetRim(k, stock);
    all.key(String(k) + ":").page(geometry);
    for (const { mesh } of rims) all.page(mesh);
    const pitch = plan.cellSize,
      length = plan.size * pitch;
    const stats = coverage(geometry);
    faces += stats.faces;
    expect(Math.abs(stats.area / (length * length) - 1)).toBeLessThan(2e-7);
    for (const { port, origin, mesh } of rims) {
      const axis = port.out[0] === 0 ? 1 : 0,
        cross = axis === 0 ? 1 : 0;
      const cut = (port.out[axis] * length) / 2;
      const middle = (port.at[cross] + 0.5 - plan.size / 2) * pitch;
      const old = border(geometry, [0, 0], axis, cut, pitch),
        next = border(mesh, origin, axis, cut, pitch);
      seams++;
      if (port.y > 0) high++;
      for (let j = 0; j < 32; j++) {
        // Avoid querying a cell edge exactly. Only this quad owner's part
        // of the section is meaningful if the port abuts a block boundary.
        const t = middle + ((j + 0.4723) / 32 - 0.5) * pitch * 0.96;
        if (t < origin[cross] - pitch * 3.499 || t > origin[cross] + pitch * 4.499) continue;
        const a = sample(old, t),
          b = sample(next, t);
        if (a.wet !== b.wet || !(Math.abs(a.y - b.y) < 1e-5))
          throw Error(JSON.stringify({ k, port, t, a, b }));
        checks++;
      }
    }
  }
  expect(all.finish()).toBe(
    "7db8f85b0db9f3bb0d98f07f655d8ac0f098a6661812d6d21924e6feeae296b2:9f1117560e73903f9cd410e95ccd68cd0c09783685829c497591dd9c66c6b759",
  );
  expect(faces).toBeGreaterThan(1_000_000);
  expect(seams).toBe(384);
  expect(high).toBeGreaterThan(130);
  expect(checks).toBeGreaterThan(11_000);
}, 120000);
