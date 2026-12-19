import type { Parcel } from "./frontage";
import type { PageInput, Surface } from "../contracts";
import type { Plot } from "./garden";
import { corners, offset, relative } from "./metric";
import type { Slot } from "./pockets";

/** @param lot - The site, oriented out to the kerb.
 * @param step - Actual height of the raised city pavement.
 * @param islands - At six-metre spacing, the two shoulder lanes add 13 m.
 * @param detail - Optional planting budget, unrelated to tessellation.
 * @returns Sub-base only beneath the real pump slab, then a narrow drive
 * to a continuous pavement. The rest is open soil, not paved by default.
 * The forecourt and shoulders must never be populated from street pockets. */
export function fuelYard(lot: Parcel, step: number, islands: number, detail: number): Slot[] {
  const { at, yaw, id, pavingWidth, depth, verge, kerbReach } = lot;
  const slots: Slot[] = [];
  const width = (islands - 1) * 6 + 13;
  const front = depth / 2 + verge + kerbReach;
  const walk = Math.min(2.3, verge + kerbReach);
  const drive = front - walk;
  // 11 m from the pivot to either end of the stock slab. The entrance
  // extends beyond it, with both pump lanes open to the public street.
  function pave(tag: string, w: number, from: number, to: number) {
    slots.push({
      id: id + ":" + tag,
      at: offset(at, yaw, 0, (from + to) / 2),
      width: w,
      depth: to - from,
      options: [{ classId: "public-paving", params: { width: w, depth: to - from, rise: step } }],
    });
  }
  pave("court", width, -11, drive);
  pave("paving", pavingWidth, drive, front);
  const border = (pavingWidth - width) / 2;
  const back = depth / 2 - 11;
  const level = step - 0.035;
  const borderBed = (label: string, x: number, z: number, w: number, d: number) => {
    slots.push({
      id: id + ":lawn:" + label,
      at: offset(at, yaw, x, z),
      width: w,
      depth: d,
      options: [
        { classId: "public-paving", params: { layout: "verge", width: w, depth: d, rise: level } },
      ],
    });
  };
  if (back >= 1) borderBed("rear", 0, -11 - back / 2, pavingWidth, back);
  // Raised flower strips frame the two sides of the approach; everything
  // taller stays behind the price marker, out of the turning sight line.
  for (const s of [-1, 1]) {
    const x = (s * (width + border)) / 2;
    if (border >= 1) borderBed(String(s), x, (drive - 11) / 2, border, drive + 11);
    if (border >= 1.5) {
      const planting = Math.min(3.9, Math.floor((border - 0.43) * 10) / 10);
      for (let j = 0; j < (detail > 0.52 ? 2 : 1); j++) {
        slots.push({
          id: id + ":verge:" + String(s) + ":" + String(j),
          at: offset(at, yaw, x, drive - 1.99 - 3.87 * j),
          width: border,
          depth: 3.85,
          step: level,
          turn: Math.PI / 2,
          streetside: "avenue",
          options: [
            {
              classId: "planter",
              params: {
                wall: "stone",
                width: 3.5,
                depth: Math.min(2.5, planting),
                taper: 0.97,
                height: 0.43,
                round: false,
                ribs: 0,
                bands: 1,
                clumps: 12,
                growth: 0.52,
                spread: 0.19,
                flowering: 0.72,
                density: 0.84,
                bloom: s < 0 ? 0xe69a45 : 0xf5d4a4,
              },
            },
          ],
        });
      }
      if (border >= 2.35) {
        for (let j = 0; j < (detail > 0.62 ? 3 : 2); j++)
          slots.push({
            id: id + ":hedge:" + String(s) + ":" + String(j),
            at: offset(at, yaw, x, drive - 9.41 - j * 3.75),
            width: border,
            depth: 3.5,
            step: level,
            options: [
              {
                classId: "shrub",
                params: {
                  height: j === 0 ? 1.1 : 1.55,
                  radius: 0.83,
                  depth: 0.93,
                  lean: 0,
                  // A clipped, non-flowering verge hedge. Do not let a
                  // flowering display preset replicate detailed corollas on
                  // every twig just outside the filling-station entrance.
                  variation: 0.09,
                  canes: 8,
                  forks: 3,
                  leaves: 8,
                  density: 0.96,
                  occupied: 0.94,
                  bladeLength: 168,
                  width: 0.63,
                  flowers: 0,
                  berries: 0,
                },
              },
            ],
          });
      }
    }
    // Behind the kiosk there is no pedestrian crossing. A pair of trees
    // frames the roofline, never inside the driving or refuelling surface.
    if (back >= 3.6 && detail > 0.35) {
      slots.push({
        id: id + ":tree:" + String(s),
        at: offset(at, yaw, s * width * 0.371, -11 - back / 2),
        width: 5.2,
        depth: back,
        step: level,
        options: [
          {
            classId: "tree",
            params: {
              height: 7.2,
              radius: 1.3,
              depth: 0.84,
              rootCount: 0,
              windsweep: 0,
              rootExposure: 0,
              trunkRadius: 0.17,
              crownBase: 0.38,
              lean: 0,
            },
          },
          { classId: "shrub", params: { height: 1.6, radius: 1.2 } },
        ],
      });
    }
  }
  return slots;
}

