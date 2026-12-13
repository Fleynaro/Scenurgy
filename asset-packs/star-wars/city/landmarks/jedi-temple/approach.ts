import type { Vec3 } from "@scenurgy/contracts";
import { passageAttachment, type Socket } from "@scenurgy/levels-pack";
import { effigy } from "../../../levels/jedi-temple/halls/kit/masonry";
import { sides, type Piece } from "../../../levels/jedi-temple/halls/kit/stock";
import { batter } from "./masonry";
import { pavement, threshold, type Design } from "./controls";

/**
 * @param stairs - Origin on plaza below the portal. @param p - Validated metre design.
 * Each step owns its real flat tread, even in the skyline LOD. Side lanes and
 * centre share one bearing. A thin textile does not introduce collision bumps.
 */
function processionalSteps(stairs: Piece, p: Design) {
  const half = p.flightWidth / 2,
    edge = half + 10.4;
  const length = p.steps * p.tread,
    depth = 12,
    rest = 2.25;
  for (let i = 0; i < 3; i++) {
    const z = -depth - (3 - i) * length - (2 - i) * rest;
    const flight = stairs.child("flight" + String(i), "flight", [0, 0, z]);
    for (let j = 0; j < p.steps; j++) {
      const y = (i * p.steps + j + 1) * p.riser;
      const step = flight.child("step" + String(j), "riser", [0, 0, j * p.tread]);
      step.box("floor", -edge, edge, 0, y, 0, p.tread, "solid");
      if (p.lod === 2) continue;
      // Front edge at -Z: carry the stripe over each riser.
      const cloth = step.child("cloth", "runner"),
        w = p.runner / 2;
      cloth.tile("carpet", -w, w, -0.009, p.tread, y + 0.009);
      cloth.face(
        "carpet",
        [w, y - p.riser, -0.009],
        [-w, y - p.riser, -0.009],
        [-w, y + 0.009, -0.009],
        [w, y + 0.009, -0.009],
      );
      if (!p.lod)
        for (const sign of sides) {
          const band = step.child(sign > 0 ? "r" : "l", "inlay", [sign * (w + 0.09), 0, 0]);
          band.tile("gold", -0.026, 0.026, 0, p.tread, y + 0.009);
        }
    }
    const y = (i + 1) * p.steps * p.riser,
      d = i === 2 ? depth : rest;
    const landing = flight.child("rest", "landing", [0, 0, length]);
    landing.box("floor", -edge, edge, 0, y, 0, d, "solid");
    landing.child("cloth", "runner").tile("carpet", -p.runner / 2, p.runner / 2, 0, d, y + 0.009);
    for (const s of sides) {
      // Divider follows the analytic rise/run entirely outside the central lane.
      const cheek = flight.child(s < 0 ? "left" : "right", "cheek", [s * (half + 2.6), 0, 0]);
      const x = 2.6,
        a = i * p.steps * p.riser + 0.34,
        b = y + 0.34;
      cheek.face("stone", [-x, a, 0], [-x, b, length], [x, b, length], [x, a, 0], "solid");
      cheek.face("stone", [x, 0, 0], [-x, 0, 0], [-x, a, 0], [x, a, 0], "solid");
      cheek.face("wall", [x, 0, 0], [x, a, 0], [x, b, length], [x, 0, length], "solid");
      cheek.face("wall", [-x, 0, length], [-x, b, length], [-x, a, 0], [-x, 0, 0], "solid");
      cheek.box("stone", -x, x, y, b, length, length + (i < 2 ? rest : 0.74), "solid");
    }
  }
}

/** @param statue - Mount centred on the processional plinth. @param p - Design.
 * Reuse the Temple's existing hooded, robed architectural sculpture and proxy,
 * including sleeve and hood hit labels. No actor or character rig is installed. */
