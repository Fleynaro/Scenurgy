import { aft, bow, inside, out, tier, up } from "./mesh";
import type { Deck, Plating } from "./mesh";
import type { Paint } from "./materials";
import type { Vec3 } from "@scenurgy/contracts";

/** Aperture in authored drawing units, before length and beam scaling.
 * The inner edge of each rib, not the decorative wall, bounds free space. */
export const well = {
  halfWidth: 33.7,
  rib: 1.2,
  pan: -6.9,
  cover: 32.2,
  aft: -70,
  fore: 232,
} as const;

/** @param m - Common flight deck. The forward flight well has a real floor,
 * two retaining walls, recessed cradles and a lip below the sliding covers.
 */
export function hull(m: Plating): void {
  tier(m, "steel", [-7, 68, -386, 277, 34], [-32, 60, -360, 248, 30], "ash");
  tier(m, "trench", [-7, 68, -386, 277, 34], [well.pan, 68, -386, 277, 34], "trench");
  m.box("ash", [-64, -16, -338], [64, 32, well.aft]);
  m.box("steel", [-63, -16, well.fore], [63, 31, 262]);
  tier(m, "steel", [21, 65, 227, 275, 17], [33, 51, 229, 268, 14], "ceramic");
  m.tile("stripe", 33.2, -18, 18, 230, 268);
  tier(m, "trench", [-29, 167, -414, -266, 27], [29, 167, -414, -266, 27], "steel");
  tier(m, "ash", [27, 155, -411, -285, 27], [37, 136, -406, -301, 22], "shell");
  tier(m, "steel", [-27, 155, -411, -285, 27], [-37, 136, -406, -301, 22], "ash");
  m.box("carbon", [-155, -23, -416], [155, 23, -400]);
  // Transom service doors on either side of a recessed maintenance spine.
  // Keep both exposed faces readable from the aft three-quarter and nadir views.
  tier(m, "steel", [36, 58, -405, -349, 8], [40, 52, -400, -354, 7], "ash");
  tier(m, "trench", [-36, 49, -401, -294, 13], [-43, 41, -396, -304, 10], "steel");
  for (const side of [-1, 1]) {
    m.tile("stripe", -37.35, side * 106, side * 118, -391, -314);
    m.tile("steel", -37.35, side * 57, side * 100, -389, -317);
    if (m.level < 2) {
      m.tile("carbon", -43.25, side * 4, side * 31, -382, -318);
      m.tile("signal", -43.5, side * 6, side * 7.5, -379, -324);
      for (let j = 0; j < 8; j++) {
        const z = -380 + j * 7.8;
        m.box("ash", [side * 20 - 9, -45, z], [side * 20 + 9, -42, z + 4.2]);
        m.tile("trench", -45.25, side * 15, side * 25, z + 0.8, z + 2.3);
        m.tile("ceramic", -37.6, side * 62, side * 95, z, z + 6.4);
        m.tile(j % 4 === 0 ? "window" : "ash", -37.8, side * 67, side * 77, z + 2, z + 4.5);
        m.tile("trench", 40.25, side * 11, side * 44, -393 + j * 4.2, -391 + j * 4.2);
      }
      for (let j = 0; j < 7; j++) {
        m.tile("steel", 33.4, side * 22, side * 33, 234 + 4 * j, 235.8 + 4 * j);
        m.tile("ash", 40.5, side * (12 + 4 * j), side * (13 + 4 * j), -395, -359);
      }
      m.tile("stripe", 40.35, side * 2, side * 7, -399, -355);
    }
    const x = 34 * side;
    m.box("ash", [Math.min(x * 2, x), -14, -70], [Math.max(x * 2, x), 31.2, 232]);
    const inner = side * well.halfWidth;
    m.face(
      "carbon",
      side > 0 ? inside : out,
      [inner, -7, -70],
      [inner, -7, 232],
      [inner, 29, 232],
      [inner, 29, -70],
    );
    m.tile("ceramic", -6.6, side * 19, side * 21, -66, 227, up);
    m.tile("signal", -6.5, side * 14, side * 14.9, -53, 218, up);
    m.box("trench", [side * 51 - 5, 31, -69], [side * 51 + 5, 32.1, 231]);
    const decks = m.level === 2 ? 5 : 16;
    for (let i = 0; i < decks; i++) {
      const z = -68 + (i * 298) / decks;
      m.box("steel", [inner - well.rib, -7, z], [inner + well.rib, 31.4, z + 2]);
      const glass = side * 33.45;
      m.face(
        i % 4 === 0 ? "signal" : "window",
        side > 0 ? inside : out,
        [glass, 18, z + 3],
        [glass, 18, z + 298 / decks - 2],
        [glass, 20, z + 298 / decks - 2],
        [glass, 20, z + 3],
      );
      if (m.level > 0) continue;
      m.tile("ash", -6.6, side * 22, side * 30, z + 1, z + 14, up);
      m.tile("carbon", -6.45, side * 23, side * 29, z + 3, z + 12, up);
      m.tile("window", -6.25, side * 15.4, side * 17, z + 3, z + 7, up);
    }
    // The two shoulder heat sinks sit on the broad transom, outside the tower.
    const centre = side * 103;
    m.box("trench", [centre - 19, 36, -397], [centre + 19, 38, -314]);
    for (let i = 0; i < (m.level === 2 ? 3 : 12); i++) {
      const pitch = m.level === 2 ? 25 : 6.3;
      const z = -395 + i * pitch;
      m.box("steel", [centre - 17, 37.6, z], [centre + 17, 41, z + pitch * 0.56]);
      if (m.level === 0) m.tile("ash", 41.1, centre - 14, centre + 14, z + 0.5, z + 1.4);
    }
    m.tile("stripe", 37.4, side * 71, side * 81, -402, -302);
    if (m.level === 2) continue;
    for (let i = 0; i < 6; i++) {
      const f = -293 + 37 * i;
      m.box("steel", [side * 60 - 4, 31, f], [side * 60 + 4, 36, f + 31]);
      m.tile("window", 36.2, side * 60 - 2, side * 60 + 2, f + 3, f + 8);
    }
  }
  for (let z = -56; z < 223; z += 20) m.tile("ceramic", -6.4, -1, 1, z, z + 10, up);
  m.face("trench", bow, [-30, -5, 262.15], [30, -5, 262.15], [30, 18, 262.15], [-30, 18, 262.15]);
  m.face("window", bow, [-27, 11, 262.3], [27, 11, 262.3], [27, 14, 262.3], [-27, 14, 262.3]);
}

