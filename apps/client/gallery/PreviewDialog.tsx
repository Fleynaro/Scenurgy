import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "../ui/Icon";
import type { Card } from "./catalog";
import { columns, frames, rows } from "./jobs";
import { mayOrbit, orbitPosition, pointerAngle, type PreviewPicture } from "./preview-picture";
import { usePreviewImage } from "./use-preview-image";
import type { PreviewImages } from "./preview-picture";

/** Same 8:5 viewport for card and dialog. In a packed image, clip exactly the
 * selected tile without measuring the DOM, transferring pixels or cutting off the model. */
export function PreviewImage({
  image,
  alt,
  fail,
}: {
  readonly image: PreviewPicture;
  readonly alt: string;
  readonly fail?: () => void;
}) {
  if (!image.tile)
    return (
      <img
        className="preview-single"
        src={image.url}
        alt={alt}
        decoding="async"
        loading="lazy"
        draggable={false}
        onError={fail}
      />
    );
  const { columns: across, rows: down, index, aspect } = image.tile;
  return (
    <span
      className="preview-tile"
      style={{ width: String(Math.min(1, aspect / 1.6) * 100) + "%", aspectRatio: aspect }}
    >
      <img
        src={image.url}
        alt={alt}
        decoding="async"
        loading="lazy"
        draggable={false}
        onError={fail}
        style={{
          width: String(across * 100) + "%",
          height: String(down * 100) + "%",
          left: String(-100 * (index % across)) + "%",
          top: String(-100 * Math.floor(index / across)) + "%",
        }}
      />
    </span>
  );
}

/** A frame is a CSS offset into the worker's existing atlas, not another render. */
export function TurntableFrame({
  url,
  angle,
  label,
}: {
  readonly url: string;
  readonly angle: number;
  readonly label?: string;
}) {
  return (
    <span
      className="preview-frames"
      data-frame={angle}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{
        backgroundImage: "url(" + url + ")",
        backgroundSize: String(columns * 100) + "% " + String(rows * 100) + "%",
        backgroundPosition: orbitPosition(angle),
      }}
    />
  );
}

export function PreviewDialog({
  item,
  image,
  generated,
  source,
  onClose,
  onImageError,
}: {
  readonly item: Card;
  readonly image: PreviewPicture | undefined;
  readonly generated: boolean;
  readonly source: PreviewImages;
  readonly onClose: () => void;
  readonly onImageError: () => void;
}) {
  const label = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const motion = useRef<MediaQueryList | undefined>(undefined);
  const [angle, turn] = useState(0);
  const canOrbit = mayOrbit(item.heavy, generated);
  // Opening the dialog has no request path. Only the independent user action
  // below can ask for an atlas, and heavy assets cannot ask even that way.
  const strip = usePreviewImage(source, item.key, "spin", "off");
  const spinning = canOrbit && !!strip.url;
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    close.current?.focus();
    motion.current = window.matchMedia("(prefers-reduced-motion: reduce)");
  }, []);
  return (
    <dialog
      className="preview-dialog"
      data-deprecated={item.deprecated}
      ref={dialog}
      aria-labelledby={label}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }}
    >
      <section className="preview-dialog-body">
        <header>
          <h2 id={label}>
            {item.name} preview{" "}
            {item.deprecated && <span className="deprecated-badge">deprecated</span>}
          </h2>
          <button
            type="button"
            ref={close}
            aria-label="Close preview"
            className="preview-close"
            onClick={() => dialog.current?.close()}
          >
            <Icon name="close" />
          </button>
        </header>
        <div
          className="preview-stage"
          data-orbit={spinning}
          onPointerMove={(event) => {
            if (!spinning || event.pointerType !== "mouse") return;
            const rect = event.currentTarget.getBoundingClientRect();
            const index = pointerAngle(
              event.clientX - rect.left,
              rect.width,
              event.pointerType,
              motion.current?.matches === true ||
                document.documentElement.dataset.motion === "reduced",
            );
            if (index !== undefined) turn(index);
          }}
        >
          {spinning ? (
            <TurntableFrame
              url={strip.url}
              angle={angle}
              label={"Turntable preview of " + item.name}
            />
          ) : image ? (
            <PreviewImage image={image} alt={"Preview of " + item.name} fail={onImageError} />
          ) : (
            <p className="preview-no-image">
              <Icon name="cube" size={34} /> No preview image available
            </p>
          )}
        </div>
        <footer>
          <p role="status">
            {strip.error
              ? "Turntable unavailable. Showing the still preview."
              : strip.pending
                ? "Preparing the turntable…"
                : image
                  ? generated
                    ? "Generated preview"
                    : image.cpuDefault
                      ? image.onDefaultBody
                        ? "CPU preview on the default fitting character"
                        : "CPU preview of the default preset"
                      : "Packaged render"
                  : item.heavy
                    ? "Use Generate on the card to make a preview."
                    : "This model has no loaded preview."}
          </p>
          {canOrbit &&
            (spinning ? (
              <label className="preview-angle">
                View angle
                <input
                  type="range"
                  min={0}
                  max={frames - 1}
                  value={angle}
                  aria-valuetext={String(Math.round((angle * 360) / frames)) + " degrees"}
                  onChange={(event) => {
                    turn(Number(event.currentTarget.value));
                  }}
                />
              </label>
            ) : (
              <button
                className="preview-rotate"
                type="button"
                disabled={strip.pending}
                onClick={strip.generate}
              >
                <Icon name="spin" size={16} />
                {strip.error ? "Retry turntable" : "Enable turntable"}
              </button>
            ))}
        </footer>
      </section>
    </dialog>
  );
}
