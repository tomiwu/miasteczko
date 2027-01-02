import { pick, type Category, type NonEmpty, type Option } from "../choices";
import { STRINGS } from "../strings";
import { element } from "./dom";

export interface GroupSpec {
  category: Category;
  label: string;
  icon: string;
  options: NonEmpty<Option>;
  showText: boolean;
}

function cssColor(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
}

// One choice button. The check mark shows the choice without color.
function choiceButton(
  spec: GroupSpec,
  option: Option,
  onClick: () => void,
  idPrefix: string,
): HTMLButtonElement {
  const button = element(
    "button",
    `choice choice-${spec.category}`,
    `${idPrefix}-${spec.category}-${option.id}`,
  );
  button.type = "button";
  button.dataset["option"] = option.id;
  button.setAttribute("aria-label", option.label);
  const face = element("span", "choice-face");
  face.setAttribute("aria-hidden", "true");
  face.textContent = option.icon;
  if (option.color !== undefined) {
    face.style.background = cssColor(option.color);
  }
  button.append(face);
  if (spec.showText) {
    const text = element("span", "label");
    text.textContent = option.label;
    button.append(text);
  }
  const mark = element("span", "mark");
  mark.textContent = STRINGS.chosenIcon;
  mark.setAttribute("aria-hidden", "true");
  button.append(mark);
  button.addEventListener("click", onClick);
  return button;
}

function markChosen(button: HTMLButtonElement, chosen: boolean): void {
  button.setAttribute("aria-pressed", String(chosen));
  button.classList.toggle("chosen", chosen);
  (button.querySelector(".mark") as HTMLElement).hidden = !chosen;
}

// Builds one group of choices. refresh() marks the chosen option.
// The ID prefix keeps the IDs of two screens apart.
export function buildChoiceGroup(
  spec: GroupSpec,
  onChoose: (id: string) => void,
  idPrefix = "choice",
): { node: HTMLElement; refresh: (id: string) => void } {
  const node = element("div", `choice-group group-${spec.category}`);
  node.setAttribute("role", "group");
  node.setAttribute("aria-label", spec.label);
  const icon = element("span", "group-icon");
  icon.textContent = spec.icon;
  icon.setAttribute("aria-hidden", "true");
  const row = element("div", "choice-row");
  const buttons = spec.options.map((option) =>
    choiceButton(spec, option, () => onChoose(option.id), idPrefix),
  );
  row.append(...buttons);
  node.append(icon, row);
  return {
    node,
    refresh(id: string): void {
      const chosen = pick(spec.options, id).id;
      for (const button of buttons) {
        markChosen(button, button.dataset["option"] === chosen);
      }
    },
  };
}
