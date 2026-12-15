import {
  glasshouse,
  seatStation,
  type Car,
  type V,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import { luggage } from "../vaz-2105/service";
import { wagonCargo } from "../vaz-2105/wagon";
import type { TenParameters } from "./parameters";

/** @param car - Common waist and fitted backrest locations.
 * @param p - Independent carpet, spare, equipment and screen choices.
 * @returns Nothing. The high sill belongs to the fixed shell; its paired
 * glass and hatch hardware must not be drawn into a stationary boot well. */
export function tenCargo(car: Car, p: TenParameters) {
  const { d } = car,
    glass = glasshouse(car),
    liftgate = !!d.survey?.liftgate;
  if (liftgate) wagonCargo(car, p);
  else {
    luggage(car, p);
    if (p.rearWiper) {
      const pt = (s: number, t: number): V => {
        const [x, y, z] = glass(s, 0, t);
        return [x, y + 0.007, z - 0.007];
      };
      car.add(
        "cabin.backlight.wiper",
        "Wiper",
        pt(0, 0.054),
        ["rubber", "plastic"],
        (m) => {
          m.rod("plastic", glass(0, 0, 0.055), pt(0.37, 0.158), 0.008);
          m.rod("rubber", pt(0.06, 0.158), pt(0.71, 0.158), 0.007);
        },
        1,
      );
    }
  }
  if (p.parcelShelf) {
    const rear = d.rearBase + 0.033,
      z = glass(0.48, seatStation(car, glass, true, true), 0.48)[2] - 0.116;
    // Fixed cassette directly behind the backrest. Leave the full depth of
    // the luggage well below it; the door rotates away above its rear edge.
    if (z - rear > 0.036)
      car.add(
        "cargoWell.shelf",
        "ParcelShelf",
        [0, d.belt - 0.046, (rear + z) / 2],
        ["dash", "rubber"],
        (m) => {
          m.box("dash", [0, d.belt - 0.046, (rear + z) / 2], [1.24, 0.021, z - rear]);
          m.box("rubber", [0, d.belt - 0.042, rear], [1.236, 0.027, 0.012]);
          if (!m.level)
            for (const s of [-1, 1])
              m.box("rubber", [s * 0.5, d.belt - 0.031, z - 0.03], [0.064, 0.008, 0.021]);
        },
        1,
      );
  }
}
