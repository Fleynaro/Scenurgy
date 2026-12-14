import { block, slab, arc, medallion, type Point, type Profile } from "../../shared/profiles";
import type { Finish, Role } from "../identity";
import type { WalkInParams } from "./settings";
import type { ConsoleStock } from "./shape";

/** A trapezoidal face uses u=-.5…+.5 and v=0…1 across its inner and outer
 * chords. Project every trim and diagram onto that plane. The raised strokes
 * are a few millimetres high and never extend into the operator well. */
export function face(
  d: ConsoleStock,
  p: WalkInParams,
  name: string,
  alternate: boolean,
  project: (cut: Profile) => Profile,
) {
  const add = (id: string, role: Role, tint: Finish, cut: Profile, last: 0 | 1 | 2 = 2) => {
    d.add(name + "." + id, role, tint, project(cut), { last });
  };
  const tile = (
    id: string,
    role: Role,
    tint: Finish,
    u: number,
    v: number,
    w: number,
    h: number,
    z: number,
    last: 0 | 1 | 2 = 1,
  ) => {
    add(id, role, tint, block(u, v, z / 2, w, h, z + 0.0002), last);
  };
  const corners = (inset: number): Point[] => {
    const a = 0.5 - inset,
      b = inset,
      c = 1 - inset,
      r = p.bevel;
    return [
      [-a + r, b],
      [a - r, b],
      [a, b + r],
      [a, c - r],
      [a - r, c],
      [-a + r, c],
      [-a, c - r],
      [-a, b + r],
    ];
  };
  add("rim", "edge", "trim", slab(corners(0.008), -0.0003, 0.004));
  add("glass", "panel", "shadow", slab(corners(p.reveal), 0.003, 0.006));
  // Every first-surface motif has its own stable ID. Lower resolutions retain
  // the face and two colour fields, not a blank shell or phantom actuators.
  if (alternate) {
    tile("readout", "readout", "lamp", -0.175, 0.78, 0.416, 0.174, 0.008, 2);
    tile("inner", "panel", "shadow", -0.175, 0.78, 0.376, 0.147, 0.009);
    for (let i = 0; i < 6; i++)
      tile(
        "key" + String(i),
        "key",
        i < 3 ? "lamp" : "warm",
        0.156 + (i % 3) * 0.093,
        0.743 + Math.floor(i / 3) * 0.091,
        0.068,
        0.054,
        0.012,
        1,
      );
    add("hub", "dial", "lamp", medallion(0, 0.49, 0.1, 0.071, 0.005, 0.009));
    add("pupil", "light", "warm", medallion(0, 0.49, 0.06, 0.042, 0.008, 0.011), 1);
    const n = p.traces * 2;
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * Math.PI) / n;
      add(
        "sector" + String(i),
        "strip",
        "blue",
        arc("front", [0, 0.49], [0.239, 0.152], [a - 1 / n, a + 1 / n], 0.627, 0.005, 0.01, 4),
        1,
      );
    }
    tile("report", "strip", "lamp", 0.073, 0.231, 0.508, 0.114, 0.008, 2);
    tile("cut", "strip", "shadow", 0.073, 0.232, 0.429, 0.069, 0.009);
    for (let i = 0; i < p.keys; i++)
      tile(
        "tick" + String(i),
        "strip",
        "mark",
        -0.327,
        0.163 + (i * 0.189) / p.keys,
        0.101,
        0.101 / p.keys,
        0.011,
        0,
      );
    for (let i = 0; i < p.traces; i++)
      tile(
        "trace" + String(i),
        "strip",
        "blue",
        -0.192,
        0.742 + (i * 0.096) / p.traces,
        0.227 + 0.051 * Math.cos(i),
        0.053 / p.traces,
        0.012,
        0,
      );
  } else {
    add("dial", "dial", "blue", medallion(0, 0.775, 0.128, 0.105, 0.005, 0.009));
    add("dial.face", "panel", "shadow", medallion(0, 0.775, 0.102, 0.087, 0.008, 0.01), 1);
    tile("dial.needle", "strip", "mark", 0.003, 0.775, 0.039, 0.111, 0.012, 1);
    for (let i = 0; i < p.traces; i++) {
      const a = (i * 2 * Math.PI) / p.traces;
      add(
        "dial.tick" + String(i),
        "strip",
        "mark",
        arc("front", [0, 0.775], [0.142, 0.12], [a - 0.058, a + 0.058], 0.829, 0.005, 0.013, 4),
        0,
      );
    }
    for (const hand of [-1, 1]) {
      const id = hand < 0 ? "a" : "b",
        x = hand * 0.287;
      tile(id + ".status", "readout", "lamp", x, 0.766, 0.218, 0.118, 0.008, 1);
      tile(id + ".mask", "strip", "shadow", x, 0.773, 0.183, 0.067, 0.01, 0);
      tile(id + ".readout", "readout", "mark", hand * 0.203, 0.146, 0.335, 0.054, 0.01, 1);
      tile(id + ".dashes", "strip", "warm", hand * 0.281, 0.239, 0.141, 0.024, 0.009, 0);
    }
    tile("keyboard", "panel", "lamp", 0, 0.461, 0.747, 0.203, 0.008, 2);
    tile("inner", "panel", "shadow", 0, 0.461, 0.724, 0.176, 0.009, 1);
    for (let i = 0; i < p.keys; i++) {
      const w = 0.686 / p.keys,
        x = w * (i - (p.keys - 1) / 2),
        id = "key" + String(i);
      tile(id, "key", "blue", x, 0.461, w * 0.53, 0.124, 0.012, 1);
      tile(id + ".mark", "strip", "mark", x, 0.483, w * 0.293, 0.049, 0.013, 0);
      tile(id + ".led", "light", "lamp", x, 0.366, w * 0.379, 0.033, 0.013, 0);
    }
  }
}
