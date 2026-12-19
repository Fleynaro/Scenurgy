import { media as canal } from "../naboo/theed-city/identity";
import { substrates as station } from "../death-star/station/identity";
import { coating as broadside } from "../invisible-hand/broadside-gun-deck/identity";
import { stock as bridge } from "../invisible-hand/command-bridge/identity";
import { stocks as escape } from "../invisible-hand/escape-pod-gallery/identity";
import { materials as quarters } from "../invisible-hand/generals-quarters/identity";
import { finishes as observation } from "../invisible-hand/kit/identity";
import { stock as hangar } from "../invisible-hand/main-hangar/identity";
import { paints as apron } from "../invisible-hand/main-hangar-deck/identity";
import { substances as transfer } from "../invisible-hand/transfer-corridors/identity";
import { finishes as lift } from "../invisible-hand/turbolifts/identity";
import { substrate as passage } from "../jedi-temple/corridors/identity";
import { substrates as halls } from "../jedi-temple/halls/identity";
import { stock as templeHangar } from "../jedi-temple/hangar/identity";
import { media as towers } from "../jedi-temple/towers/identity";
import { materialKinds as theed } from "../naboo/theed-palace/hangar/identity";
import { finishes as palace } from "../naboo/theed-palace/interiors/identity";
import { materials as core } from "../naboo/theed-palace/power-core/identity";
import { substance as tower } from "../venator/bridge/identity";
import { grades as deck } from "../venator/passages/identity";
import { substances as walkway } from "../walkway/identity";

// This file belongs to the optional Models projection. The physical providers
// remain authoritative for their own substrates, including when a room is
// installed under a new occurrence in another assembly. No card ID, English
// label, camera choice, outer paint colour or preset name enters this lookup.
const binding = new Map<string, string>();
/** @param prefix - Pack-local appearance namespace, including the separator.
 * @param catalog - Authoring table shared by the slots and the swatches.
 * @returns Nothing. Keep the palette outside individual room instances. */
function bind(prefix: string, catalog: Readonly<Record<string, string>>) {
  for (const [paint, substance] of Object.entries(catalog))
    binding.set("star-wars:" + prefix + paint, substance);
}
bind("canal.finish.", canal);
bind("station.finish.", station);
bind("broadside.finish.", broadside);
bind("bridgeShell.finish.", bridge);
bind("escapeGallery.finish.", escape);
bind("quarters.finish.", quarters);
bind("observation.finish.", observation);
bind("main.finish.", hangar);
bind("apron.coat.", apron);
bind("transfer.finish.", transfer);
bind("turbolift.finish.", lift);
bind("templePassage.finish.", passage);
bind("templeHall.finish.", halls);
bind("templeHangar.finish.", templeHangar);
bind("templeTower.finish.", towers);
bind("theed-", theed);
bind("interior.finish.", palace);
bind("hall.", core);
bind("venatorTower.finish.", tower);
bind("venatorDeck.finish.", deck);
bind("walkway.coat.", walkway);
// A station's window and its opaque indicators share a lens substrate.
// Only the actual pane is transparent. A projected haze is not glazing.
binding.set("star-wars:station.finish.glass", "glass");
binding.set("star-wars:station.finish.mist", "projection");

/** @param appearance - Exact, unmodified finish symbol in a projected draw.
 * @returns The level's construction stock, not a guess from a part label. */
export function levelSubstrate(appearance: string) {
  return binding.get(appearance);
}