/** @param opening - Percent clear. @returns X of the inboard edge, in the positive drawing half. */
export const doorTravel = (opening: number) => 34 * (opening / 100);

/** @param m - Hangar assembly. Both leaves translate outwards, sharing travel with
 * their solid contact proxies. Zero travel closes the centreline without a fake black plane.
 */
export function covers(m: Plating): void {
  const gap = doorTravel(m.params.bayOpening);
  for (const side of [-1, 1]) {
    const x = side * (gap + 17);
    m.box("steel", [x - 17, well.cover, well.aft], [x + 17, 35, 229]);
    m.tile("stripe", 35.1, x - 16, x + 16, -69, 228);
    m.tile("ceramic", 35.2, x - 14 * side, x - 12.8 * side, -69, 228);
    const count = m.level === 2 ? 4 : 13;
    const pitch = 297 / count;
    for (let j = 0; j < count; j++) {
      const z = -69 + pitch * j;
      m.box("ash", [x - 17, 34.9, z], [x + 17, 35.6, z + 1.4]);
      if (m.level > 0) continue;
      m.tile("trench", 35.3, x + 9 * side, x + 15 * side, z + 4, z + pitch - 2);
      for (let k = 0; k < 4; k++)
        m.tile("shell", 35.4, x + 10 * side, x + 14 * side, z + 6 + 3 * k, z + 7.4 + 3 * k);
    }
  }
}

/** @param height - Bridge height percentage. @param y - Drawing elevation.
 * @returns Elevation anchored to the upper command deck. No scale change can detach the tower.
 */
export const bridgeY = (height: number, y: number) => 38 + ((y - 38) * height) / 100;

/** @param m - Dorsal command island. Narrow waist, overhanging observation deck,
 * wraparound bridge windows, sensor fins and a swept asymmetrical antenna group.
 */
export function bridge(m: Plating): void {
  towerDrawing(m);
}

/** @param m - The ordinary tower writer or a face counter.
 * @param select - Optional inspection-only assembly labels. The regular
 * builder keeps exactly its original owner and ordering. A separate
 * entry point avoids interpreting the provider's variation as a callback. */
