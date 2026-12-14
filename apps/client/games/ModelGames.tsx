import type { GalleryGeometryQuality, GalleryValues } from "@scenurgy/asset-sdk";
import { Icon } from "../ui/Icon";
import { openDrive } from "./launch";
import { driveGame } from "./registry";

/** The viewer owns the last admitted look. Never relay an unbuilt draft,
 * a GPU reference, or the transient pose of a damaged display model.
 * Other kinds of games can bind different actions to their own providers. */
export function ModelGames(props: {
  builder: string;
  values: GalleryValues;
  geometryQuality: GalleryGeometryQuality;
  disabled: boolean;
  report: (message: string) => void;
}) {
  if (props.builder !== "vehicles/modern-car") return null;
  return (
    <button
      className="flight-open"
      title={props.disabled ? "Regenerate your draft to drive it" : "Drive this car in a new tab"}
      disabled={props.disabled}
      onClick={() => {
        try {
          openDrive({ values: props.values, geometryQuality: props.geometryQuality });
          props.report("Test drive opened in a new tab.");
        } catch (e) {
          props.report(e instanceof Error ? e.message : "Could not open Games.");
        }
      }}
    >
      <Icon name="checkpoint" size={17} />
      {driveGame.title}
    </button>
  );
}
