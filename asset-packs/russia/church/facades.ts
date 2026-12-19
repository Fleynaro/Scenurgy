import { arch, medallion, Bay, type Site } from "./stonework";
import { apseDoor } from "./interior";
import { lining, type Opening } from "../interiors/lining";
import { lancet, portal, rose } from "./openings";

/** @param e - Gable spring. A curved masonry crown stands proud of the hip.
 * Unlike a decal on top of the roof it has an inner face and a radial cap.
 * Optional ceramic inlays are stylised, not reproductions of icon paintings. */
function zakomara(s: Site, e: Bay, parent: string, w: number, h: number) {
  const { q, d, p } = s,
    r = w * 0.474,
    peak = p.ogive,
    th = Math.min(h * 0.36, w * 0.043),
    id = parent + ".gable",
    z = p.relief * 0.43;
  const back = new Bay(d, e.at(0, 0, z - 0.38), e.yaw + Math.PI);
  medallion(s, e, parent, id, "GableWall", "wall", r, h, z, peak);
  medallion(s, back, parent, id, "GableWall", "wall", r, h, 0, peak);
  arch(s, e, parent, id + ".cap", "Moulding", "light", r - th, h - th, z + 0.04, th, peak, 0.426);
  if (q >= 3)
    arch(s, e, parent, id + ".rim", "Coping", "roof", r, h, z + 0.082, th * 0.31, peak, 0.48);
  if (q >= 2 && p.mural > 0) {
    const inset = 0.84 * p.mural;
    medallion(
      s,
      e,
      parent,
      id + ".tile",
      "Lunette",
      "accent",
      r * inset,
      h * inset,
      z + 0.012,
      peak,
    );
    if (q >= 3) {
      const centre = e.offset(0, h * inset * 0.37),
        disc = Math.min(r, h) * inset * 0.18;
      arch(
        s,
        centre,
        parent,
        id + ".roundel",
        "Mosaic",
        "metal",
        disc,
        disc,
        z + 0.023,
        disc * 0.18,
        0,
        0,
        true,
      );
      for (let j = 0; j < 12; j++) {
        const theta = (j * Math.PI) / 6;
        const node = (k: number) =>
          centre.at(Math.cos(theta) * k * disc, Math.sin(theta) * k * disc, z + 0.028);
        d.beam(
          id + ".rays",
          "Mosaic",
          "metal",
          node(1.2),
          node(j % 3 ? 1.41 : 1.62),
          0.063 * disc,
          0.035 * disc,
          { parent },
        );
      }
    }
  }
}
/** @param e - Position at cornice height. The sloped fascia and tympanum
 * use the same endpoints even when the portico is deeper than the eaves. */
export function pediment(s: Site, e: Bay, parent: string, span: number, h: number, depth: number) {
  const { d, q } = s,
    peak = e.at(0, h, depth),
    left = e.at(-span / 2, 0, depth),
    right = e.at(span / 2, 0, depth);
  d.face(parent + ".fronton", "Tympanum", "wall", [e.nx, 0, e.nz], [left, right, peak], { parent });
  for (const sign of [-1, 1]) {
    const x = (sign * span) / 2,
      t = Math.min(span * 0.046, 0.33);
    d.beam(parent + ".rake", "Cornice", "light", e.at(x, 0, depth), peak, t, 0.26, { parent });
    d.face(
      parent + ".gableRoof",
      "RoofPlane",
      "roof",
      [0, 1, 0],
      [e.at(x, 0, depth + 0.16), e.at(0, h, depth + 0.16), e.at(0, h, -0.33), e.at(x, 0, -0.33)],
      { parent },
    );
    if (q >= 3)
      d.beam(
        parent + ".lower",
        "Moulding",
        "stone",
        e.at(x * 0.87, 0, depth + 0.054),
        e.at(0, h * 0.87, depth + 0.054),
        t * 0.41,
        0.14,
        { parent },
      );
  }
}
/** @param e - Foot of an order. @param w - Shaft width. @param h - To underside of cornice. */
export function pilaster(
  s: Site,
  e: Bay,
  parent: string,
  id: string,
  w: number,
  h: number,
  depth: number,
) {
  const { q } = s;
  e.box(parent, id, "Pilaster", "light", 0, h / 2, depth / 2, w, h, depth);
  if (!q) return;
  const b = Math.min(h * 0.07, w * 0.53);
  for (const sign of [-1, 1]) {
    const y = sign === 1 ? h - b / 2 : b / 2;
    e.box(parent, id + ".collar", "Capital", "stone", 0, y, depth / 2, 1.25 * w, b, depth * 1.41);
    if (q >= 3)
      e.box(
        parent,
        id + ".collar",
        "Capital",
        "stone",
        0,
        y - sign * b * 0.68,
        depth / 2,
        1.1 * w,
        b * 0.21,
        depth * 1.28,
      );
  }
  if (q >= 4)
    for (const side of [-1, 1])
      e.box(
        parent,
        id + ".filet",
        "Fillet",
        "light",
        side * w * 0.36,
        h / 2,
        depth,
        w * 0.086,
        h - 2.6 * b,
        depth * 0.18,
      );
}
/** @param e - Wall centre at sill datum. @param n - Bay count.
 * @param entry - Place an actual paired portal on the centre axis.
 * @param plain - A low connecting bay has no tall curved crowns.
 * @param screened - A curved apse owns the lower wall. Continue only the
 * visible upper belt, zakomaras and side piers; never put glass inside it.
 * The available clear rectangle limits rise/count, rather than changing
 * the physical envelope when a control is turned up on a narrow chapel. */
