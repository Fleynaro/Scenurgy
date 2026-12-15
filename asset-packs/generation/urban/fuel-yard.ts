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
  // Raised flower strips frame the two sides of the approach; everything
  // taller stays behind the price marker, out of the turning sight line.
  for (const s of [-1, 1]) {
    const x = (s * (width + border)) / 2;
    if (border >= 1.5) {
      const planting = Math.min(3.9, Math.floor((border - 0.43) * 10) / 10);
      for (let j = 0; j < (detail > 0.52 ? 2 : 1); j++) {
        slots.push({
          id: id + ":verge:" + String(s) + ":" + String(j),
          at: offset(at, yaw, x, drive - 1.99 - 3.87 * j),
          width: border,
          depth: 3.85,
          step: 0,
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
                clumps: 19,
                growth: 0.48,
                spread: 0.16,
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
            step: 0,
            options: [
              {
                classId: "shrub",
                params: {
                  height: j === 0 ? 1.1 : 1.55,
                  radius: 0.83,
                  depth: 0.93,
                  lean: 0,
                  variation: 0.09,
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
        step: 0,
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
