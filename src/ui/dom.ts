export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  id?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (id) {
    node.id = id;
  }
  return node;
}

export function iconButton(
  id: string,
  icon: string,
  label: string,
  onClick: (event: MouseEvent) => void,
  text = "",
): HTMLButtonElement {
  const button = element("button", "control", id);
  button.type = "button";
  button.setAttribute("aria-label", label);
  const iconNode = element("span", "icon");
  iconNode.textContent = icon;
  iconNode.setAttribute("aria-hidden", "true");
  button.append(iconNode);
  if (text) {
    const textNode = element("span", "label");
    textNode.textContent = text;
    button.append(textNode);
  }
  button.addEventListener("click", onClick);
  return button;
}
