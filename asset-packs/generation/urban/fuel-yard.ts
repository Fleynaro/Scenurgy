import type { Parcel } from "./frontage";
import { offset } from "./metric";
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
