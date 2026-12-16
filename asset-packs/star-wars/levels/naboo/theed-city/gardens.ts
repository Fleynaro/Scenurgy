import { arcade, lamp, panes, pillar, standard } from "./arcade";
import { shutters } from "./quay";
import { variation } from "./controls";
import { Jig, Mason, tau } from "./kit";
import type { Module } from "./plan";
import { cascade, railing, rosette } from "./route";

/** Patinated raised-seam copper. A small flat crown seats the lantern
 * instead of degenerating a whole ring of triangles at a mathematical pole. */
export function dome(k: Mason, f: Jig, id: string, r: number) {
  const c = k.c,
    n = Math.max(12, k.count * 2),
    h = r * c.crown;
  const p: [number, number][] = [];
  const rows = Math.max(4, k.count >> 1);
  for (let j = 0; j <= rows; j++) {
    const theta = (1.432 * j) / rows;
    p.push([h * Math.sin(theta), r * Math.cos(theta)]);
  }
  k.lathe(f, id + ".dome", "cupola", "copper", p, n);
  k.lathe(
    f,
    id + ".trim",
    "cornice",
    "gold",
    [
      [0, r + 0.056],
      [0.077, r + 0.056],
    ],
    n,
  );
  if (c.lod !== 2) {
    // Raised seams follow the very same angular samples as the sheets,
    // hence even compressed domes keep their ribs in contact.
    for (let i = 0; i < n; i += 3) {
      const t = (i * tau) / n,
        u = new Jig(f.at, f.yaw + Math.PI / 2 - t);
      for (let j = 1; j < p.length; j++) {
        const a = p[j - 1],
          b = p[j];
        if (!a || !b) continue;
        const at = (v: [number, number], s: number) => u.p(0.028 * s, v[0] + 0.028, v[1] + 0.026);
        k.face(id + ".seam" + i, "seam", "slate", at(a, -1), at(a, 1), at(b, 1), at(b, -1));
      }
    }
  }
  const top = h * Math.sin(1.432);
  if (c.lantern) {
    k.lathe(
      f,
      id + ".turret",
      "drum",
      "rib",
      [
        [top, 0.131 * r],
        [top + 0.18, 0.164 * r],
        [top + 0.23, 0.114 * r],
        [top + 0.87, 0.114 * r],
      ],
      k.count,
    );
    k.lathe(
      f,
      id + ".cap",
      "finial",
      "copper",
      [
        [top + 0.87, 0.18 * r],
        [top + 1.17, 0.11 * r],
        [top + 1.26, 0.027 * r],
      ],
      k.count,
    );
    k.lathe(
      f,
      id + ".pin",
      "spire",
      "gold",
      [
        [top + 1.25, 0.083],
        [top + 1.95, 0.019],
      ],
      8,
    );
  } else
    k.lathe(
      f,
      id + ".boss",
      "boss",
      "gold",
      [
        [top, 0.15 * r],
        [top + 0.16, 0.034],
      ],
      k.count,
    );
}
/** A masonry screen with THROUGH lights; side/rear walls belong to the
 * palazzo, not to the glass. Upper floors have real space behind each sash.
 * Local +Z faces outward. Opening width follows the selected bay count. */
export function elevation(k: Mason, f: Jig, id: string, w: number, h: number, n: number) {
  const bay = w / n,
    a = bay * 0.28,
    base = 0.77,
    head = h - 0.74;
  k.box(f, id + ".sill", "wall", "wall", -w / 2, w / 2, 0, base, -0.36, 0, true);
  k.box(f, id + ".beam", "lintel", "wall", -w / 2, w / 2, head, h, -0.36, 0, true);
  for (let i = 0; i < n; i++) {
    const q = id + ".light" + i,
      u = f.move((i + 0.5) * bay - w / 2, 0, 0);
    for (const s of [-1, 1]) {
      const v = u.move((s * (bay * 0.5 + a)) / 2, 0, 0),
        b = (bay * 0.5 - a) / 2;
      k.box(v, q + ".jamb" + s, "jamb", "wall", -b, b, base, head, -0.36, 0, true);
      if (!k.c.lod)
        k.box(
          u.move(s * (a + 0.084), 0, 0),
          q + ".edge" + s,
          "reveal",
          "rib",
          -0.083,
          0.083,
          base,
          head,
          0,
          0.097,
        );
    }
    panes(k, u.move(0, base, -0.166), q, a, head - base);
    if (k.c.lod !== 2) {
      k.box(u, q + ".sill", "coping", "rib", -a - 0.21, a + 0.21, base - 0.122, base, 0, 0.18);
      arcade(k, u.move(0, 0, 0.092), q + ".hood", a, head, 0.092, 0.151, 0.39);
    }
  }
  k.box(f, id + ".belt", "cornice", "rib", -w / 2, w / 2, h - 0.15, h, 0, 0.18);
}
/** Royal river façades, built from an enclosed volume per storey rather
 * than a printed skin. +Z looks onto the promenade; the depth is behind
 * that plane so a caller can fit the frontage to an existing street. */
