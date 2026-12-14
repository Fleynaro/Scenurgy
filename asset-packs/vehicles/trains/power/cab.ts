import { digits } from "../digits";
import type { Car, Paint, V } from "../mesh";
import { bands, bar, glazing, optic, serial, sideName, signs, turn } from "./metal";

/** @param t - Mutable car. @param id - Housing address.
 * @param z - Mount coordinate. @param y - Centre height.
 * @param extent - Usable half width. @param end - Facing sign.
 * Use a dark common mask for the two independently addressable projectors.
 * A short hood leaves less lateral space, so scale the whole cluster. */
export function lamps(t: Car, id: string, z: number, y: number, extent: number, end: number) {
  const { p } = t,
    r = Math.min(0.075 + 0.00078 * p.locoLampSize, extent * 0.114);
  const twin = p.locoLights === "twin",
    blade = p.locoLights === "blade";
  for (const s of signs) {
    const key = id + sideName(s) + "Beam",
      x = s * extent * 0.682;
    // The stamped mask wraps both reflectors. Two half circles and a
    // common rectangular bed give a continuous capsule at every radius.
    const reach = r * (twin || blade ? 1.065 : 0.19);
    t.add(key, "LampHousing", [x, y, z + end * 0.014], ["black", "gear"], (m) => {
      m.box("black", [x, y, z + end * 0.014], [reach * 2, r * 2.38, 0.052]);
      for (const q of signs) {
        const at: V = [x + q * reach, y, z + end * 0.039];
        const n = m.level === 0 ? 8 : m.level === 1 ? 4 : 2;
        const edge = (i: number, offset: number): V => [
          at[0] + q * r * 1.19 * Math.sin((i * Math.PI) / n),
          at[1] + r * 1.19 * Math.cos((i * Math.PI) / n),
          at[2] + end * offset,
        ];
        for (let i = 0; i < n; i++) {
          m.face("black", [0, 0, end], at, edge(i, 0), edge(i + 1, 0));
          if (m.level < 2)
            m.face(
              "gear",
              [q, 0, 0],
              edge(i, 0),
              edge(i + 1, 0),
              edge(i + 1, -0.044),
              edge(i, -0.044),
            );
        }
      }
    });
    if (blade)
      t.box(
        key + ".strip",
        "Headlamp",
        end > 0 ? "head" : "red",
        [x, y, z + end * 0.043],
        [r * 4, r * 0.69, 0.019],
      );
    else {
      optic(t, key + ".beam", [x - (twin ? s * r : 0), y, z + end * 0.04], end, r * 0.91, end < 0);
      if (twin) optic(t, key + ".marker", [x + s * r, y, z + end * 0.04], end, r * 0.81, true);
    }
  }
}

/** @param t - Car owning the assembly. @param id - Cab address.
 * @param end - Facing sign. @param front - Front station. @param len - Available run.
 * @param sill - Window bottom in car metres. @param rake - Screen setback.
 * Interior stock is dimensioned from the actual floor and window. Keep seat
 * supports and their ports on the same datum even when the back is simplified. */
