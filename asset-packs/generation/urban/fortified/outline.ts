import {
  arch,
  bend,
  gateDrumRadius,
  towerSockets,
} from "@scenurgy/buildings-pack/fortification/profile";
import type { XYZ } from "../../contracts";
import type { FortifiedPiece } from "./types";

type Face = (a: XYZ, b: XYZ, c: XYZ, d: XYZ, rgb: number) => void;

/** @param piece - The original installation, including socket levels.
 * @param face - Append into the owner's existing solid-pigment skyline batch.
 * A distant wall is a tapered chord, not a line of overlapping buildings.
 * The gate has two piers and a hollow intrados: an overhanging proxy must
 * never close the opening while its neighbour already shows the real lane. */
export function outline(piece: FortifiedPiece, face: Face) {
  const { params: p, at, yaw } = piece;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const v = (x: number, y: number, z: number): XYZ => ({
    x: at.x + x * c + z * s,
    y: at.y + y,
    z: at.z + z * c - x * s,
  });
  const w = p.width * 0.5,
    d = p.length * 0.5,
    h = p.height;
  // Each perimeter is clockwise in XZ, so its top faces point upward.
  // Keep a narrow crown on the roof rather than submitting a collapsed quad.
  function solid(low: XYZ[], high: XYZ[], colour: number, underside = false) {
    for (let i = 0; i < low.length; i++) {
      const j = (i + 1) % low.length;
      const a = low[i],
        b = low[j],
        e = high[i],
        f = high[j];
      if (a && b && e && f) face(a, b, f, e, colour);
    }
    for (let i = 1; i + 2 < high.length; i += 2) {
      const a = high[0],
        b = high[i],
        e = high[i + 1],
        f = high[i + 2];
      if (a && b && e && f) face(a, b, e, f, colour);
    }
    if (underside) {
      const [a, b, e, f] = low;
      if (a && b && e && f) face(f, e, b, a, colour);
    }
  }
  function drum(x: number, z: number, r: number, base: number, cap: number, roof: number) {
    const n = p.round ? 8 : 4;
    const ring = (height: number, radius: number) =>
      Array.from({ length: n }, (_, i) => {
        const angle = (2 * Math.PI * i) / n + (p.round ? 0 : Math.PI / 4);
        return v(x + radius * Math.sin(angle), height, z + radius * Math.cos(angle));
      });
    solid(ring(base, r), ring(cap, r), p.stone);
    if (roof > 0) solid(ring(cap, r * 1.045), ring(cap + roof, 0.04), p.roof);
  }
  if (p.kind === "wall") {
    const point = (x: number, t: number, y: number) =>
      v(
        x,
        y,
        -d +
          p.length * t +
          x * Math.tan(bend(p.miterA)) * (1 - t) +
          x * Math.tan(bend(p.miterB)) * t,
      );
    const strip = (lo: number, hi: number, rise: number) => [
      point(-w, 0, lo),
      point(-w, 1, lo + rise),
      point(w, 1, hi + rise),
      point(w, 0, hi),
    ];
    solid(
      strip(-p.foundation, -p.foundation, p.groundRise),
      strip(h + p.parapet, h + p.parapet, p.rise),
      p.stone,
    );
    // A small number of silhouettes guards against reading the crenellated
    // crest as a flat roof. No mortar strips, bay UVs or extra materials.
    const count = Math.max(1, Math.round(p.length / p.bay));
    for (let i = 0; i < count; i++) {
      const a = (i + 0.22) / count,
        b = (i + 0.72) / count;
      const left = (t: number, y: number) => point(-w, t, h + p.parapet + p.rise * t + y);
      const right = (t: number, y: number) => point(-w + 0.38, t, h + p.parapet + p.rise * t + y);
      const ring = (y: number) => [left(a, y), left(b, y), right(b, y), right(a, y)];
      solid(ring(0), ring(p.crenel), p.trim);
    }
  } else if (p.kind === "tower") {
    const r = p.radius;
    drum(0, 0, r, -p.foundation, h + p.parapet, 0);
    for (const neck of towerSockets(p)) {
      const ca = Math.cos(neck.yaw),
        sa = Math.sin(neck.yaw);
      const q = (x: number, y: number, z: number) => v(x * ca + z * sa, y, z * ca - x * sa);
      const collar = (y: number) => [
        q(-w, y, 0),
        q(-w, y, neck.reach),
        q(w, y, neck.reach),
        q(w, y, 0),
      ];
      solid(collar(-p.foundation), collar(h + p.parapet - 0.06), p.stone);
    }
    const clear = r - p.width + 0.39;
    if (p.roofRise > 0) {
      if (clear > 0.92) drum(0, 0, Math.min(0.46 * r, clear), h, h + p.capHeight, p.roofRise);
      else drum(0, 0, 0.78 * r, h, h + Math.max(p.capHeight, 2.48), p.roofRise);
    }
  } else {
    const hole = p.passWidth / 2,
      half = p.span / 2,
      { spring, rise } = arch(p);
    const rect = (west: number, east: number, y0: number, y1: number, slope: number) => [
      v(west, y0, -d),
      v(west, y0 + slope, d),
      v(east, y1 + slope, d),
      v(east, y1, -d),
    ];
    for (const side of [-1, 1]) {
      const a = side < 0 ? -half : hole,
        b = side < 0 ? -hole : half;
      solid(rect(a, b, -p.foundation, -p.foundation, p.rise), rect(a, b, h, h, 0), p.stone);
      const rd = gateDrumRadius(p);
      drum((a + b) * 0.5, -w - rd - 0.045, rd, -p.foundation, h + p.capHeight, p.roofRise);
    }
    // Match the socket mask used by the near asset; do not replace it
    // by a continuous slab as the camera crosses the page boundary.
    if (p.throughWidth !== undefined) {
      const lane = p.throughWidth / 2;
      for (const [west, east] of [
        [-hole, -lane],
        [lane, hole],
      ] as const)
        face(v(west, 0, -d), v(west, p.rise, d), v(east, p.rise, d), v(east, 0, -d), p.trim);
    }
    // The public surface itself is the same solved street below the vault.
    const edge = (i: number) => ({
      x: -hole * Math.cos((Math.PI * i) / 6),
      y: spring + rise * Math.sin((Math.PI * i) / 6),
    });
    for (let i = 0; i < 6; i++) {
      const a = edge(i),
        b = edge(i + 1);
      solid(rect(a.x, b.x, a.y, b.y, p.rise), rect(a.x, b.x, h, h, 0), p.stone, true);
    }
  }
}
