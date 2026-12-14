import type { Level, Mesh, V } from "@scenurgy/asset-sdk/skinned-mesh";
import { type Anatomy, type Stock, sides } from "../anatomy/shape";
import type { Fit } from "./controls";
import type { Horse } from "../horses";
import { pigmentField, weights } from "./skin";
import { openJaw, oralLining } from "./mouth";

interface Vertex {
  rest: V;
  point: V;
  mask: number;
  lower: boolean;
  tail: boolean;
}
export type Rim = readonly [V, V, V, V];
interface Rest {
  points: Vertex[];
  faces: Map<string, number[]>;
  rim: Rim[];
}

/** @param p - Triangle centre, metres. Ownership and binding use separate
 * domains: a hit has exactly one owner, adjacent owners can share a joint
 * blend, pigment and a smooth normal all the way through a shoulder. */
function owner(p: V, lower: boolean, tail: boolean, mask: number): string {
  const [x, y, z] = p,
    side = x > 0 ? "left" : "right";
  if (tail) return "tail";
  if (y > 2.065 && Math.abs(x) > 0.047 && z > 0.72) return side + "Ear";
  if (z > 1.025 && y > 1.57) return lower ? "mandible" : "muzzle";
  if (z > 0.718 && y > 1.61) return "head";
  if (y > 1.52 && z > 0.06) return mask < 0.31 ? "mane" : "neck";
  if (y < 1.055 && Math.abs(z + 0.18) > 0.37 && Math.abs(x) > 0.062) {
    const id = side + (z > 0 ? "Fore" : "Hind");
    if (y < 0.103) return id + "Foot";
    if (y < (z > 0 ? 0.33 : 0.46)) return id + ".ankle";
    return id + (y < 0.76 ? ".lower" : ".upper");
  }
  return "barrel";
}

/** @param level - Requested projection only. @param fit - Same fit as the
 * skeleton. The compiler supplies LE data, not JavaScript object graphs
 * or a glTF loader in the Gallery. Only this chunk enters a Worker. */
async function decode(level: Level, fit: Fit): Promise<Rest> {
  const loaders = [
    () => import("./compiled/near"),
    () => import("./compiled/mid"),
    () => import("./compiled/far"),
  ] as const;
  const { default: encoded } = await loaders[level]();
  const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
  const data = new DataView(bytes.buffer);
  let at = 0;
  const next = () => {
    const out = data.getUint16(at, true);
    at += 2;
    return out;
  };
  const signed = () => {
    const out = data.getInt16(at, true);
    at += 2;
    return out;
  };
  const count = next(),
    triangles = next(),
    links = next();
  if (data.byteLength !== 6 + 8 * count + 6 * triangles + 8 * links)
    throw Error("Invalid horse rest packet");
  const points = Array.from({ length: count }, (): Vertex => {
    const rest: V = [signed() / 25000, next() / 25000, signed() / 25000];
    const mask = data.getUint8(at++) / 255,
      domain = data.getUint8(at++);
    return { rest, point: fit(rest, domain === 2), mask, lower: domain === 1, tail: domain === 2 };
  });
  function get(i: number) {
    const v = points[i];
    if (!v) throw Error("Out of range horse vertex");
    return v;
  }
  const faces = new Map<string, number[]>();
  for (let i = 0; i < triangles; i++) {
    const a = next(),
      b = next(),
      c = next();
    const u = get(a),
      v = get(b),
      w = get(c);
    const center = (axis: 0 | 1 | 2) => (u.rest[axis] + v.rest[axis] + w.rest[axis]) / 3;
    const id = owner(
      [center(0), center(1), center(2)],
      u.lower || v.lower || w.lower,
      Number(u.tail) + Number(v.tail) + Number(w.tail) > 1,
      (u.mask + v.mask + w.mask) / 3,
    );
    let group = faces.get(id);
    if (!group) faces.set(id, (group = []));
    group.push(a, b, c);
  }
  const rim = Array.from(
    { length: links },
    (): Rim => [get(next()).point, get(next()).point, get(next()).point, get(next()).point],
  );
  return { points, faces, rim };
}

/** @param d - Sealed draft. @param p - Authored controls. @param fit -
 * Uniform bone and surface fitting. One draw shares indices across all
 * logical owners. No limb shell, second pelvis, or imported animation. */
