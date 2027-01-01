import { STRINGS } from "./strings";

export type ScreenName = "title" | "creator";

export interface AppActions {
  turnBy(steps: number): void;
}

export interface AppHandle {
  current(): ScreenName;
  show(screen: ScreenName): void;
}

function element<K extends keyof HTMLElementTagNameMap>(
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

function iconButton(
  id: string,
  icon: string,
  label: string,
  onClick: () => void,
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

function buildTitleScreen(onStart: () => void): HTMLElement {
  const screen = element("section", "screen screen-title", "title-screen");
  const title = element("h1", "", "title");
  title.textContent = STRINGS.appTitle;
  const start = iconButton(
    "start-button",
    STRINGS.startIcon,
    STRINGS.start,
    onStart,
    STRINGS.start,
  );
  start.classList.add("control-start");
  screen.append(title, start);
  return screen;
}

function buildCreatorScreen(
  actions: AppActions,
  onBack: () => void,
): HTMLElement {
  const screen = element("section", "screen screen-creator", "creator-screen");
  const heading = element("h2", "creator-title", "creator-title");
  heading.textContent = STRINGS.creatorTitle;
  const bar = element("div", "control-bar");
  bar.append(
    iconButton("turn-left", STRINGS.turnLeftIcon, STRINGS.turnLeft, () =>
      actions.turnBy(-1),
    ),
    iconButton("turn-right", STRINGS.turnRightIcon, STRINGS.turnRight, () =>
      actions.turnBy(1),
    ),
  );
  const back = iconButton(
    "back-button",
    STRINGS.backIcon,
    STRINGS.back,
    onBack,
  );
  back.classList.add("control-back");
  screen.append(heading, bar, back);
  return screen;
}

// Builds the title screen and the creator screen inside root.
export function mountApp(root: HTMLElement, actions: AppActions): AppHandle {
  let current: ScreenName = "title";
  const title = buildTitleScreen(() => handle.show("creator"));
  const creator = buildCreatorScreen(actions, () => handle.show("title"));
  const handle: AppHandle = {
    current: () => current,
    show(screen: ScreenName): void {
      current = screen;
      title.hidden = screen !== "title";
      creator.hidden = screen !== "creator";
    },
  };
  root.append(title, creator);
  handle.show("title");

  document.addEventListener("keydown", (event) => {
    // Ignore key repeat. A held key must not queue many turns.
    if (current !== "creator" || event.repeat) {
      return;
    }
    if (event.key === "ArrowLeft") {
      actions.turnBy(-1);
    } else if (event.key === "ArrowRight") {
      actions.turnBy(1);
    }
  });
  return handle;
}