export function towerDrawing(m: Plating, select?: (part: string) => void): void {
  /** @param v - Reference deck elevation. @returns Height after the tower-only stretch. */
  const y = (v: number) => bridgeY(m.params.bridgeHeight, v);
  const steps: readonly (readonly [Paint, Deck])[] = [
    ["steel", [29, 77, -358, -85, 31]],
    ["steel", [42, 67, -355, -95, 24]],
    ["shell", [49, 61, -345, -112, 24]],
    ["trench", [53, 61, -345, -112, 24]],
    ["ash", [58, 57, -342, -120, 21]],
    ["ceramic", [60, 52, -337, -132, 20]],
    ["shell", [68, 42, -321, -163, 16]],
    ["steel", [72, 39, -318, -179, 17]],
    ["stripe", [77, 35, -314, -190, 13]],
    ["ash", [108, 20, -300, -235, 10]],
    ["trench", [113, 20, -299, -237, 10]],
    ["steel", [119, 48, -312, -223, 13]],
    ["ceramic", [124, 52, -314, -217, 14]],
    ["trench", [129, 51, -313, -218, 14]],
    ["shell", [134, 48, -311, -221, 12]],
    ["ash", [138, 36, -307, -229, 10]],
  ];
  let previous: Deck | undefined;
  for (const [i, [paint, [h, w, a, b, c]]] of steps.entries()) {
    const deck: Deck = [y(h), w, a, b, c];
    if (previous) tier(m, paint, previous, deck, i === steps.length - 1 ? "ceramic" : undefined);
    previous = deck;
  }
  for (const side of [-1, 1]) {
    const x = side * 16;
    select?.(side < 0 ? "bridge.portMast" : "bridge.starboardMast");
    m.box("ash", [x - 5, y(137), -295], [x + 5, y(143), -259]);
    m.tile("stripe", y(143.2), x - 4, x + 4, -292, -261);
    const h = side === 1 ? 162 : 154;
    m.box("steel", [x - 1.5, y(143), -286], [x + 1.5, y(h), -282]);
    m.box("signal", [x - 1.7, y(h), -286.2], [x + 1.7, y(h + 2), -281.8]);
    select?.("bridge");
    const count = m.level === 2 ? 1 : 11;
    for (let i = 0; i < count; i++) {
      const z = -297 + (64 * i) / count;
      m.face(
        "window",
        side > 0 ? out : inside,
        [52 * side, y(125), z],
        [52 * side, y(125), z + 54 / count],
        [51.5 * side, y(128), z + 54 / count],
        [51.5 * side, y(128), z],
      );
    }
    if (m.level === 2) continue;
    // Strakes follow the rake of the central inclined web.
    for (let i = 0; i < 5; i++) {
      const z = -297 + i * 18,
        f = -289 + i * 9;
      m.face(
        i === 1 ? "stripe" : "steel",
        side > 0 ? out : inside,
        [35.2 * side, y(77), z],
        [35.2 * side, y(77), z + 11],
        [20.2 * side, y(108), f + 5],
        [20.2 * side, y(108), f],
      );
    }
    for (let i = 0; i < 14; i++) {
      const z = -317 + i * 12;
      m.face(
        i % 4 === 0 ? "signal" : "window",
        side > 0 ? out : inside,
        [61.2 * side, y(50), z],
        [61.2 * side, y(50), z + 8],
        [61.2 * side, y(52), z + 8],
        [61.2 * side, y(52), z],
      );
    }
  }
  // Longitudinal leading and trailing ribs follow the inclined faces exactly.
  // Forward windows in the second gallery break up the silhouette below the head.
  for (const [normal, base, tip] of [
    [bow, -190, -235],
    [aft, -314, -300],
  ] as const) {
    const dz = normal[2] * 0.45;
    for (const side of [-1, 1]) {
      const x = side * 6;
      m.face(
        "trench",
        normal,
        [x, y(77), base + dz],
        [x + 8 * side, y(77), base + dz],
        [x + 3 * side, y(108), tip + dz],
        [x, y(108), tip + dz],
      );
      m.face(
        "stripe",
        normal,
        [0, y(77), base + dz],
        [side * 4, y(77), base + dz],
        [side * 3, y(108), tip + dz],
        [0, y(108), tip + dz],
      );
      if (m.level === 2) continue;
      for (let j = 0; j < 8; j++) {
        const t = (j + 0.25) / 8;
        const z = base + (tip - base) * t;
        const w = side * (7.5 - 4.95 * t);
        const h = 77 + 31 * t;
        m.face(
          j % 3 === 0 ? "window" : "ash",
          normal,
          [x, y(h), z + 2 * dz],
          [x + w, y(h), z + 2 * dz],
          [x + w, y(h + 1.15), z + ((tip - base) * 1.15) / 31 + 2 * dz],
          [x, y(h + 1.15), z + ((tip - base) * 1.15) / 31 + 2 * dz],
        );
      }
    }
    if (m.level < 2) {
      const z = normal === bow ? -111.75 : -345.25;
      for (let j = 0; j < 10; j++) {
        const x = -34 + j * 6.8;
        m.face(
          j === 0 || j === 9 ? "signal" : "window",
          normal,
          [x, y(50), z],
          [x + 4.4, y(50), z],
          [x + 4.4, y(52), z],
          [x, y(52), z],
        );
      }
    }
  }
  // Stepped instrument rafts and a row of flush roof plates avoid large unbroken
  // faces without depending on a texture atlas or view-dependent decals.
  if (m.level < 2) {
    for (const side of [-1, 1]) {
      m.tile("steel", y(138.2), side * 12, side * 27, -257, -237);
      for (let j = 0; j < 4; j++)
        m.tile("ash", y(138.4), side * 14, side * 25, -255 + 4 * j, -253 + 4 * j);
      for (let j = 0; j < 6; j++) {
        const x = side * (3 + j * 3.8);
        m.face(
          j === 1 ? "stripe" : "steel",
          up,
          [x, y(60.5), -132],
          [x + 3 * side, y(60.5), -132],
          [x + 3 * side, y(68.5), -163],
          [x, y(68.5), -163],
        );
      }
      for (let j = 0; j < 9; j++) {
        const z = -310 + j * 14;
        m.face(
          j % 4 === 0 ? "ash" : "steel",
          up,
          [side * 61, y(49.2), z],
          [side * 67, y(42.2), z],
          [side * 67, y(42.2), z + 10],
          [side * 61, y(49.2), z + 10],
        );
        m.face(
          j % 3 === 0 ? "stripe" : "ash",
          up,
          [side * 42, y(68.2), z],
          [side * 52, y(60.2), z],
          [side * 52, y(60.2), z + 11],
          [side * 42, y(68.2), z + 11],
        );
      }
    }
  }
  const windows = m.level === 2 ? 1 : 15;
  for (let i = 0; i < windows; i++) {
    const x = -36 + (72 * i) / windows;
    for (const [z, normal] of [
      [-217, bow],
      [-314, aft],
    ] as const)
      m.face(
        "window",
        normal,
        [x, y(125), z],
        [x + 61 / windows, y(125), z],
        [x + 61 / windows, y(128), z - normal[2] * 0.6],
        [x, y(128), z - normal[2] * 0.6],
      );
  }
  tier(m, "steel", [y(138), 10, -302, -239, 6], [y(146), 6, -292, -257, 4], "shell");
  m.tile("stripe", y(146.3), -4, 4, -285, -260);
}

