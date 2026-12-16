import { fitted } from "./sockets";
import { intakes } from "./ducts";
import type { Car, Paint } from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { TenParameters } from "./parameters";
import { panels } from "./panels";
import { coating, form } from "./formed";

type Patch = { kind: string; lod: readonly string[] };
const groups = new Map<string, Patch[]>();
for (const [owner, kind, near, middle, far] of panels) {
  const id = owner === "rightQuarter" && kind === "body" ? "rightQuarter.fill" : owner;
  const patches = groups.get(id) ?? [];
  patches.push({ kind, lod: [near, middle, far] });
  groups.set(id, patches);
}

/** @param car - Fully articulated native plan. @param p - Effective settings.
 * @returns Nothing. Substitute **surfaces**, not the vehicle or the builder.
 * In particular, the boot bends over the reflex strip while the backlight
 * stays fixed. Window, handle and mirror IDs remain paired to the correct
 * door, and each beam is still a separately detachable collision owner. */
export function stampedShell(car: Car, p: TenParameters) {
  if (p.bodyStyle !== "sedan" || p.sideDoors !== "four") return;

  // The complete upper stamping includes the A/C posts and inner returns.
  // The previous loft must not project through the glass or remain across
  // a clear aperture. Retain any nonvisual ancestors of selectable parts.
  const hidden =
    /^(?:bonnetSurround|bootSurround|(?:left|right)Quarter\.return|cabin\.(?:(?:windshield|backlight)\.frame|(?:right|left)(?:\.pillar[A-Z]|\.(?:front|rear)\.(?:seal|moulding))?))$/u;
  for (let i = 0; i < car.parts.length; i++) {
    const part = car.parts[i];
    if (!part) continue;
    const { id } = part;
    const roofCut = id === "cabin.sunroof" || id === "cabin.sunroof.seal";
    const patches = roofCut
      ? groups.get("cabin")?.filter((patch) => patch.kind === "roof")
      : groups.get(id);
    if (!patches) {
      if (hidden.test(id)) car.parts[i] = { ...part, last: -1, paints: [], draw: () => undefined };
      else {
        const parent = id.split(".")[0] ?? id;
        const seat = groups
          .get(parent)
          ?.find((q) => ["body", "quarter", "door", "skin"].includes(q.kind))?.lod[0];
        car.parts[i] = fitted(car, part, p, seat);
      }
      continue;
    }

    const finishes = new Set<Paint>();
    let last = -1;
    if (id === "front.inlet" || id === "front.grille")
      for (const paint of [
        "chrome",
        "accent",
        "carbon",
        "body",
        "void",
        "gunmetal",
        "plastic",
      ] as const)
        finishes.add(paint);
    for (const patch of patches) {
      finishes.add(
        roofCut ? (id === "cabin.sunroof" ? "glass" : "rubber") : coating(patch.kind, p),
      );
      if (patch.kind === "head")
        for (const paint of ["gunmetal", "lens", "chrome", "reflector"] as const)
          finishes.add(paint);
      if (patch.kind === "door" && ["spear", "rally", "track"].includes(p.livery))
        finishes.add("accent");
      if (
        !roofCut &&
        ["stripes", "centre", "track"].includes(p.livery) &&
        (patch.kind === "skin" || patch.kind === "roof" || id === "boot")
      )
        finishes.add("accent");
      for (let n = 0; n <= 2; n++) if (patch.lod[n]) last = Math.max(last, n);
    }
    car.parts[i] = {
      ...part,
      paints: [...finishes],
      last,
      draw: (m) => {
        intakes(m, id, p);
        for (const patch of patches) {
          if (
            m.level === 2 &&
            ((id === "body" && patch.kind === "rubber") ||
              (id === "bonnet" && patch.kind === "plastic"))
          )
            continue;
          const data = patch.lod[m.level];
          if (data) form(m, data, id, patch.kind, p);
        }
      },
    };
  }
}
