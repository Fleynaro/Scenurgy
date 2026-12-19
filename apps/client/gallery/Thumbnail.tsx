import { useEffect, useRef, useState } from "react";
import { Icon } from "../ui/Icon";
import { packName } from "./catalog";
import type { Card } from "./catalog";
import { PreviewDialog, PreviewImage, TurntableFrame } from "./PreviewDialog";
import { mayOrbit, packagedPicture, pointerAngle } from "./preview-picture";
import type { PreviewImages } from "./preview-picture";
import { usePreviewImage } from "./use-preview-image";
import { originalAraWearableTag } from "./wardrobe";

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

/** The editor link, favorite, image enlargement and generation are separate
 * controls. Only deliberate mouse movement on a cheap cover requests a turntable. */
export function ModelCard({
  item,
  session,
  favorite,
  toggle,
  remember,
}: {
  readonly item: Card;
  readonly session: PreviewImages;
  readonly favorite: boolean;
  readonly toggle: () => void;
  readonly remember: () => void;
}) {
  const slot = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const visible = useVisible(slot);
  const [enlarged, setEnlarged] = useState(false);
  const [unavailable, fail] = useState("");
  const still = usePreviewImage(
    session,
    item.key,
    "cover",
    visible ? (item.heavy ? "passive" : "auto") : enlarged ? "passive" : "off",
  );
  const [angle, turn] = useState<number>();
  const [scrubbing, setScrubbing] = useState(false);
  const canOrbit = visible && !enlarged && mayOrbit(item.heavy, !!still.url);
  const tracking = canOrbit && angle !== undefined;
  const strip = usePreviewImage(session, item.key, "spin", tracking && scrubbing ? "auto" : "off");
  useEffect(() => {
    if (!tracking) return;
    // A brief dwell avoids flooding the shared worker when the mouse crosses
    // a row on its way to another control. Changing angle never queues a job.
    const dwell = window.setTimeout(() => {
      setScrubbing(true);
    }, 100);
    return () => {
      window.clearTimeout(dwell);
    };
  }, [tracking]);
  function stopOrbit() {
    turn(undefined);
    setScrubbing(false);
  }
  const orbit = tracking && scrubbing && strip.url ? { url: strip.url, angle } : undefined;
  const bundled = item.heavy ? packagedPicture(item) : undefined;
  const picture = still.url
    ? { url: still.url }
    : bundled && bundled.url !== unavailable
      ? bundled
      : undefined;
  function imageError() {
    if (bundled && !still.url) fail(bundled.url);
  }
  const label = item.deprecated ? item.name + " (deprecated)" : item.name;
  return (
    <article className="model-card" data-builder={item.key} data-deprecated={item.deprecated}>
      <a
        href={"/models.html?model=" + encodeURIComponent(item.key)}
        aria-label={label}
        onClick={(event) => {
          if (!event.ctrlKey && !event.metaKey) remember();
        }}
      >
        <div
          className="model-cover"
          ref={slot}
          data-loaded={!!picture}
          data-orbit={!!orbit}
          onPointerLeave={stopOrbit}
          onPointerCancel={stopOrbit}
          onPointerMove={(event) => {
            if (!canOrbit || event.pointerType !== "mouse" || event.buttons) return;
            const rect = event.currentTarget.getBoundingClientRect();
            const index = pointerAngle(
              event.clientX - rect.left,
              rect.width,
              event.pointerType,
              window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
                document.documentElement.dataset.motion === "reduced",
            );
            if (index === undefined) stopOrbit();
            else turn(index);
          }}
          data-preview-source={picture ? (still.url ? "generated" : "bundled") : "none"}
        >
          {orbit ? (
            <TurntableFrame url={orbit.url} angle={orbit.angle} />
          ) : picture ? (
            <PreviewImage image={picture} alt="" fail={imageError} />
          ) : (
            <span className={"cover-empty" + (still.pending ? " loading" : "")}>
              <Icon name="cube" size={34} />
              {still.error
                ? "Preview unavailable"
                : still.pending
                  ? "Preparing preview…"
                  : item.heavy
                    ? "On demand"
                    : ""}
            </span>
          )}
        </div>
        <div className="card-text">
          <div className="model-taxonomy">
            <span>
              {item.wearable && item.tags.includes(originalAraWearableTag)
                ? "Original Ara"
                : packName(item.pack)}
            </span>
            <span>{item.category}</span>
          </div>
          <h2>
            {item.name}
            {item.deprecated && <span className="deprecated-badge">deprecated</span>}
          </h2>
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
      <div className="preview-actions">
        <button
          ref={opener}
          type="button"
          className="preview-enlarge"
          aria-label={"Enlarge preview for " + label}
          aria-haspopup="dialog"
          title="Enlarge preview"
          onClick={() => {
            stopOrbit();
            setEnlarged(true);
          }}
        >
          <Icon name="expand" size={16} />
        </button>
        {((item.heavy && !still.url) || still.error) && (
          <button
            className="load-cover"
            type="button"
            aria-label={(still.error ? "Retry preview for " : "Generate preview for ") + label}
            title={still.error || "Generate this preview"}
            disabled={still.pending}
            onClick={still.generate}
          >
            <Icon name="resume" size={15} />
            {still.pending ? "Preparing…" : still.error ? "Retry" : "Generate"}
          </button>
        )}
      </div>
      <button
        type="button"
        className="card-star compact-btn"
        aria-label={"Favorite " + label}
        aria-pressed={favorite}
        onClick={toggle}
      >
        <Icon name="star" size={17} />
      </button>
      {enlarged && (
        <PreviewDialog
          item={item}
          image={picture}
          generated={!!still.url}
          source={session}
          onImageError={imageError}
          onClose={() => {
            setEnlarged(false);
            opener.current?.focus();
          }}
        />
      )}
    </article>
  );
}
