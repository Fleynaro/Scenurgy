import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import {
  station,
  glassModule,
  grip,
  annunciator,
  type CabinSink,
} from "../../shared/rebel-cockpit-hardware";
import type { Frame } from "./frames";
import type { Put } from "./surfaces";

/** T-65 flight director. Squadrons' two tall tubes sit in a raked central
 * casting; its outboard scopes are raised on separate trunnions. Console
 * co-ordinates fit the existing 1.108 m coaming, independently of seat travel. */
export function redFiveStation(f: Frame, put: Put, q: GalleryGeometryQuality) {
  const at = (x: number, y: number, z: number) => f.point(-x, y, z),
    hi = q === "high" || q === "ultra";
  const roles = {
    panel: "console",
    screen: "screen",
    control: "stick",
    trim: "bezel",
    lamp: "screen",
  } as const;
  const stock = {
    shell: "stationCasting",
    edge: "plate",
    rubber: "bellows",
    trim: "gold",
    lens: "smokedGlass",
    lamp: "amber",
    etched: "plate",
  } as const;
  const emit: CabinSink = (id, host, role, coat, pos, draw, through = 1) =>
    put(
      id,
      roles[role],
      host,
      pos,
      coat === "lamp"
        ? id.endsWith("boost")
          ? "cyan"
          : id.endsWith("threat")
            ? "redLight"
            : "amber"
        : stock[coat],
      draw,
      role === "trim" ||
        (id.startsWith("service.") && id.split(".").length > 2 && !id.endsWith(".shield"))
        ? 0
        : through,
    );
  const mid = at(0, 0.27, 0.895);
  emit("avionics", "bath", "panel", "shell", mid, (m) => {
    // A crossbeam and two return flanges carry the trays; lower middle is
    // left hollow for the pilot's knees, rather than a solid flat wall.
    m.box(at(0, 0.442, 0.868), [0.78, 0.054, 0.157], 0.14);
    for (const s of [-1, 1]) {
      m.box(at(s * 0.284, 0.26, 0.893), [0.064, 0.36, 0.15], 0.16);
      m.tube(
        at(s * 0.32, 0.421, 0.885),
        at(s * 0.454, 0.479, 0.827),
        0.024,
        0.018,
        m.n(hi ? 20 : 12, 8, 4),
      );
    }
  });
  // Aspect ratios vary deliberately: broad open radar, portrait CRTs for
  // target and energy; the separate starboard glass shows own-ship systems.
  glassModule(
    emit,
    "radar",
    "avionics",
    station(at(-0.421, 0.526, 0.759), 0.12, 0.14),
    0.125,
    0.125,
    q,
    true,
  );
  glassModule(emit, "energy", "avionics", station(at(0.121, 0.257, 0.794), 0.2), 0.178, 0.245, q);
  glassModule(emit, "target", "avionics", station(at(-0.113, 0.257, 0.794), 0.2), 0.178, 0.245, q);
  const gauge = station(at(0.418, 0.514, 0.794), 0.12, -0.13);
  glassModule(emit, "systems", "avionics", gauge, 0.089, 0.089, q, true);
  annunciator(emit, "avionics", "damage", station(at(0.207, 0.451, 0.778)), 0.0125);
  annunciator(emit, "avionics", "threat", station(at(0.081, 0.45, 0.784)), 0.0135);
  annunciator(emit, "avionics", "boost", station(at(-0.157, 0.45, 0.784)), 0.014);
  for (const s of [-1, 1]) {
    const id = s < 0 ? "port" : "starboard",
      deck = station(at(s * 0.435, 0.135, 0.264), 1.01, s * 1.14);
    emit("service." + id, "bath", "panel", "rubber", deck.c, (m) => {
      m.box(deck.c, [0.134, 0.16, 0.63]);
      for (let i = 0; i < 6; i++)
        m.tube(
          at(s * 0.477, 0.207, 0.04 + i * 0.078),
          at(s * 0.441, 0.217, 0.04 + i * 0.078),
          0.008,
          0.007,
          8,
        );
    });
    emit(
      "avionics." + id + ".index",
      "avionics",
      "trim",
      "trim",
      at(s * 0.2, 0.427, 0.79),
      (m) => {
        for (let i = 0; i < 8; i++) {
          const x = s * (0.046 + i * 0.032);
          m.box(at(x, 0.426, 0.785), [0.022, 0.003, 0.003]);
          if (hi) m.box(at(x - 0.008, 0.433, 0.785), [0.002, 0.007, 0.003]);
        }
      },
      0,
    );
  }
  // These folded triangular cheek plates are part of the T-65 casting,
  // not a pair of cloned Y-wing panel banks. Each carries different hardware.
  for (const s of [-1, 1]) {
    const face = (t: number, y: number, d = 0) =>
      at(s * (0.29 + 0.221 * t - d * 0.72), y, 0.853 - 0.49 * t - d * 0.51);
    const normal: Vec3 = [s * 0.911, 0, -0.413],
      host = s < 0 ? "service.port" : "service.starboard";
    const draw = (
      name: string,
      role: "panel" | "trim",
      coat: "shell" | "edge" | "trim" | "rubber" | "etched",
      fn: Parameters<CabinSink>[5],
    ) => emit(host + "." + name, host, role, coat, face(0.5, 0.2), fn, 1);
    draw("shield", "panel", "shell", (m) => {
      m.sheet(normal, face(0, -0.008), face(1, -0.008), face(1, 0.25), face(0.68, 0.37));
      m.sheet(normal, face(0, -0.008), face(0.68, 0.37), face(0, 0.428));
      m.tube(face(0, 0.428, 0.003), face(0.68, 0.37, 0.003), 0.011, 0.008, m.n(hi ? 18 : 12, 8, 4));
      m.tube(face(0.68, 0.37, 0.003), face(1, 0.25, 0.003), 0.008, 0.008, m.n(hi ? 18 : 12, 8, 4));
    });
    draw("inner-lip", "trim", "trim", (m) => {
      m.tube(face(0, 0.417, 0.004), face(0.68, 0.358, 0.004), 0.0025, 0.0025, 8);
      m.tube(face(0.68, 0.358, 0.004), face(0.97, 0.246, 0.004), 0.0025, 0.0025, 8);
      for (const [t, h] of [
        [0.06, 0.371],
        [0.96, 0.204],
        [0.07, 0.022],
        [0.9, 0.024],
      ] as const)
        m.tube(face(t, h, 0.003), face(t, h, 0.008), 0.006, 0.005, 10);
    });
    if (s < 0) {
      draw("breaker-wells", "trim", "rubber", (m) => {
        for (let i = 0; i < 5; i++) {
          const t = 0.07 + i * 0.1;
          m.sheet(
            normal,
            face(t, 0.299, 0.002),
            face(t + 0.077, 0.299, 0.002),
            face(t + 0.077, 0.346, 0.002),
            face(t, 0.346, 0.002),
          );
        }
        m.sheet(
          normal,
          face(0.07, 0.207, 0.002),
          face(0.81, 0.207, 0.002),
          face(0.81, 0.258, 0.002),
          face(0.07, 0.258, 0.002),
        );
      });
      draw("rockers", "trim", "etched", (m) => {
        for (let i = 0; i < 5; i++) {
          const t = 0.078 + i * 0.1;
          m.sheet(
            normal,
            face(t, 0.309, 0.007),
            face(t + 0.059, 0.309, 0.007),
            face(t + 0.059, 0.338, 0.013),
            face(t, 0.338, 0.013),
          );
        }
        for (let j = 0; j < 15; j++) {
          const t = 0.09 + j * 0.046;
          m.tube(
            face(t, 0.216, 0.005),
            face(t, 0.233 + (j % 3 === 0 ? 0.013 : 0), 0.005),
            0.0014,
            0.0014,
            6,
          );
        }
      });
    } else {
      draw("rotary", "trim", "rubber", (m) => {
        for (let i = 0; i < 3; i++) {
          const t = 0.17 + i * 0.27;
          m.tube(
            face(t, 0.256, 0.004),
            face(t, 0.256, 0.018),
            0.029,
            0.025,
            m.n(hi ? 24 : 12, 8, 4),
          );
          for (let j = 0; j < 9; j++) {
            const a = (j * Math.PI) / 6;
            m.tube(
              face(t + 0.069 * Math.cos(a), 0.256 + 0.037 * Math.sin(a), 0.005),
              face(t + 0.069 * Math.cos(a), 0.256 + 0.037 * Math.sin(a), 0.008),
              0.0018,
              0.0018,
              6,
            );
          }
        }
      });
      draw("rotary-nicks", "trim", "etched", (m) => {
        for (let i = 0; i < 3; i++) {
          const t = 0.17 + i * 0.27;
          m.tube(face(t, 0.25, 0.02), face(t + 0.02, 0.274, 0.02), 0.002, 0.002, 6);
        }
      });
    }
  }
  emit(
    "avionics.cabling",
    "avionics",
    "trim",
    "rubber",
    at(0.32, 0.08, 0.834),
    (m) => {
      for (let i = 0; i < 4; i++) {
        const x = 0.23 + i * 0.017;
        m.tube(at(x, 0.13, 0.887), at(x, 0.064, 0.847), 0.006, 0.006, 8);
        m.tube(at(x, 0.064, 0.847), at(0.36 + i * 0.014, 0.023, 0.8), 0.006, 0.006, 8);
      }
    },
    0,
  );
  const hand: Vec3 = at(0, 0.09, 0.309);
  grip(emit, "bath", at(0, -0.346, 0.402), hand, at(0, 0.193, 0.287), 0.041, q);
  grip(
    emit,
    "bath",
    at(-0.413, 0.237, 0.02),
    at(-0.395, 0.285, 0.04),
    at(-0.391, 0.335, 0.127),
    0.033,
    q,
    true,
  );
}
