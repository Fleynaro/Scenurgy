import { floor, roof, rect, type HangarStock } from "./plating";

/** One finished flight deck, in metre space. Painted seams and guide
 * strips float a few millimetres above their receiving plate; neither they
 * nor the surrounding service lights are extra walking/collision surfaces. */
export function apron(w: HangarStock) {
  const { c, x, z, wall } = w.p,
    g = floor(w);
  w.anchor("deck", "apron", [0, 0, 0]);
  g.plate("deck.base", "plate", "rail", 0, 0, c.width, c.length, 0, -0.24, 0, true);
  roof(w).plate("deck.keel", "plate", "jade", 0, 0, c.width, c.length, 0.24, undefined, 0, true);
  // A single long thin joint per line keeps the stock bounded even on a
  // 520 m deck; no cartesian product of every X and Z slab is necessary.
  if (w.lod === 0) {
    for (let i = 1; i < (c.width - 0.013) / c.repeat; i++)
      g.plate("deck.x." + String(i), "seal", "rim", i * c.repeat - x, 0, 0.025, c.length, 0.006);
    for (let i = 1; i < (c.length - 0.013) / c.repeat; i++)
      g.plate("deck.z." + String(i), "seal", "rim", 0, i * c.repeat - z, c.width, 0.025, 0.007);
  }
  // Keep a full, flat 4 m landing inside both end walls. On the largest
  // admitted entry reveal this still leaves nearly 3 m of turning room.
  const run = c.length - 8,
    pitch = run / Math.max(c.pads, 1),
    span = (wall - 2.2) * (c.paired ? 1 : 2);
  const W = span * c.padWidth,
    L = pitch * c.padLength,
    r = Math.min(W, L) * 0.105;
  for (const lane of c.paired ? [-1, 1] : [0]) {
    const u = lane * (wall - 0.8) * 0.5;
    for (let i = 0; i < c.pads; i++) {
      const v = pitch * (i + 0.5 - c.pads / 2),
        id = "deck.pad." + String(lane + 1) + "." + String(i);
      const outer = rect(u, v, W, L, r),
        inner = rect(u, v, W - r, L - r, r * 0.52);
      w.anchor(id, "seat", [u, c.padRise, v]);
      if (c.padRise > 0) {
        g.band(id + ".ramp", "apron", "steel", outer, inner, 0, c.padRise, true);
        g.panel(id + ".mat", "plate", "wall", inner, c.padRise, true);
      } else {
        g.band(id + ".paint", "band", "steel", outer, inner, 0.014);
      }
      const top = c.padRise + 0.026;
      if (w.lod === 2) continue;
      for (const t of [-1, 1]) {
        const k = id + (t < 0 ? ".l" : ".r"),
          xu = u + t * (W / 2 - r * 0.64);
        if (c.padRise > 0)
          g.plate(
            k + ".stop",
            "band",
            "ink",
            u,
            v + t * (L * 0.5 - r * 0.75),
            W - 2 * r,
            0.22 * r,
            top,
          );
        for (let j = 0; j < c.beacons; j++) {
          const zu = v + 0.74 * L * ((j + 0.5) / c.beacons - 0.5),
            base = k + "." + String(j);
          const length = Math.min(0.42, (0.44 * L) / c.beacons),
            width = Math.min(0.45, r * 0.53);
          g.plate(base, "bezel", "ink", xu, zu, width, length, top + 0.052, top - 0.014, 0.03);
          g.plate(base + ".lens", "lens", "warm", xu, zu, width * 0.76, length * 0.37, top + 0.058);
        }
        if (w.lod === 0)
          for (let j = 0; j < 3; j++)
            g.plate(
              k + ".stripe." + String(j),
              "band",
              "white",
              xu - t * r * 0.48,
              v + (j - 1) * 0.081 * L,
              0.49 * r,
              0.023 * L,
              top + 0.006,
            );
      }
      if (c.padRise > 0 && w.lod === 0)
        for (let j = 0; j < 6; j++)
          g.plate(
            id + ".seam." + String(j),
            "seal",
            "jade",
            u,
            v + (j - 2.5) * 0.12 * L,
            W - r * 2,
            0.025,
            top - 0.01,
          );
    }
  }
  if (w.lod === 2) return;
  const dots = Math.ceil(run / 5.2);
  for (let j = 0; j < c.dashRows; j++) {
    const u = (j - (c.dashRows - 1) * 0.5) * 0.84;
    for (let i = 0; i < dots; i++) {
      const v = run * ((i + 0.5) / dots - 0.5),
        id = "deck.beacon." + String(j) + "." + String(i);
      g.plate(id, "indicator", "cool", u, v, 0.135, 0.56, 0.039);
      if (w.lod === 0) g.plate(id + ".rail", "bezel", "ink", u, v, 0.22, 0.87, 0.03);
    }
  }
}

