import type { GalleryGeometryQuality, GalleryValues } from "@scenurgy/asset-sdk";
import { supportsFlight } from "@scenurgy/star-wars-pack/spacecraft/flight-catalog";
import { Icon } from "../ui/Icon";
import { openDrive } from "./launch";
import { supportsDrive } from "./drive-catalog";
import { driveGame, spaceGame } from "./registry";
import { openSpace } from "./space-launch";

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
  const model = supportsDrive(props.builder) ? props.builder : undefined;
  const game = model ? driveGame : supportsFlight(props.builder) ? spaceGame : undefined;
  if (!game) return null;
  return (
    <button
      className="flight-open"
      title={
        props.disabled ? "Regenerate this draft to use it in Games" : "Open this build in Games"
      }
      disabled={props.disabled}
      onClick={() => {
        try {
          if (model)
            openDrive({
              model,
              values: props.values,
              geometryQuality: props.geometryQuality,
            });
          else
            openSpace({
              pilot: { model: props.builder, values: props.values },
              quality: props.geometryQuality,
            });
          props.report(game.title + " opened in a new tab.");
        } catch (e) {
          props.report(e instanceof Error ? e.message : "Could not open Games.");
        }
      }}
    >
      <Icon name="checkpoint" size={17} />
      {game.title}
    </button>
  );
}
