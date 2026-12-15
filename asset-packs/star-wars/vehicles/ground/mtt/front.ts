import type { Vec3 } from "@scenurgy/contracts";
import { chart, sides, type Kit, type Quality, type Survey } from "./sections";
import { edge, throat } from "./stock";

/** The twenty source edges belong to the dome and must follow it into
 * the open pose. Do not cap the fixed opening with this fan. */
function lid(m: Kit, ref: Survey) {
  m.partId("nose.lid.back", "case");
  const center: Vec3 = [0, 4.815 + m.p.standHeight, 12.195];
  const last = edge.at(-1);
  if (last === undefined) throw Error("Missing hatch loop");
  let a = ref.point(last, true);
  for (const vertex of edge) {
    const b = ref.point(vertex, true);
    m.face("dark", [0, -0.49, -0.87], center, a, b);
    a = b;
  }
  // The raised angular insignia is a surface projection, not an imported decal.
  const stamp = chart(ref, 2, 1, (key) => key === "nose.lid");
  m.partId("nose.lid.crest", "badge");
  const width = m.p.lidInset * 3.12;
  stamp(m, "emblem", [0, 5.37], [width, 0.32]);
  stamp(m, "emblem", [0, 4.75], [width * 0.25, 0.93]);
  if (m.lod === 2) return;
  for (const [k, id] of sides) {
    m.partId("nose.lid." + id, "panel");
    stamp(m, "detail", [k * 0.99, 4.52], [0.13, 0.94]);
    stamp(m, "strut", [k * 0.81, 5.92], [0.43, 0.064]);
    stamp(m, "trim", [k * 0.965, 3.94], [0.22, 0.12]);
    stamp(m, "trim", [k * 0.62, 3.84], [0.27, 0.16]);
  }
}

/** Join the exact 23-vertex cut from the survey to the interior, including
 * the two triangular haunches at its feet. A short cylindrical return ends
 * at an opaque bulkhead. Even an opened and extended bay has no sky leak. */
function lining(m: Kit, ref: Survey, trace: boolean) {
  const cy = 4.815 + m.p.standHeight,
    back: Vec3 = [0, cy, 9.6];
  const station = (id: number) => {
    const a = ref.point(id);
    const dy = a[1] - cy;
    // Radial projection of the actual non-regular outline into a smaller
    // oval. Keep a lip even for the narrowest allowed movable cover.
    const t = Math.atan2(dy / 1.815, a[0] / 1.957);
    const x = 1.47 * Math.min(1, m.p.lidWidth / 4.02) * Math.cos(t);
    const y = 1.48 * Math.sin(t);
    return { a, lip: [x, y + cy, 12.125 - 0.562 * y] as Vec3, rear: [x, y + cy, 9.6] as Vec3 };
  };
  const last = throat.at(-1);
  if (last === undefined) throw Error("Missing throat loop");
  let prev = station(last);
  m.partId("nose.bay", "throat");
  for (const id of throat) {
    const { a, lip, rear } = station(id);
    m.face("trim", [0, 0.49, 0.87], prev.a, a, lip, prev.lip);
    m.face("dark", [-lip[0], cy - lip[1], 0], prev.lip, lip, rear, prev.rear);
    m.face("inset", [0, 0, 1], back, prev.rear, rear);
    if (trace)
      m.contact.push(
        ...prev.a,
        ...a,
        ...lip,
        ...prev.a,
        ...lip,
        ...prev.lip,
        ...prev.lip,
        ...lip,
        ...rear,
        ...prev.lip,
        ...rear,
        ...prev.rear,
        ...back,
        ...prev.rear,
        ...rear,
      );
    prev = { a, lip, rear };
  }
}

/** @param m - Active drawing. @param ref - Survey. @param trace - Contact pass.
 * @param quality - Near detail. The sliding cassette has a separate identity
 * from its fixed guides so the two cannot move together by accident. */
export function prow(m: Kit, ref: Survey, trace: boolean, quality: Quality) {
  const h = m.p.standHeight;
  lining(m, ref, trace);
  lid(m, ref);
  m.partId("nose.glide", "cradle");
  m.partId("nose.rack", "tray");
  m.box([0, h + 4.17, 10.95], [1.62, 0.15, 2.38], "strut");
  for (const [k, id] of sides) {
    m.partId("nose.bay." + id, "cradle");
    m.box([k * 0.5, h + 4.01, 11.12], [0.24, 0.17, 2.99], "joint");
    m.box([k * 0.5, h + 3.63, 10.69], [0.13, 0.61, 1.76], "trim");
    m.partId("nose.rack." + id, "stop");
    m.box([k * 0.756, h + 4.324, 10.95], [0.108, 0.158, 2.38], "gloss");
    m.partId("nose.glide." + id, "cradle");
    m.box([k * 0.5, h + 4.071, 11.11], [0.112, 0.05, 2.81], "gloss");
    if (m.lod < 2) {
      m.partId("nose.bay." + id + ".rail", "rib");
      m.box([k * 0.62, h + 5.09, 9.65], [0.14, 1.38, 0.095], "strut");
    }
  }
  if (m.lod === 0 && quality !== "eco") {
    m.partId("nose.rack.treads", "rib");
    for (let j = 0; j < 11; j++)
      m.box([0, h + 4.26, 9.93 + j * 0.201], [1.29, 0.03, 0.074], "detail");
    // Raised end rail and short paired markers clarify the lip over the
    // stationary guide when seen through the aperture at an oblique angle.
    m.partId("nose.rack.lip", "stop");
    m.box([0, h + 4.183, 12.141], [1.49, 0.18, 0.049], "trim");
    for (const [k, id] of sides) {
      m.partId("nose.rack." + id + ".clip", "latch");
      m.box([k * 0.54, h + 4.185, 12.173], [0.185, 0.094, 0.026], "gloss");
      m.partId("nose.bay." + id + ".cap", "collar");
      m.box([k * 0.612, h + 5.63, 9.745], [0.243, 0.156, 0.108], "gloss");
      m.box([k * 0.5, h + 4.008, 12.645], [0.247, 0.16, 0.059], "strut");
    }
    m.partId("nose.bay.slots", "grille");
    for (let j = 0; j < 6; j++)
      m.box([0, h + 4.69 + j * 0.19, 9.66], [0.98, 0.078, 0.115], "joint");
  }
}
