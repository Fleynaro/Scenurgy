import type { Vec3 } from "@scenurgy/contracts";
import type { RoyalControls } from "./parameters";
import type { Add } from "./skin";
import { section } from "./hull";

/** @param p - Accepted exterior. @returns Starboard lip, in real asset metres,
 * with its upper face exactly at the landing of a compatible external stair.
 * Its Z width is 1.65 m at 76 m scale. The stair itself belongs to the level. */
export function royalBoardingPoint(p: RoyalControls): Vec3 {
  const scale = p.length / 76;
  const { height, width } = section(p, 22);
  // Preserve a walking margin even below a nonstandard, fuller bow. At
  // reference proportions the socket is precisely (3.6, 3, 22).
  return [(width + 0.25) * scale, (height - (1.75 * p.depth) / 100) * scale, 22 * scale];
}
/** @param p - Current stance. @returns Paired X/Y endpoints for each fore
 * and aft skid. No stepped play-back state: this is a display pose. */
export function legs(p: RoyalControls) {
  return ([-1, 1] as const).flatMap((side) =>
    [true, false].map((front) => {
      const root = ((front ? 1.3 : 4.75) * side * p.beam) / 100,
        z = front ? 13 : -14;
      const reach = ((front ? 2.1 : 4.12) * side * p.stance) / 100;
      const head: Vec3 = [root, front ? 4.3 : 5.44, z],
        foot: Vec3 = [root + reach, 0.23, z];
      return { name: (side > 0 ? "starboard" : "port") + (front ? ".fore" : ".aft"), head, foot };
    }),
  );
}
/** @param p - Installed equipment. @param add - Shared visitor. @returns Nothing.
 * Splayed struts are not boxes extending to the belly: the void between
 * separate legs remains open for low camera angles and optical queries. */
export function gear(p: RoyalControls, add: Add) {
  if (p.landingGear)
    for (const { name, head, foot } of legs(p)) {
      const axis = (t: number): Vec3 => [
        foot[0] + (head[0] - foot[0]) * t,
        foot[1] + (head[1] - foot[1]) * t,
        foot[2],
      ];
      add({
        name,
        parent: "shell",
        role: "strut",
        finish: "titanium",
        centre: axis(0.5),
        draw: (m) => {
          m.leg(foot, head, 0.126, 0.205);
        },
      });
      add({
        name: name + ".sleeve",
        parent: name,
        role: "sleeve",
        finish: "trim",
        centre: axis(0.67),
        through: 1,
        draw: (m) => {
          m.leg(axis(0.4), axis(0.9), 0.206, 0.25);
        },
      });
      const base: Vec3 = [foot[0], 0, foot[2]];
      add({
        name: name + ".skid",
        parent: name,
        role: "shoe",
        finish: "titanium",
        centre: base,
        draw: (m) => {
          m.leg(base, foot, 0.87, 0.68, 0.46);
        },
      });
    }
  if (p.boarding) {
    const [x, y, z] = royalBoardingPoint(p).map((v) => (v * 76) / p.length) as [
      number,
      number,
      number,
    ];
    const rib = section(p, z);
    // Back the plate into the belly. Moving the access point never leaves
    // an isolated stair floating beside a thinner or wider hull.
    const width = rib.width * 0.66;
    add({
      name: "hatch",
      parent: "prow",
      role: "hatch",
      finish: "trim",
      centre: [width / 2, y, z],
      draw: (m) => {
        m.plate([width / 2, y + 0.17, z], [width, 0.38, 1.88]);
      },
    });
    add({
      name: "sill",
      parent: "hatch",
      role: "step",
      finish: "titanium",
      centre: [x, y, z],
      draw: (m) => {
        m.plate([(x + width * 0.45) / 2, y - 0.065, z], [x - width * 0.45, 0.13, 1.65]);
      },
    });
  }
}
