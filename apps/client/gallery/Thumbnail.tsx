import { useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { Icon } from "../ui/Icon";
import { packName } from "./catalog";
import type { Card } from "./catalog";
import { columns, rows, frames } from "./jobs";
import type { GallerySession } from "./session";

/** @param element - A card slot. @returns Whether the slot currently needs decoded pixels. */
function useVisible(element: React.RefObject<HTMLElement | null>) {
  const [visible, set] = useState(false);
  useEffect(() => {
    const node = element.current;
    if (!node) return;
    const observer = new IntersectionObserver((entries) => {
      set(entries.at(-1)?.isIntersecting ?? false);
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, [element]);
  return visible;
}

/** @param session - Route-local job queue. @param key - Pack-local default preset identity.
 * @param kind - One still image or the complete Y turntable. @param active - A live consumer.
 * @param retry - Increment to retry a failed builder.
 * @returns Object URLs owned solely by this visible surface. */
function usePreview(
  session: GallerySession,
  key: string,
  kind: "cover" | "spin",
  active: boolean,
  retry: number,
) {
  const [url, set] = useState("");
  const [error, fail] = useState("");
  useEffect(() => {
    set("");
    fail("");
    if (!active) return;
    let src: string | undefined;
    const release = session.request({ kind, key }, (result) => {
      if (result.kind === "error") fail(result.error);
      else if ("image" in result) {
        src = URL.createObjectURL(result.image);
        set(src);
      }
    });
    return () => {
      release();
      if (src) URL.revokeObjectURL(src);
    };
  }, [session, key, active, kind, retry]);
  return { url, error };
}

/** @param props - An installed descriptor with its own heavy-preview opt-in.
 * @returns A keyboard link plus separate sibling actions, never nested interactive elements. */
export function ModelCard({
  item,
  session,
  favorite,
  toggle,
  remember,
}: {
  readonly item: Card;
  readonly session: GallerySession;
  readonly favorite: boolean;
  readonly toggle: () => void;
  readonly remember: () => void;
}) {
  const slot = useRef<HTMLDivElement>(null),
    strip = useRef<HTMLSpanElement>(null);
  const visible = useVisible(slot);
  const [retry, load] = useState(() => (item.heavy && session.hasCover(item.key) ? 1 : 0)),
    [scrub, setScrub] = useState(false);
  const enabled = visible && (!item.heavy || retry > 0);
  const still = usePreview(session, item.key, "cover", enabled, retry);
  const rotate = usePreview(session, item.key, "spin", enabled && scrub && !!still.url, retry);
  const frame = useRef(0);
  const touch = useRef<number | null>(null);
  const dragged = useRef(false);
  /** Move only the atlas origin. Scrubbing never enters React's render loop or a new builder job. */
  function paint(index: number) {
    frame.current = index;
    if (!strip.current) return;
    const node = strip.current;
    node.style.backgroundPosition =
      String(((index % columns) * 100) / (columns - 1)) +
      "% " +
      String((Math.floor(index / columns) * 100) / (rows - 1)) +
      "%";
    node.dataset.frame = String(index);
  }
  function seek(event: PointerEvent) {
    if (event.pointerType === "touch" && touch.current === null) return;
    if (touch.current !== null && Math.abs(event.clientX - touch.current) > 6)
      dragged.current = true;
    const rect = event.currentTarget.getBoundingClientRect();
    paint(
      Math.min(
        frames - 1,
        Math.max(0, Math.floor(((event.clientX - rect.left) / rect.width) * frames)),
      ),
    );
  }
  useEffect(() => {
    if (rotate.url) paint(frame.current);
  }, [rotate.url]);
  return (
    <article className="model-card" data-builder={item.key}>
      <a
        href={"/models.html?model=" + encodeURIComponent(item.key)}
        aria-label={item.name}
        onClick={(e) => {
          if (dragged.current && e.detail !== 0) {
            e.preventDefault();
            dragged.current = false;
          } else if (!e.ctrlKey && !e.metaKey) remember();
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
            e.preventDefault();
            setScrub(true);
            paint((frame.current + (e.key === "ArrowRight" ? 1 : -1) + frames) % frames);
          }
        }}
        onBlur={() => {
          setScrub(false);
        }}
      >
        <div
          className="model-cover"
          ref={slot}
          data-loaded={!!still.url}
          onPointerEnter={(e) => {
            if (e.pointerType !== "touch") {
              setScrub(true);
              seek(e);
            }
          }}
          onPointerDown={(e) => {
            dragged.current = false;
            if (e.pointerType === "touch") {
              touch.current = e.clientX;
              setScrub(true);
              e.currentTarget.setPointerCapture(e.pointerId);
            }
          }}
          onPointerMove={seek}
          onPointerUp={() => {
            touch.current = null;
          }}
          onPointerCancel={() => {
            touch.current = null;
            setScrub(false);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType !== "touch") setScrub(false);
          }}
        >
          {still.url ? (
            <img src={still.url} alt="" draggable={false} />
          ) : (
            <span className={"cover-empty" + (enabled && !still.error ? " loading" : "")}>
              <Icon name="cube" size={40} />
              {still.error ? "Preview unavailable" : item.heavy && !retry ? "On demand" : ""}
            </span>
          )}
          {rotate.url && scrub && (
            <span
              className="cover-frames"
              ref={strip}
              style={{
                backgroundImage: "url(" + rotate.url + ")",
                backgroundSize: String(columns * 100) + "% " + String(rows * 100) + "%",
              }}
            />
          )}
          {still.url && (
            <span className="turn-badge" title={rotate.error || "Move across to rotate"}>
              <Icon name="spin" size={17} />
              {rotate.error ? "Still" : scrub && !rotate.url ? "…" : "360°"}
            </span>
          )}
        </div>
        <div className="card-text">
          <div className="model-taxonomy">
            <span>{packName(item.pack)}</span>
            <span>{item.category}</span>
          </div>
          <h2>{item.name}</h2>
          <p>{item.description}</p>
          <div className="model-stats">
            <span>
              <Icon name="sliders" size={15} />
              {item.fields.length} {item.fields.length === 1 ? "control" : "controls"}
            </span>
            <span>{item.presets.length} presets</span>
            <Icon name="arrow" size={16} />
          </div>
        </div>
      </a>
      <button
        type="button"
        className="card-star compact-btn"
        aria-label={"Favorite " + item.name}
        aria-pressed={favorite}
        onClick={toggle}
      >
        <Icon name="star" size={17} />
      </button>
      {((item.heavy && !retry) || still.error) && (
        <button
          className="load-cover"
          type="button"
          title={still.error || "Generate this preview"}
          onClick={() => {
            load((n) => n + 1);
          }}
        >
          <Icon name="resume" size={16} />
          {still.error ? "Retry preview" : "Load preview"}
        </button>
      )}
    </article>
  );
}
