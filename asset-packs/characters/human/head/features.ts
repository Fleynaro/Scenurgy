import type { Draft, V } from "../mesh";
import { point } from "./expression";
import { type Face, type Side, bell, mix, ramp } from "./frame";

/**
 * @param d - Construction receiver.
 * @param f - Current landmarks.
 * @param side - Anatomical sign.
 * A rolled helix encircles a darker concha. The cup faces outward and
 * forward. Taper its lower lobe and rotate the upper tip back toward the
 * occiput rather than scaling a circular outline into an ellipse.
 */
export function ear(d: Draft, f: Face, side: Side): void {
  const r = f.ring(98)[1],
    k = 0.82 + 0.36 * f.p.earSize;
  // Keep the lobule close to the jaw. A modest outward cant makes
  // the upper helix more visible in front view than the lower lobe.
  const spread = 0.24 + 0.42 * f.p.earAngle;
  const id = side > 0 ? "ear.left" : "ear.right";
  // One helix changes shape in place. Normalize only when the sum
  // exceeds one so independent overrides never extrapolate past any
  // of the three terminal shapes or sprout a second unattached pair.
  const t = f.traits;
  const sum = t ? t.pointedEars + t.catEars + t.finEars : 0;
  const scale = Math.max(1, sum);
  // The new reference pinnae sit outboard of the expanded temples.
  // Broadly non-human ears retain the original concha/tip transition.
  const auricle = f.studio ? 1 - ramp(sum) : 0;
  const point = (t?.pointedEars ?? 0) / scale;
  const cat = (t?.catEars ?? 0) / scale;
  const fin = (t?.finEars ?? 0) / scale;
  // Walk the feline root along the temple. Its flared base intersects
  // the vault below the loose ends of the hair. The origin of every
  // other cup remains on the 98 mm ring beside the mandibular hinge.
  const root: V = [side * mix(r, f.ring(190)[1], cat), 98 + 92 * cat, -4 + 30 * cat];
  d.part(id, "ear", "head", f.pos(root), "skin", 2, (m, lod) => {
    m.grid(
      // Multiples of sixteen sample every fin tip and notch. Other
      // extended ears need only multiples of eight to retain both apices.
      (fin ? ([48, 32, 16] as const) : sum ? ([24, 16, 8] as const) : ([24, 16, 9] as const))[lod],
      auricle && lod === 0 ? 20 : ([15, 9, 5] as const)[lod],
      (s, v) => {
        const a = s * Math.PI * 2,
          angle = Math.PI * v;
        const w = Math.sin(angle),
          x = w * Math.cos(a),
          y = w * Math.sin(a);
        const bowl = bell(x + 0.17, 0.39) * bell(y + 0.09, 0.54);
        const relief = 5.7 * bell(w - 0.86, 0.11) - 4 * bowl + 3.4 * bell(w - 0.52, 0.11);
        // Antihelix curves up from the lobe, bifurcating under the
        // helix. A forward tragus bounds the concha. Each structure is
        // modelled in depth; colour does not imitate a directional shadow.
        const inner = bell(x - 0.34 + 0.59 * y * y, 0.165) * bell(y + 0.08, 0.59);
        const fork = bell(x - 0.28 + 1.38 * (y - 0.18), 0.22) * bell(y - 0.35, 0.2);
        const tragus = bell(x + 0.52, 0.24) * bell(y + 0.22, 0.21);
        const earRelief =
          6.2 * bell(w - 0.86, 0.108) * (0.78 + 0.28 * y) +
          3.7 * inner +
          2.8 * fork +
          4.6 * tragus -
          5.4 * bowl;
        const h = -6 * Math.cos(angle) + (v > 0.5 ? mix(relief, earRelief, auricle) : 0);
        const lobe = 1 + 0.26 * y;
        const width =
          0.4 + 1.6 * y + auricle * (3.4 + 0.9 * y) + 13.4 * x * spread * lobe + 0.69 * h;
        const depth = -13 * x * lobe - 5 * y + spread * h;
        let u = r + k * width,
          height = 98 + 29 * k * y,
          z = -3 + k * depth;
        let shade = v > 0.5 ? 1 - 0.46 * bowl - 0.32 * bell(w - 0.71, 0.12) : 0.91;
        if (sum) {
          // The oblique tip stretches the upper-rear diagonal of the
          // disc. Its absolute transverse distance |x-y| pinches the rim
          // into a sharp point. Feline ears instead face forward with
          // a broad triangular base and a high, slightly outward apex.
          const peak = Math.max(0, (x + y) * Math.SQRT1_2) * (1 - 0.55 * Math.abs(x - y));
          const taper = (1 - 0.6 * y) * x;
          const apex = Math.max(0, y) * (1 - 0.77 * Math.abs(x));
          // Eight angular ridges per full turn give three prominent
          // free rays on the outer half of the web. The inner half
          // stays buried. Suppress the wave at both polar centres.
          const ray = Math.max(0, Math.cos(8 * a)) ** 3 * ramp((x + 0.23) / 0.76) * w;
          const flare = 1 + 0.52 * ray;
          const dx =
            width * (1 - cat - fin) +
            point * ((28 + 26 * spread) * peak + 9 * x) +
            cat * (33 * taper + 13 * y + 0.34 * h) +
            fin * ((34 + 14 * spread) * x * flare + 0.41 * h);
          const dy =
            29 * y +
            39 * point * peak +
            cat * (8 * y + 32 * apex) +
            fin * ((41 * flare - 29) * y + 13 * x);
          const dz =
            depth * (1 - cat - fin) -
            30 * point * peak +
            cat * (-14 * taper - 9 * y + 1.2 * h) +
            fin * (-29 * x * flare - 9 * y + 0.64 * h + 3 * ray);
          u = side * root[0] + k * dx;
          height = root[1] + k * dy;
          z = -3 + 30 * cat + k * dz;
          // Darker guard hairs at the tip, light rays against a
          // darker membrane. The recessed concha retains its shading.
          const margin = Math.max(ramp((y - 0.54) / 0.44), ramp((w - 0.81) / 0.18));
          shade *= 1 - 0.74 * cat * margin + fin * (0.35 * ray - 0.22);
        }
        const at = f.pos([side * u, height, z]);
        // Warm the exposed skin of the ear bowl below the darker rim.
        const pink = v > 0.5 ? cat * (1 - ramp((w - 0.65) / 0.22)) : 0;
        return m.weld(at, "head", {}, [
          (1 + 0.61 * pink) * shade,
          0.87 * shade,
          (0.82 + pink) * shade,
        ]);
      },
      true,
      side < 0,
    );
  });
}