/** @param m - Ventral service trunk. The circular docking collar terminates at
 * the attachment plane on every level. The concentric rings contain no centre singularity.
 */
export function keel(m: Plating): void {
  tier(m, "steel", [-29, 57, -332, 221, 30], [-44, 43, -298, 179, 25], "shell");
  tier(m, "ash", [-43, 42, -263, 132, 27], [-54, 34, -247, 118, 22], "ceramic");
  const n = m.level === 0 ? 32 : m.level === 1 ? 20 : 12;
  for (let i = 0; i < n; i++) {
    /** @param j - Clock sample. @param r - Drawing radius. @param y - Elevation. @returns Dock rim vertex. */
    const at = (j: number, r: number, y: number): Vec3 => [
      r * Math.cos((j * 2 * Math.PI) / n),
      y,
      r * Math.sin((j * 2 * Math.PI) / n) - 31,
    ];
    const normal: Vec3 = [
      Math.cos(((i + 0.5) * 2 * Math.PI) / n),
      0,
      Math.sin(((i + 0.5) * 2 * Math.PI) / n),
    ];
    m.face("steel", normal, at(i, 33, -54), at(i + 1, 33, -54), at(i + 1, 29, -66), at(i, 29, -66));
    m.face(
      i % 3 === 0 ? "stripe" : "ash",
      [0, -1, 0],
      at(i, 29, -66),
      at(i + 1, 29, -66),
      at(i + 1, 23, -66),
      at(i, 23, -66),
    );
    m.face(
      "trench",
      [0, -1, 0],
      at(i, 23, -66),
      at(i + 1, 23, -66),
      at(i + 1, 18, -66),
      at(i, 18, -66),
    );
    m.face(
      m.level < 2 && i % 4 === 0 ? "window" : "steel",
      [0, -1, 0],
      at(i, 18, -66),
      at(i + 1, 18, -66),
      at(i + 1, 15, -66),
      at(i, 15, -66),
    );
    m.face("ash", [0, -1, 0], at(i, 15, -66), at(i + 1, 15, -66), [0, -66, -31]);
  }
  for (const side of [-1, 1]) {
    m.tile("stripe", -54.25, side * 17, side * 26, -226, -66);
    m.tile("stripe", -54.25, side * 17, side * 26, 4, 91);
    if (m.level === 2) continue;
    for (let z = -220; z < 102; z += 13) {
      if (z > -70 && z < 6) continue;
      m.box("trench", [side * 9 - 5, -55, -0.5 + z], [side * 9 + 5, -53, 6 + z]);
      m.tile("steel", -55.2, side * 9 - 4, side * 9 + 4, z, z + 2);
    }
    for (let z = -308; z < 212; z += 26) {
      m.tile("steel", -32.2, side * 58, side * 54, z, z + 19);
    }
  }
}
