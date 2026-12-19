/** Native crossarm dimensions. Metres in the unrotated service-pole frame. */
export type PoleArmInput = Readonly<{
  height: number;
  spacing: number;
  radius: number;
  span: number;
  taper: number;
  stagger: number;
  levels: number;
  reach: number;
  paired: number;
}>;

/** Use the same stock dimensions in the fixture and its visual connections. */
export function poleArm(p: PoleArmInput, tier: number) {
  const h = p.height,
    r = p.radius;
  const y = h * (0.955 - tier * p.spacing);
  const half = Math.max(
    r * 2.35,
    p.span * 0.5 * (1 - p.stagger * (1 - tier / Math.max(p.levels - 1, 1))),
  );
  const gauge = Math.min(0.145, h * p.spacing * 0.25, r * 0.94);
  const shoulder = r * (1 + ((p.taper - 1) * y) / h);
  const pitch = (p.reach * half - shoulder * 1.18) / p.paired;
  const radius = Math.min(gauge * 0.75, pitch * 0.39, h * p.spacing * 0.19);
  return { y, half, gauge, shoulder, pitch, radius };
}

/** Centre of the actual top cap, not the mast head or a guessed world height. */
export function studSocket(
  arm: ReturnType<typeof poleArm>,
  side: number,
  stud: number,
) {
  return {
    x: side * (arm.shoulder * 1.18 + arm.pitch * (stud + 0.5)),
    y: arm.y + arm.gauge * 0.5 + arm.radius * 2.85,
    z: 0,
  };
}