function interior(
  t: Car,
  id: string,
  end: number,
  front: number,
  len: number,
  sill: number,
  rake: number,
) {
  const { d, p } = t,
    h = sill - d.deck,
    w = d.width * 0.5;
  const steam = d.kind === "steam",
    desk = front - end * (rake + 0.32);
  const pos =
    p.locoSeats === "pair"
      ? signs
      : [p.locoSeats === "centre" ? 0 : p.locoSeats === "left" ? -1 : 1];
  if (!steam) {
    t.box(
      id + ".desk",
      "Dashboard",
      "dash",
      [0, d.deck + h * 0.476, desk],
      [w * 1.61, h * 0.95, 0.49],
    );
    if (p.locoInstruments !== "bare")
      for (const s of signs) {
        const x = s * w * 0.49,
          y = sill - 0.01,
          z = desk - end * 0.25;
        const key = id + sideName(s) + "Panel";
        t.box(key, "Dashboard", "black", [x, y, z], [w * 0.53, 0.245, 0.079], 1);
        if (p.locoInstruments === "screens")
          t.box(
            key + ".screen",
            "Display",
            "blue",
            [x, y, z - end * 0.045],
            [w * 0.404, 0.18, 0.015],
            1,
          );
        else
          for (let i = 0; i < 3; i++) {
            const at: V = [x + (i - 1) * w * 0.14, y, z - end * 0.04];
            t.add(
              key + ".dial" + serial(i),
              "Gauge",
              at,
              ["chrome", "white", "black"],
              (m) => {
                turn(
                  m,
                  at,
                  end === 1 ? "-z" : "z",
                  12,
                  [0, 0.071],
                  ["chrome", 0.015, 0.06],
                  ["white", 0.015, 0],
                );
                m.beam(
                  "black",
                  [at[0], y, at[2] - 0.02 * end],
                  [at[0] + 0.031, y + 0.037, at[2] - 0.02 * end],
                  0.008,
                  0.007,
                );
              },
              0,
            );
          }
        bar(
          t,
          key + ".throttle",
          "Throttle",
          "gear",
          [s * w * 0.16, sill - 0.12, desk],
          [s * w * 0.16, sill + 0.134, desk - 0.23 * end],
          0.033,
          1,
        );
      }
  }
  for (const side of pos) {
    const key = id + (side === 0 ? ".middle" : sideName(side * end)) + "Seat",
      x = side * end * w * (steam ? 0.676 : 0.51);
    const z = front - end * (len * 0.63),
      y = d.deck + h * 0.48;
    t.box(key, "Seat", "gear", [x, d.deck + 0.22 * h, z], [0.24, 0.44 * h, 0.32]);
    t.box(key + ".cushion", "SeatCushion", "seat", [x, y, z], [0.52, 0.12, 0.49]);
    t.port(key + ".cushion", "seat", [x, y + 0.06, z]);
    t.box(
      key + ".back",
      "SeatBack",
      "seat",
      [x, y + 0.34, z - end * 0.192],
      [0.51, 0.72, 0.149],
      1,
    );
    t.box(
      key + ".head",
      "Headrest",
      "seat",
      [x, y + 0.748, z - end * 0.205],
      [0.32, 0.19, 0.123],
      0,
    );
  }
}

/** @param t - Mutable car. @param id - Side door address.
 * @param side - Signed X. @param z - Station. @param len - Side opening length.
 * @param sill - Glass base. @param header - Top. @param end - Cab facing.
 * A separate glazed leaf occupies the rear portion of the side wall. */
