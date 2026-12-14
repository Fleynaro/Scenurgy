import type { PlayerRegistration } from "@scenurgy/player-sdk";
import { levelPlayer } from "./levels.player";

export const registration = {
  order: 66,
  capability: levelPlayer("interactive"),
} satisfies PlayerRegistration;
