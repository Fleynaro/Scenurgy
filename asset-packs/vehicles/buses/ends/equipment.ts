import type { Bus, V } from "../mesh";
import type { End } from "./profile";
import { detail, mix, pad } from "./profile";

/** @param b - Powered unit. @param a - Front screen profile.
 * @returns Nothing. The parked arms and blades occupy equal shares of
 * the aperture. Derive each contact point from the actual screen, including
 * bow and rake. Each articulated blade follows a segmented curved path. */
export function equipment(b: Bus, a: End) {
  const { p } = b;
  const head = a.id + ".screen0";
  for (let i = 0; i < p.wipers; i++) {
    const key = head + ".wiper" + String(i);
    const start = -0.9 + (1.8 * i) / p.wipers,
      span = 1.8 / p.wipers;
    const blade = (t: number) =>
      a.at(start + span * (0.044 + 0.91 * t), mix(a.sill, a.header, 0.166 - 0.072 * t), 0.017);
    const pivot = a.at(start + 0.81 * span, a.sill - 0.01, 0.034);
    b.add(
      key,
      "Wiper",
      pivot,
      ["black", "steel"],
      (m) => {
        m.rod(
          "black",
          a.at(start + 0.81 * span, a.sill - 0.01, -0.008),
          pivot,
          0.023,
          detail(m, 10, 5, 4),
        );
        m.beam("steel", pivot, blade(0.5), 0.022, 0.018);
      },
      1,
    );
    b.add(
      key + ".blade",
      "WiperBlade",
      blade(0.5),
      ["rubber"],
      (m) => {
        const n = detail(m, 7, 3, 1);
        for (let j = 0; j < n; j++)
          m.beam("rubber", blade(j / n), blade((j + 1) / n), 0.014, 0.022);
      },
      1,
    );
  }
  const visor = p.visor;
  if (visor !== "none") {
    const lip = (u: number, t: number): V =>
      a.at(u, a.header + 0.018 - t * (0.073 + 0.03 * u ** 4), -0.012 + 0.182 * t);
    b.add(
      head + ".visor",
      "SunVisor",
      lip(0, 0.5),
      [visor, "rubber"],
      (m) => {
        const n = detail(m, 18, 10, 4);
        const below = ([x, y, z]: V): V => [x, y - 0.024, z];
        for (let i = 0; i < n; i++) {
          const u = (2 * i) / n - 1,
            v = (2 * (i + 1)) / n - 1;
          const l = lip(u, 0),
            r = lip(v, 0),
            p = lip(v, 1),
            q = lip(u, 1);
          m.face(visor, [0, 1, 0], l, r, p, q);
          m.face("rubber", [0, -1, 0], below(l), below(r), below(p), below(q));
          m.face(visor, a.out, p, q, below(q), below(p));
        }
      },
      1,
    );
  }
  if (p.mirrors === "none") return;
  for (const s of [-1, 1]) {
    const round = p.mirrors === "round",
      camera = p.mirrors === "camera",
      split = p.mirrors === "split";
    // The mounting lies on the quarter ellipse ahead of the entrance.
    // Dropping from the upper arm keeps the reflecting surface near eye level.
    const key = head + (s < 0 ? ".mirrorL" : ".mirrorR");
    const x = s * (a.half + 0.152 + p.mirrorReach * 0.00235);
    const y = Math.min(a.deck.floor + 1.33, a.header - 0.228);
    const z = a.at(0, y)[2] + 0.114;
    const at: V = [x, y, z],
      shell = p.mirrorFinish;
    const w = camera ? 0.129 : round ? 0.248 : 0.207,
      h = camera ? 0.086 : round ? w : split ? 0.496 : 0.386;
    const mount = a.at(s * 1.59, a.header - 0.025);
    const joint: V = [x, a.header + 0.038, z - 0.04];
    b.add(key, "WingMirror", at, [shell, "rubber"], (m) => {
      pad(m, shell, 1, at, w, h, 0.108, round ? 1 : 0.42);
      pad(m, "rubber", -1, [x, y, z - 0.123], w * 0.96, h * 0.978, 0.034, round ? 1 : 0.42);
    });
    const faired = !round && !camera && shell === "body";
    const arm = faired ? shell : "black";
    b.add(key + ".arm", "MirrorArm", mount, [arm], (m) => {
      const n = detail(m, 10, 6, 4);
      if (!faired) {
        m.rod(arm, mount, joint, 0.027, n);
        m.rod(arm, joint, [x, y, z - 0.04], 0.022, n);
        return;
      }
      // A quadratic elbow makes the tangent approach vertical above the
      // hanging pod. The last segment enters its back at the upper seal.
      const elbow = (t: number): V => [
        mix(mount[0], joint[0], t * (2 - t)),
        mix(mount[1], joint[1], t) - 0.108 * t ** 4,
        mix(mount[2], joint[2], t * (2 - t)),
      ];
      const k = detail(m, 8, 4, 2);
      for (let j = 0; j < k; j++)
        m.rod(arm, elbow(j / k), elbow((j + 1) / k), 0.044 - (0.011 * j) / k, n);
      m.rod(arm, elbow(1), [x, y, z - 0.04], 0.034, n);
    });
    if (faired) {
      const stripe: V = [x, y + 0.19 * h, z + 0.005];
      b.add(
        key + ".repeater",
        "Indicator",
        stripe,
        ["amber"],
        (m) => {
          pad(m, "amber", 1, stripe, w * 0.91, h * 0.048, 0.014, 0.42, -s * 0.079);
        },
        1,
      );
    }
    const paint = camera ? "display" : "mirror";
    for (let i = 0; i < (split ? 2 : 1); i++) {
      const centre: V = [x, y + (split ? (i ? -0.315 : 0.14) * h : 0), z - 0.134];
      const size = h * (split ? (i ? 0.237 : 0.574) : 0.83);
      b.add(
        key + ".glass" + String(i),
        camera ? "CameraLens" : "MirrorGlass",
        centre,
        [paint],
        (m) => {
          pad(
            m,
            paint,
            -1,
            centre,
            camera ? size : w * 0.838,
            size,
            0.014,
            round || camera ? 1 : 0.33,
          );
        },
      );
    }
  }
}