function door(
  t: Car,
  id: string,
  side: number,
  z: number,
  len: number,
  sill: number,
  header: number,
  end: number,
) {
  const { d, p } = t,
    x = d.width * 0.5 * side;
  const a = z - end * len * 0.26;
  const band = bands(t, d.height);
  t.add(
    id,
    "Door",
    [x, (header + d.deck) / 2, a],
    ["body", "rubber", "secondary", "accent", "roof"],
    (m) => {
      const at = (v: number, u: number): V => [x, v, z + u * len * end];
      // A rising side band dips at the door jamb but leaves both seams
      // undisturbed. This also allows a short steam cab to carry the motif.
      for (const [paint, lo, hi] of [
        [band.lower, d.deck, band.base],
        ...band.layers,
        ["body", band.upper, sill],
      ] as const) {
        if (p.livery === "swoop") {
          const lift = (y: number) => (y === d.deck || y === sill ? y : y + d.height * 0.048);
          for (const s of signs)
            m.face(
              paint,
              [side, 0, 0],
              at(lo, s * 0.5),
              at(hi, s * 0.5),
              at(lift(hi), 0),
              at(lift(lo), 0),
            );
        } else m.face(paint, [side, 0, 0], at(lo, -0.5), at(hi, -0.5), at(hi, 0.5), at(lo, 0.5));
      }
      if (m.level < 2) {
        for (const edge of [-0.47, -0.05])
          m.box(
            "rubber",
            [x, (header + d.deck) / 2, z + edge * len * end],
            [0.015, header - d.deck, 0.017],
          );
        m.box("secondary", [x, d.deck + 0.037, a], [0.043, 0.073, 0.415 * len]);
      }
    },
  );
  t.port(id, "entry", [x, d.deck, a]);
  for (const s of signs) {
    const b = z + s * end * len * 0.25;
    glazing(
      t,
      id + (s < 0 ? ".quarter" : ".side"),
      "SideWindow",
      (u, v, k) => [x + side * k, (sill + header) / 2 + v, b + u],
      [side, 0, 0],
      len * 0.5,
      header - sill,
      "body",
    );
  }
  t.box(
    id + ".handle",
    "DoorHandle",
    "chrome",
    [x + 0.029 * side, sill - 0.16, a + end * len * 0.145],
    [0.075, 0.045, 0.126],
    1,
  );
  for (const s of signs) {
    if (p.locoRails) {
      const u = a + s * len * 0.21;
      t.add(
        id + sideName(s) + "Rail",
        "GrabRail",
        [x + 0.065 * side, d.deck + 0.52, u],
        ["chrome"],
        (m) => {
          const y0 = d.deck + 0.18,
            y1 = sill - 0.23;
          m.rod("chrome", [x + 0.065 * side, y0, u], [x + 0.065 * side, y1, u], 0.021, 6, false);
          for (const y of [y0, y1])
            m.rod("chrome", [x, y, u], [x + 0.067 * side, y, u], 0.022, 6, false);
        },
        1,
      );
    }
    t.box(
      id + sideName(s) + "Hinge",
      "DoorHinge",
      "steel",
      [x + 0.01 * side, (d.deck + sill) / 2 + s * 0.325, a - end * len * 0.21],
      [0.039, 0.129, 0.04],
      0,
    );
  }
}

/** @param t - Mutable locomotive. @param id - Assembly address.
 * @param front - End face Z. @param end - Facing sign. @param len - Run towards centre.
 * The front profile advances across the windshield then rolls over at the
 * header. The fixed side station is behind the deepest setback, so every
 * opening ends at solid metal. The roof outline uses the same corner arcs. */
