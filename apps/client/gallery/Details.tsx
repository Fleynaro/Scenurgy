import { useState } from "react";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import type { Summary } from "./catalog";
import { SelectedPartAction } from "./interactions/SelectedAction";
import type { InteractionPlayer } from "./interactions/player";
import { partWords, type GalleryParts, type PartHit } from "./semantic-parts";

/** @param props - Resident semantic parts and index buffers; selection may
 * come from a native face pick or from the list.
 * @returns Exact part and material facts with a command for an admitted actuator. */
export function Details({
  model,
  summary,
  parts,
  selection,
  player,
  choose,
  isolate,
  toggle,
}: {
  readonly model: GalleryModel;
  readonly summary: Summary;
  readonly parts: GalleryParts;
  readonly selection: PartHit | null;
  readonly player?: InteractionPlayer | undefined;
  readonly choose: (hit: PartHit | null) => void;
  readonly isolate: boolean;
  readonly toggle: () => void;
}) {
  const [query, search] = useState("");
  const current = selection && parts.byId.get(selection.part);
  const finish = selection && model.meshes[selection.draw];
  const tokens = query.toLowerCase().trim().split(/\s+/);
  const rows = Array.from(parts.byId.values()).filter(({ first, label, materials }) => {
    const text = [first.part, label, ...materials].join(" ").toLowerCase();
    return tokens.every((token) => text.includes(token));
  });
  return (
    <div className="model-details">
      {current && finish && selection && (
        <div className="part-info" data-part={selection.part}>
          <strong>{current.label}</strong>
          <code>{selection.part}</code>
          <span>
            {finish.material} · {current.triangles.toLocaleString()} triangles
          </span>
          {selection.substance && <span>Substance · {partWords(selection.substance)}</span>}
          {finish.roughness !== undefined && <span>Roughness {finish.roughness}</span>}
          {finish.metallic !== undefined && <span>Metallic {finish.metallic}</span>}
          <SelectedPartAction player={player} part={selection.part} place="inspector" />
          <div>
            <button aria-pressed={isolate} onClick={toggle}>
              Isolate
            </button>
            <button
              onClick={() => {
                choose(null);
              }}
            >
              Clear
            </button>
          </div>
        </div>
      )}
      <dl>
        {Object.entries({
          "Width × height × depth":
            summary.size.map((v) => Number(v.toFixed(3))).join(" × ") + " m",
          Vertices: summary.vertices.toLocaleString(),
          Triangles: summary.triangles.toLocaleString(),
          "CPU buffers": (summary.bytes / 1024).toFixed(1) + " KiB",
          Parts: parts.byId.size,
          Materials: new Set(model.meshes.map((m) => m.material)).size,
          ...model.facts,
          ...(model.facts?.Parts === undefined ? {} : { "Visible parts": parts.byId.size }),
        }).map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <h3>Parts &amp; materials</h3>
      <input
        type="search"
        placeholder="Filter parts and materials"
        aria-label="Filter parts and materials"
        value={query}
        onChange={(e) => {
          search(e.target.value);
        }}
      />
      <div className="part-list">
        {rows.slice(0, 120).map(({ first, label, materials }) => {
          const color = model.meshes[first.draw]?.color ?? [0, 0, 0];
          const active = first.part === selection?.part;
          const key = first.part + " " + materials.join(", ");
          return (
            <button
              key={first.part}
              aria-label={key}
              aria-pressed={active}
              onClick={() => {
                choose(active ? null : first);
              }}
            >
              <i
                style={{
                  backgroundColor: "rgb(" + color.map((c) => Math.round(c * 255)).join(" ") + ")",
                }}
              />
              <div>
                {label}
                <small>{key}</small>
              </div>
            </button>
          );
        })}
        {rows.length > 120 && (
          <p>Showing 120 of {rows.length}. Refine the filter to find a specific part.</p>
        )}
        {!rows.length && <p>No matching parts.</p>}
      </div>
    </div>
  );
}
