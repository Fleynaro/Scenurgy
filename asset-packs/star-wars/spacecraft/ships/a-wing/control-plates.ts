import type { Vec3 } from "@scenurgy/contracts";
import { add, mid } from "../../shared/sheet-metal";
import { box, rod, type Frame, type Put } from "./drawing";

type Face = (x: number, y: number, depth: number) => Vec3;

/** Mechanical control groups go in vacant strips between the original
 * instruments and along the arm rails. The monitor recesses, control hinges
 * and panoramic sightline are inputs, not recalculated by the trim. */
export function controlPlates(put: Put, { at }: Frame, face: Face, out: Vec3, rake: number) {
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
  // 3×5 panel stencils are relief-free cuts on the bezel, not glowing text.
  // Distinct groups use letters AND location, rather than colour alone.
  const glyphs: Record<string, string> = {
    A: "010101111101101",
    B: "110101110101110",
    C: "011100100100011",
    D: "110101101101110",
    E: "111100110100111",
    F: "111100110100100",
    G: "011100101101011",
    I: "111010010010111",
    K: "101101110101101",
    L: "100100100100111",
    P: "110101110100100",
    R: "110101110101101",
    S: "011100010001110",
    T: "111010010010010",
    U: "101101101101111",
    Y: "101101010010010",
  };
  function legend(id: string, host: string, words: string, x: number, y: number) {
    const step = 0.00235;
    put(
      id,
      "gauge",
      host,
      face(x, y, 0.031),
      "legend",
      (m) => {
        for (const [i, letter] of Array.from(words).entries()) {
          const stencil = glyphs[letter];
          if (!stencil) continue;
          for (let k = 0; k < 15; k++) {
            if (stencil[k] !== "1") continue;
            const u = x + ((i - (words.length - 1) / 2) * 4 + (k % 3) - 1) * step;
            const v = y + (2 - Math.floor(k / 3)) * step;
            const q = step * 0.48;
            m.sheet(
              out,
              face(u - q, v - q, 0.032),
              face(u + q, v - q, 0.032),
              face(u + q, v + q, 0.032),
              face(u - q, v + q, 0.032),
            );
          }
        }
      },
      0,
    );
  }
  const rack = "console.breakerCassette",
    lock = "console.guardedBank";
  plate(rack, -0.095, -0.058, [0.158, 0.085, 0.014]);
  plate(lock, 0.088, -0.058, [0.157, 0.085, 0.014]);
  legend(rack + ".label", rack, "BUS A", -0.095, -0.028);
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
      "gauge",
      id,
      "legend",
      face(x, y + 0.008, 0.054),
      [0.011, 0.003, 0.0015],
      0,
      rake,
    );
  }
  for (const [name, x] of [
    ["brake", 0.052],
    ["fire", 0.126],
  ] as const) {
    const y = -0.069,
      id = lock + "." + name;
    legend(id + ".legend", lock, name === "brake" ? "BRAKE" : "FIRE", x, -0.028);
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
      name === "fire" ? "amber" : "cyan",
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
          "legend",
          at(x, 0.263, z + 0.008),
          [0.004, 0.003, 0.015],
          0,
        );
      }
    }
  }
}