function guardian(statue: Piece, p: Design) {
  statue.child("base", "plinth").box("stone", -2.5, 2.5, 0, 0.45, -2.45, 2.45, "solid");
  batter(statue.child("die", "pier"), "inset", [2.32, 2.25, 0.45], [1.75, 1.65, 2.4], true, false);
  statue.child("sash", "inlay").box("bronze", -1.9, 1.9, 2.4, 2.61, -1.9, 1.9, "solid");
  statue.child("cap", "ledge").box("trim", -2.12, 2.12, 2.61, 2.94, -2.12, 2.12, "solid");
  effigy(statue.child("carving", "sculpture", [0, 2.94, 0], Math.PI), p.guardian);
  // A folded central stola and clasp join the two sleeves of the reused
  // votive sculpture. Keep the garment tangent to the flared mantle, so it
  // still reads as a carving when the director changes the statue height.
  if (p.lod !== 2) {
    const h = p.guardian;
    const cloth = statue.child("stola", "robe", [0, 2.94, 0]);
    const a: Vec3 = [-0.062 * h, 0.34 * h, -0.16 * h],
      b: Vec3 = [0.062 * h, 0.34 * h, -0.16 * h];
    const c: Vec3 = [0.106 * h, 0.72 * h, -0.162 * h],
      d: Vec3 = [-0.106 * h, 0.72 * h, -0.162 * h];
    cloth.face("gold", b, a, d, c);
    cloth.face("gold", a, b, [0, 0.23 * h, -0.173 * h]);
    cloth
      .child("clasp", "collar")
      .box("bronze", -0.14 * h, 0.14 * h, 0.59 * h, 0.66 * h, -0.194 * h, -0.1 * h);
  }
  if (p.lod === 0)
    for (let j = -1; j <= 1; j++) {
      const x = j * 0.82;
      const flute = statue.child("carve" + String(j), "flute");
      flute.face(
        "bronze",
        [x + 0.047, 0.45, -2.28],
        [x - 0.047, 0.45, -2.28],
        [x - 0.047, 2.4, -1.68],
        [x + 0.047, 2.4, -1.68],
      );
    }
}

/** @param gate - Local floor centre, +Z toward the interior.
 * @param p - Independent aperture and fabric parameters.
 * Two jambs and a lintel preserve an unobstructed human-scale sleeve, not a dark decal. */
function vestibule(gate: Piece, p: Design) {
  const w = p.portalWidth / 2,
    h = p.portalHeight,
    d = p.sleeve;
  gate.child("paving", "pavement").box("floor", -w, w, -0.32, 0, 0, d, "solid");
  gate.child("beam", "lintel").box("inset", -w, w, h, h + 0.48, 0, d, "solid");
  gate.child("transom", "transom").box("bronze", -w, w, h + 0.48, 14.5, 0, 1.1, "solid");
  for (const side of sides) {
    const jamb = gate.child(side < 0 ? "l" : "r", "jamb", [side * w, 0, 0]);
    jamb
      .child("reveal", "wall", [side * 0.24, 0, 0])
      .box("stone", -0.24, 0.24, -0.3, h + 0.48, 0, d, "solid");
    const width = (9.85 - w) / 2;
    jamb
      .child("stone", "pier", [side * width, 0, 0])
      .box("inset", -width, width, 0, 14.5, 0.4, 2.6, "solid");
    for (let i = 0; i < 2; i++) {
      const pilaster = jamb.child("p" + String(i), "pier", [side * width * (i + 0.5), 0, 0]);
      pilaster.box("inset", -width * 0.47, width * 0.47, 0.4, 14, -0.95, 0.44, "solid");
      pilaster
        .child("coping", "capital")
        .box("stone", -width * 0.49, width * 0.49, 13.2, 14.5, -1.8, 0.42, "solid");
      const fixture = pilaster.child("sconce", "sconce", [0, 12.4, -1.27]);
      fixture.box("gold", -0.56, 0.56, 0.31, 0.8, -0.56, 0.56);
      fixture.child("bulb", "lamp").box("light", -0.38, 0.38, 0.11, 0.31, -0.38, 0.38);
      if (!p.lod) {
        for (const sign of sides) {
          const x = width * 0.39 * sign;
          const line = pilaster.child(sign > 0 ? "right" : "left", "inlay");
          line.face("bronze", [x, 8, -0.98], [0, 6.5, -0.98], [0, 6.66, -0.98], [x, 8.16, -0.98]);
        }
        pilaster
          .child("base", "ledge")
          .box("bronze", -width * 0.47, width * 0.47, 0, 0.56, -1.13, 0.42);
      }
    }
    jamb
      .child("light", "lamp", [side * 0.106, 0, 0])
      .box("light", -0.06, 0.06, 0.14, h + 0.3, -0.05, 0);
    jamb
      .child("band", "rib", [side * 0.32, 0, 0])
      .box("gold", -0.088, 0.088, 0, h + 3.4, -0.08, 0.05);
  }
  gate.child("cap", "lintel").box("wall", -9.85, 9.85, 14.5, 18, -0.38, 3, "solid");
  gate.child("drape", "banner").box("banner", -w, w, 14.6, 18, -0.42, -0.36);
  for (let j = 0; j < 4; j++) {
    const light = gate.child("roofLight" + String(j), "lamp");
    light.tile("light", -w * 0.7, w * 0.7, (d * j) / 4 + 0.45, (d * j) / 4 + 0.8, h - 0.002);
  }
}

