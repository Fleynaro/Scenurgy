import type { Vec3 } from "@scenurgy/contracts";
import { model } from "../model";
import { rad, axle, armour, rod, swivel } from "../geometry";
import { block, mapProfile, medallion, turned, type Profile } from "../../shared/profiles";
import type { Finish, Role } from "../identity";
import type { Detail } from "../../shared/stock";

/** The thin body is built around ankle/knee/hip/shoulder landmarks, not
 * scaled human limbs. Changing a neutral pose relocates the endpoints
 * before the rods and armour are cut. Nothing requires a runtime skeleton. */
export const b1 = model(
  "b1-battle-droid",
  "B1 battle droid",
  "A tall unarmed, parked B1 with an offset neck, swept head and exposed mechanical joints.",
  1.93,
  {
    stance: [0.112, 0.081, 0.174, 0.001, "Half stance (m)"],
    step: [0.014, -0.129, 0.129, 0.001, "Foot stagger (m)"],
    knee: [0.028, 0, 0.086, 0.001, "Knee bend (m)"],
    shin: [0.031, 0.024, 0.042, 0.001, "Shin flare (m)"],
    boot: [0.263, 0.213, 0.313, 0.001, "Foot length (m)"],
    hip: [0.102, 0.083, 0.127, 0.001, "Hip spacing (m)"],
    chest: [0.108, 0.096, 0.129, 0.001, "Chest half-width (m)"],
    shoulder: [0.18, 0.164, 0.212, 0.001, "Shoulder reach (m)"],
    armSpread: [0.135, 0.089, 0.181, 0.001, "Outward wrist offset (m)"],
    elbow: [0.048, -0.013, 0.115, 0.001, "Elbow setback (m)"],
    handForward: [0.06, -0.035, 0.181, 0.001, "Hand lead (m)"],
    grip: [0.018, 0, 0.046, 0.001, "Finger curl (m)"],
    neck: [0.103, 0.071, 0.147, 0.001, "Neck backsweep (m)"],
    look: [0, -61, 61, 1, "Head yaw (degrees)"],
    snout: [0.269, 0.218, 0.317, 0.001, "Face projection (m)"],
    width: [0.061, 0.049, 0.072, 0.001, "Head half-width (m)"],
    eyeSize: [0.018, 0.012, 0.024, 0.001, "Sensor slit length (m)"],
    fins: [3, 2, 5, 1, "Rear fins"],
    band: [0.083, 0, 0.117, 0.001, "Shoulder paint depth (m)"],
    pack: [true, "Back module"],
    aerials: [2, 0, 3, 1, "Aerial count on module"],
    vents: [5, 2, 8, 1, "Rear cooling ribs"],
  },
  {
    hull: 0xc4aa87,
    accent: 0x893132,
    metal: 0x806c53,
    dark: 0x423733,
    optic: 0x171919,
    light: 0xe5aa62,
  },
  [
    ["Hangar watch", "Sand-coloured chassis, crimson shoulders and relaxed open hands.", {}],
    [
      "Ochre sentinel",
      "Long head, ochre accents, a different stance and one aerial.",
      {
        accent: 0xde9a27,
        band: 0.057,
        stance: 0.141,
        look: 27,
        snout: 0.301,
        armSpread: 0.116,
        step: 0.091,
        handForward: 0.103,
        aerials: 1,
        wear: 0.42,
      },
    ],
    [
      "Slate technician",
      "Cool bare chassis, no pack, turned head and folded fingers.",
      {
        hull: 0x6c8796,
        metal: 0x4a5865,
        accent: 0xb5ccce,
        band: 0,
        pack: false,
        look: -43,
        step: -0.105,
        knee: 0.058,
        grip: 0.043,
        elbow: 0.098,
        handForward: 0.149,
        polish: 0.73,
        wear: 0.09,
      },
    ],
  ],
  (d, p) => {
    // Heights read as fractions of the 1.93 m silhouette: ankle at about 6%,
    // knee 32%, hip 52%, shoulder 80%. The small floor footprints keep a gap
    // between the legs. Centre of mass is not used as a substitute for contacts.
    const hipY = 0.991,
      shoulderY = 1.536,
      kneeY = 0.615;
    const w = p.chest;
    d.add(
      "trunk",
      "chest",
      "hull",
      armour(
        [
          [1.219, w * 0.72, 0.09, 0, 0.051],
          [1.287, w * 0.93, 0.116, 0, 0.038],
          [1.35, w, 0.118, 0, 0.034],
          [1.523, w * 0.96, 0.1, 0, 0.004],
          [1.589, w * 0.81, 0.074, 0, -0.004],
        ],
        0.37,
      ),
      { solid: true },
    );
    d.add(
      "breast",
      "shell",
      "hull",
      armour(
        [
          [1.234, w * 0.54, 0.036, 0, 0.124],
          [1.333, w * 0.61, 0.048, 0, 0.135],
          [1.44, w * 0.39, 0.037, 0, 0.113],
          [1.482, w * 0.24, 0.019, 0, 0.105],
        ],
        0.42,
      ),
    );
    d.add(
      "breast.seam",
      "insulator",
      "dark",
      armour([
        [1.321, w * 0.57, 0.032, 0, 0.15],
        [1.329, w * 0.59, 0.032, 0, 0.151],
      ]),
      { last: 1 },
    );
    d.add(
      "breast.badge",
      "lamp",
      "light",
      medallion(w * 0.558, 1.463, 0.011, 0.011, 0.106, 0.134),
      { last: 1 },
    );
    d.add(
      "breast.port",
      "socket",
      "dark",
      medallion(-w * 0.558, 1.463, 0.014, 0.014, 0.106, 0.133),
      { last: 1 },
    );
    // Paint is an optional separate shoulder yoke. Its upper edge and width
    // follow the sloped chest, avoiding a hidden full-body colour switch.
    if (p.band > 0) {
      d.add(
        "yoke",
        "stripe",
        "accent",
        armour(
          [
            [1.59 - p.band, w * 1.022, 0.117, 0, 0.009],
            [1.594, w * 0.837, 0.078, 0, -0.003],
          ],
          0.37,
        ),
      );
    }
    d.add(
      "spine",
      "support",
      "metal",
      armour([
        [0.975, 0.053, 0.064],
        [1.044, 0.045, 0.059],
        [1.094, 0.024, 0.026, 0, 0.036],
        [1.252, 0.02, 0.037, 0, 0.062],
      ]),
      { solid: true },
    );
    d.add("hips", "hip", "metal", axle([0, hipY, 0], 0.051, p.hip * 2), { solid: true });
    d.add(
      "pelvis",
      "hip",
      "hull",
      armour([
        [0.936, 0.018, 0.036, 0, 0.027],
        [1.012, 0.042, 0.064, 0, 0.021],
        [1.084, 0.027, 0.036, 0, 0.033],
      ]),
      { solid: true },
    );
    if (p.pack) {
      d.add(
        "pack",
        "pack",
        "hull",
        armour([
          [1.306, 0.084, 0.041, 0, -0.116],
          [1.39, 0.086, 0.058, 0, -0.119],
          [1.562, 0.081, 0.039, 0, -0.116],
        ]),
        { solid: true },
      );
      d.add("pack.panel", "vent", "dark", block(0, 1.435, -0.174, 0.12, 0.118, 0.018, 0.23), {
        last: 1,
      });
      for (let i = 0; i < p.vents; i++)
        d.add(
          "pack.rib" + String(i),
          "rib",
          "metal",
          block(0, 1.382 + (0.106 * (i + 0.5)) / p.vents, -0.183, 0.102, 0.052 / p.vents, 0.009),
          { last: 1 },
        );
      for (let i = 0; i < p.aerials; i++) {
        const x = (i - (p.aerials - 1) / 2) * 0.063;
        d.add(
          "pack.rod" + String(i),
          "antenna",
          "metal",
          rod([x, 1.54, -0.138], [x, 1.73 - 0.042 * i, -0.168], 0.005, 0.003),
          { last: 1 },
        );
      }
    }
    // A two-rail swan neck, raked back from the shoulders to a narrow hinge.
    // Use one common pivot for the lens pods, nose and rear cooling vanes.
    const pivot = -p.neck,
      headY = 1.852;
    for (const s of [-1, 1]) {
      const n = s < 0 ? "left" : "right";
      d.add(
        n + ".neck",
        "neck",
        "hull",
        rod([s * 0.013, 1.558, 0], [s * 0.013, headY, pivot], 0.012, 0.009),
        { solid: true },
      );
      d.add(
        n + ".neck.strip",
        "support",
        "metal",
        rod([s * 0.013, 1.592, 0.012], [s * 0.013, headY, pivot + 0.01], 0.005),
        { last: 1 },
      );
    }
    d.add("throat", "neck", "metal", rod([0, 1.583, -0.003], [0, headY, pivot], 0.01, 0.007));
    d.add(
      "neck.base",
      "joint",
      "metal",
      turned(
        [
          [1.583, 0.048, 0.051],
          [1.609, 0.034, 0.037, 0, -0.009],
        ],
        24,
      ),
    );
    const head = (
      name: string,
      role: Role,
      paint: Finish,
      shape: Profile,
      last: Detail = 2,
      solid = false,
    ) => {
      d.add("head." + name, role, paint, swivel(shape, rad(p.look), pivot), { last, solid });
    };
    // The main profile is lofted across fore/aft stations, not a capsule.
    // The ellipse centres descend towards the nose while the crown stays
    // fixed. The bevelled tip and cheek hinge thus follow independently.
    const a = p.width,
      l = p.snout;
    const face = (rows: readonly (readonly [number, number, number, number])[]) =>
      mapProfile(
        turned(
          rows.map(([t, rx, ry, y]) => [pivot + t * l, a * rx, ry, 0, y]),
          24,
        ),
        ([x, z, y]) => [x, y, z],
      );
    head(
      "canopy",
      "head",
      "hull",
      face([
        [-0.217, 0.47, 0.025, 1.845],
        [-0.128, 0.854, 0.051, 1.858],
        [0.014, 1, 0.069, 1.861],
        [0.248, 0.959, 0.059, 1.856],
        [0.57, 0.774, 0.044, 1.816],
        [0.812, 0.602, 0.031, 1.771],
        [0.974, 0.47, 0.019, 1.741],
      ]),
      2,
      true,
    );
    head(
      "jaw",
      "jaw",
      "hull",
      face([
        [0.77, 0.574, 0.026, 1.77],
        [0.914, 0.533, 0.023, 1.748],
        [1, 0.391, 0.012, 1.735],
      ]),
    );
    head(
      "tip",
      "vent",
      "dark",
      face([
        [0.984, 0.363, 0.009, 1.735],
        [1.004, 0.34, 0.008, 1.735],
      ]),
      1,
    );
    head("hinge", "joint", "metal", axle([0, headY, pivot], 0.037, a * 2.091, 24));
    for (const s of [-1, 1]) {
      const n = s < 0 ? "left" : "right";
      head(n + ".ear", "joint", "hull", axle([s * a, headY, pivot], 0.027, 0.011, 24), 1);
      // The paired dark apertures face partly forward around the rounded
      // cheek; the smaller one is recessed just below the main slit.
      for (let i = 0; i < 2; i++) {
        const z = pivot + l * 0.527,
          y = 1.835 - 0.018 * i,
          x = s * a * (0.757 + 0.055 * i);
        const eye = mapProfile(
          turned(
            [
              [-p.eyeSize, 0.004, 0.004],
              [0, 0.011, 0.007],
              [p.eyeSize, 0.005, 0.003],
            ],
            16,
          ),
          ([a, b, c]) => [x + s * (a - 0.363 * b), y + c + 0.143 * b, z + b],
        );
        head(n + ".eye" + String(i), "sensor", "optic", eye, i === 0 ? 2 : 1);
      }
      head(
        n + ".jawline",
        "insulator",
        "metal",
        rod(
          [s * a * 0.68, 1.791, pivot + l * 0.636],
          [s * a * 0.45, 1.744, pivot + l * 0.899],
          0.003,
        ),
        0,
      );
    }
    for (let i = 0; i < p.fins; i++) {
      const q = i / (p.fins - 1) - 0.5,
        x = q * a * 1.06;
      head(
        "fin" + String(i),
        "rib",
        "hull",
        armour([
          [1.748 + Math.abs(q) * 0.036, (0.214 * a) / p.fins, 0.012, x, pivot - 0.104],
          [1.811, (0.425 * a) / p.fins, 0.025, x, pivot - 0.069],
          [1.865, (0.428 * a) / p.fins, 0.029, x, pivot - 0.038],
        ]),
      );
    }
    // Joint discs are constant physical landmarks. Bolts and raised seams
    // are independent optical details that can be dropped without disturbing
    // a structural bar, the contact recipe or either support.
    for (const s of [-1, 1]) {
      const n = s < 0 ? "left" : "right",
        x = s * p.stance,
        z = s * p.step,
        kx = (s * (p.stance + p.hip)) / 2,
        kz = z * 0.53 + p.knee,
        hx = s * p.hip;
      const joint = (label: string, centre: Vec3, radius: number, length: number) => {
        const [u, v, q] = centre;
        d.add(n + "." + label, "joint", "metal", axle(centre, radius, length, 24), { solid: true });
        d.add(
          n + "." + label + ".disc",
          "joint",
          "hull",
          axle([u + s * 0.48 * length, v, q], radius * 0.843, 0.015, 24),
        );
        d.add(
          n + "." + label + ".pin",
          "socket",
          "dark",
          axle([u + s * (0.5 * length + 0.008), v, q], radius * 0.341, 0.009),
          { last: 1 },
        );
      };
      joint("hip", [hx, hipY, 0], 0.058, 0.058);
      joint("knee", [kx, kneeY, kz], 0.044, 0.041);
      joint("ankle", [x, 0.12, z], 0.029, 0.051);
      // The soles remain flat when the user staggers a leg. The foot extends
      // 80% forward, 20% back from its ankle, with contact under the instep.
      d.add(
        n + ".sole",
        "foot",
        "metal",
        armour([
          [0, 0.052, p.boot * 0.5, x, z + p.boot * 0.3],
          [0.027, 0.052, p.boot * 0.5, x, z + p.boot * 0.3],
          [0.047, 0.046, p.boot * 0.477, x, z + p.boot * 0.3],
        ]),
        { solid: true, foot: [x, z + 0.036, 30] },
      );
      d.add(
        n + ".boot",
        "pad",
        "hull",
        armour([
          [0.036, 0.05, p.boot * 0.477, x, z + p.boot * 0.28],
          [0.063, 0.048, p.boot * 0.396, x, z + p.boot * 0.216],
          [0.106, 0.038, p.boot * 0.202, x, z + 0.014],
          [0.124, 0.028, 0.036, x, z],
        ]),
        { solid: true },
      );
      d.add(
        n + ".toe",
        "trim",
        "dark",
        block(x, 0.035, z + 0.737 * p.boot, 0.073, 0.009, 0.017, 0.13),
        { last: 1 },
      );
      d.add(
        n + ".shin",
        "shin",
        "hull",
        armour([
          [0.117, 0.014, 0.021, x, z],
          [0.225, 0.017, 0.025, x, z * 0.868 + kz * 0.132],
          [0.46, p.shin, 0.051, x * 0.33 + kx * 0.67, z * 0.33 + kz * 0.67],
          [0.555, 0.021, 0.039, kx, kz],
          [0.623, 0.015, 0.019, kx, kz],
        ]),
        { solid: true },
      );
      d.add(
        n + ".calf",
        "support",
        "metal",
        rod([x, 0.159, z - 0.014], [kx, 0.58, kz - 0.022], 0.01, 0.009),
        { last: 1 },
      );
      d.add(
        n + ".shin.ridge",
        "rib",
        "metal",
        rod(
          [x, 0.183, z + 0.024],
          [0.33 * x + 0.67 * kx, 0.46, 0.33 * z + 0.67 * kz + 0.05],
          0.004,
          0.006,
        ),
        { last: 0 },
      );
      d.add(
        n + ".thigh",
        "thigh",
        "hull",
        armour([
          [0.641, 0.012, 0.024, kx, kz],
          [0.765, 0.02, 0.036, kx * 0.6 + hx * 0.4, kz * 0.6],
          [0.891, 0.029, 0.063, hx, kz * 0.148],
          [0.932, 0.027, 0.049, hx, 0],
        ]),
        { solid: true },
      );
      d.add(
        n + ".thigh.rod",
        "support",
        "metal",
        rod([kx, 0.629, kz], [hx, 0.974, 0], 0.012, 0.016),
      );
      d.add(
        n + ".waist",
        "support",
        "hull",
        rod([s * 0.018, 1.106, 0.043], [s * 0.101, 1.128, 0.039], 0.012),
      );
      d.add(
        n + ".waist.side",
        "support",
        "hull",
        rod([s * 0.101, 1.123, 0.039], [s * w * 0.865, 1.334, 0.041], 0.013),
      );
      const sx = p.shoulder * s,
        ex = sx + s * (p.armSpread * 0.397),
        wx = sx + s * p.armSpread;
      const shoulder: Vec3 = [sx, shoulderY, 0],
        elbow: Vec3 = [ex, 1.289, -p.elbow],
        wrist: Vec3 = [wx, 0.961, p.handForward];
      d.add(
        n + ".collar",
        "joint",
        "metal",
        axle([sx * 0.632, shoulderY, 0], 0.041, p.shoulder * 0.793),
      );
      joint("shoulder", shoulder, 0.055, 0.061);
      d.add(
        n + ".shoulder.cowl",
        "shoulder",
        p.band > 0 ? "accent" : "hull",
        armour([
          [1.473, 0.026, 0.042, sx + s * 0.022, 0],
          [1.546, 0.035, 0.061, sx, 0],
          [1.592, 0.028, 0.046, sx, 0],
        ]),
        { solid: true },
      );
      d.add(n + ".arm", "arm", "hull", rod(shoulder, elbow, 0.024, 0.018), { solid: true });
      d.add(
        n + ".arm.strip",
        "rib",
        "metal",
        rod([sx, 1.502, 0.017], [ex, 1.295, -p.elbow + 0.017], 0.007),
        { last: 1 },
      );
      joint("elbow", elbow, 0.047, 0.047);
      for (const side of [-1, 1]) {
        d.add(
          n + (side < 0 ? ".fore.a" : ".fore.b"),
          "arm",
          "hull",
          rod(
            [ex + 0.017 * side, 1.287, -p.elbow],
            [wx + 0.012 * side, 0.959, p.handForward],
            0.012,
            0.009,
          ),
          { solid: true },
        );
      }
      joint("wrist", wrist, 0.025, 0.045);
      const palmZ = p.handForward + 0.011;
      d.add(
        n + ".hand",
        "hand",
        "hull",
        armour([
          [0.881, 0.02, 0.046, wx, palmZ],
          [0.932, 0.026, 0.044, wx, palmZ],
          [0.959, 0.019, 0.026, wx, p.handForward],
        ]),
        { solid: true },
      );
      d.add(
        n + ".thumb",
        "digit",
        "metal",
        rod([wx, 0.921, palmZ + 0.016], [wx - s * 0.053, 0.854, palmZ + 0.072], 0.012, 0.007),
      );
      for (let i = 0; i < 2; i++) {
        const q = palmZ + (i - 0.5) * 0.046,
          name = n + ".finger" + String(i);
        const middle: Vec3 = [wx - s * p.grip * 0.4, 0.811, q];
        d.add(name, "digit", "metal", rod([wx, 0.89, q], middle, 0.013, 0.01));
        d.add(
          name + ".tip",
          "digit",
          "hull",
          rod(middle, [wx - s * (0.004 + p.grip), 0.763, q + 0.006], 0.011, 0.007),
        );
      }
    }
  },
);
