import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";
import type { Feature, VectorMap, XZ } from "@scenurgy/generation-pack";
import { LIMITS, owner, PAGE_SIZE } from "@scenurgy/generation-pack/authoring";
import { Icon } from "../ui/Icon";
import {
  createFeature,
  frameFor,
  ink,
  label,
  magnify,
  mm,
  moveVertex,
  palette,
  project,
  simplify,
  spacing,
  vertices,
} from "./vectors";
import type { Frame, Tool } from "./vectors";

export interface Selection {
  readonly id: string;
  readonly vertex: number;
}
interface BoardProps {
  readonly map: VectorMap;
  readonly frame: Frame;
  readonly floor: number;
  readonly radius: 0 | 1;
  readonly selection: Selection | undefined;
  readonly pending: readonly XZ[];
  readonly onPending: (points: readonly XZ[]) => void;
  readonly onFrame: (frame: Frame) => void;
  readonly onSelect: (value?: Selection) => void;
  readonly onChange: (value: Feature, vertex?: number) => void;
  readonly warn: (message: string) => void;
}
type Gesture = { pointer: number; start: XZ; frame: Frame; at: { x: number; y: number } } & (
  | { kind: "pan" }
  | { kind: "move"; feature: Feature; index: number }
  | { kind: "draw"; stroke: XZ[] }
);

const buttons = { select: "Select", area: "Area", line: "Line", point: "Point" } as const;
const icons = { select: "cursor", area: "layers", line: "arrow", point: "checkpoint" } as const;

/** One SVG projection for sighted and touch users. Keyboard drawing keeps
 * a visible independent cursor, with the same metre-based commit path. */