export function palazzo(k: Mason, f: Jig, id: string, w: number, floors: number, r: number) {
  const h = 3.66,
    y = floors * h,
    D = Math.max(6, 2 * r + 0.32),
    n = Math.max(2, Math.floor(w / 3));
  k.box(f, id + ".base", "plinth", "wall", -w / 2, w / 2, -0.62, 0, -D, 0, true);
  for (let j = 0; j < floors; j++) {
    const u = f.move(0, j * h, 0),
      p = id + ".tier" + j;
    elevation(k, u, p, w, h, n);
    shutters(k, new Jig(u.p(0, 0, -D), u.yaw + Math.PI), p + ".rear", w, h, n);

    k.box(u, p + ".back", "wall", "wall", -w / 2, w / 2, 0, h, -D, -D + 0.35, true);
    k.box(u, p + ".ceiling", "deck", "grout", -w / 2, w / 2, h - 0.26, h, -D + 0.35, -0.36, true);
    for (const s of [-1, 1]) {
      const side = u.move((w / 2 - 0.18) * s, 0, 0);
      shutters(
        k,
        new Jig(u.p((s * w) / 2, 0, -D / 2), u.yaw + (s * Math.PI) / 2),
        p + ".flank" + s,
        D - 0.5,
        h,
        2,
      );
      k.box(side, p + ".return" + s, "flank", "wall", -0.18, 0.18, 0, h, -D + 0.35, -0.36, true);
      k.box(side, p + ".quoin" + s, "reveal", "rib", -0.16, 0.16, 0, h - 0.15, 0, 0.116);
      k.box(side, p + ".fillet" + s, "cornice", "rib", -0.31, 0.31, h - 0.15, h, -D, 0);
    }
  }
  const top = f.move(0, y, -D / 2);
  k.box(
    top,
    id + ".eaves",
    "cornice",
    "rib",
    -w / 2 - 0.19,
    w / 2 + 0.19,
    0,
    0.27,
    -D / 2 - 0.19,
    D / 2 + 0.19,
  );
  k.box(
    top,
    id + ".flash",
    "cornice",
    "copper",
    -w / 2 - 0.26,
    w / 2 + 0.26,
    0.27,
    0.37,
    -D / 2 - 0.26,
    D / 2 + 0.26,
  );
  k.lathe(
    top,
    id + ".ring",
    "drum",
    "wall",
    [
      [0.37, r + 0.12],
      [1.01, r],
      [1.09, r + 0.12],
    ],
    k.count,
  );
  dome(k, top.move(0, 1.09, 0), id + ".cap", r);
}
/** Irregular lobed cypress in a real curb. A stem owns the contact; the
 * shape and density of all foliage depend only on its stable station index. */