/** @param shell - Placed site. @param p - Admitted settings.
 * @returns Public approach and internal mating socket. Each SDK port is
 * expressed relative to its semantic owner, not in translated scene metres. */
export function approach(shell: Piece, p: Design) {
  const { front, floor } = threshold(p);
  const entry = shell.child("gate", "frame", [0, floor, front]);
  processionalSteps(shell.child("procession", "flight", [0, pavement, front]), p);
  vestibule(entry, p);
  for (const s of sides)
    guardian(
      entry.child(s < 0 ? "left" : "right", "sculpture", [s * (p.flightWidth / 2 + 2.6), 0, -8.6]),
      p,
    );
  // Fill the gap between the fixed-width portal and the variable facade
  // with independently angled stone returns. A large building may not
  // expose sky around a human-scale doorway just because the pillars moved.
  const edge = p.width * 0.016;
  for (const s of sides) {
    const jamb = entry.child(s < 0 ? "returnL" : "returnR", "wall", [s * 9.85, 0, 0]);
    const end = (edge - 9.85) * s;
    jamb.face(
      "stone",
      [0, -floor + pavement, 0],
      [end, -floor + pavement, 1],
      [end, 18, 1],
      [0, 18, 0],
      "solid",
    );
    const side = jamb.child("cheek", "pier", [s * 3.65, 0, -0.45]);
    batter(side, "inset", [3.8, 1.7, -floor + pavement], [2.1, 0.66, 14.1], true);
    if (p.lod !== 2) {
      for (const line of sides) {
        const flute = side.child(line === 1 ? "a" : "b", "rib", [line * 0.56, 0, 0]);
        flute.face(
          "gold",
          [-0.13, 0, -2.11],
          [0.13, 0, -2.11],
          [0.13, 12.8, -0.86],
          [-0.13, 12.8, -0.86],
        );
      }
    }
  }
  const opening = { width: p.portalWidth, height: p.portalHeight, profile: "square" } as const;
  const entrance: Socket = { ...opening, via: "temple.approach", at: entry.at, yaw: -Math.PI / 2 };
  const socket: Socket = {
    ...opening,
    via: "temple.interior",
    at: entry.point([0, 0, p.sleeve]),
    yaw: Math.PI / 2,
  };
  for (const [port, z] of [
    [entrance, 0],
    [socket, p.sleeve],
  ] as const) {
    shell.w.attachments.push(passageAttachment(entry.id, port.via, { ...port, at: [0, 0, z] }));
  }
  return { entrance, socket };
}
