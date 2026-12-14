import { useState } from "react";
import type { KeyboardEvent } from "react";
import { galleryJson, type GalleryField, type GalleryValues } from "@scenurgy/asset-sdk";
import { Icon } from "../ui/Icon";
import type { Card } from "./catalog";

type Change = (value: string | number | boolean) => void;

/** @param props - Structured editing retains invalid drafts locally until explicitly applied. */
function JsonField({
  field,
  value,
  change,
  onDraftInput,
}: {
  readonly field: Extract<GalleryField, { kind: "json" }>;
  readonly value: string;
  readonly change: Change;
  readonly onDraftInput: () => void;
}) {
  const [draft, edit] = useState(value);
  const [invalid, mark] = useState(false);
  return (
    <div className="parameter-json" title={field.help}>
      <label htmlFor={"json-" + field.key}>{field.label}</label>
      <textarea
        id={"json-" + field.key}
        rows={9}
        maxLength={field.maxBytes}
        spellCheck={false}
        aria-invalid={invalid}
        value={draft}
        onInput={onDraftInput}
        onChange={(event) => {
          edit(event.currentTarget.value);
          mark(false);
        }}
      />
      <button
        type="button"
        disabled={draft === value}
        onClick={() => {
          try {
            change(galleryJson(draft, field.maxBytes));
            mark(false);
          } catch {
            mark(true);
          }
        }}
      >
        Apply JSON
      </button>
      {invalid && <small role="alert">Check the JSON syntax and size.</small>}
    </div>
  );
}

/** @param text - User-entered sRGB bytes, with an optional leading hash.
 * @returns A packed integer or undefined while the input is incomplete.
 * Check the entire string before parsing. parseInt accepts valid prefixes
 * of malformed colours and would silently apply a different shade. */
export function readHexColor(text: string): number | undefined {
  const hex = text.trim();
  return /^#?[0-9a-f]{6}$/iu.test(hex) ? Number.parseInt(hex.slice(-6), 16) : undefined;
}

/** @param props - A bounded field paired with a precise editor. Unfinished numeric strings
 * remain local until blur or Return, so typing a decimal never submits a partial model. */
function RangeField({
  field,
  value,
  change,
  onDraftInput,
}: {
  readonly field: GalleryField & { kind: "range" };
  readonly value: number;
  readonly change: Change;
  readonly onDraftInput: () => void;
}) {
  const [edit, type] = useState<string>();
  // A display hint cannot widen the pack's admitted domain. Use the ordinary
  // numeric control if a pack requests colour on a constrained range.
  const color =
    field.display === "color" && field.min === 0 && field.max === 0xffffff && field.step === 1;
  /** @param e - Keyboard action from either precise input. Let blur own
   * committing so pressing Enter cannot apply a value twice. */
  function editKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") e.currentTarget.blur();
    if (e.key === "Escape") {
      e.stopPropagation();
      type(undefined);
    }
  }
  /** Apply only a complete value. A discarded edit reveals the accepted draft. */
  function commit() {
    const input = edit?.trim();
    if (color && input) {
      const rgb = readHexColor(input);
      if (rgb !== undefined) change(rgb);
    } else if (input && Number.isFinite(Number(input))) {
      const step = Math.round((Number(input) - field.min) / field.step);
      const result = Number((field.min + step * field.step).toPrecision(13));
      change(Math.min(field.max, Math.max(field.min, result)));
    }
    type(undefined);
  }
  if (color) {
    // HTML colour wells use six lowercase digits, including leading zeros.
    // Both inputs project the same numeric value for undo and preset changes.
    const hex = "#" + value.toString(16).padStart(6, "0");
    const invalid = edit !== undefined && readHexColor(edit) === undefined;
    const hint = "color-hint-" + field.key;
    return (
      <div className="parameter-color" title={field.help}>
        <label htmlFor={"color-" + field.key}>{field.label}</label>
        <input
          type="color"
          id={"color-" + field.key}
          value={hex}
          onChange={(e) => {
            type(undefined);
            const rgb = readHexColor(e.currentTarget.value);
            if (rgb !== undefined) change(rgb);
          }}
        />
        <input
          type="text"
          aria-label={field.label + " hex"}
          aria-invalid={invalid}
          aria-describedby={invalid || field.help ? hint : undefined}
          spellCheck={false}
          autoComplete="off"
          placeholder="#RRGGBB"
          value={edit ?? hex.toUpperCase()}
          onInput={onDraftInput}
          onChange={(e) => {
            type(e.currentTarget.value);
          }}
          onBlur={commit}
          onKeyDown={editKey}
        />
        {(invalid || field.help) && (
          <small id={hint}>
            {invalid ? "Use six hex digits, for example #38A9FC." : field.help}
          </small>
        )}
      </div>
    );
  }
  const constraints = { min: field.min, max: field.max, step: field.step };
  return (
    <div className="parameter-range" title={field.help}>
      <div>
        <label htmlFor={"range-" + field.key}>{field.label}</label>
        <input
          type="number"
          aria-label={field.label + " value"}
          {...constraints}
          value={edit ?? value}
          onInput={onDraftInput}
          onChange={(e) => {
            type(e.target.value);
          }}
          onBlur={commit}
          onKeyDown={editKey}
        />
        {field.unit && <span>{field.unit}</span>}
      </div>
      <input
        id={"range-" + field.key}
        type="range"
        {...constraints}
        value={value}
        onChange={(e) => {
          type(undefined);
          change(e.target.valueAsNumber);
        }}
      />
      {field.help && <small>{field.help}</small>}
    </div>
  );
}