export function surface(d: Anatomy, p: Horse, fit: Fit) {
  let source: Rest | undefined;
  const tint = pigmentField(p);
  const morph = openJaw(fit);
  // Pigment islands with genuinely different roughness need their own
  // draw (hoof, long hair). Copy only the exact shared edge at those
  // boundaries; all shoulder, hip and neck ownership shares one index set.
  const streams = new WeakMap<Mesh, Int32Array>();
  function emit(id: string, mesh: Mesh) {
    if (!source) throw Error("Missing horse rest surface");
    const points = source.points;
    const stream = streams.get(mesh) ?? new Int32Array(points.length).fill(-1);
    streams.set(mesh, stream);
    const index = (i: number) => {
      const prior = stream[i],
        v = points[i];
      if (prior === undefined || !v) throw Error("Missing horse rest point");
      if (prior >= 0) return prior;
      const next = mesh.vertex(
        v.point,
        weights(v.rest, v.tail),
        v.lower ? { jawOpen: morph(v.point) } : {},
        tint(v.rest, v.mask, v.tail),
      );
      stream[i] = next;
      return next;
    };
    const group = source.faces.get(id);
    if (!group) throw Error("Missing imported surface " + id);
    for (let i = 0; i < group.length; i += 3) {
      const a = group[i],
        b = group[i + 1],
        c = group[i + 2];
      if (a === undefined || b === undefined || c === undefined)
        throw Error("Invalid triangle list");
      mesh.tri(index(a), index(b), index(c));
    }
  }
  function part(id: string, type: string, parent: string, point: V, stock: Stock = "fur") {
    d.part(id, type, parent, fit(point, id === "tail"), stock, 2, (m) => {
      emit(id, m);
    });
  }
  part("barrel", "trunk", "body", [0, 1.2, -0.18]);
  part("neck", "neck", "body", [0, 1.63, 0.45]);
  part("head", "head", "neck", [0, 1.9, 0.84]);
  part("muzzle", "muzzle", "head", [0, 1.72, 1.11]);
  part("mandible", "jaw", "head", [0, 1.64, 1.1]);
  part("mane", "mane", "neck", [0, 1.78, 0.48], "plume");
  part("tail", "tail", "body", [0, 1.28, -1.02], "plume");
  for (const [s, side] of sides) {
    part(side + "Ear", "ear", "head", [s * 0.09, 2.1, 0.8]);
    for (const fore of [true, false]) {
      const id = side + (fore ? "Fore" : "Hind"),
        x = s * (fore ? 0.168 : 0.171),
        z = fore ? 0.4 : -0.81;
      const root = fit([x, 1.19, fore ? 0.362 : -0.723]);
      const bend: V = [x, fore ? 0.755 : 0.79, fore ? 0.201 : -0.561];
      const hock: V = [x, fore ? 0.335 : 0.465, fore ? 0.312 : -0.904];
      const foot: V = [x, 0.098, z];
      d.joint(id, "root", root);
      d.joint(id + "Bend", id, fit(bend));
      d.joint(id + "Hock", id + "Bend", fit(hock));
      d.joint(id + "Foot", id + "Hock", fit(foot));
      d.group(id, fore ? "foreleg" : "hindleg", "body", root);
      part(id + ".upper", "upper", id, bend);
      part(id + ".lower", "lower", id, hock);
      part(id + ".ankle", "ankle", id, foot);
      part(id + "Foot", "paw", id, foot, "horn");
      d.soles.set(id + "Foot", fit([x, 0, z]));
    }
  }
  for (let i = 0; i < 10; i++) {
    const t = i / 9;
    d.joint(
      "tail" + String(i),
      i ? "tail" + String(i - 1) : "root",
      fit([0, 1.35 - 1.062 * t, -1.018 - 0.076 * Math.sin(Math.PI * t * 0.74)], true),
    );
  }
  for (const [s, side] of sides) d.joint(side + "Ear", "head", fit([s * 0.084, 2.015, 0.786]));
  oralLining(d, fit, () => {
    if (!source) throw Error("Missing mouth rim");
    return source.rim;
  });
  return async (level: Level) => {
    source = await decode(level, fit);
  };
}
