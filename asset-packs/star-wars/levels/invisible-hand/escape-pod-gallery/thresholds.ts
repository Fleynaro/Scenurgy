import { section, type Socket } from "@scenurgy/levels-pack";
import type { Vec2 } from "@scenurgy/contracts";
import { Plane, across, up, type Stock } from "./stock";
import { need } from "./identity";
import { sides } from "./plan";

/** @param end - Transverse frame looking into the tunnel. The sloped
 * perimeter meets both shoulder planes and the sloping floor. Split at
 * each break, whichever order the apron and roof happen to occur in. */
function cheeks(end: Plane, id: string) {
  const { half, walk, crown, apron, shoulder, c } = end.w.p;
  const roof = (x: number) =>
    c.height - Math.max(0, (x - crown) / (half - crown)) * (c.height - shoulder);
  const deck = (x: number) => c.lift * Math.min(1, (x - walk) / (apron - walk));
  const cuts = [...new Set([walk, crown, apron, half])].sort((a, b) => a - b);
  for (let i = 1; i < cuts.length; i++) {
    const u = need(cuts[i - 1]),
      v = need(cuts[i]);
    for (const side of sides)
      end.plate(
        id,
        "lining",
        "frame",
        [
          [side * u, deck(u)],
          [side * v, deck(v)],
          [side * v, roof(v)],
          [side * u, roof(u)],
        ],
        0,
        undefined,
        true,
      );
  }
}

/** @param socket - Native Levels section at its real floor datum. Level
 * profiles are symmetric y-monotone jambs; the right side is the reversed
 * left side. Fill each strip OUTSIDE the void. Keeping all samples, even
 * at distance, prevents a low-detail view from cutting off a round crown. */
function aperture(end: Plane, id: string, socket: Socket) {
  const { walk, c } = end.w.p,
    contour = section(socket),
    n = contour.length / 2;
  const outer = Math.max(c.mouthWidth / 2 + 0.13, walk);
  // Preserve a minimum border around square jambs even if the clear deck
  // and aperture are identical; the cheek already owns that extra area.
  for (const side of sides) {
    for (let i = 0; i < n - 1; i++) {
      const [a, y] = need(contour[i]),
        [b, z] = need(contour[i + 1]),
        x = -side * a,
        t = -side * b;
      const left = side * walk,
        from: Vec2 = [x, y],
        to: Vec2 = [t, z];
      const gap0 = Math.abs(left - x) > 0.00001,
        gap1 = Math.abs(left - t) > 0.00001;
      if (gap0 || gap1) {
        const cut: Vec2[] = [from, to];
        if (gap1) cut.push([left, z]);
        if (gap0) cut.push([left, y]);
        end.plate(id, "passage", "frame", cut, 0, undefined, true);
      }
      const v = side * Math.min(0.115, outer - Math.max(Math.abs(x), Math.abs(t)));
      end.plate(
        id + ".jamb" + String(side),
        "rim",
        "steel",
        [from, to, [t + v, z], [x + v, y]],
        0.093,
        0,
        true,
      );
      if (end.w.lod !== 2 && i >= 2 && i <= 6)
        end.plate(
          id + ".strip" + String(side),
          "guideLight",
          "ice",
          [
            [x + v * 0.35, y],
            [t + v * 0.35, z],
            [t + v * 0.55, z],
            [x + v * 0.55, y],
          ],
          0.103,
        );
    }
  }
  end.rect(
    id,
    "passage",
    "frame",
    0,
    (c.height + socket.height) / 2,
    walk * 2,
    c.height - socket.height,
    0,
    undefined,
    true,
  );
  const x = Math.abs(need(contour[n - 1])[0]);
  end.rect(
    id + ".header",
    "rim",
    "steel",
    0,
    socket.height + 0.0575,
    2 * x + 0.23,
    0.115,
    0.093,
    0,
    true,
  );
}

/** @param end - Far bulkhead plane. @param id - Stable door assembly.
 * The pressure seal is a real wall when installed. Its oval trim is not
 * another advertised opening. An open termination is built by aperture()
 * instead, which removes both the leaf and its collision. */
