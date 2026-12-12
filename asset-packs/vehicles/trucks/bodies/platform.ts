import { railX } from "../chassis/running-gear";
import type { Bed } from "./frame";
import { flank, sides } from "./frame";
import { load } from "./cargo";

/** @param b - Unit drawing. @param floor - Width of the lower deck in metres.
 * Even a curved hopper rides on straight sills. The two subframe rails join
 * the chassis to the 40 mm wear plate. A tipper keeps the hinge fixed and
 * pivots the plate, its cleats and the selected load as one rigid assembly. */
export function platform(b: Bed, floor: number) {
  const { L, p, d } = b;
  const open = ["flatbed", "dropside", "logging"].includes(d.bodyKind);
  const exposed = open || ["carrier", "tow", "dump", "crane"].includes(d.bodyKind);
  const moving = d.bodyKind === "dump" || d.bodyKind === "tow";
  const skin = !exposed
    ? "body"
    : p.deckFinish === "timber"
      ? "wood"
      : p.deckFinish === "paint"
        ? "body"
        : p.deckFinish === "rubber"
          ? "rubber"
          : "steel";
  b.box("deck", "Deck", skin, [0, -0.02, L / 2], [floor, 0.04, L]);
  if (exposed) {
    // Battens are only a few millimetres deep, so distant cameras can use
    // the continuous sheet. Keep the load datum on their upper surface.
    const pitch = floor / p.deckPlanks;
    for (let i = 0; i < p.deckPlanks; i++)
      b.box(
        "deck.strip" + String(i),
        "FloorStrip",
        skin,
        [(i + 0.5) * pitch - floor / 2, 0, L / 2],
        [pitch - 0.006, 0.009, L - 0.01],
        1,
      );
  }
  const n = Math.max(3, Math.ceil(L / 0.72));
  for (let i = 0; i < n; i++) {
    const z = ((i + 0.5) * L) / n;
    b.box(
      "deck.cross" + String(i),
      "Support",
      "frame",
      [0, -0.072, z],
      [floor - 0.04, 0.062, 0.08],
      i % 2 ? 1 : 0,
    );
  }
  for (const e of sides) {
    const id = "deck." + flank(e),
      x = (e * floor) / 2;
    b.box(id, "Rail", "body", [x - 0.024 * e, -0.08, L / 2], [0.049, 0.112, L]);
    b.box(id + ".edge", "Trim", "steel", [x, -0.126, L / 2], [0.014, 0.02, L], 1);
    // Seat the 100 mm subframe on the chassis flange, independent of
    // body width and hopper taper. Its upper face meets the deck underside
    // at deck + 140 mm - 40 mm. Both sills stay fixed when the bed tips.
    b.t.box(
      "body." + id + ".sill",
      "Rail",
      "frame",
      [e * railX(b.t), d.deck + 0.05, -d.length + L / 2],
      [0.1, 0.1, L],
    );
    for (let i = 0; i < p.markerCount; i++) {
      const z = ((i + 0.5) * L) / p.markerCount;
      b.add(
        id + ".lamp" + String(i),
        "Light",
        [x, -0.075, z],
        ["amber", "rubber"],
        (m) => {
          b.block(m, "rubber", [x + e * 0.01, -0.075, z], [0.021, 0.059, 0.123]);
          b.block(m, "amber", [x + e * 0.021, -0.075, z], [0.01, 0.041, 0.098]);
        },
        1,
      );
    }
    if (open)
      for (let i = 0; i < p.bedLoops; i++) {
        const z = ((i + 0.2) * L) / p.bedLoops;
        b.add(
          id + ".loop" + String(i),
          "TieRing",
          [x, -0.11, z],
          ["chrome"],
          (m) => {
            // A U-bolt goes into the rail at two points, with the bight exposed.
            const a = b.point([x + 0.032 * e, -0.15, z - 0.034]),
              c = b.point([x + 0.032 * e, -0.15, z + 0.034]);
            m.rod("chrome", a, c, 0.008, 6);
            m.rod("chrome", a, b.point([x, -0.094, z - 0.034]), 0.008, 6);
            m.rod("chrome", c, b.point([x, -0.094, z + 0.034]), 0.008, 6);
          },
          0,
        );
      }
  }
  if (moving) hoist(b, floor);
}

/** @param b - Raised or stowed platform. @param floor - Hinge span reference.
 * Draw the telescopic actuator between a fixed lower shoe and a transformed
 * trunnion. Horizontal offset prevents a zero-length cylinder when stowed. */
