import { light, glazing, type Bay } from "../historic/joinery";
import { turned } from "../historic/relief";
import type { Historic } from "../historic/parameters";
import { Elevation } from "../elevation";
import type { Civic } from "./parameters";

/** Keep the opaque thermal band separate from the real pane. The pressure
 * plates are the seam between neighbouring unitized panels. No room chart
 * belongs on the enamel, the guard or the fragments in a damaged light. */
export function curtain(e: Elevation, p: Civic, kit: Historic, b: Bay, detail: number) {
  const { d } = e,
    { u, y, z, h, bay: w, id, parent } = b,
    key = id + ".curtain",
    g = p.mullion,
    full = !d.level && detail > 0,
    mid = y + h * 0.5,
    t = p.spandrel,
    clear = h - t,
    lost = d.random(id + ".loss") < p.missing,
    broken = !lost && d.random(id + ".break") < p.shattered;
  d.group(key, "CurtainPanel", e.at(u, mid, z), parent);
  // Each panel returns to the core. No empty shaft remains between glass
  // and a stepped adjacent bay when inspected from a grazing angle.
  const back = 0.28 + z - 0.125;
  if(p.interior) {
    // Retain solid returns even when adjacent screens project by different amounts.
    for(const s of [-1,1]) e.box(key,key+".edge"+String(s),"WallPier","metal",u+s*(w/2-g/4),mid,(z-.28)/2,g/2,h,z+.28,true);
  } else e.box(key, key + ".back", "ExteriorWall", "panel", u, mid, z - 0.125 - back / 2, w, h, back);
  for (const s of [-1, 1]) {
    const name = key + (s < 0 ? ".low" : ".high");
    if (d.level && !p.interior)
      e.face(key, name, "Spandrel", "rail", u, mid + s * (h * 0.5 - t * 0.25), z, w, t * 0.5);
    else
      e.box(
        key,
        name,
        "Spandrel",
        "rail",
        u,
        mid + s * (h * 0.5 - t * 0.25),
        p.interior?(z-.28)/2:z - 0.066,
        w,
        t * 0.5,
        p.interior?z+.28:0.132,
        !!p.interior,
      );
  }
  glazing(e, kit, key, u, mid, z - 0.034, z - 0.113, w - g, clear, full, lost, broken);
  const member = (suffix: string, x: number, Y: number, W: number, H: number, edge: boolean) => {
    const address = key + suffix;
    if (d.level) e.face(key, address, "CurtainMullion", "metal", x, Y, z + 0.015, W, H);
    else {
      e.box(key, address, "CurtainMullion", "metal", x, Y, z - 0.027, W, H, 0.195);
      if (detail > 1 && edge)
        e.box(key, address + ".cap", "PressureCap", "trim", x, Y, z + 0.076, W * 0.63, H, 0.016);
      if (detail > 2 && edge)
        for (const s of [-1, 1])
          e.box(
            key,
            address + ".seal",
            "Seal",
            "rail",
            x + s * W * 0.44,
            Y,
            z + 0.074,
            W * 0.1,
            H,
            0.011,
          );
    }
  };
  // Half-width on each edge prevents z-fighting between adjacent panes.
  for (const s of [-1, 1])
    member(s < 0 ? ".left" : ".right", u + s * (w / 2 - g / 4), mid, g / 2, h, true);
  if (d.level === 2) return;
  const n = d.level ? Math.min(2, p.screenLights) : p.screenLights;
  for (let i = 1; i < n; i++)
    member(".upright" + String(i), u + w * (i / n - 0.5), mid, g * 0.77, h, false);
  for (const s of [-1, 1])
    member(s < 0 ? ".sill" : ".head", u, mid + s * clear * 0.5, w - g, g * 0.81, false);
  if (!d.level)
    for (let i = 1; i < p.screenRows; i++)
      member(".bar" + String(i), u, mid + clear * (i / p.screenRows - 0.5), w - g, g * 0.77, false);
}

/** A shallow, three-light projection. Each pane lies on its own tangent
 * instead of stretching a texture around a cylinder. Every spoke shares
 * both the return wall and the local parent, even under a low detail cap. */
