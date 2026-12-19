import type { Vec3 } from "@scenurgy/contracts";
import { add, mid } from "../../shared/sheet-metal";
import { box, rod, type Frame, type Put } from "./drawing";

type Face = (x: number, y: number, depth: number) => Vec3;

/** Mechanical control groups go in vacant strips between the original
 * instruments and along the arm rails. The monitor recesses, control hinges
 * and panoramic sightline are inputs, not recalculated by the trim. */
export function controlPlates(put: Put, { at }: Frame, face: Face, rake: number) {
  function plate(id: string, x: number, y: number, dims: Vec3) {
    box(put, id, "panelBox", "console.service", "steel", face(x, y, 0.022), dims, 1, rake);
  }
  function guard(id: string, host: string, x: number, y: number, half: number) {
    for (const sign of [-1, 1]) {
      const rail = x + sign * half;
      rod(
        put,
        id + (sign < 0 ? ".inner" : ".outer"),
        "brace",
        host,
        "steel",
        face(rail, y - 0.021, 0.049),
        face(rail, y + 0.021, 0.049),
        0.0038,
        1,
      );
    }
  }
  const rack = "console.breakerCassette",
    lock = "console.guardedBank";
  plate(rack, -0.095, -0.058, [0.158, 0.085, 0.014]);
  plate(lock, 0.088, -0.058, [0.173, 0.085, 0.014]);
  // Three opal light conduits on a shielded relay cassette. Only the very
  // thin windows emit; the housing remains a non-emissive cast part.
  box(
    put,
    rack + ".supply.housing",
    "bezel",
    rack,
    "dark",
    face(-0.095, -0.027, 0.034),
    [0.132, 0.012, 0.008],
    1,
    rake,
  );
  put(
    "live.lamp.power.relay",
    "led",
    rack,
    face(-0.1, -0.027, 0.04),
    "cyan",
    (m) => {
      for (let i = 0; i < 4; i++)
        m.box(face(-0.145 + i * 0.033, -0.027, 0.039), [0.021, 0.003, 0.003], rake);
    },
    1,
  );
  box(
    put,
    lock + ".track.housing",
    "bezel",
    lock,
    "dark",
    face(0.088, -0.027, 0.034),
    [0.132, 0.012, 0.008],
    1,
    rake,
  );
  put(
    "live.lamp.contact.guard",
    "led",
    lock,
    face(0.088, -0.027, 0.04),
    "amber",
    (m) => {
      for (let i = 0; i < 3; i++)
        m.box(face(0.058 + i * 0.029, -0.027, 0.039), [0.014, 0.0038, 0.003], rake);
    },
    1,
  );
  // Squadrons pilot references show a dual vertical tape between the
  // port dial and centre stack, plus tiny jewel lamps immediately above
  // the lower switch banks. Recreate those separate physical shapes.
  const tape = "console.flightTape";
  box(
    put,
    tape,
    "bezel",
    "console.service",
    "black",
    face(-0.151, 0.006, 0.034),
    [0.031, 0.066, 0.01],
    1,
    rake,
  );
  for (const [owner, x, tint] of [
    ["power", -0.161, "cyan"],
    ["threat", -0.151, "amber"],
    ["boost", -0.141, "jade"],
  ] as const) {
    put(
      "live.lamp." + owner + ".tape",
      "led",
      tape,
      face(x, 0.006, 0.042),
      tint,
      (m) => {
        for (let j = 0; j < 7; j++)
          m.box(face(x, -0.018 + j * 0.008, 0.042), [0.0044, 0.004, 0.004], rake);
      },
      1,
    );
  }
  const annunciator = "console.annunciator";
  box(
    put,
    annunciator,
    "bezel",
    "console.service",
    "black",
    face(0.03, -0.007, 0.032),
    [0.232, 0.013, 0.008],
    1,
    rake,
  );
  for (const [owner, offset, tint] of [
    ["boost", -0.056, "cyan"],
    ["damage", 0.078, "amber"],
  ] as const) {
    put(
      "live.lamp." + owner + ".jewels",
      "led",
      annunciator,
      face(offset, -0.007, 0.039),
      tint,
      (m) => {
        for (let j = 0; j < 4; j++)
          m.tube(
            face(offset + j * 0.018, -0.007, 0.036),
            face(offset + j * 0.018, -0.007, 0.043),
            0.0025,
            0.0019,
            m.n(12, 9, 6),
          );
      },
      1,
    );
  }
  // Fixed-row breaker hardware: shaped caps with the pale witness bar up
  // front. This is a service breaker bank, not unimplemented player inputs.
  for (const i of [0, 1, 2, 3]) {
    const x = -0.146 + i * 0.034,
      y = -0.067,
      id = rack + ".pole" + i;
    box(
      put,
      id + ".seat",
      "bezel",
      rack,
      "black",
      face(x, y, 0.033),
      [0.028, 0.051, 0.01],
      1,
      rake,
    );
    box(
      put,
      id,
      "switch",
      rack,
      i === 0 ? "band" : "dark",
      face(x, y, 0.044),
      [0.018, 0.034, 0.014],
      1,
      rake + (i % 2 ? 0.16 : -0.12),
    );
    box(
      put,
      id + ".index",
      "led",
      id,
      "guideGlow",
      face(x, y + 0.008, 0.054),
      [0.011, 0.003, 0.0015],
      0,
      rake,
    );
  }
  for (const [name, x] of [
    ["brake", 0.031],
    ["fire", 0.088],
    ["contact", 0.145],
  ] as const) {
    const y = -0.069,
      id = lock + "." + name;
    box(
      put,
      id + ".well",
      "bezel",
      lock,
      "black",
      face(x, y, 0.033),
      [0.053, 0.04, 0.009],
      1,
      rake,
    );
    guard(id + ".guard", lock, x, y, 0.026);
    // Exact discharged pivot lamp state is supplied by the existing simulator
    // brake/fire inputs. The translucent lens is the only emitting owner.
    rod(put, id + ".collar", "rim", lock, "steel", face(x, y, 0.037), face(x, y, 0.044), 0.0154, 1);
    rod(
      put,
      "live.lamp." + name,
      "led",
      id + ".collar",
      name === "fire" ? "amber" : name === "contact" ? "jade" : "cyan",
      face(x, y, 0.044),
      face(x, y, 0.048),
      0.0118,
      1,
      0.0105,
    );
  }
  for (const side of [-1, 1]) {
    const rail = side === 1 ? "port.console" : "starboard.console";
    const host = rail + (side === 1 ? ".isolator" : ".tuning");
    const x = side * 0.379;
    box(put, host, "panelBox", rail, "casing", at(x, 0.226, 0.399), [0.134, 0.028, 0.244], 1);
    const mini = host + ".extension";
    // A waist-high extension carries a different keyed bank on each side.
    // The highest cap remains far below the near sight window.
    box(put, mini, "panelBox", rail, "dark", at(x, 0.226, 0.55), [0.13, 0.027, 0.059], 1);
    if (side === 1) {
      // Three recessed strip keys. Individual slats carry light pipes rather
      // than emitting the full button face or repeating the larger push caps.
      for (let j = 0; j < 3; j++) {
        const key = mini + ".strip" + j,
          px = x + (j - 1) * 0.04;
        box(put, key, "switch", mini, "black", at(px, 0.246, 0.549), [0.024, 0.012, 0.033], 1);
        box(
          put,
          key + ".conduit",
          "led",
          key,
          j === 1 ? "guideGlowAmber" : "guideGlow",
          at(px, 0.253, 0.549),
          [0.006, 0.002, 0.023],
          1,
        );
      }
    } else {
      // Two protected bat toggles face the seat; their outer rails rise past
      // the metal housing without reaching the wider rotary sweep.
      for (let j = 0; j < 2; j++) {
        const key = mini + ".bat" + j,
          px = x + (j - 0.5) * 0.045,
          z = 0.549;
        rod(
          put,
          key + ".socket",
          "rim",
          mini,
          "steel",
          at(px, 0.239, z),
          at(px, 0.244, z),
          0.014,
          1,
        );
        rod(
          put,
          key,
          "switch",
          mini,
          "steel",
          at(px, 0.242, z),
          at(px, 0.263, z - 0.009),
          0.0046,
          1,
        );
        box(
          put,
          key + ".cap",
          "switch",
          key,
          "dark",
          at(px, 0.265, z - 0.01),
          [0.013, 0.009, 0.009],
          1,
          -0.28,
        );
        rod(
          put,
          key + ".pilot",
          "led",
          mini,
          "guideGlowAmber",
          at(px, 0.24, z + 0.017),
          at(px, 0.244, z + 0.017),
          0.004,
          1,
        );
      }
      for (const row of [-1, 0, 1]) {
        const px = x + row * 0.046;
        rod(
          put,
          mini + ".wing" + row,
          "brace",
          mini,
          "steel",
          at(px, 0.26, 0.53),
          at(px, 0.262, 0.567),
          0.0025,
          1,
        );
      }
    }
    if (side === 1) {
      // Long removable fuse block, eight distinct wells and a thumb clearance
      // between the forward cartridge and the separate boost throttle.
      for (let j = 0; j < 4; j++)
        for (const row of [-1, 1]) {
          const tag = host + ".stud" + j + "." + row,
            pos = at(x + row * 0.032, 0.24, 0.327 + j * 0.047);
          box(put, tag + ".seat", "bezel", host, "black", pos, [0.039, 0.016, 0.034], 1);
          box(
            put,
            tag,
            "switch",
            host,
            row < 0 ? "dark" : "band",
            add(pos, [0, 0.012, 0]),
            [0.022, 0.018, 0.024],
            0,
            row * 0.19,
          );
          box(
            put,
            tag + ".lightPipe",
            "led",
            tag,
            row < 0 ? "guideGlow" : "guideGlowAmber",
            add(pos, [0, 0.022, 0.005]),
            [0.01, 0.002, 0.005],
            0,
          );
        }
    } else {
      // Three knurled rotary selectors with index flags and lock collars.
      // Centre and support are arranged along the brace, not repeated squares.
      for (let j = 0; j < 3; j++) {
        const tag = host + ".dial" + j,
          z = 0.327 + j * 0.074;
        const lo = at(x, 0.239, z),
          hi = add(lo, [0, 0.023, 0]),
          radius = j === 0 ? 0.025 : 0.02;
        put(
          tag,
          "gauge",
          host,
          mid(lo, hi),
          "dark",
          (m) => {
            m.tube(lo, hi, radius, radius * 0.91, m.n(24, 12, 6));
            if (m.level === 0)
              for (let k = 0; k < 16; k++) {
                const t = (k * Math.PI) / 8,
                  q = [Math.cos(t) * radius, 0, Math.sin(t) * radius] as const;
                m.tube(
                  add(lo, [q[0], 0.004, q[2]]),
                  add(lo, [q[0] * 0.91, 0.018, q[2] * 0.91]),
                  0.0015,
                  0.0013,
                  5,
                );
              }
          },
          1,
        );
        rod(
          put,
          tag + ".ferrule",
          "rim",
          host,
          "steel",
          at(x, 0.233, z),
          at(x, 0.241, z),
          radius * 1.14,
          1,
        );
        box(
          put,
          tag + ".index",
          "gauge",
          tag,
          "guideGlow",
          at(x, 0.263, z + 0.008),
          [0.004, 0.003, 0.015],
          0,
        );
      }
    }
  }
}