export function cab(t: Car, id: string, front: number, end: number, len: number) {
  const { d, p } = t,
    w = d.width * 0.5,
    y = d.deck,
    h = d.height,
    roof = y + h;
  const steam = d.kind === "steam",
    box = d.kind === "electric" || d.kind === "diesel";
  const back = front - end * len,
    c = steam
      ? p.era === "classic"
        ? 0.04
        : p.era === "modern"
          ? 0.113
          : 0.211
      : w * (0.083 + p.locoRadius * 0.00144);
  const eraFactor = p.era === "classic" ? 0.49 : p.era === "future" ? 1.34 : 1;
  const rake = steam ? 0 : (0.012 + p.locoRake * 0.0038) * Math.min(1, len / 2.6) * eraFactor;
  const taper = 0.035 + p.locoCrown * 0.00155;
  const main = front - end * (rake + c + taper + 0.041),
    sill = y + h * (0.447 + p.locoSill * 0.00083);
  const header = y + h * (0.871 - p.locoCrown * 0.00079),
    axis = (front + back) / 2;
  const width = w - c;
  const f = (yv: number) => front - (end * rake * (yv - sill)) / (header - sill);
  const height = header - sill;
  const band = bands(t, h);
  const middle: V = [0, y + h / 2, axis];
  t.add(id, "Cab", middle, ["body", "accent", "secondary", "roof", "lining", "frame"], (m) => {
    const n = m.level === 0 ? 6 : m.level === 1 ? 3 : 1;
    // Cross sections use the same rectangular front and circular corner
    // until the header, then contract across and along the roof at once.
    function arc(side: number, yv: number, setback: number, inset: number, i: number): V {
      const a = (i * Math.PI) / (2 * n);
      return [
        side * (width - inset + c * Math.sin(a)),
        yv,
        front - end * (setback + c * (1 - Math.cos(a))),
      ];
    }
    function row(
      paint: Paint,
      lo: number,
      hi: number,
      za: number,
      zb: number,
      wa = 0,
      wb = 0,
      open = false,
    ) {
      if (!open)
        m.face(
          paint,
          [0, 0, end],
          arc(-1, lo, za, wa, 0),
          arc(1, lo, za, wa, 0),
          arc(1, hi, zb, wb, 0),
          arc(-1, hi, zb, wb, 0),
        );
      for (const s of signs) {
        for (let i = 0; i < n; i++)
          m.face(
            paint,
            [s, 0, end],
            arc(s, lo, za, wa, i),
            arc(s, lo, za, wa, i + 1),
            arc(s, hi, zb, wb, i + 1),
            arc(s, hi, zb, wb, i),
          );
        const z = lo >= header ? back : main;
        m.face(
          paint,
          [s, 0, 0],
          arc(s, lo, za, wa, n),
          [s * (w - wa), lo, z],
          [s * (w - wb), hi, z],
          arc(s, hi, zb, wb, n),
        );
      }
    }
    row(band.lower, y, band.base, 0, 0);
    for (const [paint, lo, hi] of band.layers) row(paint, lo, hi, 0, 0);
    row("body", band.upper, sill, 0, 0);
    row("body", sill, header, 0, rake, 0, 0, true);
    const lip = header + (roof - header) * 0.56;
    row("roof", header, lip, rake, rake + taper * 0.32, 0, taper * 0.32);
    row("roof", lip, roof, rake + taper * 0.32, rake + taper, taper * 0.32, taper);
    // Fill the rounded roof by a convex fan. Back and front points of
    // each cheek also seal the end of the central machine-room roof.
    const apex: V = [0, roof, back];
    m.face(
      "roof",
      [0, 1, 0],
      apex,
      arc(-1, roof, rake + taper, taper, 0),
      arc(1, roof, rake + taper, taper, 0),
    );
    for (const s of signs) {
      for (let i = 0; i < n; i++)
        m.face(
          "roof",
          [0, 1, 0],
          apex,
          arc(s, roof, rake + taper, taper, i),
          arc(s, roof, rake + taper, taper, i + 1),
        );
      m.face(
        "roof",
        [0, 1, 0],
        apex,
        [s * (w - taper), roof, back],
        arc(s, roof, rake + taper, taper, n),
      );
    }
    if (box)
      m.box("lining", [0, y + (header - y) / 2, back + end * 0.02], [2 * w, header - y, 0.04]);
    else
      m.face("body", [0, 0, -end], [-w, y, back], [w, y, back], [w, sill, back], [-w, sill, back]);
    m.face(
      "roof",
      [0, 0, -end],
      [-w, header, back],
      [w, header, back],
      [w - taper, roof, back],
      [-w + taper, roof, back],
    );
    m.face(
      "frame",
      [0, -1, 0],
      [-w, y, back],
      [w, y, back],
      [w, y, front - end * c],
      [-w, y, front - end * c],
    );
  });
  t.proxy(id, middle, [2 * w, h, len]);
  t.port(id, "mount", [0, y, axis]);
  for (const s of signs) {
    door(
      t,
      id + sideName(s) + "Door",
      s,
      (main + back) / 2,
      Math.abs(main - back),
      sill,
      header,
      end,
    );
    if (!box)
      glazing(
        t,
        id + sideName(s) + "Rear",
        "SideWindow",
        (u, v, k) => [(s * w) / 2 + u, (sill + header) / 2 + v, back - end * k],
        [0, 0, -end],
        w,
        height,
        "body",
      );
    if (!steam && p.locoMirrors) {
      const at: V = [s * (w + 0.16), sill + 0.55 * height, main + 0.05 * end];
      const key = id + sideName(s) + "Mirror";
      t.box(key, "WingMirror", "rubber", at, [0.165, 0.325, 0.08], 1);
      t.box(
        key + ".glass",
        "MirrorGlass",
        "chrome",
        [at[0], at[1], at[2] - 0.043 * end],
        [0.14, 0.295, 0.017],
        0,
      );
      bar(
        t,
        key + ".arm",
        "GrabRail",
        "gear",
        [s * w, header - 0.063, main],
        [at[0], at[1] + 0.142, at[2]],
        0.024,
      );
    }
  }
  const panes = steam ? 2 : p.locoPanes === "triple" ? 3 : p.locoPanes === "split" ? 2 : 1;
  for (let i = 0; i < panes; i++) {
    const key = id + ".windshield" + serial(i),
      pitch = (2 * width) / panes,
      x = -width + pitch * (i + 0.5);
    const chart = (u: number, v: number, k: number): V => [
      x + u,
      sill + height / 2 + v,
      f(sill + height / 2 + v) + k * end,
    ];
    glazing(
      t,
      key,
      "Windshield",
      chart,
      [0, 0, end],
      pitch,
      height,
      box && p.era !== "classic" ? "black" : "body",
    );
    if (steam) continue;
    if (p.locoWipers) {
      const a = chart(-pitch * 0.26, -height * 0.46, 0.06),
        b = chart(pitch * 0.125, 0.018, 0.06);
      bar(t, key + ".wiper", "Wiper", "black", a, b, 0.018);
      bar(
        t,
        key + ".wiper.blade",
        "WiperBlade",
        "rubber",
        chart(-pitch * 0.16, -height * 0.295, 0.042),
        chart(pitch * 0.29, height * 0.217, 0.042),
        0.021,
      );
    }
    if (p.locoVisor)
      t.box(
        key + ".visor",
        "SunVisor",
        "dash",
        chart(0, height * 0.335, -0.106),
        [pitch * 0.78, 0.16 * height, 0.061],
        1,
      );
  }
  if (box) lamps(t, id, front, y + h * 0.104, width, end);
  if (!steam && p.locoSearchlight) {
    const a: V = [0, header + (roof - header) * 0.39, front - end * rake];
    const r = Math.min(0.178, (roof - header) * 0.33);
    t.box(
      id + ".high",
      "Headlamp",
      "gear",
      [0, a[1], a[2] - 0.052 * end],
      [r * 2.48, r * 2.42, 0.167],
    );
    optic(t, id + ".high.lens", [0, a[1], a[2] + end * 0.032], end, r);
  }
  if (!steam)
    for (let i = 0; i < p.locoHorns; i++) {
      const x = (i - (p.locoHorns - 1) / 2) * 0.215,
        z = main - end * 0.284;
      t.add(
        id + ".horn" + serial(i),
        "AirHorn",
        [x, roof + 0.113, z],
        ["gear", "steel", "void"],
        (m) => {
          m.box("gear", [x, roof + 0.058, z], [0.088, 0.116, 0.106]);
          turn(
            m,
            [x, roof + 0.115, z],
            end > 0 ? "z" : "-z",
            m.level ? 6 : 12,
            [-0.088, 0.035],
            ["steel", 0.19 + (i % 2) * 0.05, 0.089],
            ["void", 0.15, 0],
          );
        },
        1,
      );
    }
  if (box && p.numbering && end > 0)
    digits(
      t,
      id + ".number",
      [0, (band.upper + sill) / 2, front + 0.015],
      0,
      p.serial,
      4,
      0.158,
      "white",
    );
  interior(t, id, end, front, len, sill, rake);
}