/** The dorsal trench admits an optional *static* pair of leaves when
 * inspected alone. The enclosing hull has its own shutters: the default
 * module never double-owns that hardware. Side-bay ceiling is continuous. */
export function deckhead(w: HangarStock) {
  const { c, h, x, main, lip, flightHalf, pitch } = w.p,
    g = roof(w),
    above = floor(w);
  w.anchor("roof", "roof", [0, h, 0]);
  for (const s of [-1, 1]) {
    const width = main ? c.railWidth : x,
      u = s * (x - width / 2),
      id = s < 0 ? "roof.l" : "roof.r";
    g.plate(id, "plate", "rail", u, 0, width, c.length, -h + 0.36, -h, 0, true);
    above.plate(id + ".upper", "plate", "wall", u, 0, width, c.length, h, undefined, 0, true);
    if (main && c.shutters && lip - flightHalf > 0.0001) {
      const door = id + ".door",
        spread = lip - flightHalf,
        y = (s * (lip + flightHalf)) / 2;
      g.plate(door, "shutter", "jade", y, 0, spread, c.length, -h + 0.22, -h, 0, true);
      // Recess the lacquer 4 cm inside its track. The access stripes stay
      // below the envelope even when seen edge-on in the assembled hull.
      above.plate(
        door + ".leaf",
        "leaf",
        "brass",
        y,
        0,
        spread,
        c.length,
        h - 0.04,
        undefined,
        0,
        true,
      );
      if (w.lod !== 2 && spread > 0.5) {
        above.plate(
          door + ".rail",
          "rail",
          "jade",
          s * (flightHalf + 0.12),
          0,
          0.2,
          c.length,
          h - 0.02,
        );
        for (let i = 0; i < c.bays; i++) {
          const v = ((i + 0.5) / c.bays - 0.5) * c.length,
            stem = door + ".line." + String(i);
          above.plate(stem, "band", "steel", y, v, spread * 0.75, 0.095, h - 0.017);
          if (w.lod === 0)
            above.plate(
              stem + ".cap",
              "post",
              "rail",
              s * (flightHalf + 0.25),
              v,
              0.47,
              0.41,
              h - 0.01,
            );
        }
      }
      if (w.lod !== 2)
        for (let i = 1; i < c.bays; i++) {
          const v = (i / c.bays - 0.5) * c.length;
          g.plate(door + ".seam." + String(i), "seal", "ink", y, v, spread, 0.075, -h + 0.23);
        }
    }
    if (w.lod === 2) continue;
    for (let i = 0; i < c.bays; i++) {
      const v = pitch * (i + 0.5 - c.bays / 2),
        b = id + "." + String(i);
      const d = -h + 0.42;
      g.plate(b, "panel", "jade", u, v, width * 0.96, pitch * 0.97, d, -h + 0.36, 0.16);
      for (let j = 0; j < c.lampBanks; j++) {
        const a = v + pitch * ((j + 0.5) / c.lampBanks - 0.5),
          k = b + ".lamp." + String(j);
        g.plate(k, "housing", "ink", u, a, width * 0.76, 0.64, d + 0.08, d, 0.1);
        if (w.lod === 1)
          g.plate(k + ".lens", "light", "warm", u, a, width * 0.62, 0.175, d + 0.095);
        else
          for (let step = 0; step < 4; step++)
            for (const line of [-1, 1]) {
              g.plate(
                k + "." + String(step) + "." + String(line),
                "lens",
                "warm",
                u + (step - 1.5) * width * 0.172,
                a + line * 0.116,
                width * 0.149,
                0.105,
                d + 0.094,
              );
            }
      }
    }
    if (!main)
      g.plate(
        id + ".girder",
        "beam",
        "rim",
        s * 0.62,
        0,
        1.24,
        c.length - 2 * c.reveal,
        -h + 0.87,
        -h + 0.36,
      );
  }
}
