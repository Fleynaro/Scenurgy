import { useEffect, useRef, useState } from "react";
import { Icon } from "../../ui/Icon";
import {
  allPresets,
  filterPresets,
  presetCards,
  scales,
  scenes,
  type PresetCard,
  type ResultImage,
} from "./result-manifest";
import "./preset-library.css";

/** Both launchers and the Models bookmark target one modal. No editor field
 * changes, stock requests or generation occur on open, filter or enlarge. */
function browse(): void {
  const dialog = document.getElementById("preset-library");
  const form = document.getElementById("world-form");
  if (
    !(dialog instanceof HTMLDialogElement) ||
    dialog.open ||
    !form ||
    form.hidden ||
    document.querySelector("dialog[open]")
  )
    return;
  dialog.showModal();
  dialog.querySelector("input")?.focus({ preventScroll: true });
}

/** @param props - Compact variant in the existing Ready-made examples list.
 * @returns A non-submitting entry point. Only the heading owns live feedback. */
export function PresetLauncher({ compact = false }: { readonly compact?: boolean }) {
  return (
    <>
      <button
        className="preset-launch"
        type="button"
        aria-haspopup="dialog"
        aria-controls="preset-library"
        onClick={browse}
      >
        <Icon name="library" size={18} />
        {compact ? "Browse all presets" : "Browse world presets"}
        <Icon name="arrow" size={17} />
      </button>
      {!compact && <p id="library-status" aria-label="Preset library status" role="status" />}
    </>
  );
}

/** @param props - A trusted result and whether it is in the enlarged view.
 * @returns The image or a bounded window into a single contact-sheet frame. */
function Picture({
  image,
  large = false,
}: {
  readonly image: ResultImage;
  readonly large?: boolean;
}) {
  const tile = image.tile;
  const [failed, fail] = useState(false);
  if (failed) return <span>Preview unavailable</span>;
  const content = (
    <img
      alt={image.alt}
      src={image.url}
      loading={large ? "eager" : "lazy"}
      decoding="async"
      onError={() => {
        fail(true);
      }}
      style={
        tile
          ? { height: String(tile.rows * 100) + "%", top: String(-tile.row * 100) + "%" }
          : undefined
      }
    />
  );
  if (!tile) return content;
  return (
    <span
      className="preset-tile"
      style={{ aspectRatio: String(tile.width) + " / " + String(tile.height) }}
    >
      {content}
    </span>
  );
}

/** @param props - The card identity is only a key back into the fixed list.
 * @returns An explicit, keyboard-activatable editor handoff, never a submit. */
function LoadDraft({ card }: { readonly card: PresetCard }) {
  return (
    <button
      type="button"
      data-load-preset={card.example.id}
      aria-label={"Load draft: " + card.example.title}
    >
      Load draft <Icon name="arrow" size={16} />
    </button>
  );
}

/** @param props - The card and a read-only inspection callback.
 * @returns A card with the result separate from the explicit load action. */
function ResultCard({
  card,
  enlarge,
}: {
  readonly card: PresetCard;
  readonly enlarge: (card: PresetCard) => void;
}) {
  const { image, scene, scale, example } = card;
  return (
    <article aria-labelledby={"card-" + example.id}>
      {image ? (
        <button
          type="button"
          className="preset-picture"
          aria-haspopup="dialog"
          aria-label={"Enlarge preview: " + example.title}
          onClick={() => {
            enlarge(card);
          }}
        >
          <Picture image={image} />
          <span className="preset-kind">{image.kind}</span>
          <span className="preset-expand">
            <Icon name="expand" size={17} />
          </span>
        </button>
      ) : (
        <div className="preset-absent">
          <Icon
            name={scene === "Terrain" ? "mountain" : scene === "Interior" ? "cube" : "map"}
            size={32}
          />
          No preview yet
        </div>
      )}
      <div className="preset-caption">
        <span className="preset-scope">
          {scene} · {scale}
        </span>
        <h3 id={"card-" + example.id}>{example.title}</h3>
        <p>{example.description}</p>
        <LoadDraft card={card} />
      </div>
    </article>
  );
}

/** @returns An isolated search surface. Keeping it outside the World form
 * matters: its input events cannot cancel a pending edit or dirty the seed.
 * Native dialogs handle Escape, inert background and focus return. */
