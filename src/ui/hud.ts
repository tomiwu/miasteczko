import type { Warning } from "../save/store";
import { STRINGS } from "../strings";
import { element, iconButton } from "./dom";

export interface Hud {
  node: HTMLElement;
  // Shows the balance with a coin icon. Undefined hides it.
  showCoins(coins: number | undefined): void;
  // Shows a warning icon and a short text. Undefined hides it.
  showWarning(warning: Warning | undefined): void;
}

function paintReset(button: HTMLButtonElement, armed: boolean): void {
  const label = armed ? STRINGS.resetSure : STRINGS.reset;
  button.setAttribute("aria-label", label);
  (button.querySelector(".icon") as HTMLElement).textContent = armed
    ? STRINGS.chosenIcon
    : STRINGS.resetIcon;
  (button.querySelector(".label") as HTMLElement).textContent = label;
}

function buildCoinBalance(): {
  node: HTMLElement;
  show: (coins: number | undefined) => void;
} {
  const node = element("p", "coin-balance", "coin-balance");
  node.setAttribute("role", "status");
  const icon = element("span", "icon");
  icon.textContent = STRINGS.coinIcon;
  icon.setAttribute("aria-hidden", "true");
  const count = element("span", "coin-count", "coin-count");
  node.append(icon, count);
  return {
    node,
    show(coins) {
      node.hidden = coins === undefined;
      count.textContent = String(coins ?? 0);
      node.setAttribute("aria-label", `${STRINGS.coins}: ${count.textContent}`);
    },
  };
}

// The reset needs two clicks. The first click asks "Na pewno?".
export function buildHud(onReset: () => void): Hud {
  const node = element("div", "hud", "hud");
  const balance = buildCoinBalance();
  const warning = element("div", "save-warning", "save-warning");
  warning.setAttribute("role", "status");
  const text = element("span", "save-warning-text", "save-warning-text");
  let armed = false;
  const reset = iconButton(
    "reset-button",
    STRINGS.resetIcon,
    STRINGS.reset,
    () => {
      if (armed) {
        armed = false;
        onReset();
      } else {
        armed = true;
      }
      paintReset(reset, armed);
    },
    STRINGS.reset,
  );
  warning.append(text, reset);
  node.append(balance.node, warning);
  return {
    node,
    showCoins: balance.show,
    showWarning(kind) {
      armed = false;
      paintReset(reset, armed);
      warning.hidden = kind === undefined;
      reset.hidden = kind !== "unreadable";
      text.textContent = kind
        ? `${STRINGS.warningIcon} ${STRINGS.warnings[kind]}`
        : "";
    },
  };
}
