import {
  EYES,
  HAIR_COLORS,
  HAIR_STYLES,
  NAMES,
  OUTFITS,
  SKIN_TONES,
  pick,
  type Category,
  type NonEmpty,
  type Look,
  type Option,
} from "./choices";
import type { ShopId } from "./logic/shops";
import type { Warning } from "./save/store";
import { STRINGS } from "./strings";
import { element, iconButton } from "./ui/dom";
import { buildHud } from "./ui/hud";

export type ScreenName =
  "title" | "creator" | "outfit" | "confirmed" | "town" | "room";

export interface AppActions {
  turnBy(steps: number): void;
  // Returns the current draft look.
  look(): Look;
  // Applies one choice to the draft. Returns the draft look after the change.
  choose(category: Category, id: string): Look;
  confirm(): Look;
  // Puts the character on the market square when the town screen opens.
  enterTown(): void;
  // Puts the character outside the door when the player leaves a room.
  leaveRoom(): void;
  // Returns the look of a confirmed or restored character.
  confirmed(): Look | undefined;
  coins(): number;
  // Returns the save problem to show, if any.
  warning(): Warning | undefined;
  // Removes an unreadable save. The player has already confirmed.
  resetSave(): void;
  muted(): boolean;
  // Turns the music off or on. Returns the new state.
  toggleMute(): boolean;
}

export interface AppHandle {
  current(): ScreenName;
  show(screen: ScreenName): void;
  // Opens the room of one shop. The town screen stays hidden until exit.
  openRoom(shop: ShopId): void;
}