function hoist(b: Bed, floor: number) {
  const { d, L, t } = b;
  t.add("body.hinge", "Pivot", [0, d.deck + 0.11, -d.length], ["gunmetal"], (m) => {
    m.rod(
      "gunmetal",
      [-floor * 0.46, d.deck + 0.11, -d.length],
      [floor * 0.46, d.deck + 0.11, -d.length],
      0.063,
      m.level === 0 ? 20 : 8,
    );
  });
  for (const side of sides) {
    const x = side * railX(t),
      foot = [x, d.deck + 0.028, -d.length + 0.28 * L] as const;
    const top = b.point([x, -0.047, L * 0.71]);
    // Keep roughly two fifths of the visible ram in the painted sleeve.
    const mid = [x, top[1] * 0.43 + foot[1] * 0.57, top[2] * 0.43 + foot[2] * 0.57] as const;
    t.add("body.hinge." + flank(side), "Cylinder", foot, ["chrome", "gear"], (m) => {
      m.rod("gear", foot, mid, 0.081, m.level === 0 ? 20 : 8);
      m.rod("chrome", mid, top, 0.055, m.level === 0 ? 18 : 8);
    });
  }
}

/** @param b - Open platform. A common free-rectangle solver covers straight
 * boards, a bare bed and bunks for long round goods. */
export function openBed(b: Bed) {
  const { p, W, X, H, L, d } = b;
  if (p.headboard !== "none") {
    const h = H * (0.15 + 0.0085 * p.headboardHeight);
    b.group("shield", "Headboard", [0, 0, L - 0.04]);
    for (const i of sides)
      b.box(
        "shield." + flank(i),
        "Stake",
        "frame",
        [i * (X - 0.06), h / 2, L - 0.04],
        [0.083, h, 0.08],
      );
    if (p.headboard === "solid")
      b.box("shield.plate", "Panel", "body", [0, h / 2, L - 0.04], [W - 0.18, h, 0.05]);
    else {
      const n = Math.max(2, Math.round(h / 0.18));
      for (let i = 0; i < n; i++)
        b.box(
          "shield.slip" + String(i),
          "Rail",
          "steel",
          [0, h * (1 - (i + 0.5) / n), L - 0.04],
          [W - 0.1, Math.min(0.08, (h / n) * 0.47), 0.045],
          i % 2 ? 1 : 2,
        );
    }
  }
  let y = 0.005;
  if (d.bodyKind === "dropside") boards(b);
  if (d.bodyKind === "logging") {
    // The bolster top is the log contact, independent of stake height.
    const h = (p.stakeHeight * H) / 100;
    y = 0.112;
    for (let i = 0; i < p.stakePairs; i++) {
      const z = 0.14 + ((L - 0.28) * i) / (p.stakePairs - 1),
        id = "bolster" + String(i);
      b.box(id, "Bolster", "gear", [0, 0.056, z], [W, 0.112, 0.11]);
      for (const e of sides) {
        const k = id + "." + flank(e),
          x = e * (X - 0.055);
        b.box(k, "Stake", "body", [x, h / 2 + 0.056, z], [0.082, h, 0.094]);
        b.box(k + ".collar", "Casting", "gunmetal", [x, 0.153, z], [0.106, 0.17, 0.12], 1);
        b.box(k + ".tip", "Reflector", "amber", [x, h + 0.022, z], [0.09, 0.05, 0.102], 1);
      }
    }
  }
  load(b, { key: "load", y, start: 0.094, length: L - 0.208, width: W - 0.253, height: H - y });
}

/** @param b - Open deck with fold-down side boards. Bay count is independent
 * of slat count. Seams on a raised side continue across the tailgate. */
function boards(b: Bed) {
  const { p, H, X, L, W } = b,
    h = Math.min(H, p.sideHeight),
    n = p.sidePanels,
    step = (L - 0.1) / n;
  const wood = p.timberBoards,
    finish = wood ? "wood" : "body";
  for (const e of sides) {
    const x = e * (X - 0.037);
    for (let i = 0; i < n; i++) {
      const q = (i + 0.5) * step + 0.032,
        id = flank(e) + "Bay" + String(i);
      b.box(id, "Board", finish, [x, h / 2, q], [0.042, h, step - 0.012]);
      for (let j = 0; j < p.sideSlats; j++)
        b.box(
          id + ".slat" + String(j),
          "Panel",
          finish,
          [x + e * 0.022, (h * (j + 0.5)) / p.sideSlats, q],
          [0.019, h / p.sideSlats - 0.012, step - 0.018],
          1,
        );
      for (const a of sides)
        b.rod(
          id + ".hinge" + flank(a),
          "Hinge",
          "gunmetal",
          [x + e * 0.043, 0, q + step * (a * 0.29 - 0.094)],
          [x + e * 0.043, 0, q + step * (a * 0.29 + 0.094)],
          0.021,
          0,
        );
    }
    for (let i = 0; i <= n; i++) {
      const q = 0.032 + i * step,
        id = flank(e) + "Stake" + String(i);
      b.box(id, "Stake", "steel", [x, h / 2, q], [0.086, h + 0.038, 0.055]);
      b.box(id + ".tab", "Handle", "gear", [x + e * 0.05, h * 0.79, q], [0.022, 0.084, 0.039], 0);
    }
    b.box(flank(e) + "Capping", "Rail", "steel", [x, h, L / 2], [0.081, 0.032, L]);
  }
  b.box("back", "Tailgate", finish, [0, h / 2, 0.025], [W - 0.13, h, 0.047]);
  for (let j = 0; j < p.sideSlats; j++)
    b.box(
      "back.slat" + String(j),
      "Panel",
      finish,
      [0, (h * (j + 0.5)) / p.sideSlats, 0],
      [W - 0.14, h / p.sideSlats - 0.012, 0.024],
      1,
    );
  for (const e of sides)
    b.box(
      "back." + flank(e),
      "Brace",
      "steel",
      [e * W * 0.31, h / 2, -0.016],
      [0.052, h, 0.036],
      1,
    );
}