/** @param field - Installed control descriptor. @param values - Complete checked recipe.
 * @param omit - Controls suppressed by the current composition.
 * @returns Whether the installed control is meaningful for this recipe. */
export function parameterVisible(
  field: GalleryField,
  values: GalleryValues,
  omit?: readonly string[],
): boolean {
  return (
    !omit?.includes(field.key) &&
    (!field.visibleWhen ||
      field.visibleWhen.some((clause) =>
        Object.entries(clause).every(([key, allowed]) => {
          const value = values[key];
          return value !== undefined && allowed.includes(value);
        }),
      ))
  );
}

/** @param props - Installed schema and draft only. @returns The complete controls for any pack. */
export function Parameters({
  item,
  values,
  apply,
  onInput,
  omit,
}: {
  readonly omit?: readonly string[] | undefined;
  readonly item: Card;
  readonly values: GalleryValues;
  readonly apply: (values: GalleryValues, field?: string) => void;
  /** A typed decimal can invalidate pending interpretation before it commits on blur. */
  readonly onInput: () => void;
}) {
  // A presentation-only filter sits outside the input revision boundary.
  // Switching groups must neither retire a pending prompt nor lose fields
  // from the complete draft sent to the worker, history and saved settings.
  const [group, filter] = useState("");
  const [browsing, browse] = useState(false);
  const sheet = item.presetSheet;
  // Evaluate the pack's serializable clauses against the complete draft. A
  // preset or undo can remove the entire selected group in a single update.
  const active = item.fields.filter((field) => parameterVisible(field, values, omit));
  const groups = Array.from(new Set(active.flatMap((f) => (f.group ? [f.group] : []))));
  const selected = groups.length >= 6 && groups.includes(group) ? group : "";
  const visible = selected ? active.filter((f) => f.group === selected) : active;
  const index = item.presets.findIndex((p) =>
    item.fields.every((f) => p.values[f.key] === values[f.key]),
  );
  const preset = item.presets[index];
  return (
    <>
      <div className="preset-control">
        <label htmlFor="model-preset">Preset</label>
        <select
          id="model-preset"
          value={index}
          onChange={(e) => {
            const p = item.presets[Number(e.target.value)];
            if (p) apply(p.values);
          }}
        >
          {index === -1 && <option value="-1">Custom settings</option>}
          {item.presets.map((p, i) => (
            <option key={p.name} value={i}>
              {p.name}
            </option>
          ))}
        </select>
        <p>
          {preset?.description ?? "Custom settings. Choose a preset to restore all its values."}
        </p>
        {sheet && (
          <>
            <button
              type="button"
              className="browse-presets"
              aria-expanded={browsing}
              onClick={() => {
                browse(!browsing);
              }}
            >
              {browsing ? "Hide previews" : "Browse " + String(item.presets.length) + " presets"}
            </button>
            {browsing && (
              <div className="preset-tiles" role="group" aria-label="Preset previews">
                {item.presets.map((choice, i) => (
                  <button
                    type="button"
                    key={i}
                    aria-pressed={index === i}
                    title={choice.description}
                    onClick={() => {
                      apply(choice.values);
                    }}
                  >
                    {/* Translate the atlas in units of one viewport. All tiles
                    share a single image resource. No preview runs a builder. */}
                    <span className="preset-crop" style={{ aspectRatio: sheet.aspect }}>
                      <img
                        alt=""
                        src={sheet.url}
                        style={{
                          width: String(100 * sheet.columns) + "%",
                          left: String(-100 * (i % sheet.columns)) + "%",
                          top: String(-100 * Math.floor(i / sheet.columns)) + "%",
                        }}
                      />
                    </span>
                    <span>{choice.name}</span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
      {/* Six sections justify an extra control. Small schemas retain their original layout. */}
      {groups.length >= 6 && (
        <label className="parameter-groups">
          Group
          <select
            aria-label="Parameter group"
            value={selected}
            onChange={(e) => {
              filter(e.currentTarget.value);
            }}
          >
            <option value="">All groups</option>
            {groups.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
      )}
      {/* Only unfinished text has to invalidate a pending prompt before it
          changes the recipe. A bubbling input listener here would rerender
          a controlled select between native input and change, restoring its
          previous option before React can commit the new one. */}
      <div className="parameter-controls">
        {visible.map((field, i) => {
          const value = values[field.key];
          const change: Change = (v) => {
            apply({ ...values, [field.key]: v }, field.key);
          };
          return (
            <div className="parameter-field" key={field.key}>
              {!selected && field.group && field.group !== visible[i - 1]?.group && (
                <h3>{field.group}</h3>
              )}
              {field.kind === "range" ? (
                <RangeField
                  field={field}
                  value={Number(value)}
                  change={change}
                  onDraftInput={onInput}
                />
              ) : field.kind === "json" ? (
                <JsonField
                  key={String(value)}
                  field={field}
                  value={String(value)}
                  change={change}
                  onDraftInput={onInput}
                />
              ) : field.kind === "toggle" ? (
                <label className="boolean-field" title={field.help}>
                  <input
                    type="checkbox"
                    checked={!!value}
                    onChange={(e) => {
                      change(e.target.checked);
                    }}
                  />
                  {field.label}
                </label>
              ) : (
                <label className="option-field" title={field.help}>
                  {field.label}
                  <select
                    value={String(value)}
                    onChange={(e) => {
                      change(e.target.value);
                    }}
                  >
                    {field.options.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

/** @param item - Builder schema. @returns A valid field-wise variation, still checked by its provider. */
export function variation(item: Card, current?: GalleryValues): GalleryValues {
  const take = (n: number) => Math.floor(Math.random() * n);
  return Object.fromEntries(
    item.fields.map((f): [string, string | number | boolean] => {
      if (f.kind === "select") return [f.key, f.options[take(f.options.length)]?.value ?? ""];
      if (f.kind === "toggle") return [f.key, !!take(2)];
      if (f.kind === "json")
        return [f.key, galleryJson(current?.[f.key] ?? item.presets[0]?.values[f.key], f.maxBytes)];
      const steps = Math.floor((f.max - f.min) / f.step + 1e-8);
      return [f.key, Number((f.min + take(steps + 1) * f.step).toPrecision(13))];
    }),
  );
}

/** @param props - An edit stack separate from completed geometry. @returns Bounded draft actions. */
export function DraftTools({
  undo,
  redo,
  reset,
  randomize,
  noControls,
}: {
  readonly noControls?: boolean;
  readonly undo: (() => void) | undefined;
  readonly redo: (() => void) | undefined;
  readonly reset: () => void;
  readonly randomize: () => void;
}) {
  return (
    <div className="draft-tools">
      <button title="Undo" aria-label="Undo" disabled={!undo} onClick={undo}>
        <Icon name="reset" size={16} />
      </button>
      <button title="Redo" aria-label="Redo" disabled={!redo} onClick={redo}>
        <Icon name="redo" size={16} />
      </button>
      <button disabled={noControls} onClick={reset}>
        Reset
      </button>
      <button disabled={noControls} onClick={randomize}>
        <Icon name="seed" size={16} />
        Randomize
      </button>
    </div>
  );
}