export function bed(k: Mason, f: Jig, id: string, L: number, n: number, seed: number) {
  k.box(f, id + ".curb", "bed", "rib", -0.81, 0.81, 0, 0.48, -L / 2, L / 2, true);
  k.box(f, id + ".soil", "bed", "grout", -0.67, 0.67, 0.48, 0.5, -L / 2 + 0.13, L / 2 - 0.13);
  for (let i = 0; i < n; i++) {
    const p = id + ".tree" + i,
      v = f.move(0, 0.5, ((i + 0.5) / n - 0.5) * (L - 0.54));
    const h = k.c.growth * (3.2 + variation(k.c.seed, seed + i) * 1.84),
      b = Math.min(0.69, ((L - 0.54) * 0.47) / n);
    k.lathe(
      v,
      p + ".stem",
      "trunk",
      "timber",
      [
        [0, 0.14],
        [1.1, 0.087],
      ],
      8,
    );
    k.lathe(
      v,
      p + ".crown",
      "branches",
      "leaf",
      [
        [0.61, b * 0.47],
        [0.96, b],
        [h * 0.69, b * 0.72],
        [h, 0.053],
      ],
      Math.max(7, k.count >> 1),
    );
    if (k.c.lod === 0)
      for (let j = 0; j < 22; j++) {
        const t = j * 2.4,
          r = b * (0.79 - (0.47 * j) / 21),
          extent = (h - 0.72) * (0.25 + 0.14 * variation(k.c.seed, seed + 23 * j + i)),
          s = v.move(Math.cos(t) * r, 0.6 + (j * (h - 0.8 - extent)) / 21, Math.sin(t) * r);
        k.lathe(
          s,
          p + ".shoot" + j,
          "branches",
          j % 4 ? "leaf" : "spray",
          [
            [0, b * 0.16],
            [extent * 0.35, b * (0.27 + 0.09 * variation(k.c.seed, seed + 19 * j + i))],
            [extent, 0.016],
          ],
          5,
        );
      }
  }
}
/** Water stair and high court share the ledger for reusable façades.
 * Hard limits leave more than the clear width at both ends. The larger
 * radius of the two cupolas always stays within its assigned roof. */
export function court(k: Mason, m: Module) {
  const c = k.c,
    L = m.length,
    f = m.entry,
    a = c.square / 2,
    high = m.kind === "plaza",
    id = m.id;
  k.box(f, id + ".raft", "deck", "paving", -a, a, -0.72, 0, 0, L, true);
  rosette(k, f.move(0, 0, L / 2), id + ".sun", Math.min(3.3, c.width * 0.76));
  for (const s of [-1, 1]) {
    const p = id + (s < 0 ? ".left" : ".right");
    const inner = c.width / 2 + 0.98,
      strip = f.move(s * (inner - 0.23), 0, 0);
    k.box(strip, p + ".stripe", "border", "inlay", -0.123, 0.123, 0, 0.009, 0, L);
    k.box(
      strip.move(-s * 0.19, 0, 0),
      p + ".filet",
      "border",
      "gold",
      -0.033,
      0.033,
      0,
      0.009,
      0,
      L,
    );
    const flank = new Jig(f.p(s * a, 0, L / 2), f.yaw - (s * Math.PI) / 2);
    const r = Math.min(c.drum, L * 0.24 - 0.22);
    for (let j = 0; j < 2; j++) {
      const wing = flank.move(((j ? 1 : -1) * L) / 4, 0, 0);
      const tall = variation(c.seed, (high ? 70 : 44) + s * 4 + j) > 0.53;
      palazzo(
        k,
        wing,
        p + ".wing" + j,
        L / 2 - 0.04,
        tall ? c.tiers : Math.max(1, c.tiers - 1),
        tall ? r : r * 0.72,
      );
    }
    const gap = a - inner;
    if (!high) {
      cascade(k, f.move(s * (inner + gap * 0.31), 0, 1.2), p + ".cascade", gap * 0.58, L - 2.4);
      bed(k, f.move(s * (a - 1.35), 0, L / 2), p + ".garden", L - 2.6, c.trees, 70 + 16 * s);
    } else {
      bed(k, f.move(s * (inner + 0.96), 0, L / 2), p + ".garden", L - 4.1, c.trees, 110 + 16 * s);
      const pitch = (L - 2.4) / 3,
        row = flank.move(0, 0, 1.78);
      for (let j = 0; j <= 3; j++) {
        const at = row.move(pitch * (j - 1.5), 0, 0);
        pillar(k, at, p + ".pier" + j, c.head);
        if (j < 3)
          arcade(k, at.move(pitch / 2, 0, 0), p + ".bay" + j, pitch / 2 - c.shaft, c.head, 0.31);
      }
      standard(k, row.move(0, 0.91, 0.45), p + ".banner", 1.02, c.head - 0.86);
    }
    for (const t of [-1, 1]) {
      const v = f.move((s * (a + inner)) / 2, 0, t === 1 ? L - 0.23 : 0.23),
        q = p + ".ledge" + t;
      railing(k, v, q, gap - 0.35);
      lamp(k, v.move(-s * (gap / 2 - 0.45), 1.05, 0), q + ".lamp");
    }
  }
}
