import type { Finish } from "@scenurgy/buildings-pack/houses/draft";
import type { Elevation } from "../elevation";
import type { Stalinka } from "./parameters";

/** A filled, moulded head viewed in an elevation's (u,Y) plane.
 * @param e - Wall chart. @param id - Local owner (one moulding per opening).
 * @param parent - Portal, attic or window. @param u - Symmetry axis.
 * @param y - Spring line. @param z - Face datum. @param w - Clear span.
 * @param rise - Height to apex; zero means a straight cornice.
 * @param curve - Blend between straight gable flanks and an elliptical segment.
 * @param gauge - Trim section in metres. @param infill - Recessed face stock.
 * @param returnDepth - Thickness of a free-standing crown. Zero omits hidden backs.
 * Each strip is convex; the cap and its infill share the same sampled points
 * even when the reduced model drops half the voussoirs. */
export function head(
  e: Elevation,
  id: string,
  parent: string,
  u: number,
  y: number,
  z: number,
  w: number,
  rise: number,
  curve: number,
  gauge: number,
  infill: Finish,
  returnDepth = 0,
) {
  const { d } = e;
  if (rise < 0.025) {
    e.box(parent, id, "Pediment", "light", u, y, z, w + gauge, gauge, gauge);
    return;
  }
  const n = curve === 0 ? 2 : d.level === 0 ? 12 : d.level === 1 ? 6 : 4;
  const vertex = (i: number) => {
    const t = (2 * i) / n - 1;
    // Sine reduces edge tessellation error under a nearly vertical tangent.
    const x = Math.sin((t * Math.PI) / 2);
    return [
      u + (x * w) / 2,
      y + rise * ((1 - curve) * (1 - Math.abs(x)) + curve * Math.cos((t * Math.PI) / 2)),
    ] as const;
  };
  const opt = { parent };
  for (let i = 0; i < n; i++) {
    const [x, a] = vertex(i),
      [xx, b] = vertex(i + 1);
    const base = e.at(x, y - 0.011, z),
      next = e.at(xx, y - 0.011, z);
    d.face(
      id + ".fill",
      "Tympanum",
      infill,
      [e.nx, 0, e.nz],
      [base, next, e.at(xx, b, z), e.at(x, a, z)],
      opt,
    );
    if (returnDepth > 0) {
      // In a detached attic the upper curved plane is visible from above
      // and from the yard. Mirror the infill and close its stepped coping.
      const far = z - returnDepth;
      d.face(
        id + ".fill",
        "Tympanum",
        infill,
        [-e.nx, 0, -e.nz],
        [e.at(x, y - 0.011, far), e.at(xx, y - 0.011, far), e.at(xx, b, far), e.at(x, a, far)],
        opt,
      );
      d.face(
        id,
        "Pediment",
        "light",
        [0, 1, 0],
        [e.at(x, a, z), e.at(xx, b, z), e.at(xx, b, far), e.at(x, a, far)],
        opt,
      );
      d.beam(
        id,
        "Pediment",
        "light",
        e.at(x, a, far - 0.035),
        e.at(xx, b, far - 0.035),
        gauge,
        gauge * 1.3,
        opt,
      );
    }
    d.beam(
      id,
      "Pediment",
      "light",
      e.at(x, a, z + 0.035),
      e.at(xx, b, z + 0.035),
      gauge,
      gauge * 1.3,
      opt,
    );
  }
}

/** The ashlar mortar follows a running bond. Clip both courses and perpends to
 * the actual aperture, avoiding stripes across windows. Return it as continuous
 * mortar in one hit interval per bay, not hundreds of anonymous draw calls.
 * @param e - Wall chart. @param p - Validated stock. @param parent - Storey.
 * @param id - One panel's joints. @param u - Bay axis. @param y - Bay base.
 * @param z - Wall face. @param w - Bay span. @param h - Storey height.
 * @param a - Opening width. @param sill - Local opening base. @param b - Opening height. */
