import type { Truck } from "../mesh";
import { bed } from "./frame";
import { platform, openBed, carrier } from "./platform";
import { hopper } from "./hopper";
import { enclosure } from "./enclosed";
import { mixer, tanker } from "./tanks";
import { crane, fire, habitat, refuse } from "./service";

/** Attach exactly one equipment subtree to an admitted unit. The chassis
 * and coupling geometry stay outside this module. No preset or vehicle
 * position influences the selection of the actual fabrication algorithm.
 * @param t - Worker-local, mutable assembly containing the unit assignment. */
export function body(t: Truck) {
  const kind = t.d.bodyKind;
  if (kind === "none") return;
  const b = bed(t);
  t.add("body", "Body", b.point([0, 0, 0]), [], () => {}, -1);
  // A flared hopper supplies its own floor width after resolving the section.
  if (kind !== "dump") platform(b, b.W);
  switch (kind) {
    case "flatbed":
    case "logging":
    case "dropside": {
      openBed(b);
      return;
    }
    case "tow":
    case "carrier": {
      carrier(b);
      return;
    }
    case "container":
    case "tarp":
    case "van":
    case "reefer": {
      enclosure(b);
      return;
    }
    case "dump": {
      hopper(b);
      return;
    }
    case "tanker": {
      tanker(b);
      return;
    }
    case "mixer": {
      mixer(b);
      return;
    }
    case "expedition": {
      habitat(b);
      return;
    }
    case "fire": {
      fire(b);
      return;
    }
    case "crane": {
      crane(b);
      return;
    }
    case "refuse": {
      refuse(b);
      return;
    }
  }
}
