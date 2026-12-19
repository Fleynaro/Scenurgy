import { useEffect, useRef, useState } from "react";
import type { FrameData, VectorGateway } from "./gateway";
import type { Controls, Info } from "./viewer";
import type { ViewingQuality } from "../gallery/rendering/quality";
import { Icon } from "../ui/Icon";

function describe(error: unknown) {
  return error instanceof Error ? error.message : "The native scene failed.";
}

export function Preview({
  frame,
  floor,
  stale,
  leave,
  gateway,
  rebase,
}: {
  frame: FrameData;
  floor: number;
  stale: boolean;
  leave: () => void;
  gateway: VectorGateway;
  rebase: (next: FrameData) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    controls = useRef<Controls | undefined>(undefined);
  const latest = useRef(frame),
    publish = useRef(rebase);
  publish.current = rebase;
  const [status, notice] = useState("");
  const [tier, setTier] = useState<ViewingQuality>("hd");
  const [info, setInfo] = useState<Info>();
  const [shot, go] = useState("");
  const [failure, showError] = useState("");
  const [full, expand] = useState(false);
  const [selected, inspect] = useState<string | null>(null);
  const [fly, setFly] = useState(false);
  useEffect(() => {
    let current = true;
    setInfo(undefined);
    showError("");
    inspect(null);
    setFly(false);
    void import("./viewer")
      .then(({ present }) => {
        if (!current || !canvas.current) return;
        const ui = present(
          canvas.current,
          latest.current,
          floor,
          tier,
          inspect,
          setInfo,
          (error) => {
            showError(describe(error));
          },
          gateway,
          (next) => {
            if (!current) return;
            latest.current = next;
            publish.current(next);
          },
          notice,
          latest.current.horizonEntries === true,
        );
        controls.current = ui;
        go(ui.shots[0] ?? "");
      })
      .catch((e: unknown) => {
        if (current) showError(describe(e));
      });
    return () => {
      current = false;
      controls.current?.dispose();
      controls.current = undefined;
    };
  }, [tier, floor, gateway]);
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (fly) {
        setFly(false);
        controls.current?.fly(false);
      } else if (full) expand(false);
      else leave();
    };
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("keydown", escape);
    };
  }, [fly, full, leave]);
  const { stats } = frame;
  return (
    <section
      className={full ? "world-preview large" : "world-preview"}
      aria-label="Generated world"
    >
      <div className="camera-tools">
        <button onClick={leave}>Edit map</button>
        <div role="group" aria-label="Views">
          {controls.current?.shots.map((name) => (
            <button
              key={name}
              aria-pressed={shot === name && !fly}
              onClick={() => {
                controls.current?.show(name);
                go(name);
                setFly(false);
                inspect(null);
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <button
          aria-pressed={fly}
          disabled={!info}
          onClick={() => {
            controls.current?.fly(!fly);
            setFly(!fly);
            inspect(null);
          }}
        >
          Fly
        </button>
        <select
          value={tier}
          aria-label="Material quality"
          onChange={(e) => {
            setTier(e.target.value as ViewingQuality);
          }}
        >
          <option value="eco">Eco</option>
          <option value="standard">Standard</option>
          <option value="hd">HD</option>
          <option value="ultra">Ultra HD</option>
        </select>
        <button
          title={full ? "Restore" : "Expand"}
          aria-label={full ? "Restore" : "Expand"}
          onClick={() => {
            expand(!full);
          }}
        >
          <Icon name="expand" size={16} />
        </button>
      </div>
      <div className="world-view">
        <canvas ref={canvas} tabIndex={0} aria-label="Generated 3D world" />
        {!info && !failure && (
          <span className="loading" role="status">
            Preparing native materials…
          </span>
        )}
        {failure && (
          <span className="loading" role="alert">
            {failure}
          </span>
        )}
        {status && fly && (
          <span className="follow-state" role="status">
            {status}
          </span>
        )}
        {stale && <span className="outdated">Previous result · Draft changed</span>}
        {selected && <span className="picked">{selected}</span>}
      </div>
      <div className="preview-stats">
        <div>
          {fly
            ? "Drag to look · WASD move · E / Q rise or descend · Click to inspect · Esc leaves flight"
            : "Drag to orbit · Wheel to zoom · Right-drag to pan · Esc returns"}
        </div>
        {frame.focusDetail && <div>Geometry: Near center · Mid neighbors</div>}
        {frame.requestedLod === 0 && <div role="status">Geometry: Mid · Near exceeded the page budget</div>}
        <details>
          <summary>
            X {frame.center.x} / Z {frame.center.z} · {frame.instances.length.toLocaleString("en")}{" "}
            occurrences · {stats.pages} pages + {stats.owners} owners · LOD {frame.lod} ·{" "}
            {(stats.bytes / 1048576).toFixed(1)} MiB
          </summary>
          <p>
            {stats.workers} worker slots · {stats.cacheHits} cached · {Math.round(stats.wallMs)} ms
            generation · {Math.round(stats.workerMs)} ms worker sum
          </p>
          {stats.horizon && (
            <p>
              {stats.horizon.cells} distant pages · {stats.horizon.hits}/{stats.horizon.sectors}{" "}
              sectors cached · {(stats.horizon.bytes / 1048576).toFixed(1)} MiB ·{" "}
              {Math.round(stats.horizon.wallMs)} ms horizon
            </p>
          )}
          {info?.upload && (
            <p>
              {Math.round(info.upload.elapsedMs)} ms staging · {info.upload.slices} slices ·{" "}
              {Math.round(info.upload.workMs)} ms CPU · {info.upload.longestMs.toFixed(1)} ms
              longest slice · {(info.upload.overlapBytes / (1024 * 1024)).toFixed(1)} MiB overlap
              payload
            </p>
          )}
          {info && (
            <p>
              {info.width} × {info.height} · {Math.round(info.readyMs)} ms{" "}
              {info.upload ? "swap to ready" : "mount"} · {info.templates} templates ·{" "}
              {info.triangles.toLocaleString("en")} triangles · {info.draws} initial draw calls
            </p>
          )}
        </details>
      </div>
    </section>
  );
}