/** @param lot - Signed filling station, facing the road.
 * @param lawn - One admitted strip beside or behind the pump apron.
 * @param site - All reserved sockets even if their owner page is not visible.
 * @param input - Local district permissions and protected geometry.
 * @param surface - Survey of the entire bearing, not just the centre.
 * @returns Open planting intervals in this strip's own frame. Existing
 * trees, planters and hedge sockets own their full footprint. Never put
 * additional growth at the mouth, on the swept aisle or inside the kiosk. */
export function fuelBeds(lot: Parcel, lawn: Slot, site: readonly Slot[],
  input: PageInput, surface: Surface): Plot[] {
  const rear = lawn.id === lot.id + ":lawn:rear";
  const run = rear ? lawn.width : lawn.depth;
  const span = rear ? lawn.depth : lawn.width;
  const beds: Plot[] = [];
  if (span < 1.6 || lot.bench) return beds;
  const border = corners(lawn.at, lot.yaw, lawn.width, lawn.depth);
  const bearing = surface.bearing?.(border);
  if (!bearing || bearing.max - bearing.min > 0.03 || input.protectedLand?.(border)) return beds;
  for (const point of border) {
    const c = input.contextAt(point);
    if (c.region !== "russia" || (c.era !== undefined && c.era !== "modern") ||
        !((c.plantCover ?? 1) * (c.urbanDetail ?? 1)) || c.density === 0 ||
        (c.snow ?? 0) >= 0.65 || (c.winter ?? 0) >= 0.8) return beds;
  }
  // The price marker, every pedestrian approach and the front two
  // planter stations keep a full open sight line, even at lower detail.
  const end = run / 2 - (rear ? 0.16 : 7.9);
  let edge = -run / 2 + 0.16;
  const keep = (to: number) => {
    const length = to - edge;
    if (length < 3.6) return;
    const at = (edge + to) / 2;
    beds.push(rear
      ? { use: "lawn", x: at, z: 0, width: length, depth: span - 0.25 }
      : { use: "lawn", x: 0, z: at, width: span - 0.25, depth: length });
  };
  const holes = [];
  for (const other of site) {
    if (other.step === undefined || other.id === lot.id) continue;
    const at = relative(lawn.at, lot.yaw, other.at);
    if (Math.abs(rear ? at.z : at.x) >= (span + (rear ? other.depth : other.width)) / 2 - 0.001)
      continue;
    const midpoint = rear ? at.x : at.z;
    const half = (rear ? other.width : other.depth) / 2 + 0.14;
    holes.push({ low: midpoint - half, high: midpoint + half });
  }
  for (const hole of holes.sort((a, b) => a.low - b.low)) {
    if (hole.low >= end) break;
    keep(hole.low);
    edge = Math.max(edge, hole.high);
  }
  keep(end);
  return beds;
}
