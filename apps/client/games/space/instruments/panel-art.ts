import type { CockpitTelemetry } from "./telemetry";
import { driveIndication } from "./panel-drive";
import { impactUV, scopeResolution as n, type HullIcon } from "./panel-silhouette";
import type { ScreenKind } from "./panel-geometry";
export const faceSize = 256;
type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
/** The scope's inset identifies the warning it displays. The separate target
 * monitor stays on the pilot's inspected ship even if the two ships differ. */
export function scopeIdent<T>(target?: T, threat?: T) {
  return threat ?? target;
}

/** Stroke an engineering grid behind the active luminous marks, not baked
 * battle blips. Paint static reticles even if there are no contacts. */
function scope(c: Context) {
  c.lineWidth = 1.5;
  c.strokeStyle = "#2a4d50";
  for (const r of [33, 64, 96]) {
    c.beginPath();
    c.arc(128, 133, r, 0, Math.PI * 2);
    c.stroke();
  }
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12;
    const k = i % 6 === 0 ? 0 : 88;
    c.beginPath();
    c.moveTo(128 + Math.sin(a) * k, 133 - Math.cos(a) * k);
    c.lineTo(128 + Math.sin(a) * 96, 133 - Math.cos(a) * 96);
    c.stroke();
  }
}
function text(c: Context, label: string, x: number, y: number, size: number, color: string) {
  c.fillStyle = color;
  c.font = `600 ${size}px monospace`;
  c.fillText(label, x, y);
}
/** Draw actual streamed geometry as a restrained filled phosphor silhouette. */
function icon(
  c: Context,
  sprite: HullIcon | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  tint: string,
) {
  if (!sprite) return;
  c.fillStyle = tint;
  for (let j = 0; j < n; j++) {
    let l = 0;
    while (l < n) {
      while (l < n && !sprite.pixels[j * n + l]) l++;
      const start = l;
      while (l < n && sprite.pixels[j * n + l]) l++;
      if (start < l)
        c.fillRect(
          x + (start * w) / n,
          y + (j * h) / n,
          ((l - start) * w) / n + 0.15,
          h / n + 0.15,
        );
    }
  }
}
const pct = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 100);
function gauge(c: Context, y: number, label: string, v: number, color: string) {
  text(c, label, 14, y, 14, color);
  text(c, pct(v) + "%", 187, y, 13, color);
  const cells = 20,
    lit = Math.round(pct(v) / 5);
  for (let i = 0; i < cells; i++) {
    c.fillStyle = i < lit ? color : "#1e3334";
    c.fillRect(15 + i * 11.3, y + 8, 8, 12);
  }
}
/** Pilot-relative spherical scope: radial distance encodes angle away from
 * nose (0..180), not range. Very close aft contact lies on the outer ring;
 * exact aft is deterministically parked at six o'clock, never at the nose. */
export function scopePoint(local: { x: number; y: number; z: number }): readonly [number, number] {
  const transverse = Math.hypot(local.x, local.y);
  const r = (96 * Math.atan2(transverse, local.z)) / Math.PI;
  return transverse < 1e-8
    ? [128, 133 + (local.z < 0 ? 96 : 0)]
    : [128 - (r * local.x) / transverse, 133 - (r * local.y) / transverse];
}
/** Paint physical instrument faces from one immutable presentation snapshot.
 * There is no fake scan clock, autonomously blinking lamp or simulated hit. */
