import type { Car, V } from "../mesh";
import { bar, serial, sideName, signs, turn } from "./metal";

/** @param t - Mutable car. @param id - Pickup address. @param z - Bay centre.
 * @param run - Available bay length. @param dir - Longitudinal orientation.
 * @param raised - Select contact or folded position.
 * The shoe stays parallel to the rail. The two stages share the rise. Their
 * horizontal projection shortens as the knuckle opens. A short bay bounds
 * that projection rather than clipping a hinge against the adjacent cowl. */
function pickup(t: Car, id: string, z: number, run: number, dir: number, raised: boolean) {
  const { d, p } = t,
    roof = d.deck + d.height,
    foot = roof + 0.23;
  const span = Math.min(run * 0.43, 1.18),
    rise = raised ? p.collectorLift : 0.18;
  const x = d.width * 0.13,
    paint = p.collectorPaint;
  const centre: V = [0, foot, z];
  t.box(id, "Pantograph", "gear", centre, [2 * x + 0.16, 0.065, 1.64 * span]);

  for (const side of signs)
    for (const end of signs) {
      const a: V = [side * x, roof, z + end * span * 0.71];
      // The supporting legs occupy four real feet. A port beneath the
      // centre of the frame would touch empty air between them.
      const key = id + sideName(side) + (end === 1 ? "Fore" : "Aft");
      t.add(key, "Insulator", a, ["lining", "gear"], (m) => {
        m.rod("gear", a, [a[0], foot, z + end * span * 0.71], 0.05, m.level ? 5 : 8);
        if (!m.level)
          for (let i = 0; i < p.insulatorRings; i++) {
            const offset = 0.03 + (i * 0.16) / p.insulatorRings;
            turn(m, a, "y", 8, [offset, 0.077], ["lining", offset + 0.016, 0.05]);
          }
      });
      t.port(key, "mount", a);
    }
  const trolley = p.collector === "trolley",
    single = p.collector === "singleArm";
  const top: V = [0, foot + rise, z + dir * span * (trolley ? 0.91 : 0.06)];
  const w = trolley ? 0.08 : d.width * (0.18 + p.collectorWidth * 0.00146);
  t.add(id + ".shoe", "ContactStrip", top, ["gear", "chrome"], (m) => {
    m.box("gear", top, [2 * w, 0.055, 0.12]);
    if (m.level < 2) {
      m.box("chrome", [0, top[1] + 0.036, top[2]], [2 * w, 0.02, 0.068]);
      if (!trolley)
        for (const s of signs)
          m.rod(
            "chrome",
            [w * s, top[1] + 0.02, top[2]],
            [(w + 0.14) * s, top[1] - 0.09, top[2]],
            0.021,
            6,
          );
    }
  });
  if (trolley) {
    bar(t, id + ".pole", "CollectorArm", paint, [0, foot, z - dir * span * 0.68], top, 0.046, 2);
    return;
  }
  // The folded position gives the maximum plan extent. Rise and the
  // horizontal elbow offset are independent of rendering tessellation.
  const reach = Math.sqrt(span ** 2 + (1.65 ** 2 - rise ** 2) * 0.25);
  const reachZ = Math.min(span, reach * 0.86);
  for (const end of single ? [dir] : signs) {
    const key = id + (end === 1 ? ".fore" : ".aft");
    const a: V = [0, foot, z - (single ? end * span * 0.57 : 0)];
    const b: V = [0, foot + rise / 2, z + end * reachZ];
    t.add(key, "Pivot", b, ["steel"], (m) => {
      m.rod("steel", [-x, b[1], b[2]], [x, b[1], b[2]], 0.052, m.level ? 5 : 10);
    });
    for (const side of signs) {
      const knee: V = [side * x * 0.9, b[1], b[2]];
      const bottom: V = [side * x * 0.9, a[1], a[2]];
      const tip: V = [side * x * 0.56, top[1], top[2]];
      bar(t, key + sideName(side) + "Upper", "CollectorArm", paint, knee, tip, 0.028, 2);
      if (single && side === 1) bar(t, key + ".lower", "CollectorArm", paint, a, b, 0.061, 2);
      if (!single)
        bar(t, key + sideName(side) + "Lower", "CollectorArm", paint, bottom, knee, 0.032, 2);
      if (!single && side === 1)
        bar(
          t,
          key + ".stay",
          "CollectorArm",
          paint,
          bottom,
          [-knee[0], knee[1], knee[2]],
          0.013,
          0,
        );
    }
  }
}

/** @param t - Mutable passenger or electric car.
 * The forward 46% is reserved on driving trailers for any nose run.
 * Collectors occupy the outer bays and coolers the remaining middle span. */
export function roofEquipment(t: Car) {
  const { p, d } = t;
  const electric = d.kind === "electric",
    nose = d.cab && !electric;
  const standard = electric || d.kind === "emu" || d.kind === "express" || d.kind === "tram";
  const optional = ["metro", "commuter", "monorail", "maglev", "concept"].includes(d.kind);
  const count =
    (standard || (optional && p.optionalCollector)) && p.collector !== "none"
      ? p.collectorCount
      : 0;
  const start = -d.length * (electric ? 0.396 : 0.465),
    end = d.length * (nose ? 0.013 : electric ? 0.396 : 0.465);
  const run = Math.min((end - start) * 0.295, 3.68),
    roof = d.deck + d.height;
  let lo = start,
    hi = end;
  for (let i = 0; i < count; i++) {
    const front = count === 1 ? p.collectorRaised === "front" : i === 1;
    const lifted = p.collectorRaised === "both" || p.collectorRaised === (front ? "front" : "rear");
    const z = front ? hi - run / 2 : lo + run / 2;
    pickup(t, front ? "frontPickup" : "rearPickup", z, run, front ? 1 : -1, lifted);
    if (front) hi -= run;
    else lo += run;
  }
  if (p.roofBus && count) {
    const a: V = [d.width * 0.125, roof + 0.225, start + run / 2],
      b: V = [a[0], a[1], end - run / 2];
    bar(t, "conductor", "BusBar", "brass", a, b, 0.023);
    if (count === 1) {
      const z = p.collectorRaised === "front" ? a[2] : b[2];
      bar(t, "insulator", "Insulator", "lining", [a[0], roof, z], [a[0], a[1], z], 0.058);
    }
  }
  for (let i = 0; i < p.roofCoolers; i++) {
    const pitch = (hi - lo) / p.roofCoolers,
      z = lo + (i + 0.5) * pitch,
      len = Math.min(2.65, pitch * 0.86);
    const w = d.width * (count && p.roofBus ? 0.29 : 0.425),
      x = count && p.roofBus ? -d.width * 0.054 : 0;
    const key = "cooler" + serial(i);
    t.box(key, "Ventilator", "roof", [x, roof + 0.074, z], [w, 0.16, len]);
    t.box(
      key + ".screen",
      "RadiatorGrille",
      "void",
      [x, roof + 0.155, z],
      [w * 0.78, 0.015, len * 0.81],
      1,
    );
    for (let j = 0; j < 8; j++)
      t.box(
        key + ".slat" + serial(j),
        "VentLouvre",
        "steel",
        [x, roof + 0.166, z + len * (j - 3.5) * 0.098],
        [w * 0.8, 0.024, len * 0.035],
        0,
      );
  }
}