export function bow(e: Elevation, p: Civic, kit: Historic, b: Bay, detail: number) {
  const { d } = e,
    { u, y, h, bay: w, id, parent, wall } = b;
  const depth = Math.min(p.bowDepth, w * 0.42),
    span = w * 0.97,
    base = y + Math.min(p.sill, h * 0.26),
    H = Math.min(p.openingHeight, y + h - base - 0.38),
    rise = y + h;
  d.group(id, "ProjectingBay", e.at(u, y, 0), parent);
  if(p.interior){
    // The sill and head close the hollow oriel against the floor edges.
    for(const s of [-1,1])e.box(id,id+".return"+String(s),"WallPier",wall,u+s*(span+w)/4,y+h/2,-.14,(w-span)/2,h,.28,true);
    e.box(id,id+".base","ExteriorWall",wall,u,(y+base)/2,-.14,span,base-y,.28,true);
    e.box(id,id+".top","ExteriorWall",wall,u,(rise+base+H)/2,-.14,span,rise-base-H,.28,true);
  }else e.box(id, id + ".stock", "ExteriorWall", wall, u, y + h / 2, -0.14, w, h, 0.28);
  const pts = [
    [-0.5, 0],
    [-0.207, 0.89],
    [0.207, 0.89],
    [0.5, 0],
  ].map(([x = 0, z = 0]) => [u + x * span, z * depth] as const);
  for (let k = 0; k < 3; k++) {
    const a = pts[k],
      c = pts[k + 1];
    if (!a || !c) throw Error("Missing bay tangent");
    const face = id + ".facet" + String(k),
      yaw = Math.atan2(a[1] - c[1], c[0] - a[0]),
      nx = Math.sin(yaw),
      nz = Math.cos(yaw),
      mid = (a[0] + c[0]) / 2,
      reach = (a[1] + c[1]) / 2,
      W = Math.hypot(a[1] - c[1], c[0] - a[0]),
      U = mid * nz - (reach + p.depth * 0.5) * nx,
      facade = new Elevation(d, yaw, mid * nx + (reach + p.depth * 0.5) * nz),
      ww = W * 0.72,
      cy = base + H / 2;
    d.group(face, "Window", facade.at(U, cy), id);
    if(p.interior){
      for(const s of [-1,1])facade.box(face,face+".side"+String(s),"WallPier",wall,U+s*(W+ww)/4,y+h/2,-.055,(W-ww)/2,h,.11,true);
      facade.box(face,face+".sill","ExteriorWall",wall,U,(y+base)/2,-.055,ww,base-y,.11,true);
      facade.box(face,face+".head","ExteriorWall",wall,U,(rise+base+H)/2,-.055,ww,rise-base-H,.11,true);
    }else facade.box(face, face + ".pier", "WallPier", wall, U, y + h / 2, -0.055, W, h, 0.11);
    const absent = d.random(face + ".loss") < p.missing;
    glazing(
      facade,
      kit,
      face,
      U,
      cy,
      0.047,
      0.012,
      ww,
      H,
      !d.level && detail > 0,
      absent,
      !absent && d.random(face + ".break") < p.shattered,
    );
    facade.box(
      face,
      face + ".seal",
      "BeltCourse",
      "stone",
      U,
      y + 0.074,
      0.016,
      W + 0.045,
      0.145,
      0.144,
    );
    if (d.level !== 2) {
      for (const s of [-1, 1])
        facade.box(
          face,
          face + ".jamb",
          "WindowFrame",
          "trim",
          U + (s * ww) / 2,
          cy,
          0.059,
          0.046,
          H,
          0.058,
        );
      facade.box(
        face,
        face + ".lintel",
        "Lintel",
        "trim",
        U,
        base + H,
        0.051,
        ww + 0.05,
        0.068,
        0.112,
      );
      if (!d.level && detail)
        facade.box(
          face,
          face + ".bar",
          "WindowFrame",
          "trim",
          U,
          base + p.transom * H,
          0.055,
          ww,
          0.041,
          0.052,
        );
    }
  }
  const cap = (Y: number, s: number) => {
    const points = pts.map(([x, z]) => e.at(x, Y, z));
    d.face(id + ".cap", "FloorSlab", "stone", [0, s, 0], points, { parent: id });
  };
  cap(y, -1);
  cap(rise, 1);
}

/** Retrofit units occupy the pier below a real sill. Mounting rails are
 * not painted onto the glass, and a short bulkhead doesn't receive one. */