export function drawInstrument(
  c: Context,
  kind: ScreenKind,
  s: CockpitTelemetry,
  icons: Readonly<Record<string, HullIcon>>,
  accent: string,
  round = false,
) {
  c.fillStyle = "#050e11";
  c.fillRect(0, 0, faceSize, faceSize);
  c.fillStyle = "#112526";
  for (let y = 1; y < 256; y += 4) c.fillRect(0, y, 256, 0.6);
  c.lineWidth = 1;
  c.strokeStyle = "#315250";
  c.strokeRect(4, 4, 248, 248);
  c.fillRect(7, 29, 242, 1);
  text(
    c,
    {
      radar: "SPHERICAL SCOPE",
      systems: "AIRFRAME STATUS",
      energy: "POWER DISTRIBUTION",
      target: "CONTACT IDENT",
    }[kind],
    13,
    22,
    17,
    accent,
  );
  if (kind === "radar") {
    scope(c);
    for (const contact of s.contacts) {
      const [x, y] = scopePoint(contact.local);
      const color =
        contact.relation === "hostile"
          ? "#ff8065"
          : contact.relation === "friendly"
            ? "#77ecd4"
            : "#e6cc83";
      c.fillStyle = color;
      c.strokeStyle = color;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(x, y, contact === s.threat || contact.attacking ? 5 : 3.5, 0, Math.PI * 2);
      if (contact.local.z >= 0) c.fill();
      else c.stroke();
      if (contact.slot === s.target?.slot) {
        c.strokeRect(x - 7, y - 7, 14, 14);
      }
    }
    const identified = scopeIdent(s.target, s.threat);
    if (identified) {
      const sprite = icons[identified.modelId];
      if (sprite) {
        c.fillStyle = "#08171c";
        c.fillRect(193, 31, 53, 52);
        c.strokeStyle = accent;
        c.strokeRect(193.5, 31.5, 52, 51);
        icon(c, sprite, 197, 35, 45, 43, accent);
      }
    }
    text(
      c,
      s.threat
        ? (s.threat.local.z < 0 ? "AFT " : "FWD ") + (s.threat.pursuing ? "PURSUIT" : "HOSTILE")
        : "CONTACTS " + s.contacts.length,
      13,
      245,
      15,
      s.threat ? "#ff8262" : accent,
    );
  } else if (kind === "target") {
    const t = s.target ?? s.threat;
    if (round) {
      // Circular receivers are cut into a physical bulkhead. Keep status
      // information inside the aperture rather than at the texture corners.
      c.fillStyle = "#071415";
      c.fillRect(0, 0, faceSize, faceSize);
      c.strokeStyle = accent;
      c.lineWidth = 1.5;
      for (const r of [88, 101]) {
        c.beginPath();
        c.arc(128, 128, r, 0, Math.PI * 2);
        c.stroke();
      }
      for (let i = 0; i < 24; i++) {
        const a = (i * Math.PI) / 12;
        const inner = i % 3 === 0 ? 78 : 94;
        c.beginPath();
        c.moveTo(128 + Math.cos(a) * inner, 128 + Math.sin(a) * inner);
        c.lineTo(128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100);
        c.stroke();
      }
      c.save();
      c.textAlign = "center";
      if (t) {
        icon(c, icons[t.modelId], 80, 74, 96, 98, accent);
        text(
          c,
          t.modelId
            .replace(/^star-wars\//, "")
            .toUpperCase()
            .slice(0, 18),
          128,
          186,
          12,
          accent,
        );
        text(
          c,
          `${Math.round(t.range)} m  ${t.local.z < 0 ? "AFT" : "FWD"}`,
          128,
          202,
          10,
          "#e7d28d",
        );
      } else text(c, "NO CONTACT", 128, 131, 15, accent);
      c.restore();
      return;
    }
    if (!t) {
      text(c, "NO CONTACT", 55, 137, 21, accent);
      return;
    }
    icon(c, icons[t.modelId], 52, 49, 152, 145, accent);
    text(
      c,
      t.modelId
        .replace(/^star-wars\//, "")
        .toUpperCase()
        .slice(0, 21),
      12,
      211,
      17,
      accent,
    );
    text(c, `${Math.round(t.range)} m  ${t.local.z < 0 ? "AFT" : "FWD"}`, 12, 239, 17, "#e7d28d");
  } else if (kind === "systems") {
    const ownIcon = icons[s.modelId];
    icon(c, ownIcon, 57, 34, 142, 126, accent);
    if (s.damage && ownIcon) {
      const [u, v] = impactUV(ownIcon, s.damage.local);
      const x = 57 + 142 * u,
        y = 34 + 126 * v;
      c.strokeStyle = "#ff845a";
      c.lineWidth = 4;
      c.beginPath();
      c.arc(x, y, 9, 0, Math.PI * 2);
      c.stroke();
      c.fillStyle = "#ffb16e";
      c.fillRect(x - 2, y - 2, 4, 4);
    }
    gauge(c, 174, "HULL", s.hull, accent);
    const drive = driveIndication(s.engines, s.driveUnits);
    text(c, drive.label, 15, 226, 20, drive.warning ? "#ffac72" : accent);
    for (const [i, unit] of drive.units.entries()) {
      // Compact core state markers: one per actual authored engine, not its plume count.
      c.fillStyle =
        unit.state === "offline" ? "#da6654" : unit.state === "partial" ? "#f6b85f" : accent;
      c.fillRect(15 + i * 13, 200, 9, 4);
    }
    if (s.damage?.part) text(c, s.damage.part.slice(-25), 12, 246, 11, "#ff9b72");
  } else {
    gauge(c, 60, "BOOST CELL", s.energy, accent);
    gauge(c, 114, "THROTTLE", s.controls.throttle, accent);
    text(c, Math.round(s.speed) + " m/s", 15, 186, 29, accent);
    text(
      c,
      s.boosting ? "BOOST ACTIVE" : s.controls.brake ? "BRAKING" : "CRUISE",
      15,
      226,
      19,
      s.boosting ? "#ffe09a" : accent,
    );
  }
}