export function Board({
  map,
  frame,
  floor,
  radius,
  selection,
  pending,
  onPending,
  onFrame,
  onSelect,
  onChange,
  warn,
}: BoardProps) {
  const svg = useRef<SVGSVGElement>(null),
    gesture = useRef<Gesture | undefined>(undefined);
  const [size, setSize] = useState({ w: 800, h: 620 });
  const [tool, setTool] = useState<Tool>("select");
  const [role, setRole] = useState<Feature["role"]>(map.mode === "interior" ? "room" : "city");
  const [pointer, setPointer] = useState<XZ>();
  const [ghost, setGhost] = useState<Feature>();
  const [trail, setTrail] = useState<readonly XZ[]>([]);
  const { px, screen, world } = project(frame, size.w, size.h);
  const page = owner(frame);
  const step = spacing(px);
  // Use a nearby grid origin: large absolute coordinates must never turn into
  // a huge SVG pattern transform or quantize the positions of small buildings.
  const start = screen({
    x: Math.floor(frame.x / step) * step,
    z: Math.floor(frame.z / step) * step,
  });
  const side = step * px;
  const demand = screen({ x: (page.x - radius) * PAGE_SIZE, z: (page.z + radius + 1) * PAGE_SIZE });
  const span = (2 * radius + 1) * PAGE_SIZE * px;
  const choices = tool === "select" ? [] : palette[map.mode][tool];
  const draw = trail.length ? trail : pending;
  const canFinish = pending.length >= (tool === "area" ? 3 : 2);
  const path = (points: readonly XZ[]) =>
    points
      .map((p) => {
        const { x, y } = screen(p);
        return `${String(x)},${String(y)}`;
      })
      .join(" ");

  useLayoutEffect(() => {
    const view = svg.current;
    if (!view) return;
    const resize = () => {
      setSize({ w: Math.max(1, view.clientWidth), h: Math.max(1, view.clientHeight) });
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(view);
    return () => {
      observer.disconnect();
    };
  }, []);
  useEffect(() => {
    const view = svg.current;
    if (!view) return;
    function zoom(e: WheelEvent) {
      if (!view || gesture.current) return;
      e.preventDefault();
      const rect = view.getBoundingClientRect();
      onFrame(
        magnify(
          frame,
          world(e.clientX - rect.left, e.clientY - rect.top),
          e.deltaY > 0 ? 1.2 : 1 / 1.2,
        ),
      );
    }
    view.addEventListener("wheel", zoom, { passive: false });
    return () => {
      view.removeEventListener("wheel", zoom);
    };
  }, [frame, onFrame, world]);

  /** Preserve explicit clicks. Only the continuous pointer gesture is sampled and simplified. */
  function finish(points = pending) {
    const feature = createFeature(map, tool, role, points, floor);
    if (!feature) {
      warn("Place more vertices to finish the shape.");
      return;
    }
    if (points.length > LIMITS.verticesPerFeature || map.features.length >= LIMITS.features) {
      warn("Drawing limit reached. Split this shape or remove another feature.");
      return;
    }
    onChange(feature);
    onPending([]);
    setTool("select");
  }
  function add(p: XZ) {
    const anchor = mm(p),
      first = pending[0],
      last = pending.at(-1);
    if (tool === "point") {
      finish([anchor]);
      return;
    }
    if (
      tool === "area" &&
      first &&
      canFinish &&
      Math.hypot(first.x - p.x, first.z - p.z) * px < 11
    ) {
      finish();
      return;
    }
    if (last && Math.hypot(last.x - p.x, last.z - p.z) * px < 3) {
      if (canFinish) finish();
      return;
    }
    if (pending.length >= LIMITS.verticesPerFeature) {
      warn("Finish this shape before adding more vertices.");
      return;
    }
    onPending([...pending, anchor]);
  }
  function cancel() {
    gesture.current = undefined;
    setGhost(undefined);
    setTrail([]);
  }
  function coordinates(e: PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function down(e: PointerEvent<SVGSVGElement>) {
    if (gesture.current || !e.isPrimary) return;
    e.currentTarget.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture(e.pointerId);
    const at = coordinates(e),
      base = { pointer: e.pointerId, at, start: world(at.x, at.y), frame };
    if (tool !== "select" && e.button === 0 && !e.shiftKey) {
      gesture.current = { ...base, kind: "draw", stroke: [base.start] };
      return;
    }
    const node = e.target instanceof Element ? e.target.closest<SVGElement>("[data-id]") : null;
    const item =
      e.button === 0 && !e.shiftKey && node
        ? map.features.find((f) => f.id === node.dataset.id)
        : undefined;
    if (node && item) {
      const vertex = Number(node.dataset.vertex ?? 0);
      onSelect({ id: item.id, vertex });
      if (node.dataset.vertex !== undefined || item.kind === "point")
        gesture.current = { ...base, kind: "move", feature: item, index: vertex };
      return;
    }
    gesture.current = { ...base, kind: "pan" };
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    const at = coordinates(e),
      p = world(at.x, at.y);
    setPointer(mm(p));
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    if (g.kind === "pan") {
      onFrame({
        ...g.frame,
        x: g.frame.x - (at.x - g.at.x) / px,
        z: g.frame.z + (at.y - g.at.y) / px,
      });
    } else if (g.kind === "move") setGhost(moveVertex(g.feature, g.index, p));
    else if (tool !== "point" && !pending.length) {
      const previous = g.stroke.at(-1);
      if (previous && Math.hypot(p.x - previous.x, p.z - previous.z) * px >= 3) {
        // Bound events even if a pointer remains down for minutes. Never truncate a path silently.
        if (g.stroke.length >= 2048) {
          cancel();
          warn("Stroke too long. Make several shorter strokes.");
          return;
        }
        g.stroke.push(p);
        setTrail(g.stroke.slice());
      }
    }
  }
  function up(e: PointerEvent<SVGSVGElement>) {
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    cancel();
    const at = coordinates(e),
      p = world(at.x, at.y);
    const moved = Math.hypot(at.x - g.at.x, at.y - g.at.y) > 3;
    if (g.kind === "pan") {
      if (!moved) onSelect();
      return;
    }
    if (g.kind === "move") {
      if (moved) onChange(moveVertex(g.feature, g.index, p), g.index);
      return;
    }
    if (g.stroke.length > 1 || (!pending.length && tool !== "point" && moved)) {
      const result = simplify([...g.stroke, p], 2 / px, tool === "area");
      finish(result);
    } else add(p);
  }
  function switchTo(next: Tool) {
    cancel();
    setTool(next);
    onPending([]);
    if (next !== "select") {
      const option = palette[map.mode][next][0];
      if (option) setRole(option);
      onSelect();
    }
  }
  const cursor = pointer ?? frame;
  const cursorAt = screen(cursor);
  const help =
    tool === "select"
      ? "Drag to pan · Wheel to zoom · Select a shape to edit"
      : tool === "point"
        ? "Tap to pin · Shift-drag to pan"
        : "Tap corners or draw freehand · Enter to finish · Esc to cancel";
  return (
    <div className="board">
      <div className="draw-tools" role="group" aria-label="Drawing tools">
        {(Object.keys(buttons) as Tool[]).map((t) => (
          <button
            key={t}
            disabled={pending.length > 0 && t !== tool}
            aria-pressed={t === tool}
            onClick={() => {
              switchTo(t);
            }}
          >
            <Icon name={icons[t]} size={16} />
            {buttons[t]}
          </button>
        ))}
        {tool !== "select" && (
          <select
            aria-label="Draw as"
            value={role}
            onChange={(e) => {
              setRole(e.target.value as Feature["role"]);
            }}
          >
            {choices.map((r) => (
              <option value={r} key={r}>
                {label(r)}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="map-surface">
        <svg
          ref={svg}
          viewBox={`0 0 ${String(size.w)} ${String(size.h)}`}
          tabIndex={0}
          role="application"
          aria-label="Vector drawing board"
          aria-description="Arrow keys move the cursor. Space adds a vertex. Enter finishes. Escape cancels."
          data-tool={tool}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={cancel}
          onLostPointerCapture={cancel}
          onContextMenu={(e) => {
            e.preventDefault();
          }}
          onKeyDown={(e) => {
            const jump = step * (e.shiftKey ? 1 : 0.1);
            if (e.key.startsWith("Arrow")) {
              const x = Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft");
              const z = Number(e.key === "ArrowUp") - Number(e.key === "ArrowDown");
              if (tool === "select")
                onFrame({ ...frame, x: frame.x + x * jump, z: frame.z + z * jump });
              else setPointer(mm({ x: cursor.x + x * jump, z: cursor.z + z * jump }));
            } else if (e.key === " " && tool !== "select") add(cursor);
            else if (e.key === "Escape") switchTo("select");
            else if (e.key === "Enter" && canFinish) finish();
            else if (e.key === "Backspace") onPending(pending.slice(0, -1));
            else return;
            e.preventDefault();
          }}
        >
          <defs>
            <pattern
              id="survey-grid"
              x={start.x}
              y={start.y}
              width={side}
              height={side}
              patternUnits="userSpaceOnUse"
            >
              <path
                d={`M${String(side)} 0H0V${String(side)}`}
                fill="none"
                stroke="#58706e"
                opacity=".37"
              />
              <path d="M0 5V0H5" fill="none" stroke="#78948d" opacity=".67" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#survey-grid)" />
          <g className="extent">
            <rect x={demand.x} y={demand.y} width={span} height={span} />
            {radius === 1 &&
              [1, 2].map((i) => (
                <path
                  key={i}
                  d={`M${String(demand.x + (i * span) / 3)} ${String(demand.y)}v${String(span)} M${String(demand.x)} ${String(demand.y + (i * span) / 3)}h${String(span)}`}
                />
              ))}
          </g>
          {(["area", "line", "point"] as const).map((kind) =>
            map.features
              .filter((f) => f.kind === kind)
              .map((item) => {
                const feature = ghost?.id === item.id ? ghost : item;
                const active = selection?.id === feature.id;
                const ps = vertices(feature);
                const tint = ink[feature.role];
                const { x, y } = screen(ps[0] ?? frame);
                return (
                  <g
                    key={feature.id}
                    data-id={feature.id}
                    stroke={tint}
                    fill={tint}
                    opacity={map.mode === "interior" && (feature.floor ?? 0) !== floor ? 0.29 : 1}
                  >
                    <title>{`${String(feature.id)} · ${String(label(feature.role))}`}</title>
                    {feature.kind === "area" ? (
                      <polygon
                        points={path(ps)}
                        fillOpacity={active ? 0.32 : 0.17}
                        strokeWidth={active ? 3 : 1.8}
                      />
                    ) : feature.kind === "line" ? (
                      <>
                        <polyline
                          points={path(ps)}
                          fill="none"
                          strokeWidth={Math.max(
                            5,
                            px *
                              (feature.width ??
                                (feature.role === "river" ? 18 : feature.role === "road" ? 7 : 3)),
                          )}
                          strokeOpacity=".64"
                          strokeLinejoin="round"
                        />
                        <polyline
                          fill="none"
                          points={path(ps)}
                          strokeDasharray="6 6"
                          strokeWidth={active ? 2 : 1.2}
                        />
                      </>
                    ) : (
                      <>
                        <circle cx={x} cy={y} r="13" fillOpacity=".18" />
                        <circle cx={x} cy={y} r="5" stroke="white" />
                      </>
                    )}
                    <text x={x + 13} y={y - 11} className="map-label">
                      {feature.id}
                    </text>
                  </g>
                );
              }),
          )}
          {map.features
            .filter((f) => tool === "select" && selection?.id === f.id)
            .map((f) => (
              <g key={f.id} data-id={f.id}>
                {vertices(ghost ?? f).map((p, i) => {
                  const { x, y } = screen(p);
                  return (
                    <circle
                      key={i}
                      data-id={f.id}
                      data-vertex={i}
                      cx={x}
                      cy={y}
                      r={selection?.vertex === i ? 8 : 6}
                      fill={selection?.vertex === i ? "#fff" : "#162423"}
                      stroke={ink[f.role]}
                      strokeWidth={3}
                    />
                  );
                })}
              </g>
            ))}
          {draw.length > 0 && (
            <g stroke={ink[role]} fill={ink[role]}>
              <polyline
                strokeWidth="2"
                points={path(trail.length ? draw : [...draw, cursor])}
                fillOpacity={tool === "area" ? 0.22 : 0}
              />
              {pending.map((p, i) => {
                const { x, y } = screen(p);
                return <circle key={i} cx={x} cy={y} r={i === 0 ? 6 : 4} />;
              })}
            </g>
          )}
          <path
            className="cross"
            d={`M${String(size.w / 2 - 7)} ${String(size.h / 2)}h14m-7 -7v14`}
          />
          {tool !== "select" && (
            <circle
              cx={cursorAt.x}
              cy={cursorAt.y}
              r="4.5"
              fill="none"
              stroke={ink[role]}
              pointerEvents="none"
            />
          )}
        </svg>
        <span className="north">↑ +Z</span>
        <div className="map-zoom">
          <button
            title="Zoom in"
            aria-label="Zoom in"
            onClick={() => {
              onFrame(magnify(frame, frame, 0.7));
            }}
          >
            +
          </button>
          <button
            title="Zoom out"
            aria-label="Zoom out"
            onClick={() => {
              onFrame(magnify(frame, frame, 1 / 0.7));
            }}
          >
            −
          </button>
          <button
            title="Fit map"
            aria-label="Fit map"
            onClick={() => {
              onFrame(frameFor(map.features, map.mode));
            }}
          >
            <Icon name="expand" size={17} />
          </button>
        </div>
        <span className="ruler" style={{ width: side }}>
          {Number(step.toPrecision(3))} m
        </span>
        <span className="readout">
          X {cursor.x.toFixed(2)} · Z {cursor.z.toFixed(2)}
        </span>
        {pending.length > 0 && (
          <div className="finish">
            <button
              onClick={() => {
                switchTo("select");
              }}
            >
              Cancel
            </button>
            <button
              onClick={() => {
                onPending(pending.slice(0, -1));
              }}
            >
              Back
            </button>
            <button
              className="primary"
              disabled={!canFinish}
              onClick={() => {
                finish();
              }}
            >
              Finish ({pending.length})
            </button>
          </div>
        )}
      </div>
      <div className="map-tip">{help}</div>
    </div>
  );
}