export function PresetLibrary() {
  const [filters, setFilters] = useState(allPresets);
  const [selection, setSelection] = useState<PresetCard>();
  const list = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const preview = useRef<HTMLDialogElement>(null);
  const matches = filterPresets(filters);
  const change = (patch: Partial<typeof filters>) => {
    setFilters({ ...filters, ...patch });
    if (list.current) list.current.scrollTop = 0;
  };
  const reset = () => {
    change(allPresets);
    dialog.current?.querySelector("input")?.focus({ preventScroll: true });
  };
  useEffect(() => {
    // The only supported fragment opens the picker. It does not identify
    // a preset or preselect one, even if extra URL parameters are present.
    const route = () => {
      if (location.hash === "#preset-library") browse();
    };
    route();
    window.addEventListener("hashchange", route);
    return () => {
      window.removeEventListener("hashchange", route);
    };
  }, []);
  useEffect(() => {
    if (selection && !preview.current?.open) preview.current?.showModal();
  }, [selection]);
  return (
    <dialog
      id="preset-library"
      ref={dialog}
      aria-labelledby="preset-library-heading"
      onClose={(event) => {
        if (event.target === event.currentTarget && location.hash === "#preset-library")
          history.replaceState(history.state, "", location.pathname + location.search);
      }}
    >
      <div className="preset-header">
        <div>
          <h2 id="preset-library-heading">World presets</h2>
          <p>Preview a result. Load its draft to edit the requirements before generating.</p>
        </div>
        <button
          type="button"
          aria-label="Close preset library"
          onClick={() => dialog.current?.close()}
        >
          <Icon name="close" />
        </button>
      </div>
      <div className="preset-filters">
        <label className="preset-search">
          <Icon name="search" size={17} />
          <input
            type="search"
            placeholder="Search worlds or features"
            aria-label="Search world presets"
            value={filters.query}
            maxLength={120}
            onChange={(event) => {
              change({ query: event.currentTarget.value });
            }}
          />
        </label>
        <select
          aria-label="Scene type"
          value={filters.scene}
          onChange={(event) => {
            change({ scene: event.currentTarget.value });
          }}
        >
          <option value="">All scenes</option>
          {scenes.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <select
          aria-label="World scale"
          value={filters.scale}
          onChange={(event) => {
            change({ scale: event.currentTarget.value });
          }}
        >
          <option value="">All scales</option>
          {scales.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <button
          type="button"
          aria-pressed={filters.illustrated}
          onClick={() => {
            change({ illustrated: !filters.illustrated });
          }}
        >
          <Icon name="camera" size={16} />
          With previews
        </button>
        <button type="button" onClick={reset}>
          Reset
        </button>
      </div>
      <p className="preset-count" role="status" aria-live="polite">
        {matches.length} of {presetCards.length} presets
      </p>
      <div className="preset-results" ref={list}>
        {matches.length === 0 ? (
          <div className="preset-empty">
            <Icon name="search" size={32} />
            <h3>No matching presets</h3>
            <p>Try another term or remove a filter.</p>
            <button type="button" onClick={reset}>
              Show all presets
            </button>
          </div>
        ) : (
          <div className="preset-grid">
            {matches.map((card) => (
              <ResultCard key={card.example.id} card={card} enlarge={setSelection} />
            ))}
          </div>
        )}
      </div>
      <dialog
        className="preset-preview"
        aria-labelledby="preview-heading"
        ref={preview}
        onClose={() => {
          setSelection(undefined);
        }}
      >
        {selection?.image && (
          <>
            <div className="preset-header">
              <div>
                <span className="preset-scope">{selection.image.kind}</span>
                <h2 id="preview-heading">{selection.example.title}</h2>
              </div>
              <button
                type="button"
                aria-label="Back to presets"
                onClick={() => preview.current?.close()}
              >
                <Icon name="close" />
              </button>
            </div>
            <div className="preset-expanded">
              <Picture image={selection.image} large />
            </div>
            <div className="preset-foot">
              <p>{selection.image.alt}</p>
              <LoadDraft card={selection} />
            </div>
          </>
        )}
      </dialog>
    </dialog>
  );
}
