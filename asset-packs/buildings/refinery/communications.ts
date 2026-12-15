import type { Draft, Finish, V } from "../houses/draft";
import type { Refinery, RefineryChild } from "./parameters";

type Station = readonly [x: number, y: number, normalX: number, normalY: number];

/** @param d - Existing site draft.
 * @param parent - The low terrace which owns this visual line.
 * @param id - Stable stock address. @param z - Section centreline.
 * @param paint - Coating. @param r - Radius in metres.
 * @param stations - Centreline samples with a unit outward vector in XY.
 *
 * The sweep only describes rendered geometry. A constant Z basis across
 * each rounded return keeps the ring from twisting or cracking. There is
 * no separate pipe model, simulated contents, or service graph. */
function line(
  d: Draft,
  parent: string,
  id: string,
  z: number,
  paint: Finish,
  r: number,
  stations: readonly Station[],
) {
  const n = d.level === 0 ? 8 : 6;
  const ring = ([x, y, nx, ny]: Station) =>
    Array.from({ length: n }, (_, i): V => {
      const a = (2 * Math.PI * i) / n;
      return [x + nx * r * Math.cos(a), y + ny * r * Math.cos(a), z + r * Math.sin(a)];
    });
  const stock = stations.map(ring);
  const opts = { parent };
  for (let j = 0; j < stations.length - 1; j++) {
    const a = stations[j]!,
      b = stations[j + 1]!,
      p = stock[j]!,
      q = stock[j + 1]!;
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      const k = (2 * Math.PI * (i + 0.5)) / n;
      d.face(
        id,
        "PipeRun",
        paint,
        [(a[2] + b[2]) * Math.cos(k), (a[3] + b[3]) * Math.cos(k), 2 * Math.sin(k)],
        [p[i]!, p[next]!, q[next]!, q[i]!],
        opts,
      );
    }
  }
  for (const [which, sign] of [
    [0, 1],
    [stations.length - 1, -1],
  ] as const) {
    const k = stations[which]!;
    d.face(id, "PipeRun", paint, [-k[3] * sign, k[2] * sign, 0], stock[which]!, opts);
  }
}

/** @param d - Compound survey at the requested LOD. @param p - Visual controls.
 * @param lot - Existing bridge reservation in site axes.
 * @param parent - The elevated rack which visually owns the new stock.
 * @param span - Width between the existing columns.
 *
 * The low bents form a visibly different band from the elevated trays.
 * Keep their full width between the existing legs: this detail borrows
 * no ground from either roadway or separate equipment cells. Tube bottoms
 * share one known bearing height, independent of their decorative gauges. */
export function lowTerrace(
  d: Draft,
  p: Refinery,
  lot: RefineryChild,
  parent: string,
  span: number,
) {
  if (d.level === 2 || p.surfaceLines === 0) return;
  const id = parent + ".surface",
    opts = { parent: id },
    { x, z, width } = lot;
  d.group(id, "PipeRack", [x, 0, z], parent);
  const end = width / 2 - 1.48;
  const pitch = Math.min(0.59, (0.61 * span) / p.surfaceLines);
  const metal = Math.min(0.26, pitch * 0.37) * p.surfaceGauge;
  const bench = 0.46 + 0.22 * d.random(id + ".clearance");
  const boots = (p.surfaceLines - 1) * pitch + 2 * metal + 0.19;
  const side = d.random(id + ".return") < 0.5 ? -1 : 1;
  const lift = Math.min(
    0.72 + 0.26 * d.random(id + ".rise"),
    p.rackHeight * 0.5 - bench - metal - 0.42,
  );
  // Only one end of this band runs up into a taller stand. The opposite
  // cap stays low, breaking identical silhouettes across the court.
  for (const s of [-1, 1]) {
    const tag = id + ".terminal" + String(s);
    const top = bench + (s === side ? lift : 0.06) + metal + 0.12;
    d.box(
      tag + ".pad",
      "Foundation",
      "stone",
      [x + s * end, 0.115, z],
      [0.76, 0.212, boots + 0.28],
      opts,
    );
    d.box(
      tag + ".head",
      "PipeShoe",
      "panel",
      [x + s * end, (top + 0.21) / 2, z],
      [0.35, top - 0.21, boots],
      opts,
    );
    if (!d.level)
      d.box(
        tag + ".panel",
        "CladdingPanel",
        "metal",
        [x + s * end, top - 0.08, z],
        [0.39, 0.15, boots + 0.07],
        opts,
      );
  }
  const setback = 1.36,
    run = 2 * (end - setback);
  const supports = Math.ceil(run / (d.level ? 12.5 : 7.5));
  for (let i = 0; i <= supports; i++) {
    const at = x - run / 2 + (run * i) / supports;
    const tag = id + ".stand" + String(i);
    const seat = boots + 0.1;
    d.box(tag + ".seat", "PipeShoe", "metal", [at, bench - 0.058, z], [0.23, 0.116, seat], opts);
    for (const s of [-1, 1]) {
      const foot = z + s * boots * 0.36;
      d.box(
        tag + ".base" + String(s),
        "Foundation",
        "stone",
        [at, 0.074, foot],
        [0.34, 0.13, 0.24],
        opts,
      );
      d.box(
        tag + ".leg" + String(s),
        "PipeBent",
        "panel",
        [at, (bench + 0.012) / 2, foot],
        [0.12, bench - 0.242, 0.13],
        opts,
      );
    }
  }
  for (let i = 0; i < p.surfaceLines; i++) {
    const key = id + ".line" + String(i);
    const gauge = metal * (0.58 + 0.42 * d.random(key + ".thickness"));
    const y = bench + gauge,
      axis = z + (i + 0.5 - p.surfaceLines / 2) * pitch;
    const b = lift * (0.56 + 0.18 * d.random(key + ".bend"));
    const turn = x + side * end;
    const liftTop = bench + lift + metal + 0.08;
    const q = d.level ? 2 : 4;
    const elbow: Station[] = [[turn, liftTop, side, 0]];
    for (let j = 0; j <= q; j++) {
      const t = (0.5 * Math.PI * j) / q;
      elbow.push([
        turn - side * b * (1 - Math.cos(t)),
        y + b * (1 - Math.sin(t)),
        side * Math.cos(t),
        Math.sin(t),
      ]);
    }
    const straight: Station = [x - side * end, y, 0, 1];
    const stations = side < 0 ? [...elbow, straight] : [straight, ...elbow.reverse()];
    const colours: readonly Finish[] = ["metal", "panel", "trim", "metal", "dark"];
    line(d, id, key, axis, colours[i % colours.length]!, gauge, stations);
  }
}
