import { shell, bulkhead, oculus, face } from "../passages/shell";
import { type Side, type Plane, type Stock, overhead, skin } from "../passages/stock";

/** Shared full-pressure shell. Room-specific furniture never supplies the
 * missing wall behind it. A custom side owns the entire clear interval
 * between the two end walls, including any genuine glazed openings. */
export function room(w: Stock, customSide?: (side: Side, p: Plane, span: number) => boolean) {
  shell(w);
  bulkhead(w, "aft", true);
  const { width, height, length, pitch } = w.c;
  w.pad(face(w, "fore").move(0, height / 2), "fore", "wall", "skin", width, height, skin, 0, true);
  // A shallow service fascia caps the wall. Angled ends and alternating
  // hatch panels follow compartment width rather than a fixed screen size.
  const brow = face(w, "fore").move(0, height - 0.55, skin);
  w.pad(brow, "fore.duct", "rail", "trim", width - 0.34, 0.84, 0.17, 0.11);
  const bays = Math.max(2, Math.round(width / pitch)),
    step = (width - 0.62) / bays;
  for (let i = 0; i < bays; i++) {
    const panel = brow.move((i + 0.5 - bays / 2) * step, 0, 0.17),
      id = "fore.duct." + String(i);
    w.pad(panel, id, "panel", "panel", step - 0.09, 0.67, 0.045, 0.09);
    if (w.lod !== 2)
      for (let j = 0; j < 4; j++)
        w.pad(
          panel.move(-step * 0.22, (j - 1.5) * 0.091, 0.046),
          id + ".slot." + String(j),
          "blade",
          "trim",
          step * 0.34,
          0.044,
        );
  }
  for (const side of ["port", "starboard"] as const) {
    const span = length - 2 * skin,
      p = face(w, side);
    if (customSide?.(side, p, span)) continue;
    w.pad(p.move(0, height / 2), side, "wall", "skin", span, height, skin, 0, true);
    if (w.lod === 2) continue;
    const n = Math.round(span / pitch),
      step = span / n;
    for (let i = 0; i < n; i++) {
      const q = p.move((i + 0.5 - n * 0.5) * step, height * 0.5, skin),
        id = side + ".strip." + String(i);
      w.pad(q, id, "panel", "panel", step - 0.05, height - 0.28, 0.034, w.c.chamfer);
      w.pad(
        q.move(0, 0, 0.034),
        id + ".liner",
        "panel",
        "skin",
        step - 0.19,
        height - 0.45,
        0.02,
        w.c.chamfer * 0.8,
      );
      // Each strip has a continuous service rail with a separately owned
      // grille above and a wear strip at shoe level. The rail is paint, not light.
      w.pad(
        q.move(0, height / 2 - 0.51, 0.056),
        id + ".race",
        "rail",
        "trim",
        step - 0.32,
        0.58,
        0.06,
        0.1,
      );
      w.pad(
        q.move(0, -height / 2 + 0.23, 0.056),
        id + ".boot",
        "rail",
        "trim",
        step - 0.32,
        0.34,
        0.085,
      );
      if (!w.lod)
        for (let j = -1; j <= 1; j++)
          w.pad(
            q.move(0.16 * step, height / 2 - 0.51 + j * 0.12, 0.118),
            id + ".vane." + String(j + 1),
            "blade",
            "steel",
            step * 0.32,
            0.054,
          );
    }
  }
}
/** Ceiling structure arranged in panel divisions rather than fixed heights. */
export function ceiling(w: Stock, rows: number) {
  const { height, length, iris } = w.c;
  w.lid = true;
  const { width } = w.c;
  for (let i = 0; i < rows; i++) {
    const p = overhead([0, height, ((i + 0.5 - rows / 2) * length) / rows]),
      id = "overhead." + String(i);
    const r = Math.min((length / rows - 0.42) / 2, iris * 1.44);
    oculus(w, p, id, r);
    for (const sign of [-1, 1]) {
      const t = p.move(width * 0.312 * sign, 0),
        n = id + ".bank." + String(sign + 1);
      w.pad(t, n, "lamp", "trim", width * 0.22, length / rows - 0.24, 0.137, 0.24);
      w.pad(
        t.move(0, 0, 0.137),
        n + ".frame",
        "panel",
        "panel",
        width * 0.19,
        length / rows - 0.46,
        0.032,
        0.2,
      );
      const count = Math.ceil(length / rows / 2.2);
      for (let k = 0; k < count; k++)
        w.pad(
          t.move(0, ((k + 0.5 - count / 2) * length) / rows / count, 0.169),
          n + ".lens." + String(k),
          "diffuser",
          "lens",
          width * 0.137,
          length / rows / count - 0.58,
          0.023,
          0.19,
        );
    }
  }
  w.lid = false;
}
