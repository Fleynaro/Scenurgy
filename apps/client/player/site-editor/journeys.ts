import type { SiteSketch, SketchLink } from "@scenurgy/settlement-pack";
import { button, element, labeled } from "./controls";
import { journeyFeedback } from "./endpoints";
import type { SketchVocabulary } from "./vocabulary";
import type { EditPorts } from "./objects";

/** @param link - Field-owned walk. Number the displayed points exactly
 * as the drawing tool does; wire and DOM values remain zero based. */
export function tripLabel(link: SketchLink) {
  const p = link.along;
  return p ? p.course + " · " + String(p.first + 1) + " → " + String(p.last + 1) : "";
}

/** @param ports - Current undoable sketch. A journey is a qualifier of a
 * specific existing link. Its two endpoint roles and deck stay authoritative.
 * @param vocabulary - Data-only endpoint possibilities for the active grant.
 * @returns An editor for one optional exact interval. Clearing the interval
 * keeps both the ordinary route and the coverage drawing intact. */
export function createJourneyControls({ read, edit }: EditPorts, vocabulary: SketchVocabulary) {
  const panel = element("section", undefined, "site-district-panel site-journey");
  const fields = element("div", undefined, "site-fields");
  const link = element("select"),
    road = element("select"),
    first = element("select"),
    last = element("select");
  const note = element("p");
  const warning = element("p", undefined, "site-journey-issue");
  warning.setAttribute("role", "status");
  warning.setAttribute("aria-label", "Road section conflict");
  note.setAttribute("role", "status");
  note.setAttribute("aria-label", "Road section");
  const active = () => (link.value ? read().links[Number(link.value)] : undefined);
  const save = button("Require road section", () => {
    edit((s) => ({
      ...s,
      links: s.links.map((l) =>
        l.kind === "connect" && l === active()
          ? {
              ...l,
              along: { course: road.value, first: Number(first.value), last: Number(last.value) },
            }
          : l,
      ),
    }));
  });
  const release = button("Release road section", () => {
    edit((s) => ({
      ...s,
      links: s.links.map((l) => {
        const { along, ...ordinary } = l;
        return along ? ordinary : l;
      }),
    }));
  });
  const describe = () => {
    const selected = active();
    const current = selected?.along;
    const feedback = journeyFeedback(read(), selected, vocabulary.journeyEnds, vocabulary.uses);
    const issue = !link.value
      ? "Add a walkable route first."
      : read().size > 32
        ? "An exact walk requires at most 32 cells per side."
        : selected?.via && !read().decks?.some((d) => d.id === selected.via)
          ? "This walk uses a shared crossing. Specify a distinct bridge instead."
          : feedback.issue ||
            (!road.value
              ? "Draw a road course, then choose the section to require."
              : first.value === last.value
                ? "Choose different start and end vertices."
                : "");
    save.textContent = current ? "Update road section" : "Require road section";
    save.disabled =
      !!issue ||
      !!(
        current &&
        current.course === road.value &&
        current.first === Number(first.value) &&
        current.last === Number(last.value)
      );
    release.hidden = !current;
    note.textContent =
      issue ||
      [
        feedback.hint,
        current
          ? "Required: " + tripLabel(selected) + ". Release to switch walks."
          : "Choose vertices in travel order. The solver connects the entrances to this stretch.",
      ]
        .filter(Boolean)
        .join(" ");
  };
  const refreshPoints = () => {
    const course = read().courses?.find((c) => c.id === road.value && c.layer === "road");
    for (const menu of [first, last]) {
      menu.replaceChildren(
        ...(course?.vertices ?? []).map(
          (p, i) => new Option(String(i + 1) + " · " + p.join(", "), String(i)),
        ),
      );
      menu.disabled = !course || !link.value;
    }
    const slice = active()?.along;
    if (slice && slice.course === road.value) {
      first.value = String(slice.first);
      last.value = String(slice.last);
    } else last.selectedIndex = last.options.length - 1;
    describe();
  };
  let previous: SiteSketch | undefined;
  const refresh = () => {
    const s = read();
    if (
      previous &&
      previous.links === s.links &&
      previous.courses === s.courses &&
      previous.decks === s.decks &&
      previous.size === s.size
    ) {
      // Changing a use updates the advisory without resetting unsaved vertices.
      if (previous.items !== s.items) describe();
      previous = s;
      return;
    }
    const index = Number(link.value),
      prior = link.value ? previous?.links[index] : undefined,
      selected = road.value;
    previous = s;
    const current = s.links.find((l) => l.along);
    link.replaceChildren(
      ...s.links.flatMap((l, i) =>
        l.kind === "connect"
          ? [new Option(l.from + " → " + l.to + (l.via ? " · " + l.via : ""), String(i))]
          : [],
      ),
    );
    if (current) link.value = String(s.links.indexOf(current));
    else if (prior && s.links.includes(prior)) link.value = String(s.links.indexOf(prior));
    else if (prior?.along) {
      // Release and Undo replace the qualified object with its ordinary
      // counterpart. Never jump the user to a different pair at this slot.
      const restored = s.links[index];
      if (
        restored?.kind === "connect" &&
        restored.from === prior.from &&
        restored.to === prior.to &&
        restored.via === prior.via
      )
        link.value = String(index);
    }
    link.disabled = !!current || !link.value;
    const roads = (s.courses ?? []).filter((c) => c.layer === "road");
    road.replaceChildren(...roads.map((c) => new Option(c.id, c.id)));
    if (current?.along) road.value = current.along.course;
    else if (roads.some((c) => c.id === selected)) road.value = selected;
    road.disabled = !link.value || !road.value;
    refreshPoints();
  };
  link.addEventListener("change", refreshPoints);
  road.addEventListener("change", refreshPoints);
  first.addEventListener("change", describe);
  last.addEventListener("change", describe);
  const actions = element("div", undefined, "site-actions");
  fields.append(
    labeled("Walk to constrain", link),
    labeled("Required road", road),
    labeled("First vertex", first),
    labeled("Last vertex", last),
  );
  actions.append(save, release);
  panel.append(element("h3", "Follow a road section"), fields, note, warning, actions);
  return {
    panel,
    refresh,
    report: (issue: string | undefined) => {
      if (warning.textContent !== (issue ?? "")) warning.textContent = issue ?? "";
      warning.hidden = !issue;
    },
  };
}
