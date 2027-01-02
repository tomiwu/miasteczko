import { SHOP_OUTFITS, pick, type Look } from "../choices";
import { STRINGS } from "../strings";
import { buildChoiceGroup, type GroupSpec } from "./choiceGroup";
import { element, iconButton } from "./dom";

// What the wardrobe needs from the game.
export interface WardrobeActions {
  // The confirmed character. It is always there before the player reaches a shop.
  confirmed(): Look | undefined;
  look(): Look;
  coins(): number;
  // The price of an outfit. It is 0 for an outfit that the player owns.
  outfitPrice(outfit: string): number;
  // Shows a look on the 3D character. It does not change the save.
  previewOutfit(look: Look): void;
  // Wears the outfit. A new outfit costs coins once.
  // Returns undefined when the balance is too low.
  wearOutfit(outfit: string): Look | undefined;
}

export interface Wardrobe {
  node: HTMLElement;
  // Shows the saved outfit. It drops an unfinished preview.
  reset(): void;
}

const OUTFIT_SPEC: GroupSpec = {
  category: "outfit",
  label: STRINGS.outfitGroup,
  icon: STRINGS.outfitGroupIcon,
  options: SHOP_OUTFITS,
  showText: false,
};

// The ownership mark or the price of one outfit.
function tag(price: number): { text: string; label: string } {
  return price === 0
    ? { text: STRINGS.wardrobe.ownedIcon, label: STRINGS.wardrobe.owned }
    : {
        text: `${STRINGS.coinIcon} ${price}`,
        label: `${STRINGS.mirror.price}: ${price}`,
      };
}

// The fitting room. The preview changes only the 3D character and it is free.
// Only a confirm changes the save. It buys a new outfit once.
// A cancel or an exit drops the preview.
export function buildWardrobe(
  actions: WardrobeActions,
  onBought: () => void,
): Wardrobe {
  const node = element("div", "mirror wardrobe", "wardrobe");
  const panel = element("div", "choice-panel panel-hair", "wardrobe-panel");
  let outfit = "";
  const saved = (): Look => actions.confirmed() ?? actions.look();
  const group = buildChoiceGroup(OUTFIT_SPEC, (id) => change(id), "wardrobe");
  const badges = new Map<string, HTMLElement>();
  for (const button of group.node.querySelectorAll<HTMLElement>(".choice")) {
    const badge = element("span", "price");
    button.append(badge);
    badges.set(button.dataset["option"] ?? "", badge);
  }
  const note = element("p", "mirror-note", "wardrobe-note");
  const confirm = iconButton(
    "wardrobe-confirm",
    STRINGS.chosenIcon,
    STRINGS.confirm,
    () => {
      actions.wearOutfit(outfit);
      onBought();
      paint();
    },
  );
  confirm.classList.add("control-next");
  const cancel = iconButton(
    "wardrobe-cancel",
    STRINGS.mirror.cancelIcon,
    STRINGS.mirror.cancel,
    () => reset(),
  );
  cancel.classList.add("control-cancel");

  function paint(): void {
    const look = saved();
    const price = actions.outfitPrice(outfit);
    const changed = outfit !== look.outfit;
    for (const [id, badge] of badges) {
      const { text, label } = tag(actions.outfitPrice(id));
      badge.textContent = text;
      badge.setAttribute("aria-label", label);
    }
    group.refresh(outfit);
    // A low balance keeps a new outfit as a preview.
    const locked = price > actions.coins();
    confirm.disabled = !changed || locked;
    cancel.disabled = !changed;
    const lock = `${STRINGS.mirror.lockedIcon} ${STRINGS.mirror.locked}`;
    const mark = locked ? lock : tag(price).text;
    note.textContent = `${pick(SHOP_OUTFITS, outfit).label} ${mark}`;
    actions.previewOutfit({ ...look, outfit });
  }
  function change(next: string): void {
    outfit = next;
    paint();
  }
  function reset(): void {
    change(saved().outfit);
  }
  panel.append(group.node);
  node.append(element("div", "mirror-frame"), panel, note, confirm, cancel);
  return { node, reset };
}