function pressureGate(end: Plane, id: string) {
  const { walk, c, half } = end.w.p;
  end.rect(id, "pressureGate", "frame", 0, c.height / 2, 2 * walk, c.height, 0, undefined, true);
  const rx = half * 0.715,
    ry = c.height * 0.443,
    cy = c.height * 0.474;
  const n = ([64, 40, 24] as const)[end.w.lod];
  const oval = (i: number, k: number): Vec2 => [
    rx * k * Math.cos((2 * Math.PI * i) / n),
    cy + ry * k * Math.sin((2 * Math.PI * i) / n),
  ];
  for (let i = 0; i < n; i++) {
    end.plate(id + ".disc", "leaf", "wall", [[0, cy], oval(i, 0.93), oval(i + 1, 0.93)], 0.059);
    end.plate(
      id + ".ring",
      "flange",
      "steel",
      [oval(i, 1), oval(i + 1, 1), oval(i + 1, 0.93), oval(i, 0.93)],
      0.085,
    );
    const a = end.at(...oval(i, 1), 0.085),
      b = end.at(...oval(i + 1, 1), 0.085);
    const [x, y] = oval(i, 1);
    end.w.patch(
      id + ".ring",
      "flange",
      "frame",
      [x, y - cy, 0],
      a,
      b,
      end.at(...oval(i + 1, 1)),
      end.at(...oval(i, 1)),
    );
  }
  end.rect(id + ".spine", "beam", "frame", 0, cy, 0.19 * rx, ry * 1.84, 0.11, 0.059);
  for (const side of sides) {
    const q = id + ".fan" + String(side);
    const normalized = (points: Vec2[]) =>
      points.map(([u, v]): Vec2 => [rx * u * side, cy + ry * v]);
    end.plate(
      q,
      "brace",
      "frame",
      normalized([
        [0.08, -0.04],
        [0.88, -0.13],
        [0.79, -0.34],
        [0.08, -0.34],
      ]),
      0.108,
      0.059,
    );
    end.plate(
      q + ".lower",
      "inset",
      "iron",
      normalized([
        [0.11, -0.37],
        [0.75, -0.37],
        [0.48, -0.69],
        [0.12, -0.85],
      ]),
      0.064,
    );
    end.plate(
      q + ".upper",
      "brace",
      "frame",
      normalized([
        [0.11, 0.04],
        [0.75, 0.51],
        [0.84, 0.39],
        [0.21, -0.03],
      ]),
      0.107,
      0.059,
    );
    if (end.w.lod < 2) {
      end.plate(
        q + ".inlay",
        "joint",
        "ink",
        normalized([
          [0.18, 0.04],
          [0.76, 0.462],
          [0.78, 0.419],
          [0.21, 0.011],
        ]),
        0.113,
      );
      end.plate(
        q + ".slot",
        "inset",
        "frame",
        normalized([
          [0.23, 0.32],
          [0.48, 0.549],
          [0.23, 0.692],
        ]),
        0.066,
      );
      for (let i = 0; i < 6; i++)
        end.rect(
          q + ".vent." + String(i),
          "louvre",
          "iron",
          side * half * 0.856,
          c.height * (0.32 + 0.06 * i),
          half * 0.174,
          0.086,
          0.023,
        );
    }
  }
  for (let i = 0; i < 2; i++) {
    const y = cy + ry * (0.32 + i * 0.302);
    end.rect(id + ".slot." + String(i), "vent", "ink", 0, y, 0.155 * rx, 0.216 * ry, 0.134, 0.11);
  }
  end.rect(
    id + ".top",
    "bezel",
    "iron",
    0,
    c.height * 0.91,
    rx * 0.72,
    c.height * 0.119,
    0.148,
    0.108,
  );
  if (end.w.lod !== 2)
    end.rect(
      id + ".top.plate",
      "inset",
      "frame",
      0,
      c.height * 0.907,
      rx * 0.57,
      c.height * 0.066,
      0.159,
    );
}

/** @param sign - Entrance −1 or onward end +1. Crewed route and seal
 * are mutually exclusive geometry, not two states of a hidden material. */
export function endFrame(w: Stock, sign: -1 | 1) {
  const { length, run, c } = w.p;
  const end = new Plane(w, [0, 0, sign < 0 ? 0 : length], across, up, [0, 0, -sign]);
  const id = sign < 0 ? "escape.fore" : "escape.end";
  cheeks(end, id + ".cheek");
  if (sign === 1 && c.sealed) pressureGate(end, id + ".gate");
  else aperture(end, id + ".opening", sign < 0 ? run.a : run.b);
}
