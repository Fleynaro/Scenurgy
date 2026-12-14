import { alcove } from "./alcove";
import { outcrop } from "./outcrop";
import type { SiteItem } from "../../../site/model";
import { buildCavern } from "../cavern";
import { sweep } from "../karst-sweep";
import { mineralSkin } from "../karst-mineral";
import { lintel } from "../descent/sheet";
import type { Triangle } from "../cavern-check";
import { noise, mix, Stock, SiteMesh, stockSeed, type SitePoint } from "../stream";
import {
  apron,
  collar,
  throughParcel,
  traverse,
  type ThroughDemand,
  type ThroughEdition,
  twoCourts,
} from "./route";

type Row = readonly SitePoint[];
/** @param arch - Actual end of an uncapped Nature profile.
 * @returns Its welded toe points in the downhill (+X to -X) frame. */
function opening(arch: Row) {
  const a = arch[0],
    b = arch.at(-1);
  if (!a || !b || a[0] <= b[0] || a[1] !== b[1]) throw Error("Unmeasured toe");
  return { arch, floor: [a, b] };
}

/** @param stock - Transformed semantic owner. @param item - Dry lease.
 * @param width - X reservation. @param depth - Z reservation. @param seed -
 * Owner key. @param detail - One LOD. @param q - Immutable service bounds.
 * Two separate Nature cuts share a ridge seam, not two superposed pads.
 * @param edition - Exterior access contract. Even the two-ended version
 * seals the return apron inside the ring. No geometry trespasses. */