// Two screens can have a control at the same position.
// Ignore the second click of a double click. It was for the screen before.
function firstClick(action: () => void): (event: MouseEvent) => void {
  return (event) => {
    if (event.detail < 2) {
      action();
    }
  };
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

interface GroupSpec {
  category: Category;
  label: string;
  icon: string;
  options: NonEmpty<Option>;
  showText: boolean;
}

const FACE_GROUPS: readonly GroupSpec[] = [
  {
    category: "name",
    label: STRINGS.nameGroup,
    icon: STRINGS.nameGroupIcon,
    options: NAMES,
    showText: true,
  },
  {
    category: "skin",
    label: STRINGS.skinGroup,
    icon: STRINGS.skinGroupIcon,
    options: SKIN_TONES,
    showText: false,
  },
  {
    category: "eyes",
    label: STRINGS.eyesGroup,
    icon: STRINGS.eyesGroupIcon,
    options: EYES,
    showText: false,
  },
];

const OUTFIT_GROUP: GroupSpec = {
  category: "outfit",
  label: STRINGS.outfitGroup,
  icon: STRINGS.outfitGroupIcon,
  options: OUTFITS,
  showText: true,
};

const HAIR_GROUPS: readonly GroupSpec[] = [
  {
    category: "hairStyle",
    label: STRINGS.hairStyleGroup,
    icon: STRINGS.hairStyleGroupIcon,
    options: HAIR_STYLES,
    showText: false,
  },
  {
    category: "hairColor",
    label: STRINGS.hairColorGroup,
    icon: STRINGS.hairColorGroupIcon,
    options: HAIR_COLORS,
    showText: false,
  },
];

function cssColor(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
}

// One choice button. The check mark shows the choice without color.
function choiceButton(
  spec: GroupSpec,
  option: Option,
  onClick: () => void,
): HTMLButtonElement {
  const button = element(
    "button",
    `choice choice-${spec.category}`,
    `choice-${spec.category}-${option.id}`,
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
function buildChoiceGroup(
  spec: GroupSpec,
  onChoose: (id: string) => void,
): { node: HTMLElement; refresh: (id: string) => void } {
  const node = element("div", `choice-group group-${spec.category}`);
  node.setAttribute("role", "group");
  node.setAttribute("aria-label", spec.label);
  const icon = element("span", "group-icon");
  icon.textContent = spec.icon;
  icon.setAttribute("aria-hidden", "true");
  const row = element("div", "choice-row");
  const buttons = spec.options.map((option) =>
    choiceButton(spec, option, () => onChoose(option.id)),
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

// Builds one choice panel. The returned function shows a look.
function buildChoicePanel(
  actions: AppActions,
  groups: readonly GroupSpec[],
  className: string,
  id: string,
): {
  node: HTMLElement;
  show: (look: Look) => void;
} {
  const node = element("div", `choice-panel ${className}`, id);
  const refreshers = new Map<Category, (id: string) => void>();
  const show = (look: Look): void => {
    for (const [category, refresh] of refreshers) {
      refresh(look[category]);
    }
  };
  for (const spec of groups) {
    const group = buildChoiceGroup(spec, (id) =>
      show(actions.choose(spec.category, id)),
    );
    refreshers.set(spec.category, group.refresh);
    node.append(group.node);
  }
  return { node, show };
}

// A label with an icon and a short name. It is not a control.
function shopTag(shop: ShopId, className: string): HTMLElement {
  const text = STRINGS.shops[shop];
  const tag = element("p", className);
  tag.dataset["shop"] = shop;
  tag.textContent = `${text.icon} ${text.name}`;
  return tag;
}

function buildRoomScreen(onExit: () => void): {
  screen: HTMLElement;
  show: (shop: ShopId) => void;
} {
  const screen = element("section", "screen screen-room", "room-screen");
  const icon = element("p", "room-icon", "room-icon");
  icon.setAttribute("aria-hidden", "true");
  const name = element("h2", "room-name", "room-name");
  const kind = element("p", "room-kind", "room-kind");
  const exit = iconButton(
    "room-exit",
    STRINGS.exitIcon,
    STRINGS.exit,
    onExit,
    STRINGS.exit,
  );
  exit.classList.add("control-back");
  screen.append(icon, name, kind, exit);
  return {
    screen,
    show(shop: ShopId): void {
      const text = STRINGS.shops[shop];
      screen.dataset["shop"] = shop;
      icon.textContent = text.icon;
      name.textContent = text.name;
      kind.textContent = text.kind;
    },
  };
}

function buildTownScreen(onBack: () => void): HTMLElement {
  const screen = element("section", "screen screen-town", "town-screen");
  const back = iconButton(
    "town-back",
    STRINGS.backIcon,
    STRINGS.back,
    firstClick(onBack),
  );
  back.classList.add("control-back");
  const hint = element("p", "town-hint", "town-hint");
  hint.textContent = `${STRINGS.townHintIcon} ${STRINGS.townHint}`;
  const legend = element("div", "town-legend", "town-legend");
  legend.append(shopTag("salon", "shop-tag"), shopTag("clothes", "shop-tag"));
  screen.append(back, hint, legend);
  return screen;
}

function nextButton(
  id: string,
  icon: string,
  label: string,
  onClick: () => void,
) {
  const button = iconButton(id, icon, label, firstClick(onClick), label);
  button.classList.add("control-next");
  return button;
}

function buildCreatorScreen(
  actions: AppActions,
  onBack: () => void,
  onNext: () => void,
) {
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
    firstClick(onBack),
  );
  back.classList.add("control-back");
  const face = buildChoicePanel(
    actions,
    FACE_GROUPS,
    "panel-face",
    "choice-panel",
  );
  const hair = buildChoicePanel(
    actions,
    HAIR_GROUPS,
    "panel-hair",
    "hair-panel",
  );
  face.show(actions.look());
  hair.show(actions.look());
  const next = nextButton(
    "outfit-button",
    STRINGS.outfitGroupIcon,
    STRINGS.outfitGroup,
    onNext,
  );
  screen.append(heading, face.node, hair.node, back, next);
  return { screen, bar };
}

function buildOutfitScreens(actions: AppActions, show: AppHandle["show"]) {
  const outfit = element("section", "screen", "outfit-screen");
  const heading = element("h2", "creator-title");
  heading.textContent = STRINGS.outfitGroup;
  const panel = buildChoicePanel(
    actions,
    [OUTFIT_GROUP],
    "panel-outfit",
    "outfit-panel",
  );
  panel.show(actions.look());
  const back = iconButton(
    "outfit-back",
    STRINGS.editIcon,
    STRINGS.back,
    () => show("creator"),
    STRINGS.back,
  );
  back.classList.add("control-back");

  const confirmed = element("section", "screen", "confirmed-screen");
  const name = element("h2", "creator-title");
  // Shows the name and the choices of a confirmed or restored character.
  const fill = (look: Look): void => {
    name.textContent = `${STRINGS.chosenIcon} ${pick(NAMES, look.name).label}`;
    const labels = [...FACE_GROUPS, ...HAIR_GROUPS, OUTFIT_GROUP].map(
      ({ options, category }) => pick(options, look[category]).label,
    );
    confirmed.setAttribute("aria-label", labels.join(", "));
  };
  const confirm = nextButton(
    "confirm-button",
    STRINGS.chosenIcon,
    STRINGS.confirm,
    () => {
      confirm.disabled = true;
      fill(actions.confirm());
      show("confirmed");
    },
  );
  outfit.append(heading, panel.node, back, confirm);
  const town = nextButton(
    "town-button",
    STRINGS.toTownIcon,
    STRINGS.toTown,
    () => show("town"),
  );
  confirmed.append(name, town);
  return { outfit, confirmed, fill };
}

// The balance shows after the first grant, on the confirmed character.
function hasBalance(screen: ScreenName): boolean {
  return screen === "confirmed" || screen === "town" || screen === "room";
}

function isPreview(screen: ScreenName): boolean {
  return screen === "creator" || screen === "outfit" || screen === "confirmed";
}

export function mountApp(root: HTMLElement, actions: AppActions): AppHandle {
  let current: ScreenName = "title";
  const { fill, ...outfitScreens } = buildOutfitScreens(actions, show);
  // A saved character goes straight to the market square.
  const title = buildTitleScreen(() => {
    const saved = actions.confirmed();
    if (saved) {
      fill(saved);
    }
    show(saved ? "town" : "creator");
  });
  const { screen: creator, bar } = buildCreatorScreen(
    actions,
    () => show("title"),
    () => show("outfit"),
  );
  const town = buildTownScreen(() => show("confirmed"));
  const room = buildRoomScreen(() => {
    // The exit puts the character outside the door. It does not restart the town.
    showOnly("town");
    actions.leaveRoom();
  });
  const hud = buildHud(
    () => {
      actions.resetSave();
      hud.showWarning(actions.warning());
    },
    () => hud.showMuted(actions.toggleMute()),
  );
  hud.showMuted(actions.muted());
  const screens = {
    title,
    creator,
    ...outfitScreens,
    town,
    room: room.screen,
  };
  const showOnly = (screen: ScreenName): void => {
    current = screen;
    for (const node of Object.values(screens)) {
      node.hidden = node !== screens[screen];
    }
    bar.hidden = !isPreview(screen);
    hud.showCoins(hasBalance(screen) ? actions.coins() : undefined);
    hud.showWarning(actions.warning());
  };
  function show(screen: ScreenName): void {
    showOnly(screen);
    if (screen === "town") {
      actions.enterTown();
    }
  }
  const handle: AppHandle = {
    current: () => current,
    show,
    openRoom(shop: ShopId): void {
      room.show(shop);
      showOnly("room");
    },
  };
  root.append(...Object.values(screens), bar, hud.node);
  show("title");

  document.addEventListener("keydown", (event) => {
    // Ignore key repeat. A held key must not queue many turns.
    if (!isPreview(current) || event.repeat) {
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
