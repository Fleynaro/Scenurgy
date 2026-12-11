import { useState } from "react";
import type { GalleryField, GalleryValues } from "@scenurgy/asset-sdk";
import { Icon } from "../ui/Icon";
import type { Card } from "./catalog";

type Change = (value: string | number | boolean) => void;

/** @param props - A bounded field paired with a precise editor. Unfinished numeric strings
 * remain local until blur or Return, so typing a decimal never submits a partial model. */
function RangeField({
  field,
  value,
  change,
}: {
  readonly field: GalleryField & { kind: "range" };
  readonly value: number;
  readonly change: Change;
}) {
  const [edit, type] = useState<string>();
  function commit() {
    const input = edit?.trim();
    if (input && Number.isFinite(Number(input))) {
      const step = Math.round((Number(input) - field.min) / field.step);
      const result = Number((field.min + step * field.step).toPrecision(13));
      change(Math.min(field.max, Math.max(field.min, result)));
    }
    type(undefined);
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
          onChange={(e) => {
            type(e.target.value);
          }}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") {
              e.stopPropagation();
              type(undefined);
            }
          }}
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

/** @param props - Installed schema and draft only. @returns The complete controls for any pack. */
export function Parameters({
  item,
  values,
  apply,
  onInput,
}: {
  readonly item: Card;
  readonly values: GalleryValues;
  readonly apply: (values: GalleryValues) => void;
  /** A typed decimal can invalidate pending interpretation before it commits on blur. */
  readonly onInput: () => void;
}) {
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
      </div>
      <div className="parameter-controls" onInput={onInput}>
        {item.fields.map((field, i) => {
          const value = values[field.key];
          const change: Change = (v) => {
            apply({ ...values, [field.key]: v });
          };
          return (
            <div className="parameter-field" key={field.key}>
              {field.group && field.group !== item.fields[i - 1]?.group && <h3>{field.group}</h3>}
              {field.kind === "range" ? (
                <RangeField field={field} value={Number(value)} change={change} />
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
export function variation(item: Card): GalleryValues {
  const take = (n: number) => Math.floor(Math.random() * n);
  return Object.fromEntries(
    item.fields.map((f): [string, string | number | boolean] => {
      if (f.kind === "select") return [f.key, f.options[take(f.options.length)]?.value ?? ""];
      if (f.kind === "toggle") return [f.key, !!take(2)];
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
}: {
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
      <button onClick={reset}>Reset</button>
      <button onClick={randomize}>
        <Icon name="seed" size={16} />
        Randomize
      </button>
    </div>
  );
}
