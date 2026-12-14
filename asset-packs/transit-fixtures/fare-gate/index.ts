import { practicals } from "../construction/practicals";
import {
  count,
  dial,
  finish,
  flag,
  glazing,
  lighting,
  m,
  markings,
  paint,
  rubber,
  type Assignment,
} from "../construction/controls";
import { fixture } from "../construction/provider";
import { turn, up, type Survey } from "../construction/survey";

const schema = {
  opening: m("Inside aisle width", 0.88, 0.56, 1.55),
  height: m("Reader pedestal height", 1, 0.86, 1.33),
  depth: m("Pedestal length", 1.02, 0.6, 1.6),
  width: m("Pedestal width", 0.22, 0.16, 0.4),
  bevel: m("Housing corner radius", 0.042, 0.005, 0.07, 0.001),
  drop: m("Paddle bottom clearance", 0.24, 0.1, 0.32),
  cover: dial("Paddle height / remaining space", 0.87, 0.5, 1),
  action: dial("Paddle swing", 0, -90, 90, 1, "°", "Fittings"),
  glazed: flag("Transparent leaves"),
  reader: flag("Ticket readers"),
  ports: count("End intake slots", 4, 0, 7),
  rim: m("Top cap height", 0.11, 0.06, 0.15),
  rubber,
  display: paint("Reader enamel", 0x13212c),
  ...finish,
  ...glazing,
  ...markings,
  ...lighting,
};
/** Bilateral swing gate. Survey the initial pose; the Models projection
 * drives the same leaves without granting a passenger passage or fare. */