export function courses(
  e: Elevation,
  p: Pick<Stalinka, "joint" | "courses" | "crossJoints">,
  parent: string,
  id: string,
  u: number,
  y: number,
  z: number,
  w: number,
  h: number,
  a: number,
  sill: number,
  b: number,
) {
  const j = p.joint;
  if (!(j > 0) || e.d.level) return;
  const pitch = h / p.courses;
  for (let k = 0; k < p.courses; k++) {
    const t = k * pitch,
      bottom = y + t,
      mid = bottom + pitch / 2;
    const side = (w - a) / 2;
    const band = (x: number, l: number) => {
      e.face(parent, id, "AshlarJoint", "mortar", x, bottom + j / 2, z + 0.003, l, j);
    };
    if (t < sill - j || t >= sill + b) band(u, w);
    else for (const s of [-1, 1]) band(u + (s * (a + side)) / 2, side);
    if (!p.crossJoints) continue;
    // Width adapts to the bay while retaining a half-course offset.
    for (let l = 0; l < 4; l++) {
      const x = ((l + (k % 2 ? 0.75 : 0.25) - 2) * w) / 4;
      if (Math.abs(x) < a / 2 + j && t + pitch > sill && t < sill + b) continue;
      if (e.d.random(id + "." + String(k) + "." + String(l)) < p.crossJoints)
        e.face(parent, id, "AshlarJoint", "mortar", u + x, mid, z + 0.003, j, pitch - j);
    }
  }
}

/** One shaft orders multiple storeys. @param e - Building elevation.
 * @param p - Relief controls. @param parent - Continuous facade. @param id - Shaft address.
 * @param u - Axis between adjacent openings. @param y - Foot. @param h - Clear height.
 * @param w - Width constrained by the narrowest gap between framed openings. */
export function pilaster(
  e: Elevation,
  p: Pick<Stalinka, "relief" | "capital" | "flutes">,
  parent: string,
  id: string,
  u: number,
  y: number,
  h: number,
  w: number,
) {
  const { d } = e,
    t = p.relief;
  d.group(id, "Pilaster", e.at(u, y), parent);
  e.box(id, id + ".shaft", "WallPier", "stone", u, y + h / 2, t / 2, w, h, t);
  if (d.level === 2) return;
  const cap = w * (1 + p.capital * 0.47);
  e.box(id, id + ".foot", "Pedestal", "light", u, y + 0.14, t * 0.59, cap, 0.28, t * 1.18);
  e.box(id, id + ".cap", "Capital", "light", u, y + h - 0.106, t * 0.65, cap, 0.212, t * 1.3);
  if (d.level) return;
  e.box(
    id,
    id + ".neck",
    "Abacus",
    "stone",
    u,
    y + h - 0.31,
    t * 0.57,
    (cap + w) / 2,
    0.19,
    t * 1.14,
  );
  for (let i = 0; i < p.flutes; i++) {
    const x = u + ((i + 0.5) / p.flutes - 0.5) * w * 0.83;
    e.box(
      id,
      id + ".fillet" + String(i),
      "Fillet",
      "light",
      x,
      y + h / 2 - 0.07,
      t + 0.016,
      w * 0.09,
      h - 0.88,
      0.035,
    );
  }
}

/** A balcony may be topped by a second slab supported by two giant columns.
 * @param e - Local facade. @param p - Rail/column inputs. @param parent - Owning storey.
 * @param id - Independent stack/floor id. @param u - Centre. @param y - Deck top.
 * @param z - Back face. @param w - Full span. @param portico - Clear column-storey count.
 * @param columns - Terminate the order in a stone balcony instead of plain ironwork. */
