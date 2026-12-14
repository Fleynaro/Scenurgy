import type { BoundedGraph } from "@scenurgy/contracts";
import type { GraphEdit, GraphInput } from "@scenurgy/world-host/requirement-editor";
import "./graph-control.css";

/** @param parent - One owned argument. @param caption - Visible accessible name.
 * @param field - Native input, kept by the caller. @returns The input itself. */
function label<T extends HTMLElement>(parent: HTMLElement, caption: string, field: T): T {
  const box = document.createElement("label");
  box.textContent = caption;
  box.append(field);
  parent.append(box);
  return field;
}
/** @param parent - Local action row. @param text - Accessible name.
 * @param perform - Local, reversible form edit. Signal it just like typing;
 * a pending asynchronous Apply can no longer replace an edited graph. */
function button(parent: HTMLElement, text: string, perform: () => void) {
  const action = document.createElement("button");
  action.type = "button";
  action.textContent = text;
  action.addEventListener("click", () => {
    parent.dispatchEvent(new Event("input", { bubbles: true }));
    perform();
  });
  parent.append(action);
}

/** @param group - Dialog-owned control root. @param title - Argument position.
 * @param spec - Admitted choices from this exact grant. @param index - Unique
 * local datalist identity. @param help - Installed operation usage, as text.
 * @returns A reference to an existing graph or a detached candidate graph.
 * Scenarios do not choose widgets. The predicate signature does. Editing
 * never writes a shared shape or reassigns dangling endpoints by position. */
export function renderGraph(
  group: HTMLElement,
  title: string,
  spec: GraphInput,
  index: number,
  help?: string,
) {
  group.className = "graph-control";
  const source = label(group, title, document.createElement("select"));
  source.add(new Option("New graph", ""));
  for (const choice of spec.choices) source.add(new Option(choice.name, choice.value));
  source.value = spec.value;
  if (help) {
    const hint = document.createElement("p");
    hint.textContent = help;
    group.append(hint);
  }
  const panel = document.createElement("div");
  group.append(panel);
  let read: () => string | GraphEdit;
  const edit = (name: string, graph?: BoundedGraph, owned = false) => {
    panel.replaceChildren();
    const header = document.createElement("div");
    header.className = "graph-meta";
    panel.append(header);
    const id = label(header, "Graph name", document.createElement("input"));
    id.maxLength = 128;
    id.value = name;
    id.readOnly = owned;
    const direction = label(header, "Connection direction", document.createElement("select"));
    direction.add(new Option("Directed", "yes"));
    direction.add(new Option("Undirected", "no"));
    direction.value = graph?.directed === false ? "no" : "yes";
    const nodes = label(
      panel,
      "Node names (comma or space separated)",
      document.createElement("textarea"),
    );
    nodes.rows = 2;
    nodes.maxLength = 33100;
    nodes.spellcheck = false;
    nodes.placeholder = "Names for the connection endpoints";
    nodes.value = graph?.nodes.join(", ") ?? "";
    // A single datalist, not one nodes × edges matrix of option elements.
    // Removing a node never silently retargets a route. The gateway rejects
    // missing endpoints, keeping every current input available for correction.
    const candidates = document.createElement("datalist");
    candidates.id = "requirement-nodes-" + String(index);
    const names = () => nodes.value.split(/[,\s]+/u).filter(Boolean);
    const suggest = () => {
      candidates.replaceChildren(
        ...names()
          .slice(0, 256)
          .map((n) => new Option(n, n)),
      );
    };
    suggest();
    nodes.addEventListener("input", suggest);
    const rows = document.createElement("div"),
      actions = document.createElement("div");
    panel.append(candidates, rows, actions);
    const edges = new Map<
      HTMLElement,
      { id: HTMLInputElement; from: HTMLInputElement; to: HTMLInputElement }
    >();
    let sequence = 0;
    const add = (edge?: BoundedGraph["edges"][number]) => {
      const row = document.createElement("div"),
        n = String(++sequence);
      row.className = "graph-edge";
      const field = (what: string, value: string, endpoint = false) => {
        const input = label(row, "Edge " + n + " " + what, document.createElement("input"));
        input.value = value;
        input.spellcheck = false;
        input.maxLength = 128;
        if (endpoint) input.setAttribute("list", candidates.id);
        return input;
      };
      let suffix = 1;
      const used = new Set([...edges.values()].map((e) => e.id.value));
      while (used.has("edge" + String(suffix))) suffix++;
      const id = field("name", edge?.id ?? "edge" + String(suffix));
      const from = field("from", edge?.from ?? "", true),
        to = field("to", edge?.to ?? "", true);
      button(row, "Remove edge " + n, () => {
        edges.delete(row);
        row.remove();
        update();
        actions.querySelector("button")?.focus();
      });
      edges.set(row, { id, from, to });
      rows.append(row);
      if (!edge) from.focus();
    };
    const update = () => {
      const control = actions.querySelector("button");
      if (control) control.disabled = edges.size >= 256;
    };
    for (const edge of graph?.edges ?? []) add(edge);
    button(actions, "Add edge", () => {
      add();
      update();
    });
    update();
    read = () => ({
      name: id.value,
      graph: {
        kind: "graph",
        directed: direction.value === "yes",
        nodes: names(),
        edges: [...edges.values()].map((e) => ({
          id: e.id.value,
          from: e.from.value,
          to: e.to.value,
        })),
      },
    });
  };
  const select = () => {
    const selected = spec.choices.find((c) => c.value === source.value);
    if (!selected) {
      edit(spec.fresh);
      return;
    }
    panel.replaceChildren();
    const { graph } = selected;
    const description = document.createElement("p");
    description.textContent =
      (graph.directed ? "Directed" : "Undirected") + " · " + graph.nodes.join(", ");
    const edges = document.createElement("ul");
    for (const { id, from, to } of graph.edges) {
      const li = document.createElement("li");
      li.textContent = id + ": " + from + (graph.directed ? " → " : " ↔ ") + to;
      edges.append(li);
    }
    panel.append(description, edges);
    if (selected.value === spec.value && !selected.shared)
      button(panel, "Edit this graph", () => {
        edit(selected.name, graph, true);
      });
    else {
      const note = document.createElement("p");
      note.textContent =
        "This shape belongs to another requirement. Edit a copy to keep the original connections.";
      panel.append(note);
    }
    button(panel, "Copy as new graph", () => {
      edit(spec.fresh, graph);
    });
    read = () => selected.value;
  };
  source.addEventListener("change", select);
  select();
  return () => read();
}
