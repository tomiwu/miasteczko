import type { Warning } from "../save/store";
import { STRINGS } from "../strings";
import { element, iconButton } from "./dom";

export interface Hud {
  node: HTMLElement;
  // Shows the balance with a coin icon. Undefined hides it.
  showCoins(coins: number | undefined): void;
  // Shows a warning icon and a short text. Undefined hides it.
  showWarning(warning: Warning | undefined): void;
  // Shows the state of the mute button.
  showMuted(muted: boolean): void;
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

// One button for every screen. The icon shows the state without sound.
function buildMuteButton(onToggle: () => void): {
  node: HTMLButtonElement;
  show: (muted: boolean) => void;
} {
  const node = iconButton("mute-button", "", "", onToggle);
  node.classList.add("control-mute");
  const icon = node.querySelector(".icon") as HTMLElement;
  return {
    node,
    show(muted) {
      icon.textContent = muted ? STRINGS.musicOffIcon : STRINGS.musicOnIcon;
      node.setAttribute(
        "aria-label",
        muted ? STRINGS.musicOff : STRINGS.musicOn,
      );
      node.setAttribute("aria-pressed", String(muted));
    },
  };
}

// The reset needs two clicks. The first click asks "Na pewno?".
export function buildHud(onReset: () => void, onMute: () => void): Hud {
  const node = element("div", "hud", "hud");
  const mute = buildMuteButton(onMute);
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
  node.append(balance.node, warning, mute.node);
  return {
    node,
    showCoins: balance.show,
    showMuted: mute.show,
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