class FareGate {
  /** @param w - One gate. @param p - Aisle, panels, swing and equipment. */
  readonly draw = (w: Survey, p: Assignment<typeof schema>) => {
    const h = p.height,
      x = p.opening / 2,
      b = p.width,
      d = p.depth,
      z = d / 2,
      a = (p.action * Math.PI) / 180,
      leaf = x - 0.04,
      height = (h - p.drop - 0.1) * p.cover,
      y = p.drop + height / 2;
    for (const side of [-1, 1]) {
      const group = side === -1 ? "west" : "east",
        cx = side * (x + b / 2),
        pivot = side * (x - 0.031);
      for (const t of [-1, 1]) w.port(group + "." + String(t), [cx, 0, t * d * 0.31], "bearing");
      w.piece(`${group}.foot.base`, "rubber", [cx, 0.038, 0], [b * 0.91, 0.076, d * 0.94], {
        bevel: 0.017,
      });
      w.piece(
        `${group}.housing.body`,
        "steel",
        [cx, (h - p.rim + 0.076) / 2, 0],
        [b, h - p.rim - 0.076, d],
        { bevel: p.bevel },
      );
      w.piece(`${group}.cap.crown`, "alloy", [cx, h - p.rim / 2, 0], [b, p.rim, d], {
        bevel: p.bevel,
      });
      for (const end of [-1, 1]) {
        const groupEnd = group + (end === 1 ? "Front" : "Back");
        w.piece(
          `${groupEnd}.lamp.band`,
          "lamp",
          [cx, h - p.rim - 0.074, end * (z + 0.003)],
          [b * 0.53, 0.038, 0.012],
          { bevel: 0.004, solid: false },
        );
        for (let i = 0; i < p.ports; i++)
          w.piece(
            `${groupEnd}.vent.${String(i)}`,
            "rubber",
            [cx, 0.16 + 0.031 * i, end * (z + 0.0015)],
            [b * 0.57, 0.014, 0.005],
            { last: 0 },
          );
        if (w.close) {
          // The end badge wraps the status lamp; it ends behind the
          // diffuser, never receives its light circuit and clears all vents.
          const tx = (s: number) => cx + s * b * 0.236;
          w.piece(
            `${groupEnd}.seal.gasket`,
            "rubber",
            [cx, h - p.rim - 0.074, end * (z + 0.001)],
            [b * 0.69, 0.076, 0.009],
            { bevel: 0.004, last: 0 },
          );
          w.piece(
            `${groupEnd}.plate.access`,
            "alloy",
            [cx, h * 0.52, end * (z + 0.001)],
            [b * 0.61, h * 0.175, 0.006],
            { bevel: 0.002, last: 0 },
          );
          w.piece(
            `${groupEnd}.plate.inlay`,
            "steel",
            [cx, h * 0.52, end * (z + 0.005)],
            [b * 0.53, h * 0.154, 0.003],
            { last: 0 },
          );
          if (w.ultra) {
            for (const s of [-1, 1]) {
              w.piece(
                `${groupEnd}.bolt.${String(s + 1)}`,
                "alloy",
                [tx(s), h * 0.583, end * (z + 0.007)],
                [0.008, 0.008, 0.004],
                { last: 0 },
                "pin",
              );
              for (const [k, ratio] of [0.37, 0.61].entries()) {
                // Two stacked chevrons printed on the service plate.
                const arm = b * 0.166;
                w.piece(
                  `${groupEnd}.glyph.${String(s + 1)}.${String(k)}`,
                  "stripe",
                  [cx + s * arm * 0.42, h * 0.52 + h * 0.106 * (ratio - 0.5), end * (z + 0.007)],
                  [arm, 0.009, 0.002],
                  { rotation: turn(2, -s * 0.54), last: 0 },
                );
              }
            }
          }
        }
        if (p.reader) {
          const rz = end * d * 0.305;
          w.piece(
            `${groupEnd}.reader.pad`,
            "display",
            [cx, h + 0.008, rz],
            [b * 0.75, 0.021, d * 0.24],
            { bevel: 0.009, solid: false },
          );
          const size = Math.min(0.112, b * 0.57, d * 0.15);
          w.piece(
            `${groupEnd}.lamp.halo`,
            "lamp",
            [cx, h + 0.021, rz],
            [size, size, 0.006],
            { bore: 0.78, rotation: up, last: 1 },
            "sleeve",
          );
          if (w.close) {
            w.piece(
              `${groupEnd}.seal.reader`,
              "rubber",
              [cx, h + 0.001, rz],
              [b * 0.82, 0.01, d * 0.262],
              { last: 0, bevel: 0.004 },
            );
            // A raised tap symbol on the pad. No invented controls or more
            // glowing polygons: the outer halo is still the wired indicator.
            if (w.ultra)
              for (let j = 0; j < 3; j++) {
                const radius = size * (0.08 + j * 0.086);
                w.piece(
                  `${groupEnd}.glyph.tap${String(j)}`,
                  "alloy",
                  [cx, h + 0.019, rz + end * size * 0.09],
                  [2 * radius, radius, 0.002],
                  {
                    last: 0,
                    bore: 1 - (0.033 * size) / radius,
                    rotation: turn(0, (-end * Math.PI) / 2),
                  },
                  "vault",
                );
              }
          }
          w.port(groupEnd + ".reader", [cx, h + 0.024, rz], "touchpoint", up);
        }
      }
      w.piece(
        `${group}.hinge-pin.shaft`,
        "alloy",
        [pivot, y, 0],
        [0.072, 0.072, height + 0.082],
        { rotation: up },
        "pin",
      );
      for (const s of [-1, 1])
        w.piece(
          `${group}.hinge.${String(s + 1)}`,
          "rubber",
          [pivot, y + (s * height) / 2, 0],
          [0.092, 0.092, 0.058],
          { rotation: up, last: 1 },
          "pin",
        );
      // Transform each child around the hinge, not the leaf centre. Leaving
      // 9 mm per edge when closed prevents faces from crossing at the seam.
      const rotation = turn(1, -side * a),
        u = pivot - (side * leaf * Math.cos(a)) / 2,
        v = (-leaf * Math.sin(a)) / 2;
      w.piece(
        `${group}.paddle.leaf`,
        p.glazed ? "glass" : "steel",
        [u, y, v],
        [leaf, height, 0.025],
        { rotation, bevel: 0.008 },
      );
      w.piece(
        `${group}.stripe.band`,
        "stripe",
        [u, y + 0.27 * height, v],
        [leaf, 0.105 * height, 0.027],
        { rotation, solid: false },
      );
      w.piece(
        `${group}.seal.tip`,
        "rubber",
        [pivot - side * leaf * Math.cos(a), y, 2 * v],
        [0.017, height, 0.032],
        { rotation, solid: false },
      );
      if (w.close) {
        // The metal saddle rotates with the leaf. In plan its spine is
        // offset from the fixed axle, not from the tip of the paddle.
        const grip = group + "Grip",
          reach = Math.min(0.125, leaf * 0.42);
        for (const s of [-1, 1]) {
          const dy = y + s * height * 0.277,
            id = String(s + 1);
          const at = (amount: number): [number, number, number] => [
            pivot - side * amount * Math.cos(a),
            dy,
            -amount * Math.sin(a),
          ];
          w.piece(
            `${grip}.plate.${id}`,
            "alloy",
            at(reach * 0.56),
            [reach, height * 0.118, 0.045],
            { rotation, last: 0, bevel: 0.005 },
          );
          if (w.ultra)
            w.piece(
              `${grip}.bolt.${id}`,
              "steel",
              at(reach * 0.83),
              [0.014, 0.014, 0.05],
              { rotation, last: 0 },
              "pin",
            );
        }
      }
      w.port(group + ".pivot", [pivot, y, 0], "axle", up);
    }
    w.port("aisle", [0, 0, z], "threshold");
  };
}
export default fixture({
  id: "fare-gate",
  name: "Swing fare gate",
  category: "Passenger",
  description: "Two reader pedestals with reversible paddles and indicator circuits.",
  kg: 162,
  sheet: new URL("./presets.jpg", import.meta.url).href,
  schema,
  draw: new FareGate().draw,
  preview(p, stock, level) {
    // Rest need not be a destination at a right angle. Preserve any signed
    // starting swing as an exact fourth detent so Initial is always legal.
    const initial = (p.action + 90) / 180;
    const stops = [
      { id: "reverse", label: "Open toward approach", value: 0 },
      { id: "closed", label: "Closed", value: 0.5 },
      { id: "forward", label: "Open away from approach", value: 1 },
    ];
    if (!stops.some(({ value }) => value === initial))
      stops.push({ id: "park", label: "Authored swing", value: initial });
    const sides = ["west", "east"] as const;
    return {
      joints: [
        {
          id: "swing",
          label: "Gate paddles",
          initial,
          stops: stops.sort((a, b) => a.value - b.value),
          durationTicks: 72,
          motions: sides.flatMap((side) => {
            const pivot = stock.attachments.find(({ id }) => id === "port." + side + ".pivot")?.pose
              .position;
            if (!pivot) throw Error("Missing fare-gate axle");
            // There are housings, pins and moving parts in the same parent.
            // Explicit owners keep the shaft and the reader at their posts.
            const roots = ["paddle.leaf", "stripe.band", "seal.tip"].map((id) => side + "." + id);
            const grip = "assembly." + side + "Grip";
            if (stock.parts.some((p) => p.id === grip)) roots.push(grip);
            return roots.map((root) => ({
              root,
              kind: "hinge" as const,
              pivot,
              axis: [0, 1, 0] as const,
              radians: side === "west" ? Math.PI : -Math.PI,
            }));
          }),
        },
      ],
      ...practicals(
        p,
        stock,
        level,
        ["Front", "Back"].map((end, i) => ({
          lens: "west" + end + ".lamp.band",
          label: (i ? "Exit" : "Approach") + " indicators",
          offset: [0, 0, i ? -0.02 : 0.02],
          linked: [
            "east" + end + ".lamp.band",
            ...(p.reader ? sides.map((side) => side + end + ".lamp.halo") : []),
          ],
        })),
        0.58,
      ),
    };
  },
  presets: [
    ["Metro pair", "Glass paddles on brushed reader housings.", {}],
    [
      "Accessible lane",
      "Wide aisle with both leaves parked.",
      { opening: 1.32, depth: 1.48, action: 90, height: 1.09, steel: 0xb9c5d3, lamp: 0x21fc89 },
    ],
    [
      "Depot check",
      "Painted short paddles without electronics.",
      {
        opening: 0.7,
        glazed: false,
        cover: 0.54,
        reader: false,
        ports: 0,
        steel: 0x803d26,
        wear: 0.72,
        emission: 0,
        depth: 0.71,
      },
    ],
    [
      "Exit only",
      "Taller leaves swung toward the viewer.",
      {
        height: 1.28,
        action: -36,
        opening: 1.05,
        cover: 0.96,
        drop: 0.17,
        steel: 0x222236,
        stripe: 0xe54d39,
        lamp: 0xff532d,
        ports: 6,
      },
    ],
  ],
});
