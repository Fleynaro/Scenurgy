import type { Car, V } from "./mesh";
import type { Member } from "./formation";
import { coaches } from "./parameters";
import { place } from "./track";
export const jointTypes = [
  "Coupler",
  "Buffer",
  "Hose",
  "Drawbar",
  "Gangway",
  "Bellows",
  "Footplate",
];
const ends = [-1, 1] as const;
/** @param t - Present body. @param d - Placement with the next beam resolved.
 * Every beam owns a fixed socket. Only the preceding car owns the moving
 * bridge. This avoids two sets of coincident surfaces on a curved train. */
export function connections(t: Car, d: Member) {
  const { p, length, next, reverse } = d;
  const rear = reverse ? 1 : -1,
    y = 0.86;
  for (const s of ends) {
    const a: V = [0, y, (s * length) / 2],
      id = s === 1 ? "front" : "back";
    const exposed = s === rear ? !next : d.first;
    // Motor noses conceal the automatic coupling behind a closed hatch.
    // A logical socket survives in the fairing even without a visible jaw.
    const motor = d.cab && (coaches as readonly string[]).includes(p.kind) && s === 1;
    if (motor && exposed) {
      t.add(id, "Coupler", a, [], () => {}, -1);
      t.port(id, "coupling", a);
      continue;
    }
    const automatic = p.coupler === "automatic";
    const r = automatic ? 0.16 : p.coupler === "knuckle" ? 0.125 : 0.08;
    t.box(id, "Coupler", "gear", a, [r * 2, 0.2, 0.18]);
    t.port(id, "coupling", a);
    // Tie both buffers and the projecting socket into a continuous headstock.
    // Vary its depth with the floor, keeping the joining height common even
    // between a high-floor baggage car and a low-floor driving trailer.
    const top = d.deck - 0.04,
      low = y - 0.145;
    t.box(
      id + ".beam",
      "CrossMember",
      "frame",
      [0, (top + low) / 2, a[2] - s * 0.103],
      [d.width * 0.84, top - low, 0.212],
    );
    if (exposed) {
      t.box(
        id + ".shank",
        "Drawbar",
        "gunmetal",
        [0, y, s * (length / 2 + 0.19)],
        [r, 0.115, 0.28],
      );
      t.box(
        id + ".jaw",
        "Coupler",
        "steel",
        [0, y, s * (length / 2 + 0.34)],
        [r * 2.25, 0.18, 0.11],
      );
    }
    if (p.buffers)
      for (const x of ends) {
        const u = x * d.width * 0.285;
        t.add(
          id + ".pad" + String(x),
          "Buffer",
          [u, y, a[2]],
          ["gear", "gunmetal"],
          (m) => {
            const depth = exposed ? 0.35 : Math.min(p.gap * 0.37, 0.32);
            m.rod(
              "gear",
              [u, y, a[2] - s * 0.035],
              [u, y, a[2] + s * depth],
              p.bufferRadius * 0.51,
              m.level ? 6 : 12,
            );
            m.rod(
              "gunmetal",
              [u, y, a[2] + s * depth],
              [u, y, a[2] + s * (depth + 0.03)],
              p.bufferRadius,
              m.level ? 8 : 16,
            );
          },
          1,
        );
      }
    if (p.hoses)
      t.add(
        id + ".hose",
        "Hose",
        [0.33, y, a[2]],
        ["rubber"],
        (m) => {
          m.rod("rubber", [0.33, y, a[2]], [0.46, y - 0.41, a[2] + s * 0.1], 0.027, 6);
        },
        0,
      );
  }
  if (!next) return;
  const id = rear > 0 ? "front" : "back",
    z = (rear * length) / 2;
  const a: V = [0, y, z],
    b: V = [next.origin[0], y, next.origin[2]];
  t.add(id + ".link", "Drawbar", a, ["gunmetal"], (m) => {
    m.beam(
      "gunmetal",
      a,
      b,
      p.coupler === "screw" ? 0.07 : 0.135,
      p.coupler === "bar" ? 0.09 : 0.135,
    );
  });
  const passenger = (coaches as readonly string[]).includes(p.kind);
  const form = p.gangway === "auto" ? (passenger && next.enclosed ? "bellows" : "none") : p.gangway;
  if (form === "none") return;
  const half = form === "articulated" ? Math.min(d.width, next.width) * 0.445 : p.gangwayWidth / 2;
  // The next car faces forward along +Z in its own normalised beam frame.
  // Left and right must swap when the current body is reversed.
  function point(f: number, x: number, h: number): V {
    if (!next) throw Error("Unpaired bellows");
    const far = place(next, [x, next.deck + h, 0]);
    return [
      -rear * x * (1 - f) + f * far[0],
      (d.deck + h) * (1 - f) + f * far[1],
      z * (1 - f) + f * far[2],
    ];
  }
  t.add(id + ".bridge", "Footplate", point(0.5, 0, 0), ["steel"], (m) => {
    m.beam("steel", point(0, 0, -0.04), point(1, 0, -0.04), half * 1.93, 0.08);
  });
  if (form === "open") return;
  const height = form === "articulated" ? Math.min(d.height, 2.66) : 2.08;
  t.add(id + ".seal", "Bellows", point(0.5, 0, height / 2), ["rubber", "black"], (m) => {
    // Interpolate both transverse edges, not only the centres. On curves
    // outside pleats stretch and inside pleats close while the mouths stay flush.
    const n = m.level === 0 ? p.folds * 2 : m.level === 1 ? 6 : 1;
    for (let i = 0; i < n; i++) {
      const lo = i / n,
        hi = (i + 1) / n,
        depth = (0.081 * p.gangwaySeal) / 100;
      const u = half - (i % 2) * depth,
        v = half - ((i + 1) % 2) * depth;
      const paint = i % 2 ? "black" : "rubber";
      for (const x of ends)
        m.face(
          paint,
          [-rear * x, 0, 0],
          point(lo, x * u, 0),
          point(hi, x * v, 0),
          point(hi, x * v, height),
          point(lo, x * u, height),
        );
      m.face(
        paint,
        [0, 1, 0],
        point(lo, -u, height),
        point(hi, -v, height),
        point(hi, v, height),
        point(lo, u, height),
      );
    }
  });
}