/**
 * @param d - Construction receiver.
 * @param f - Current landmarks.
 * @param side - Anatomical sign.
 * A dark oval on the underside of each ala approximates its recess. The
 * same displacement field as the bridge carries it through nose sneers.
 */
export function nostril(d: Draft, f: Face, side: Side): void {
  const id = side > 0 ? "nose.left" : "nose.right";
  // A feline nose has oblique openings in the coloured pad. Reptilian
  // nares turn upward along the outer rails of the snout.
  const cat = f.traits?.feline ?? 0,
    reptile = f.traits?.reptile ?? 0;
  const u0 = side * (9.3 - 1.8 * cat + 6 * reptile) * f.nose + 1.02 * f.p.asymmetry,
    y0 = f.tip - 6 + 5 * cat + 10 * reptile;
  d.part(id, "nostril", "nose", f.pos(f.skin(u0, y0)), "recess", 2, (m, lod) => {
    m.grid(
      ([16, 10, 7] as const)[lod],
      ([2, 1, 1] as const)[lod],
      (s, v) => {
        const angle = 2 * Math.PI * s,
          x = Math.cos(angle) * v;
        // The nostril narrows into the sidewall. An arched roof and
        // warmer alar rim soften the transition into the shaded recess.
        const u = u0 + (4.28 - 0.72 * cat - 1.75 * reptile) * f.nose * x,
          y =
            y0 +
            (1.66 + 2.25 * reptile) * Math.sin(angle) * v +
            side * (0.58 + 1.4 * cat + 3 * reptile) * x -
            0.85 * x * x;
        const [a, , z] = f.skin(u, y);
        const edge = 1.4 + 5.9 * v ** 4;
        return point(m, f, [a, y, z + 0.84 + lod * 0.59], u, {}, [edge, edge * 0.79, edge * 0.77]);
      },
      true,
      true,
    );
  });
}