export function cooler(e: Elevation, p: Civic, b: Bay, detail: number) {
  const { d } = e,
    { u, bay, y, h, id, z, parent } = b,
    key = id + ".ac",
    sill = Math.min(p.sill, h * 0.27);
  if (d.level || sill < 0.64 || bay < 1.78 || d.random(key) >= p.cooling) return;
  const width = Math.min(p.condWidth, bay * 0.44),
    x = u + (d.random(key + ".side") > 0.5 ? 1 : -1) * bay * 0.18,
    Y = y + sill * 0.5;
  e.box(parent, key, "Condenser", "trim", x, Y, z + 0.202, width, 0.464, 0.396);
  e.box(
    key,
    key + ".intake",
    "VentilationSlot",
    "metal",
    x - width * 0.095,
    Y,
    z + 0.414,
    width * 0.64,
    0.345,
    0.028,
  );
  if (!detail) return;
  const n = detail * 3 + 2;
  for (let i = 1; i < n; i++)
    e.face(
      key,
      key + ".grille",
      "Louvre",
      "trim",
      x - width * 0.095,
      Y + (i / n - 0.5) * 0.345,
      z + 0.43,
      width * 0.63,
      0.117 / n,
    );
  if (detail > 1)
    for (const s of [-1, 1])
      e.box(
        key,
        key + ".foot",
        "SupportArm",
        "metal",
        x + s * width * 0.36,
        Y - 0.25,
        z + 0.207,
        0.048,
        0.041,
        0.421,
      );
  if (detail > 2)
    e.box(
      key,
      key + ".cover",
      "AccessLid",
      "light",
      x + width * 0.35,
      Y,
      z + 0.404,
      width * 0.17,
      0.31,
      0.021,
    );
}

/** Frontage blades can become paired monumental columns. Their load line
 * always starts on the podium, never in a virtual room. */
export function blades(
  e: Elevation,
  p: Civic,
  id: string,
  x: number,
  y: number,
  height: number,
  detail: number,
) {
  const { d } = e,
    t = p.finWidth / (1 + p.twin * 0.6),
    h = Math.max(height * 0.39, height - p.finInset),
    n = p.twin > 0.03 ? 2 : 1;
  for (let j = 0; j < n; j++) {
    const u = x + (j - (n - 1) / 2) * (t + p.twin * 0.38),
      key = id + ".blade" + String(j),
      depth = p.finDepth,
      r = Math.min(t * 0.5, depth * 0.5),
      z = Math.max(p.screenWidth ? p.screenDepth : 0, p.pierBays ? p.pierDepth : 0);
    if (p.orderRound) {
      e.box(
        id,
        key + ".stem",
        "WallPier",
        "stone",
        u,
        y + h * 0.5,
        (z + depth - r) / 2,
        t,
        h,
        z + depth - r,
      );
      turned(
        d,
        id,
        key,
        "Column",
        "stone",
        e.at(u, y, z + depth - r),
        [
          [0, r],
          [0.125, r * 1.09],
          [0.23, r],
          [h - 0.24, r * (1 - p.orderRound * 0.11)],
          [h - 0.21, r * 1.13],
          [h, r * 1.17],
        ],
        d.level ? 6 : 6 + detail * 4,
      );
    } else {
      e.box(id, key, "VerticalBlade", "accent", u, y + h / 2, (z + depth) / 2, t, h, z + depth);
      if (detail && !d.level)
        e.box(
          id,
          key + ".edge",
          "PressureCap",
          "metal",
          u,
          y + h / 2,
          z + depth,
          t * 0.84,
          h,
          0.028,
        );
    }
  }
}

/** Build a normal punched bay using the same measured masonry as the
 * historic shells. A broad jamb is not an instruction to change usage. */
export function punched(
  e: Elevation,
  p: Civic,
  kit: Historic,
  b: Bay,
  detail: number,
  pier: boolean,
  podium: boolean,
  deck: boolean,
) {
  const width = pier ? p.pierWidth * b.bay : podium ? p.podiumWidth * b.bay : p.openingWidth;
  light(
    e,
    {
      ...kit,
      openingWidth: width,
      sill: podium ? p.podiumSill : p.sill,
      openingHeight: podium ? b.h : p.openingHeight,
      lights: pier ? 1 : p.lights,
    },
    b,
    detail,
    false,
    false,
    deck,
    false,
  );
  if (!pier && !podium && !deck) cooler(e, p, b, detail);
}