export function balcony(
  e: Elevation,
  p: Pick<
    Stalinka,
    "cantilever" | "railHeight" | "stoneRails" | "spindles" | "brackets" | "storeyHeight"
  >,
  parent: string,
  id: string,
  u: number,
  y: number,
  z: number,
  w: number,
  portico: number,
  columns: boolean,
) {
  const { d } = e,
    t = p.cantilever,
    h = p.railHeight,
    stone = columns || d.random(id + ".stone") < p.stoneRails,
    role = stone ? "stone" : "rail",
    bar = stone ? 0.1 : 0.039,
    lip = z + t - 0.052;
  d.group(id, "Balcony", e.at(u, y, z), parent);
  e.box(
    id,
    id + ".slab",
    "FloorSlab",
    "panel",
    u,
    y - 0.106,
    z + t / 2 - 0.03,
    w,
    0.212,
    t + 0.06,
    true,
  );
  e.box(id, id + ".rail", "Handrail", role, u, y + h, lip, w, bar, bar * 1.22);
  // Keep two paths down to the slab even when every spindle is culled.
  // Return rails follow the front pitch. Mid retains a subset of existing IDs.
  const n = Math.min(p.spindles, Math.floor(w / (bar * 1.7))),
    sides = Math.max(2, Math.round((n * t) / w));
  for (const s of [-1, 1]) {
    const x = u + (s * (w - bar)) / 2,
      side = id + (s < 0 ? ".l" : ".r");
    e.box(id, side + ".post", "CornerPost", role, x, y + h / 2, lip, bar * 1.3, h, bar * 1.3);
    if (d.level === 2) continue;
    e.box(id, side + ".rail", "Handrail", role, x, y + h, z + t / 2, bar, bar, t);
    if (!d.level) {
      for (let i = 1; i < sides; i++)
        e.box(
          id,
          side + ".bar" + String(i),
          "Baluster",
          role,
          x,
          y + h / 2,
          z + ((t - 0.06) * i) / sides,
          bar * 0.72,
          h,
          bar * 0.72,
        );
      if (p.brackets > 0.02) {
        // Corbels taper in two courses, tight to both wall face and slab.
        const x0 = u + 0.78 * (x - u),
          b = p.brackets;
        e.box(
          id,
          side + ".console",
          "Corbel",
          "stone",
          x0,
          y - 0.212 - b * 0.27,
          z + t * 0.34,
          0.21,
          b * 0.54,
          t * 0.68,
        );
        e.box(
          id,
          side + ".heel",
          "Corbel",
          "stone",
          x0,
          y - 0.212 - b * 0.77,
          z + t * 0.18,
          0.17,
          b * 0.46,
          t * 0.36,
        );
      }
    }
  }
  // The actual World selects this Far stock even close to a building. Keep
  // a bounded subset of the existing Mid rods down to the slab. Dropping every
  // spindle made a cast balustrade and an iron guard look like the same bare
  // two-post frame; choosing from the same station list keeps LOD IDs stable.
  const stride = d.level ? 3 : 1,
    stations = Math.ceil((n - 1) / stride),
    retained = d.level === 2 ? Math.min(4, stations) : stations;
  for (let k = 0; k < retained; k++) {
    const index = d.level === 2 && retained > 1
      ? Math.round(k * (stations - 1) / (retained - 1))
      : k;
    const i = 1 + index * stride;
    const x = u + (i / n - 0.5) * (w - bar),
      spindle = id + ".bar" + String(i);
    e.box(id, spindle, "Baluster", role, x, y + h / 2, lip, bar * 0.74, h, bar * 0.74);
    if (!d.level && stone) {
      e.box(
        id,
        spindle,
        "Baluster",
        role,
        x,
        y + h * 0.31,
        lip,
        bar * 1.22,
        h * 0.29,
        bar * 1.22,
      );
      e.box(
        id,
        spindle,
        "Baluster",
        role,
        x,
        y + h * 0.84,
        lip,
        bar * 1.18,
        h * 0.07,
        bar * 1.18,
      );
    }
  }
  if (d.level < 2)
    e.box(id, id + ".shoe", "BottomRail", role, u, y + (stone ? 0.07 : 0.15), lip, w, bar, bar);
  if (!portico) return;
  const height = portico * p.storeyHeight - 0.212;
  for (const s of [-1, 1]) {
    const x = u + s * (w / 2 - 0.24),
      at = lip - 0.12,
      name = id + (s < 0 ? ".colL" : ".colR");
    e.box(id, name, "Column", "stone", x, y + height / 2, at, 0.29, height, 0.29);
    if (!d.level) {
      // Two crossed sections leave an octagonal outline, not a square beam.
      d.box(name, "Column", "stone", e.at(x, y + height / 2, at), [0.29, height, 0.29], {
        parent: id,
        rotateY: e.yaw + Math.PI / 4,
      });
      e.box(id, name + ".cap", "Capital", "light", x, y + height - 0.135, at, 0.46, 0.27, 0.46);
      e.box(id, name + ".base", "Pedestal", "stone", x, y + 0.27, at, 0.4, 0.54, 0.4);
    }
  }
}
