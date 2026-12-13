import { useLayoutEffect, useRef } from "react";
import { bindScoutTerrain, scoutExtent } from "./scout-terrain-dialog";
import type { RetainedScoutControl } from "./retained-scout-control";
import "./scout-terrain.css";

/** @param props - Only the explicitly selected Continue view's read-only recipient.
 * @returns A small survey dialog, not a camera action or an authoring tool. */
export function ScoutTerrain({ control }: { readonly control: RetainedScoutControl }) {
  const opener = useRef<HTMLButtonElement>(null),
    dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    if (opener.current && dialog.current)
      return bindScoutTerrain(opener.current, dialog.current, control);
    return undefined;
  }, [control]);
  return (
    <>
      <button type="button" ref={opener} aria-haspopup="dialog" aria-controls="terrain-scout">
        Scout terrain
      </button>
      <dialog
        ref={dialog}
        id="terrain-scout"
        aria-labelledby="terrain-scout-heading"
        aria-describedby="terrain-scout-description"
      >
        <h2 id="terrain-scout-heading">Scout terrain</h2>
        <p id="terrain-scout-description">
          Enter coarse X and Z region indices, not metres. A coarse region covers 16 × 16 terrain
          stations. Width and depth can cover at most eight regions total.
        </p>
        <form>
          <div className="terrain-scout-fields">
            <label>
              Start region X
              <input type="text" name="x" pattern="-?[0-9]+" maxLength={10} required />
            </label>
            <label>
              Start region Z
              <input type="text" name="z" pattern="-?[0-9]+" maxLength={10} required />
            </label>
            <label>
              Width (regions)
              <input
                type="number"
                name="width"
                inputMode="numeric"
                min={1}
                max={scoutExtent}
                step={1}
                defaultValue={2}
                required
              />
            </label>
            <label>
              Depth (regions)
              <input
                type="number"
                name="depth"
                inputMode="numeric"
                min={1}
                max={scoutExtent}
                step={1}
                defaultValue={2}
                required
              />
            </label>
            <label>
              Maximum sampled grade (mm/m)
              <input
                type="number"
                name="grade"
                inputMode="numeric"
                min={0}
                max={1000}
                step={1}
                defaultValue={120}
                required
              />
            </label>
          </div>
          <p>Rough samples only. No routes, building suitability, permissions or World changes.</p>
          <div className="terrain-scout-actions">
            <button type="submit" className="workspace-primary">
              Run Scout
            </button>
            <button type="button" data-scout-cancel disabled>
              Cancel read
            </button>
            <button type="button" data-scout-close>
              Close
            </button>
          </div>
        </form>
        <p role="status" aria-label="Terrain Scout status" />
        <p data-scout-samples hidden />
      </dialog>
    </>
  );
}
