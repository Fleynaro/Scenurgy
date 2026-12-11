import { useState } from "react";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import type { Summary } from "./catalog";

/** @param props - Source draw indices survive list filtering. @returns Measured statistics,
 * provider metadata and part selection linked to native Babylon picking. */
export function Details({
  model,
  summary,
  index,
  choose,
  isolate,
  toggle,
}: {
  readonly model: GalleryModel;
  readonly summary: Summary;
  readonly index: number | null;
  readonly choose: (index: number | null) => void;
  readonly isolate: boolean;
  readonly toggle: () => void;
}) {
  const [query, search] = useState("");
  const current = index === null ? undefined : model.meshes[index];
  const rows = model.meshes
    .map((mesh, id) => ({ mesh, id }))
    .filter(({ mesh }) =>
      (mesh.part + " " + mesh.material).toLowerCase().includes(query.toLowerCase()),
    );
  return (
    <div className="model-details">
      {current && (
        <div className="part-info">
          <strong>{current.part}</strong>
          <span>
            {current.material} · {(current.indices.length / 3).toLocaleString()} triangles
          </span>
          {current.roughness !== undefined && <span>Roughness {current.roughness}</span>}
          {current.metallic !== undefined && <span>Metallic {current.metallic}</span>}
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
          Parts: new Set(model.meshes.map((m) => m.part)).size,
          Materials: new Set(model.meshes.map((m) => m.material)).size,
          ...model.facts,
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
        {rows.slice(0, 120).map(({ mesh, id }) => (
          <button
            key={id}
            aria-pressed={id === index}
            onClick={() => {
              choose(id === index ? null : id);
            }}
          >
            <i
              style={{
                backgroundColor:
                  "rgb(" + mesh.color.map((c) => Math.round(c * 255)).join(" ") + ")",
              }}
            />
            <div>
              {mesh.part}
              <small>{mesh.material}</small>
            </div>
          </button>
        ))}
        {rows.length > 120 && (
          <p>Showing 120 of {rows.length}. Refine the filter to find a specific part.</p>
        )}
        {!rows.length && <p>No matching parts.</p>}
      </div>
    </div>
  );
}