/** @param b - Open transporter or recovery deck. Reuse the same identified
 * load algorithm on each storey. An empty request leaves every ramp visible. */
export function carrier(b: Bed) {
  const { p, W, X, H, L, d } = b;
  const tow = d.bodyKind === "tow",
    upper = !tow && p.carrierUpper;
  const z = upper ? H * 0.51 : H;
  // A single-tier transporter has kerb rails beside the ramps. Only the
  // double deck needs tall uprights and diagonal load-bearing trusses.
  if (!tow && !upper && p.carrierRails)
    for (const e of sides)
      b.box(
        flank(e) + "Guard",
        "Rail",
        "frame",
        [e * (X - 0.043), 0.092, L / 2],
        [0.056, 0.184, L],
      );
  if (upper)
    for (const e of sides) {
      const x = e * (X - 0.043),
        side = flank(e);
      for (let i = 0; i < p.carrierTrusses; i++) {
        const q = 0.06 + ((L - 0.12) * i) / (p.carrierTrusses - 1);
        b.box(side + "Post" + String(i), "Stake", "body", [x, z / 2, q], [0.08, z, 0.09]);
        if (i > 0)
          b.beam(
            side + "Brace" + String(i),
            "Brace",
            "steel",
            [x, 0, q - (0.54 * (L - 0.12)) / (p.carrierTrusses - 1)],
            [x, z, q],
            0.048,
            0.06,
            1,
          );
      }
      if (p.carrierRails) b.box(side + "Guard", "Rail", "frame", [x, z, L / 2], [0.056, 0.061, L]);
    }
  for (let tier = 0; tier <= (upper ? 1 : 0); tier++) {
    const y = tier * z,
      id = "tier" + String(tier);
    b.group(id, "Deck", [0, y, 0]);
    for (const e of sides) {
      const x = e * X * 0.55,
        k = id + "." + flank(e);
      b.box(k, "Ramp", "steel", [x, y + 0.029, L / 2], [W * 0.276, 0.06, L]);
      const n = Math.round(L / 0.14);
      for (let j = 0; j < n; j++)
        b.box(
          k + ".tread" + String(j),
          "Rib",
          "gunmetal",
          [x, y + 0.06, ((j + 0.5) * L) / n],
          [W * 0.2, 0.008, 0.036],
          0,
        );
    }
    if (tier > 0) {
      for (let j = 0; j < p.carrierTrusses; j++)
        b.box(
          id + ".cross" + String(j),
          "Support",
          "body",
          [0, y - 0.027, 0.06 + ((L - 0.12) * j) / (p.carrierTrusses - 1)],
          [W, 0.071, 0.09],
        );
    }
    const reserved = tow && p.towWinch ? 0.36 : 0.05;
    load(b, {
      key: id + ".load",
      y: y + 0.063,
      start: 0.05,
      length: L - 0.05 - reserved,
      width: W - 0.205,
      height: z - 0.15,
    });
  }
  if (tow && p.towWinch) {
    b.box("winch", "Winch", "gear", [0, 0.088, L - 0.17], [W * 0.48, 0.177, 0.26]);
    b.rod(
      "winch.drum",
      "Reel",
      "steel",
      [-0.13 * W, 0.185, L - 0.2],
      [0.13 * W, 0.185, L - 0.2],
      0.111,
    );
    for (let j = 0; j < 8; j++)
      b.rod(
        "winch.turn" + String(j),
        "Cable",
        "gunmetal",
        [(j - 4) * 0.027, 0.185, L - 0.2],
        [(j - 3.3) * 0.027, 0.185, L - 0.2],
        0.114,
        0,
      );
  }
}
