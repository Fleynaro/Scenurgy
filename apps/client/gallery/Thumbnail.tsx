import { useEffect, useRef, useState } from "react";
import { Icon } from "../ui/Icon";
import { packName } from "./catalog";
import type { Card } from "./catalog";
import { PreviewDialog, PreviewImage } from "./PreviewDialog";
import { packagedPicture } from "./preview-picture";
import type { PreviewImages } from "./preview-picture";
import { usePreviewImage } from "./use-preview-image";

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
 * controls. The card never launches a turntable on pointer or focus. */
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
  const bundled = item.heavy ? packagedPicture(item) : undefined;
  const picture = still.url
    ? { url: still.url }
    : bundled && bundled.url !== unavailable
      ? bundled
      : undefined;
  function imageError() {
    if (bundled && !still.url) fail(bundled.url);
  }
  return (
    <article className="model-card" data-builder={item.key}>
      <a
        href={"/models.html?model=" + encodeURIComponent(item.key)}
        aria-label={item.name}
        onClick={(event) => {
          if (!event.ctrlKey && !event.metaKey) remember();
        }}
      >
        <div
          className="model-cover"
          ref={slot}
          data-loaded={!!picture}
          data-preview-source={picture ? (still.url ? "generated" : "bundled") : "none"}
        >
          {picture ? (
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
      <div className="preview-actions">
        <button
          ref={opener}
          type="button"
          className="preview-enlarge"
          aria-label={"Enlarge preview for " + item.name}
          aria-haspopup="dialog"
          title="Enlarge preview"
          onClick={() => {
            setEnlarged(true);
          }}
        >
          <Icon name="expand" size={16} />
        </button>
        {((item.heavy && !still.url) || still.error) && (
          <button
            className="load-cover"
            type="button"
            aria-label={(still.error ? "Retry preview for " : "Generate preview for ") + item.name}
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
        aria-label={"Favorite " + item.name}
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
