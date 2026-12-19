import type { MechanismOutput } from "@scenurgy/asset-sdk/mechanisms";
import { Jig, Mason } from "../kit";
import { lamp } from "../arcade";
export interface Portal {
  readonly at: Jig;
  readonly id: string;
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  readonly leaves: 1 | 2;
  readonly open: number;
  readonly recesses: number;
  readonly frame: number;
  readonly lamp: boolean;
}
/** The source bounds identify an aperture, not a rotation track. A
 * retracting leaf moves parallel to the entrance wall. Each relief, stud,
 * bottom shoe, centre stile and face travels with the appropriate owner.
 * Two adjoining apertures may share a single actuator. */
export function portal(k: Mason, p: Portal) {
  const { id, at: f, open, recesses, height: h } = p;
  const outputs: MechanismOutput[] = [];
  const W = p.width / p.leaves,
    d = p.depth / 2;
  const b = p.frame;
  for (const s of [-1, 1]) {
    const t = f.move((s * (p.width + b)) / 2, 0, 0);
    k.box(t, id + ".edge" + s, "jamb", "rib", -b / 2, b / 2, 0, h, -d - 0.07, d + 0.07, true);
    k.box(
      t,
      id + ".shoe" + s,
      "plinth",
      "column",
      -b / 2,
      b * 0.5,
      0,
      h * 0.16,
      -d - 0.12,
      d + 0.12,
    );
    if (p.lamp && k.c.lod !== 2) lamp(k, t.move(0, h + b, 0), id + ".lamp" + s);
  }
  k.box(
    f,
    id + ".lintel",
    "lintel",
    "rib",
    -p.width / 2 - b,
    p.width / 2 + b,
    h,
    h + b,
    -d - 0.09,
    d + 0.09,
    true,
  );
  for (let j = 0; j < p.leaves; j++) {
    const s = j === 0 ? -1 : 1;
    const offset = s * (W + 0.023);
    const leaf = f.move(-p.width / 2 + (j + 0.5) * W + open * offset, 0, 0);
    const own = (name: string) => {
      const part = id + ".leaf" + j + "." + name;
      outputs.push({ part, kind: "translate", delta: [f.co * offset, 0, -f.si * offset] });
      return part;
    };
    k.box(
      leaf,
      own("core"),
      "leaf",
      "bronze",
      -W / 2 + 0.004,
      W / 2 - 0.004,
      0.025,
      h - 0.025,
      -d,
      d,
    );
    for (const face of [-1, 1]) {
      const u = leaf.move(0, 0, face * d);
      const dz = face * 0.023;
      for (let i = 0; i < recesses; i++) {
        const y = 0.07 + ((h - 0.14) * i) / recesses;
        const dy = (h - 0.14) / recesses;
        k.box(
          u,
          own("coffer" + face + "." + i),
          "coffer",
          "copper",
          -W * 0.445,
          W * 0.445,
          y + 0.03,
          y + dy - 0.03,
          dz - 0.023,
          dz + 0.023,
        );
        if (!k.c.lod)
          k.box(
            u,
            own("rib" + face + "." + i),
            "border",
            "gold",
            -W * 0.39,
            W * 0.39,
            y + dy * 0.16,
            y + dy * 0.16 + 0.022,
            dz * 2.4 - 0.012,
            dz * 2.4 + 0.012,
          );
      }
    }
  }
  k.controls.push({
    path: [id],
    id: "slide",
    label: "Portal · " + id,
    initial: open,
    durationTicks: 68,
    outputs,
    endpointLabels: ["Closed", "Open"],
  });
}
