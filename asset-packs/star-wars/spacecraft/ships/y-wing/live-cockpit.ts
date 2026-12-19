import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { sub, add, mul, mid } from "../../shared/sheet-metal";
import {
  station,
  glassModule,
  grip,
  annunciator,
  type CabinSink,
} from "../../shared/rebel-cockpit-hardware";
import type { Frame, Put } from "./frame";

/** Gold Leader's long command pod: one landscape scope in the central cube,
 * comb repeater atop it, two sidecar instruments and a conspicuous flexible
 * loom, as seen in the Squadrons BTL-A4. Reuses the actual side banks and
 * the fuselage stern eye reference, not the T-65 sketch. */
export function goldLeaderStation(f: Frame, put: Put, q: GalleryGeometryQuality) {
  const at = (x: number, y: number, z: number) => f.at(-x, y, z),
    hi = q === "high" || q === "ultra";
  const roles = {
    panel: "panel",
    screen: "instrument",
    control: "control",
    trim: "frame",
    lamp: "lamp",
  } as const;
  const stock = {
    shell: "stationCasting",
    edge: "steel",
    rubber: "bellows",
    trim: "copper",
    lens: "smokedGlass",
    lamp: "amber",
    etched: "ivory",
  } as const;
  const emit: CabinSink = (id, host, role, coat, pos, draw, through = 1) =>
    put(
      id,
      roles[role],
      host,
      pos,
      coat === "lamp"
        ? id.endsWith("boost")
          ? "display"
          : id.endsWith("threat")
            ? "red"
            : "amber"
        : stock[coat],
      draw,
      through,
    );
  const c = at(0, 0.2, 5.21);
  emit("binnacle", "pod", "panel", "shell", c, (m) => {
    m.box(at(0, 0.147, 5.276), [0.72, 0.41, 0.27], 0.11);
    m.box(at(0, 0.393, 5.238), [0.77, 0.061, 0.335], 0.13);
    for (const s of [-1, 1])
      m.tube(
        at(s * 0.307, 0.1, 5.26),
        at(s * 0.496, -0.18, 5.001),
        0.026,
        0.018,
        m.n(hi ? 22 : 14, 8, 4),
      );
  });
  glassModule(emit, "target", "binnacle", station(at(0.048, 0.188, 5.094), 0.16), 0.313, 0.195, q);
  glassModule(
    emit,
    "radar",
    "binnacle",
    station(at(-0.439, 0.487, 4.935), 0.09, 0.13),
    0.139,
    0.139,
    q,
    true,
  );
  // The repeater braces onto the fixed cheek below its relieved lip. Both
  // ends sit behind the sight plane so they don't mask the glass when banking.
  emit("radar.support", "starboard.console", "panel", "edge", at(-0.448, 0.398, 5.013), (m) => {
    const foot = at(-0.368, 0.333, 4.903),
      elbow = at(-0.454, 0.409, 5.016);
    m.tube(foot, elbow, 0.021, 0.018, m.n(hi ? 20 : 14, 8, 5));
    m.tube(elbow, at(-0.439, 0.471, 5.005), 0.018, 0.02, m.n(hi ? 20 : 14, 8, 5));
  });
  glassModule(emit, "energy", "binnacle", station(at(-0.224, 0.193, 5.069), 0.17), 0.062, 0.172, q);
  glassModule(
    emit,
    "systems",
    "binnacle",
    station(at(0.302, 0.35, 4.835), 0.18, -0.43),
    0.106,
    0.106,
    q,
    true,
  );
  emit("binnacle.comb", "binnacle", "panel", "edge", at(-0.016, 0.402, 5.094), (m) => {
    m.box(at(-0.016, 0.405, 5.09), [0.39, 0.093, 0.092], 0.06);
    for (let j = 0; j < 4; j++) {
      const x = -0.183 + j * 0.122;
      m.box(at(x, 0.407, 5.036), [0.008, 0.072, 0.062], 0.06);
    }
  });
  for (const [j, key] of ["boost", "damage", "threat"].entries()) {
    annunciator(
      emit,
      "binnacle.comb",
      key,
      station(at(-0.122 + j * 0.122, 0.407, 5.036), 0.06),
      0.022,
    );
  }
  // Sweep a smooth elbow in metres. Closely fitting, rounded corrugations
  // are one delayed mesh range, not dozens of independent draw calls.
  const path = Array.from({ length: 15 }, (_, j) => {
    const t = j / 14;
    return at(
      0.203 + 0.29 * Math.sin(t * Math.PI * 0.53),
      0.49 - 0.078 * t * t,
      5.025 - 0.348 * t * t,
    );
  });
  emit("binnacle.loom", "binnacle", "trim", "rubber", path[0]!, (m) => {
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i]!,
        b = path[i + 1]!;
      m.tube(a, b, 0.032, 0.032, m.n(hi ? 18 : 12, 8, 5), false);
    }
  });
  emit(
    "binnacle.loom.ribs",
    "binnacle.loom",
    "trim",
    "shell",
    path[0]!,
    (m) => {
      for (let i = 0; i < path.length - 1; i++) {
        const a = path[i]!,
          b = path[i + 1]!,
          v = sub(b, a);
        const n = hi ? 3 : 2;
        for (let j = 0; j < n; j++) {
          const p = add(a, mul(v, (j + 0.18) / n)),
            e = add(a, mul(v, (j + 0.56) / n));
          m.tube(p, mid(p, e), 0.033, 0.036, m.n(hi ? 18 : 12, 8, 5), false);
          m.tube(mid(p, e), e, 0.036, 0.033, m.n(hi ? 18 : 12, 8, 5), false);
        }
      }
    },
    0,
  );
  // Shorter, aft yoke clears both footwell and the screens at opposite lock.
  grip(
    emit,
    "pod.floor",
    at(0, -0.213, 4.568),
    at(0, 0.085, 4.458),
    at(0, 0.145, 4.439),
    0.031,
    q,
    false,
    true,
  );
  grip(
    emit,
    "pod.floor",
    at(-0.51, 0.124, 4.222),
    at(-0.493, 0.235, 4.221),
    at(-0.485, 0.274, 4.28),
    0.035,
    q,
    true,
  );
}