export function buildThrough(
  stock: Stock,
  item: SiteItem,
  width: number,
  depth: number,
  seed: number,
  detail: 8 | 16 | 32,
  q: ThroughDemand,
  edition?: ThroughEdition,
) {
  const opposed = twoCourts(edition);
  const parcel = throughParcel(q);
  const step = width / item.width,
    half = (width - step) / 2,
    back = (depth - step) / 2;
  if (
    item.form !== "through:Passage" ||
    item.floors !== 1 ||
    item.width < 5 ||
    item.depth < 9 ||
    ![item.width, item.depth].every((v) => v < 48 && v % 2 === 1) ||
    item.bay ||
    item.joint ||
    width < parcel.widthM ||
    depth < parcel.depthM ||
    !Number.isSafeInteger(seed) ||
    !(step >= 1 && step <= 10) ||
    ![8, 16, 32].includes(detail)
  )
    throw Error("Invalid traverse parcel");
  const { run, vertical, rail } = traverse(q, back, seed);
  const phase = 2 * Math.PI * noise(seed, 11, 748);
  const skin = mineralSkin(stock, {
    colour([x, y, z], earth) {
      // Continue the same deposit coordinate across the two entrance cuts
      // and the independently sampled central passage, including at LOD 8.
      const band =
        0.52 +
        0.19 * Math.cos(1.92 * y + 0.55 * x + phase) +
        0.12 * Math.sin(0.92 * z + phase) +
        0.09 * Math.cos(2.38 * x + 1.57 * z);
      return earth ? mix(0x45332b, 0xa58562, band) : mix(0x332d31, 0x988177, band);
    },
  });
  const s = skin.stock;
  /** @param sign - +1 at the public approach, -1 at the return court.
   * @returns The exact roof and floor seam, in decreasing X order.
   * Reverse X and Z together (no sin(pi) noise). The mantle is crowned
   * symmetrically at the common row and untouched along both outer walls. */
  function mouth(sign: 1 | -1) {
    const prefix = sign === 1 ? "entry:" : "exit:";
    const cut = opposed ? outcrop(half, run, phase, sign, apron / 2 + sign * run) : undefined;
    const label = (name: string) =>
      prefix + (name === "approach" || name === "mantle" ? name + ":floor" : name);
    const move = ([x, y, z]: SitePoint, top = false): SitePoint => {
      const u = sign * x,
        t = -z / back;
      const ridge = top
        ? t * t * (3 - 2 * t) * (1 - (u / half) ** 2) * (1.4 + 0.35 * Math.sin(u + phase))
        : 0;
      const v = Math.min(4.8, y + ridge);
      return [u, v, apron / 2 + sign * run * (1 - t) + (cut?.roll(u, v, t) ?? 0)];
    };
    let seam: Row = [];
    const arch: Triangle[] = [];
    const landing = new Map<number, SitePoint>();
    const capture = new Stock(
      {
        detail: stock.mesh.detail,
        face(_owner, part, material, tint, points) {
          const [a, b, c] = points;
          if (!a || !b || !c || points.length !== 3) throw Error("Invalid mouth");
          if (part === "arch") {
            arch.push([a, b, c]);
            return;
          }
          const vertices = points.map((p) => move(p, part === "mantle"));
          if (part === "approach" && sign < 0)
            for (const point of vertices)
              if (point[1] === 0 && Math.abs(point[2] + back - apron) < 1e-6)
                landing.set(point[0], point);
          s.face(label(part), material, tint, ...vertices);
        },
      },
      s.owner,
      [0, 0, 0],
    );
    buildCavern(capture, item, width, depth, seed ^ (sign < 0 ? 567817 : 0), detail, {
      neck: (collar * back) / run,
      vertical,
      join(edge) {
        seam = edge.map((p) => move(p));
      },
    });
    const rock = lintel(arch).map(([a, b, c]): Triangle => [move(a), move(b), move(c)]);
    for (const [a, b, c] of cut?.split(rock) ?? rock) s.face(label("arch"), "stone", 0, a, b, c);
    if (sign < 0) {
      const edge = Array.from(landing.values()).sort((a, b) => b[0] - a[0]);
      if (edge.length < 3) throw Error("Missing return apron");
      sweep(
        edge,
        edge.map(([x]): SitePoint => [x, 0, -back]),
        (a, b, c) => {
          s.face("landing:floor", "earth", 0, a, b, c);
        },
      );
    }
    return opening(sign > 0 ? seam : seam.slice().reverse());
  }
  const front = mouth(1),
    rear = mouth(-1);
  // A strand of constant-elevation rock is wide enough normal to the
  // steepest chord, with room for a half-stride positioning error.
  const bed = ((0.5 * q.bedMm) / 1000) * Math.hypot(1, Math.PI / 4) + 0.15;
  const chamber = edition === "alcove/v1" ? alcove(rail, seed) : undefined;
  const rings = (chamber?.rail ?? rail).map(([x, y, z], i) => {
    if (chamber) return chamber.section(i, bed, detail / 2 + 4);
    const reach = 2.55 + 0.36 * Math.cos(0.67 * z + phase) + 0.27 * Math.sin(1.19 * x + phase);
    const fan = i === 0 || i === rail.length - 1 ? 0 : 1;
    const right: SitePoint = [x + reach, y + fan * (0.26 + 0.22 * Math.cos(0.93 * z + phase)), z];
    const left: SitePoint = [x - reach, y + fan * (0.34 + 0.29 * Math.sin(1.49 * z - phase)), z];
    const floor: SitePoint[] = [right, [x + bed, y, z], [x - bed, y, z], left];
    const arch: SitePoint[] = [right];
    const n = detail / 2 + 4;
    for (let j = 1; j < n; j++) {
      const theta = (Math.PI * j) / n;
      const height =
        2.96 + 0.22 * Math.sin(0.55 * z + phase + theta) + 0.11 * Math.cos(3.43 * z - 4.82 * theta);
      arch.push([x + reach * Math.cos(theta), y + Math.sin(theta) ** 0.63 * height, z]);
    }
    arch.push(left);
    return { floor, arch };
  });
  const all = [front, ...rings, rear];
  for (const part of ["floor", "arch"] as const)
    for (let j = 1; j < all.length; j++) {
      const a = all[j - 1],
        b = all[j];
      if (!a || !b) throw Error("Missing section");
      sweep(a[part], b[part], (p, u, v) => {
        if (part === "floor") s.face("traverse:floor", "earth", 0, p, u, v);
        else s.face("traverse:vault", "stone", 0, p, v, u);
      });
    }
  skin.finish();
}

/** @param item - Approved owner. @param step - Survey pitch in metres.
 * @param seed - World key. @param detail - One representation only.
 * @param q - Exact installation. @param edition - Installed surface contract.
 * @returns Isolated geometry for the reader. */
export function materializeThrough(
  item: SiteItem,
  step: number,
  seed: number,
  detail: 8 | 16 | 32,
  q: ThroughDemand,
  edition?: ThroughEdition,
) {
  if (!Number.isSafeInteger(seed)) throw Error("Invalid World seed");
  const mesh = new SiteMesh(detail === 8 ? "far" : "near");
  buildThrough(
    new Stock(mesh, item.id, [0, 0, 0]),
    item,
    item.width * step,
    item.depth * step,
    stockSeed(item.id, seed),
    detail,
    q,
    edition,
  );
  return mesh.finish({ size: 1, cellSize: step, firstRow: 0, endRow: 1 });
}
