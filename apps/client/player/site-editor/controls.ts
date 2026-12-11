/** Small native controls shared by the brush, object and landscape panels. User and catalog
 * strings are always assigned as text or values; they never become markup or event handlers. */
export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text?: string,
  className?: string,
) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

/** @param name - Visible label. @param child - Native control wrapped by the label. */
export function labeled(name: string, child: HTMLElement): HTMLLabelElement {
  const label = element("label");
  child.setAttribute("aria-label", name);
  label.append(element("span", name), child);
  return label;
}

/** @param name - Visible action. @param action - Explicit local edit; never submits the host form. */
export function button(name: string, action: () => void): HTMLButtonElement {
  const control = element("button", name);
  control.type = "button";
  control.addEventListener("click", action);
  return control;
}

/** @param values - Installed editor choices, keyed by their wire identity. */
export function choices(values: Readonly<Record<string, string>>): HTMLSelectElement {
  const select = element("select");
  select.append(...Object.entries(values).map(([value, name]) => new Option(name, value)));
  return select;
}

/** @param min - Lowest authored value. @param max - Inclusive upper bound.
 * @param step - Resolution of the basic control. @param initial - Initial numeric value. */
export function numberInput(
  min: number,
  max: number,
  step: number,
  initial: number,
): HTMLInputElement {
  const field = element("input");
  field.type = "number";
  field.min = String(min);
  field.max = String(max);
  field.step = String(step);
  field.value = String(initial);
  return field;
}
