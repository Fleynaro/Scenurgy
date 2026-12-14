import type { SiteSketch, SketchFeature } from "@scenurgy/settlement-pack";
import type { LinkedScopes } from "./linked-scopes";
import { button, element, labeled } from "./controls";

/** @param read - Current material-free site requirements. @param update - One checked,
 * undoable edit shared with terrain features, host roles, gestures and global controls.
 * @param linked - Additional assignments shown here but edited in the catalog.
 * @returns A field binding named coverage to polygon intersections. No stream station,
 * bridge position, deck length or patch centre is chosen by these controls. */
export function createDistrictControls(
  read: () => SiteSketch,
  update: (edit: (s: SiteSketch) => SiteSketch) => void,
  linked: LinkedScopes,
) {
  const panel = element("section", undefined, "site-district-panel");
  const fields = element("div", undefined, "site-fields");
  const feature = element("select"),
    zone = element("select");
  const hint = element("p");
  hint.setAttribute("role", "status");
  const selected = () => linked.project(read()).features?.find((f) => f.id === feature.value);
  const change = (edit: (f: SketchFeature) => SketchFeature) => {
    update((s) => ({
      ...s,
      features: (s.features ?? []).map((f) => (f.id === feature.value ? edit(f) : f)),
    }));
  };
  const assign = button("Assign region", () => {
    change((f) => {
      const { zones = [], ...rest } = f;
      const next = zones.includes(zone.value)
        ? zones.filter((id) => id !== zone.value)
        : [...zones, zone.value];
      if (!next.length && f.crossing)
        throw Error("Release the bridge requirement before removing its last region.");
      return next.length ? { ...rest, zones: next } : rest;
    });
  });
  const crossing = button("Require a bridge", () => {
    change((f) => {
      const { crossing: current, ...rest } = f;
      // Releasing a span never drops the pre-existing through-river requirement.
      if (current) return rest;
      if (f.kind !== "river" || !f.zones?.length) throw Error("Assign a river to a region first.");
      return { ...rest, crossing: true };
    });
  });
  const present = () => {
    const f = selected();
    const bound = f?.zones?.includes(zone.value);
    const locked = linked.area(feature.value, zone.value);
    const routed =
      linked.routed(feature.value) || read().links.some((l) => l.via === feature.value);
    const fixedBridge = linked.crossing(feature.value);
    assign.disabled = !f || !zone.value || locked;
    assign.textContent = locked
      ? "Region linked in catalog"
      : bound
        ? "Release terrain region"
        : f?.kind === "river"
          ? "Flow through region"
          : "Contain in region";
    crossing.hidden = f?.kind !== "river";
    crossing.disabled =
      fixedBridge || routed || !read().features?.find((v) => v.id === feature.value)?.zones?.length;
    crossing.textContent = routed
      ? "Remove crossing routes first"
      : fixedBridge
        ? "Bridge linked in catalog"
        : f?.crossing
          ? "Release bridge"
          : "Require a bridge";
    hint.textContent =
      !f || !zone.value
        ? "Add a named terrain feature and draw a region first."
        : !f.zones?.length
          ? "Assign a region to guide automatic placement."
          : (f.crossing
              ? "Bridge with both dry supports in "
              : f.kind === "river"
                ? "River through "
                : "Whole feature inside ") +
            f.zones.join(" ∩ ") +
            ".";
  };
  const refresh = () => {
    const previous = feature.value,
      prior = zone.value;
    const s = read();
    feature.replaceChildren(
      ...(s.features ?? []).map((f) => new Option(f.id + " · " + f.kind, f.id)),
    );
    zone.replaceChildren(...(s.zones ?? []).map((d) => new Option(d.id, d.id)));
    if (s.features?.some((f) => f.id === previous)) feature.value = previous;
    if (s.zones?.some((d) => d.id === prior)) zone.value = prior;
    feature.disabled = !feature.value;
    zone.disabled = !zone.value;
    present();
  };
  feature.addEventListener("change", present);
  zone.addEventListener("change", present);
  const buttons = element("div", undefined, "site-actions");
  buttons.append(assign, crossing);
  fields.append(labeled("Terrain to locate", feature), labeled("Terrain region", zone));
  panel.append(element("h3", "Regional terrain"), fields, hint, buttons);
  return {
    panel,
    refresh,
    // Multiple related features are often entered consecutively. Do not leave
    // the previous selection live when the user starts assigning the new one.
    select(id: string) {
      feature.value = id;
      present();
    },
  };
}