export function facade(
  s: Site,
  e: Bay,
  parent: string,
  name: string,
  span: number,
  height: number,
  n: number,
  entry = false,
  plain = false,
  screened = false,
) {
  // Resolve the maximum rhythm the wall physically admits. Central doors
  // always keep an odd number of bays and at least one real panel.
  if (entry) n = Math.min(n, 1 + 2 * Math.max(0, Math.floor((span / 2.3 - 1) / 2)));
  else n = Math.min(n, Math.max(1, Math.floor(span / 1.18)));
  const { p, d, q } = s,
    id = parent + "." + name,
    b = span / n,
    shaft = b * p.pilaster,
    crown = plain ? 0 : Math.min(p.bayRise * b, height * 0.33),
    high = height * 0.88,
    raised = entry && p.pediment > 0,
    deep = entry && !plain ? p.portico : 0;
  d.group(id, "Facade", e.origin, parent);
  for (let i = 0; i <= n; i++) {
    const u = (i - n / 2) * b + (i === 0 ? shaft / 2 : i === n ? -shaft / 2 : 0);
    const mask = screened && Math.abs(u) <= span * p.apseSpan * 0.53;
    if (!mask)
      pilaster(s, e.offset(u, 0), id, id + ".pier" + String(i), shaft, height - 0.2, p.relief);
    if (i === n) break;
    const mid = (i + 0.5 - n / 2) * b,
      face = e.offset(mid, 0),
      bay = id + ".b" + String(i),
      centre = i === Math.floor(n / 2),
      door = entry && centre,
      hidden = screened && Math.abs(mid) < span * p.apseSpan * 0.53 + b * 0.5,
      highEye = !hidden && (centre || p.roundels) && !plain && p.oculus > 0,
      eye = highEye ? Math.min(b * p.oculus * 0.5, height * (door ? 0.092 : 0.116)) : 0,
      midY = high - eye * 1.25,
      windowTop = high - eye * 2.56 - height * (eye ? 0.034 : 0.08);
    d.group(bay, "ChurchBay", face.origin, id);
    const holes: Opening[] = [];
    if (door) {
      holes.push(portal(s, face, bay, bay + ".door", b * (1 - p.pilaster), windowTop));
      if (p.interior)
        s.entries?.push({ id: bay + ".threshold", position: face.origin, yaw: face.yaw });
    } else if (!hidden) {
      // Very narrow wall cells collapse to one light, rather than letting
      // the glazing bars cut through a neighbouring pilaster.
      const k = plain ? 1 : Math.min(p.lights, Math.max(1, Math.floor(b / 1.65))),
        clear = b * (1 - p.pilaster * 2.17),
        w = Math.min(clear * p.windows * 1.87, clear / (1.38 * k), windowTop * 0.49),
        h = Math.min(windowTop * 0.78, height * p.windowRise),
        bottom = (windowTop - h) * (plain ? 0.47 : 0.68);
      // Fit the rectangular clear stem to the same spring line as the
      // external fan. Only the curved fan retains its masonry backing.
      for (let j = 0; j < k; j++) {
        holes.push({
          x: (j + 0.5 - k / 2) * w * 1.29,
          y: bottom,
          w,
          h: h - Math.min(0.5 * w * (1 + p.ogive * 0.65), h * 0.39),
        });
        lancet(
          s,
          face.offset((j + 0.5 - k / 2) * w * 1.29, bottom),
          bay,
          bay + ".w" + String(j),
          w,
          h,
        );
      }
      if ((q >= 3 || p.interior) && !plain && bottom > 2.45) {
        holes.push({
          x: 0,
          y: bottom * 0.146,
          w: w * 0.78,
          h: bottom * 0.59 - Math.min(0.39 * w * (1 + p.ogive * 0.65), bottom * 0.59 * 0.39),
        });
        // A second, shorter light below the high sanctuary windows.
        lancet(s, face.offset(0, bottom * 0.146), bay, bay + ".low", w * 0.78, bottom * 0.59, true);
      }
    }
    if (screened && p.interior) {
      // A sanctuary door often crosses more than one rear-wall bay.
      for (let j = -p.apsePairs; j <= p.apsePairs; j++) {
        const opening = apseDoor(p, j);
        if (opening && Math.abs(mid - opening.x) < (b + opening.w) / 2)
          holes.push({ ...opening, x: opening.x - mid });
      }
    }
    if (p.interior) lining(face, bay, b, height, 0.28, holes);
    // Seat a blind arcade in the empty frieze above the highest light.
    // A nave with roundels uses that band for the glass instead. On the
    // apse wall the clearance begins above the extrados of its lead cap.
    const apseTop =
        height * p.apseHeight +
        Math.min(height * 0.37, (p.apseSpan * span * 0.51 * p.apseRun) / (1 + 2 * p.apsePairs)),
      floor = hidden ? apseTop : windowTop,
      space = height - 0.89 - floor,
      count = Math.min(p.arcature, Math.floor((b * (1 - 2.2 * p.pilaster)) / 0.62));
    if (count && !eye && !plain && space > 0.95 && q >= 3) {
      const pitch = (b * (1 - 2.2 * p.pilaster)) / count,
        radius = Math.min(pitch * 0.405, space * 0.27),
        base = floor + space * 0.12,
        length = space * 0.78 - radius,
        band = radius * 0.19,
        name = bay + ".arcature";
      face.box(
        bay,
        name,
        "Moulding",
        "stone",
        0,
        base,
        p.relief * 0.2,
        pitch * count,
        band,
        p.relief * 0.46,
      );
      for (let index = 0; index < count; index++) {
        const axis = (index + 0.5 - count / 2) * pitch;
        const spring = face.offset(axis, base + length);
        arch(
          s,
          spring,
          bay,
          name,
          "Moulding",
          "light",
          radius,
          radius,
          p.relief * 0.54,
          band,
          p.ogive,
          q >= 4 ? p.relief * 0.55 : 0,
        );
        for (const k of [-1, 1])
          face.box(
            bay,
            name,
            "Moulding",
            "light",
            axis + k * (radius + band / 2),
            base + length / 2,
            p.relief * 0.27,
            band,
            length,
            p.relief * 0.55,
          );
        if (q >= 4) {
          medallion(
            s,
            spring,
            bay,
            name + ".boss",
            "Mosaic",
            "stone",
            radius * 0.68,
            radius * 0.68,
            0.004,
            0,
            true,
          );
          medallion(
            s,
            spring,
            bay,
            name + ".leaf",
            "Mosaic",
            "metal",
            radius * 0.27,
            radius * 0.27,
            0.008,
            0,
            true,
          );
        }
      }
    }
    if (eye) rose(s, face.offset(0, midY), bay, bay + ".rose", eye);
    if (!raised && crown > 0)
      zakomara(s, face.offset(0, height - 0.235), bay, b, crown * (centre ? 1.16 : 1));
    if (q >= 3 && p.dentils) {
      const dw = (b - shaft) / p.dentils;
      for (let j = 0; j < p.dentils; j++)
        face.box(
          bay,
          bay + ".dentils",
          "Dentil",
          "light",
          (j + 0.5 - p.dentils / 2) * dw,
          height - 0.4,
          p.relief * 0.49,
          dw * 0.63,
          0.25,
          p.relief * 1.09,
        );
    }
    if (q >= 2 && d.random(bay + ".crack") < p.cracks) {
      // A deterministic branching fracture in the lime coat, distinct from
      // optional physical damage and absent on the cheap distant shell.
      const x = -b * 0.34,
        seed = d.random(bay + ".branch"),
        y = height * (0.47 + 0.31 * seed);
      let start = face.at(x, y, 0.014);
      for (let j = 0; j < 6; j++) {
        const next = face.at(
          x + (d.random(bay + String(j)) - 0.5) * b * 0.085,
          y - (j + 1) * height * 0.028,
          0.014,
        );
        d.beam(bay + ".crack", "PlasterCrack", "worn", start, next, 0.027 - 0.002 * j, 0.031, {
          parent: bay,
        });
        start = next;
      }
    }
  }
  e.box(
    id,
    id + ".belt",
    "Cornice",
    "light",
    0,
    height - 0.26,
    p.relief * 0.44,
    span,
    0.22,
    p.relief,
  );
  if (q >= 2)
    e.box(
      id,
      id + ".belt",
      "Cornice",
      "light",
      0,
      height - 0.62,
      p.relief * 0.29,
      span,
      0.13,
      p.relief * 0.62,
    );
  if (raised)
    pediment(
      s,
      e.offset(0, height - 0.03),
      id,
      span + p.eaves * 2,
      span * p.pediment,
      deep + p.eaves,
    );
  if (deep) {
    e.box(
      id,
      id + ".canopy",
      "RoofDeck",
      "light",
      0,
      height - 0.17,
      deep / 2,
      span + 0.16,
      0.34,
      deep + 0.21,
    );
    for (const sign of [-1, 1])
      for (const f of [0.34, 0.45]) {
        const pos = e.offset(sign * f * span, 0, deep - 0.21);
        pilaster(
          s,
          pos,
          id,
          id + ".post" + String(sign) + "n" + String(Math.round(f * 100)),
          Math.min(0.61, span * 0.071),
          height - 0.28,
          0.42,
        );
      }
  }
}
