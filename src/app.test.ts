import { beforeEach, describe, expect, it, vi } from "vitest";
import { mountApp, type AppActions } from "./app";
import { DEFAULT_LOOK } from "./choices";
import { createDraft, type Character } from "./draft";
import { hairPrice } from "./logic/salon";
import { outfitPrice } from "./logic/wardrobe";
import type { Warning } from "./save/store";
import { STRINGS } from "./strings";

// Builds actions like main.ts does. The draft keeps the look.
function makeActions(
  turnBy: () => void,
  enterTown: () => void = () => undefined,
  leaveRoom: () => void = () => undefined,
  restored?: Character,
): AppActions {
  const draft = createDraft(restored);
  return {
    hairPrice: (style) => hairPrice(draft.confirmed(), style),
    outfitPrice: (outfit) => outfitPrice(draft.confirmed(), outfit),
    previewOutfit: () => undefined,
    wearOutfit: (outfit) => draft.wear(outfit)?.look,
    previewHair: () => undefined,
    confirmHair: (style, color) => draft.restyle(style, color)?.look,
    turnBy,
    enterTown,
    goToShop: () => undefined,
    leaveRoom,
    look: () => draft.look(),
    confirm: () => draft.confirm().look,
    confirmed: () => draft.confirmed()?.look,
    coins: () => draft.confirmed()?.coins ?? 0,
    warning: () => undefined,
    resetSave: () => undefined,
    muted: () => false,
    toggleMute: () => true,
    choose(category, id) {
      draft.choose(category, id);
      return draft.look();
    },
  };
}

function click(id: string): void {
  document.getElementById(id)?.click();
}

function press(key: string, repeat = false): void {
  document.dispatchEvent(new KeyboardEvent("keydown", { key, repeat }));
}

describe("town screen", () => {
  beforeEach(() => {
    document.body.innerHTML = '<main id="app"></main>';
  });

  it("confirms once, enters the town and returns to the confirmed character", () => {
    const enterTown = vi.fn();
    const turnBy = vi.fn();
    const actions = makeActions(turnBy, enterTown);
    const confirm = vi.spyOn(actions, "confirm");
    const app = mountApp(document.getElementById("app")!, actions);
    click("start-button");
    click("outfit-button");
    click("choice-outfit-dress");
    click("outfit-back");
    expect(app.current()).toBe("creator");
    click("choice-name-cloud");
    click("outfit-button");
    expect(app.current()).toBe("outfit");
    expect(confirm).not.toHaveBeenCalled();
    click("confirm-button");
    click("confirm-button");
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(confirm).toHaveReturnedWith({
      ...DEFAULT_LOOK,
      name: "cloud",
      outfit: "dress",
    });
    expect(app.current()).toBe("confirmed");
    expect(enterTown).not.toHaveBeenCalled();
    click("town-button");
    expect(app.current()).toBe("town");
    expect(enterTown).toHaveBeenCalledTimes(1);
    expect(document.getElementById("town-screen")?.hidden).toBe(false);
    expect(document.getElementById("creator-screen")?.hidden).toBe(true);
    expect(document.getElementById("town-hint")?.textContent).toContain(
      STRINGS.townHint,
    );
    // Arrow keys move the character in town. They do not turn the preview.
    press("ArrowLeft");
    expect(turnBy).not.toHaveBeenCalled();
    click("town-back");
    expect(app.current()).toBe("confirmed");
    expect(document.getElementById("town-screen")?.hidden).toBe(true);
  });

  it("ignores the second click of a double click on a new screen", () => {
    const app = mountApp(document.getElementById("app")!, makeActions(vi.fn()));
    const secondClick = (id: string) =>
      document
        .getElementById(id)!
        .dispatchEvent(new MouseEvent("click", { detail: 2 }));
    click("start-button");
    secondClick("back-button");
    expect(app.current()).toBe("creator");
    click("outfit-button");
    secondClick("confirm-button");
    expect(app.current()).toBe("outfit");
    click("confirm-button");
    secondClick("town-button");
    expect(app.current()).toBe("confirmed");
    click("town-button");
    secondClick("town-back");
    expect(app.current()).toBe("town");
  });

  it("labels the town button with an icon and short text", () => {
    mountApp(
      document.getElementById("app") as HTMLElement,
      makeActions(vi.fn()),
    );
    const button = document.getElementById("town-button") as HTMLElement;
    expect(button.getAttribute("aria-label")).toBe(STRINGS.toTown);
    expect(button.textContent).toContain(STRINGS.toTownIcon);
    expect(button.textContent).toContain(STRINGS.toTown);
  });
});

describe("mountApp", () => {
  let turnBy = vi.fn();
  let root: HTMLElement;

  beforeEach(() => {
    // Apps from earlier tests still listen to the document. Use a new mock.
    turnBy = vi.fn();
    document.body.innerHTML = '<main id="app"></main>';
    root = document.getElementById("app") as HTMLElement;
  });

  it("starts on the title screen with the title and one start control", () => {
    const app = mountApp(root, makeActions(turnBy));
    expect(app.current()).toBe("title");
    expect(document.getElementById("title")?.textContent).toBe(
      STRINGS.appTitle,
    );
    expect(document.getElementById("title-screen")?.hidden).toBe(false);
    expect(document.getElementById("creator-screen")?.hidden).toBe(true);
    expect(document.querySelectorAll("#title-screen button")).toHaveLength(1);
  });

  it("opens the creator from the start control and returns", () => {
    const app = mountApp(root, makeActions(turnBy));
    click("start-button");
    expect(app.current()).toBe("creator");
    expect(document.getElementById("title-screen")?.hidden).toBe(true);
    expect(document.getElementById("creator-screen")?.hidden).toBe(false);
    click("back-button");
    expect(app.current()).toBe("title");
  });

  it("turns the preview with the buttons", () => {
    mountApp(root, makeActions(turnBy));
    click("turn-left");
    click("turn-right");
    expect(turnBy.mock.calls).toEqual([[-1], [1]]);
  });

  it("labels each icon button with Polish text", () => {
    mountApp(root, makeActions(turnBy));
    expect(
      document.getElementById("turn-left")?.getAttribute("aria-label"),
    ).toBe(STRINGS.turnLeft);
    expect(document.getElementById("start-button")?.textContent).toContain(
      STRINGS.start,
    );
    expect(document.getElementById("turn-right")?.textContent).toBe(
      STRINGS.turnRightIcon,
    );
  });

  it("turns with the arrow keys only on the creator screen", () => {
    const app = mountApp(root, makeActions(turnBy));
    press("ArrowLeft");
    expect(turnBy).not.toHaveBeenCalled();
    app.show("creator");
    press("ArrowLeft");
    press("ArrowRight");
    press("ArrowUp");
    expect(turnBy.mock.calls).toEqual([[-1], [1]]);
  });

  it("turns one step only while the player holds an arrow key", () => {
    const app = mountApp(root, makeActions(turnBy));
    app.show("creator");
    press("ArrowRight");
    press("ArrowRight", true);
    press("ArrowRight", true);
    expect(turnBy.mock.calls).toEqual([[1]]);
  });

  describe("choices", () => {
    function pressed(id: string): string | null | undefined {
      return document.getElementById(id)?.getAttribute("aria-pressed");
    }

    function chosenIds(group: string): string[] {
      return [
        ...document.querySelectorAll(
          `:is(#creator-screen, #outfit-screen) .group-${group} .choice`,
        ),
      ]
        .filter((b) => b.getAttribute("aria-pressed") === "true")
        .map((b) => b.id);
    }

    it("offers a fixed list of names without any text input", () => {
      mountApp(root, makeActions(turnBy));
      expect(document.querySelectorAll(".choice-name")).toHaveLength(6);
      expect(document.querySelectorAll("input, textarea, select")).toHaveLength(
        0,
      );
    });

    it("offers exactly four skin tones and three eye options", () => {
      mountApp(root, makeActions(turnBy));
      expect(document.querySelectorAll(".choice-skin")).toHaveLength(4);
      expect(document.querySelectorAll(".choice-eyes")).toHaveLength(3);
    });

    it("marks the default choices with a visible check mark", () => {
      mountApp(root, makeActions(turnBy));
      for (const group of Object.keys(DEFAULT_LOOK)) {
        expect(chosenIds(group)).toHaveLength(1);
      }
      const marks = [
        ...document.querySelectorAll<HTMLElement>(
          ":is(#creator-screen, #outfit-screen) .mark",
        ),
      ];
      expect(marks.filter((mark) => !mark.hidden)).toHaveLength(6);
      expect(marks[0]?.textContent).toBe(STRINGS.chosenIcon);
    });

    it("moves the mark and keeps the other groups", () => {
      mountApp(root, makeActions(turnBy));
      click("choice-eyes-happy");
      click("choice-skin-deep");
      click("choice-name-cloud");
      expect(pressed("choice-eyes-happy")).toBe("true");
      expect(pressed("choice-eyes-round")).toBe("false");
      expect(pressed("choice-skin-deep")).toBe("true");
      click("choice-eyes-sparkle");
      expect(chosenIds("eyes")).toEqual(["choice-eyes-sparkle"]);
      expect(chosenIds("skin")).toEqual(["choice-skin-deep"]);
      expect(chosenIds("name")).toEqual(["choice-name-cloud"]);
    });

    it("shows the mark only on the chosen button", () => {
      mountApp(root, makeActions(turnBy));
      click("choice-skin-warm");
      const marks =
        document.querySelectorAll<HTMLElement>(".choice-skin .mark");
      expect([...marks].map((mark) => mark.hidden)).toEqual([
        true,
        false,
        true,
        true,
      ]);
    });

    it("gives each skin button a swatch and each button a Polish label", () => {
      mountApp(root, makeActions(turnBy));
      const face = document.querySelector<HTMLElement>(
        "#choice-skin-deep .choice-face",
      );
      expect(face?.style.background).not.toBe("");
      expect(
        document
          .getElementById("choice-eyes-happy")
          ?.getAttribute("aria-label"),
      ).toBe(STRINGS.eyes.happy);
      expect(
        document.getElementById("choice-name-star")?.textContent,
      ).toContain(STRINGS.names.star);
    });

    it("offers six hair styles and exactly eight hair colors", () => {
      mountApp(root, makeActions(turnBy));
      expect(
        document.querySelectorAll("#hair-panel .choice-hairStyle"),
      ).toHaveLength(6);
      expect(
        document.querySelectorAll("#hair-panel .choice-hairColor"),
      ).toHaveLength(8);
      expect(chosenIds("hairStyle")).toEqual(["choice-hairStyle-ponytail"]);
      expect(chosenIds("hairColor")).toEqual(["choice-hairColor-pink"]);
    });

    it("changes hair style and color on their own", () => {
      mountApp(root, makeActions(turnBy));
      click("choice-hairColor-blue");
      click("choice-hairStyle-braids");
      expect(chosenIds("hairColor")).toEqual(["choice-hairColor-blue"]);
      expect(chosenIds("hairStyle")).toEqual(["choice-hairStyle-braids"]);
      click("choice-hairStyle-curls");
      expect(chosenIds("hairColor")).toEqual(["choice-hairColor-blue"]);
      expect(chosenIds("name")).toEqual(["choice-name-star"]);
      expect(chosenIds("skin")).toEqual(["choice-skin-light"]);
      expect(chosenIds("eyes")).toEqual(["choice-eyes-round"]);
    });

    it("labels hair choices in Polish and shows no price", () => {
      mountApp(root, makeActions(turnBy));
      const label = (id: string): string | null | undefined =>
        document.getElementById(id)?.getAttribute("aria-label");
      expect(label("choice-hairStyle-buns")).toBe(STRINGS.hairStyles.buns);
      expect(label("choice-hairColor-mint")).toBe(STRINGS.hairColors.mint);
      const panel = document.getElementById("hair-panel")?.textContent ?? "";
      expect(panel).not.toMatch(/\d|zł|monet/i);
    });

    it("passes each click to the actions", () => {
      const choose = vi.fn(() => createDraft().look());
      mountApp(root, { ...makeActions(turnBy), choose });
      click("choice-eyes-happy");
      expect(choose).toHaveBeenCalledWith("eyes", "happy");
    });
  });
});

describe("shop room screen", () => {
  beforeEach(() => {
    document.body.innerHTML = '<main id="app"></main>';
  });

  function openTown(leaveRoom = vi.fn(), enterTown = vi.fn()) {
    const app = mountApp(
      document.getElementById("app") as HTMLElement,
      makeActions(vi.fn(), enterTown, leaveRoom),
    );
    click("start-button");
    click("outfit-button");
    click("confirm-button");
    click("town-button");
    return app;
  }

  it("marks each shop in the town with an icon and an invented name", () => {
    openTown();
    const tags = [...document.querySelectorAll<HTMLElement>(".shop-tag")];
    expect(tags.map((t) => t.dataset["shop"])).toEqual(["salon", "clothes"]);
    for (const tag of tags) {
      const text = STRINGS.shops[tag.dataset["shop"] as "salon" | "clothes"];
      expect(tag.textContent).toBe(`${text.icon}${text.name}`);
      expect(tag.getAttribute("aria-label")).toBe(text.name);
    }
  });

  it("asks for a walk to the shop and stays in the town until arrival", () => {
    const goToShop = vi.fn();
    const app = mountApp(document.getElementById("app")!, {
      ...makeActions(vi.fn()),
      goToShop,
    });
    app.show("town");
    for (const tag of document.querySelectorAll<HTMLElement>(".shop-tag")) {
      expect(tag.tagName).toBe("BUTTON");
      tag.click();
    }
    expect(goToShop.mock.calls).toEqual([["salon"], ["clothes"]]);
    expect(app.current()).toBe("town");
  });

  for (const shop of ["salon", "clothes"] as const) {
    it(`opens the ${shop} room with an exit and returns without a restart`, () => {
      const leaveRoom = vi.fn();
      const enterTown = vi.fn();
      const app = openTown(leaveRoom, enterTown);
      app.openRoom(shop);
      expect(app.current()).toBe("room");
      expect(document.getElementById("room-screen")?.hidden).toBe(false);
      expect(document.getElementById("town-screen")?.hidden).toBe(true);
      expect(document.getElementById("room-name")?.textContent).toBe(
        STRINGS.shops[shop].name,
      );
      expect(document.getElementById("room-icon")?.textContent).toBe(
        STRINGS.shops[shop].icon,
      );
      const exit = document.getElementById("room-exit") as HTMLElement;
      expect(exit.getAttribute("aria-label")).toBe(STRINGS.exit);
      expect(exit.textContent).toContain(STRINGS.exitIcon);
      click("room-exit");
      expect(app.current()).toBe("town");
      expect(leaveRoom).toHaveBeenCalledTimes(1);
      // The town does not restart on the square.
      expect(enterTown).toHaveBeenCalledTimes(1);
      expect(document.getElementById("room-screen")?.hidden).toBe(true);
      expect(document.getElementById("town-screen")?.hidden).toBe(false);
    });
  }

  it("ignores the arrow keys in a room", () => {
    const turnBy = vi.fn();
    const app = mountApp(
      document.getElementById("app") as HTMLElement,
      makeActions(turnBy),
    );
    app.openRoom("salon");
    press("ArrowLeft");
    expect(turnBy).not.toHaveBeenCalled();
  });
});

describe("coin balance, saved character and save warning", () => {
  const saved: Character = {
    look: { ...DEFAULT_LOOK, name: "cloud", outfit: "dress" },
    outfits: ["sweater", "sports", "dress", "overalls"],
    hairStyles: ["ponytail"],
    parcels: [],
    coins: 17,
  };
  const balance = () => document.getElementById("coin-balance") as HTMLElement;
  const warning = () => document.getElementById("save-warning") as HTMLElement;

  beforeEach(() => {
    document.body.innerHTML = '<main id="app"></main>';
  });

  it("shows the balance with a coin icon after the confirmation only", () => {
    const app = mountApp(
      document.getElementById("app") as HTMLElement,
      makeActions(vi.fn()),
    );
    click("start-button");
    click("outfit-button");
    expect(balance().hidden).toBe(true);
    click("confirm-button");
    expect(balance().hidden).toBe(false);
    expect(balance().textContent).toBe(`${STRINGS.coinIcon}30`);
    expect(balance().getAttribute("aria-label")).toBe(`${STRINGS.coins}: 30`);
    click("town-button");
    expect(balance().hidden).toBe(false);
    app.openRoom("clothes");
    expect(balance().hidden).toBe(false);
    click("room-exit");
    app.show("title");
    expect(balance().hidden).toBe(true);
  });

  it("opens the town for a saved character and shows the saved balance", () => {
    const enterTown = vi.fn();
    const app = mountApp(
      document.getElementById("app") as HTMLElement,
      makeActions(vi.fn(), enterTown, undefined, saved),
    );
    click("start-button");
    expect(app.current()).toBe("town");
    expect(enterTown).toHaveBeenCalledTimes(1);
    expect(balance().textContent).toBe(`${STRINGS.coinIcon}17`);
    click("town-back");
    expect(
      document.getElementById("confirmed-screen")?.getAttribute("aria-label"),
    ).toContain(STRINGS.outfits.dress.label);
    expect(document.querySelector("#confirmed-screen h2")?.textContent).toBe(
      `${STRINGS.chosenIcon} ${STRINGS.names.cloud}`,
    );
  });

  function withWarning(first: Warning | undefined, resetSave = vi.fn()) {
    let current = first;
    mountApp(document.getElementById("app") as HTMLElement, {
      ...makeActions(vi.fn()),
      warning: () => current,
      resetSave() {
        resetSave();
        current = undefined;
      },
    });
  }

  it("hides the warning when the save works", () => {
    withWarning(undefined);
    expect(warning().hidden).toBe(true);
  });

  it("shows an icon and a short text when the browser cannot save", () => {
    withWarning("unwritable");
    expect(warning().hidden).toBe(false);
    expect(warning().textContent).toContain(STRINGS.warningIcon);
    expect(warning().textContent).toContain(STRINGS.warnings.unwritable);
    expect(document.getElementById("reset-button")?.hidden).toBe(true);
    // The player can still start the game.
    click("start-button");
    expect(document.getElementById("creator-screen")?.hidden).toBe(false);
  });

  it("resets an unreadable save only after a second click", () => {
    const resetSave = vi.fn();
    withWarning("unreadable", resetSave);
    expect(warning().textContent).toContain(STRINGS.warnings.unreadable);
    const reset = document.getElementById("reset-button") as HTMLElement;
    expect(reset.hidden).toBe(false);
    expect(reset.getAttribute("aria-label")).toBe(STRINGS.reset);
    click("reset-button");
    expect(resetSave).not.toHaveBeenCalled();
    expect(reset.getAttribute("aria-label")).toBe(STRINGS.resetSure);
    expect(reset.textContent).toContain(STRINGS.resetSure);
    click("reset-button");
    expect(resetSave).toHaveBeenCalledTimes(1);
    expect(warning().hidden).toBe(true);
  });

  it("keeps one mute button on every screen and shows its state", () => {
    let muted = true;
    const toggleMute = vi.fn(() => (muted = !muted));
    const app = mountApp(document.getElementById("app") as HTMLElement, {
      ...makeActions(vi.fn()),
      muted: () => muted,
      toggleMute,
    });
    const button = document.getElementById("mute-button") as HTMLElement;
    const hud = document.getElementById("hud") as HTMLElement;
    expect(document.querySelectorAll("#mute-button")).toHaveLength(1);
    expect(hud.hidden).toBe(false);
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(button.getAttribute("aria-label")).toBe(STRINGS.musicOff);
    expect(button.textContent).toContain(STRINGS.musicOffIcon);
    click("mute-button");
    expect(toggleMute).toHaveBeenCalledTimes(1);
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(button.getAttribute("aria-label")).toBe(STRINGS.musicOn);
    expect(button.textContent).toContain(STRINGS.musicOnIcon);
    for (const screen of ["title", "creator", "outfit", "confirmed", "town"]) {
      app.show(screen as never);
      expect(hud.contains(button)).toBe(true);
      expect(button.hidden).toBe(false);
    }
    app.openRoom("salon");
    expect(button.hidden).toBe(false);
    expect(toggleMute).toHaveBeenCalledTimes(1);
  });
});

describe("salon mirror", () => {
  const saved: Character = {
    look: { ...DEFAULT_LOOK, hairStyle: "bob", hairColor: "blue" },
    outfits: ["sweater", "sports", "dress", "overalls"],
    hairStyles: ["bob", "curls"],
    parcels: [],
    coins: 17,
  };
  const option = (id: string) => document.getElementById(id) as HTMLElement;
  const disabled = (id: string) =>
    (document.getElementById(id) as HTMLButtonElement).disabled;
  let previews: string[];
  let confirmHair: ReturnType<typeof vi.fn>;

  function openMirror(): ReturnType<typeof mountApp> {
    document.body.innerHTML = '<main id="app"></main>';
    const actions = makeActions(vi.fn(), undefined, undefined, saved);
    previews = [];
    actions.previewHair = (look) => {
      previews.push(`${look.hairStyle},${look.hairColor}`);
    };
    confirmHair = vi.spyOn(actions, "confirmHair");
    const app = mountApp(
      document.getElementById("app") as HTMLElement,
      actions,
    );
    app.show("town");
    app.openRoom("salon");
    return app;
  }

  it("shows the current hair first and a price on each new style", () => {
    openMirror();
    expect(previews).toEqual(["bob,blue"]);
    expect(option("mirror").hidden).toBe(false);
    expect(option("mirror-hairStyle-bob").getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(option("mirror-hairColor-blue").getAttribute("aria-pressed")).toBe(
      "true",
    );
    const badges = [
      ...document.querySelectorAll<HTMLElement>("#mirror .price"),
    ];
    expect(badges).toHaveLength(6);
    const shown = badges.filter((badge) => !badge.hidden);
    expect(shown.map((badge) => badge.textContent)).toEqual(
      Array(4).fill(`${STRINGS.coinIcon} 2`),
    );
    expect(shown[0]?.getAttribute("aria-label")).toBe(
      `${STRINGS.mirror.price}: 2`,
    );
    expect(
      option("mirror-hairStyle-bob").querySelector(".price"),
    ).toHaveProperty("hidden", true);
    expect(document.getElementById("mirror-note")?.hidden).toBe(true);
    expect(disabled("mirror-confirm")).toBe(true);
    expect(disabled("mirror-cancel")).toBe(true);
  });

  it("previews a new color for free and keeps the owned style", () => {
    openMirror();
    click("mirror-hairColor-mint");
    click("mirror-hairStyle-curls");
    expect(previews.at(-1)).toBe("curls,mint");
    expect(disabled("mirror-confirm")).toBe(false);
    expect(confirmHair).not.toHaveBeenCalled();
    expect(document.getElementById("coin-count")?.textContent).toBe("17");
  });

  it("confirms an owned style and color once and keeps the balance", () => {
    openMirror();
    click("mirror-hairColor-red");
    click("mirror-confirm");
    expect(confirmHair).toHaveBeenCalledWith("bob", "red");
    expect(disabled("mirror-confirm")).toBe(true);
    click("mirror-confirm");
    expect(confirmHair).toHaveBeenCalledTimes(1);
    expect(previews.at(-1)).toBe("bob,red");
    expect(document.getElementById("coin-count")?.textContent).toBe("17");
  });

  it("shows the price before a confirm and charges nothing in preview", () => {
    openMirror();
    click("mirror-hairStyle-braids");
    expect(previews.at(-1)).toBe("braids,blue");
    const note = option("mirror-note");
    expect(note.hidden).toBe(false);
    expect(note.textContent).toBe(`${STRINGS.coinIcon} 2`);
    expect(disabled("mirror-confirm")).toBe(false);
    expect(disabled("mirror-cancel")).toBe(false);
    expect(confirmHair).not.toHaveBeenCalled();
    expect(option("coin-count").textContent).toBe("17");
  });

  it("buys a new style once and a double click does not charge twice", () => {
    openMirror();
    click("mirror-hairStyle-braids");
    click("mirror-confirm");
    click("mirror-confirm");
    expect(confirmHair).toHaveBeenCalledTimes(1);
    expect(confirmHair).toHaveBeenCalledWith("braids", "blue");
    expect(option("coin-count").textContent).toBe("15");
    expect(option("mirror-note").hidden).toBe(true);
    expect(
      option("mirror-hairStyle-braids").querySelector(".price"),
    ).toHaveProperty("hidden", true);
    expect(disabled("mirror-confirm")).toBe(true);
    expect(previews.at(-1)).toBe("braids,blue");
  });

  it("uses the same button twice without a disabled guard", () => {
    openMirror();
    click("mirror-hairStyle-braids");
    const button = option("mirror-confirm") as HTMLButtonElement;
    button.click();
    button.disabled = false;
    button.click();
    expect(option("coin-count").textContent).toBe("15");
  });

  it("locks a style when the balance is too low", () => {
    document.body.innerHTML = '<main id="app"></main>';
    const actions = makeActions(vi.fn(), undefined, undefined, {
      ...saved,
      coins: 1,
    });
    confirmHair = vi.spyOn(actions, "confirmHair");
    const app = mountApp(
      document.getElementById("app") as HTMLElement,
      actions,
    );
    app.show("town");
    app.openRoom("salon");
    click("mirror-hairStyle-braids");
    expect(option("mirror-note").textContent).toBe(
      `${STRINGS.mirror.lockedIcon} ${STRINGS.mirror.locked}`,
    );
    expect(disabled("mirror-confirm")).toBe(true);
    click("mirror-confirm");
    expect(confirmHair).not.toHaveBeenCalled();
    click("mirror-hairStyle-curls");
    expect(disabled("mirror-confirm")).toBe(false);
  });

  it("drops the preview on cancel and stays in the mirror", () => {
    const app = openMirror();
    click("mirror-hairStyle-braids");
    click("mirror-hairColor-pink");
    click("mirror-cancel");
    expect(previews.at(-1)).toBe("bob,blue");
    expect(app.current()).toBe("room");
    expect(option("mirror-hairStyle-bob").getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(disabled("mirror-cancel")).toBe(true);
    expect(confirmHair).not.toHaveBeenCalled();
  });

  it("drops the preview on exit and opens with the saved hair again", () => {
    const app = openMirror();
    click("mirror-hairStyle-waves");
    click("room-exit");
    expect(app.current()).toBe("town");
    expect(previews.at(-1)).toBe("bob,blue");
    expect(confirmHair).not.toHaveBeenCalled();
    expect(document.getElementById("coin-count")?.textContent).toBe("17");
    app.openRoom("salon");
    expect(option("mirror-hairStyle-bob").getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("hides the mirror in the clothes shop", () => {
    const app = openMirror();
    click("room-exit");
    const before = previews.length;
    app.openRoom("clothes");
    expect(option("mirror").hidden).toBe(true);
    expect(previews).toHaveLength(before);
  });
});

describe("fitting room", () => {
  // The player owns one extra outfit. The other three are for sale.
  const saved: Character = {
    look: { ...DEFAULT_LOOK, outfit: "dress" },
    outfits: ["sweater", "sports", "dress", "overalls", "hoodie"],
    hairStyles: ["ponytail"],
    parcels: [],
    coins: 17,
  };
  const option = (id: string) => document.getElementById(id) as HTMLElement;
  const disabled = (id: string) =>
    (document.getElementById(id) as HTMLButtonElement).disabled;
  const price = (id: string) =>
    option(`wardrobe-outfit-${id}`).querySelector(".price")?.textContent;
  let previews: string[];
  let wearOutfit: ReturnType<typeof vi.fn>;

  function openShop(): ReturnType<typeof mountApp> {
    document.body.innerHTML = '<main id="app"></main>';
    const actions = makeActions(vi.fn(), undefined, undefined, saved);
    previews = [];
    actions.previewOutfit = (look) => {
      previews.push(look.outfit);
    };
    wearOutfit = vi.spyOn(actions, "wearOutfit");
    const app = mountApp(
      document.getElementById("app") as HTMLElement,
      actions,
    );
    app.show("town");
    app.openRoom("clothes");
    return app;
  }

  it("shows eight outfits with an ownership mark or a price of 4 coins", () => {
    openShop();
    expect(previews).toEqual(["dress"]);
    expect(option("wardrobe").hidden).toBe(false);
    expect(option("mirror").hidden).toBe(true);
    const buttons = document.querySelectorAll("#wardrobe .choice");
    expect(buttons).toHaveLength(8);
    const marks = [...document.querySelectorAll("#wardrobe .price")].map(
      (badge) => badge.textContent,
    );
    const owned = STRINGS.wardrobe.ownedIcon;
    const coin = `${STRINGS.coinIcon} 4`;
    expect(marks).toEqual([
      owned,
      owned,
      owned,
      owned,
      coin,
      owned,
      coin,
      coin,
    ]);
    expect(
      option("wardrobe-outfit-plaid")
        .querySelector(".price")
        ?.getAttribute("aria-label"),
    ).toBe(`${STRINGS.mirror.price}: 4`);
    expect(price("hoodie")).toBe(owned);
    expect(option("wardrobe-outfit-dress").getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(disabled("wardrobe-confirm")).toBe(true);
    expect(disabled("wardrobe-cancel")).toBe(true);
  });

  it("previews every outfit for free and keeps the balance", () => {
    openShop();
    const all = [
      ...document.querySelectorAll<HTMLElement>("#wardrobe .choice"),
    ];
    for (const button of all) {
      button.click();
      expect(previews.at(-1)).toBe(button.dataset["option"]);
    }
    expect(previews).toHaveLength(9);
    expect(option("coin-count").textContent).toBe("17");
    expect(wearOutfit).not.toHaveBeenCalled();
  });

  it("shows the price before the confirm and buys once", () => {
    openShop();
    click("wardrobe-outfit-plaid");
    expect(option("wardrobe-note").textContent).toBe(
      `${STRINGS.extraOutfits.plaid.label} ${STRINGS.coinIcon} 4`,
    );
    expect(option("coin-count").textContent).toBe("17");
    expect(disabled("wardrobe-confirm")).toBe(false);
    expect(disabled("wardrobe-cancel")).toBe(false);
    click("wardrobe-confirm");
    click("wardrobe-confirm");
    expect(wearOutfit).toHaveBeenCalledTimes(1);
    expect(option("coin-count").textContent).toBe("13");
    expect(price("plaid")).toBe(STRINGS.wardrobe.ownedIcon);
    expect(previews.at(-1)).toBe("plaid");
  });

  it("buys with exact funds and locks a new outfit when funds are low", () => {
    document.body.innerHTML = '<main id="app"></main>';
    const actions = makeActions(vi.fn(), undefined, undefined, {
      ...saved,
      coins: 4,
    });
    mountApp(document.getElementById("app") as HTMLElement, actions).openRoom(
      "clothes",
    );
    click("wardrobe-outfit-plaid");
    expect(disabled("wardrobe-confirm")).toBe(false);
    click("wardrobe-confirm");
    expect(option("coin-count").textContent).toBe("0");
    click("wardrobe-outfit-raincoat");
    expect(option("wardrobe-note").textContent).toBe(
      `${STRINGS.extraOutfits.raincoat.label} ${STRINGS.mirror.lockedIcon} ${STRINGS.mirror.locked}`,
    );
    expect(disabled("wardrobe-confirm")).toBe(true);
    click("wardrobe-confirm");
    expect(option("coin-count").textContent).toBe("0");
    click("wardrobe-outfit-dress");
    expect(disabled("wardrobe-confirm")).toBe(false);
  });

  it("wears an owned outfit once and saves it", () => {
    openShop();
    click("wardrobe-outfit-hoodie");
    expect(disabled("wardrobe-confirm")).toBe(false);
    click("wardrobe-confirm");
    click("wardrobe-confirm");
    expect(wearOutfit).toHaveBeenCalledTimes(1);
    expect(wearOutfit).toHaveBeenCalledWith("hoodie");
    expect(wearOutfit).toHaveReturnedWith({ ...saved.look, outfit: "hoodie" });
    expect(disabled("wardrobe-confirm")).toBe(true);
    expect(previews.at(-1)).toBe("hoodie");
    expect(option("coin-count").textContent).toBe("17");
  });

  it("drops the preview on cancel and on exit", () => {
    const app = openShop();
    click("wardrobe-outfit-raincoat");
    click("wardrobe-cancel");
    expect(previews.at(-1)).toBe("dress");
    expect(app.current()).toBe("room");
    expect(disabled("wardrobe-cancel")).toBe(true);
    click("wardrobe-outfit-stripes");
    click("room-exit");
    expect(previews.at(-1)).toBe("dress");
    expect(wearOutfit).not.toHaveBeenCalled();
    app.openRoom("clothes");
    expect(option("wardrobe-outfit-dress").getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("names a saved extra outfit on the confirmed screen", () => {
    document.body.innerHTML = '<main id="app"></main>';
    const actions = makeActions(vi.fn(), undefined, undefined, {
      ...saved,
      look: { ...saved.look, outfit: "raincoat" },
      outfits: [...saved.outfits, "raincoat"],
    });
    mountApp(document.getElementById("app") as HTMLElement, actions);
    click("start-button");
    expect(
      document.getElementById("confirmed-screen")?.getAttribute("aria-label"),
    ).toContain(STRINGS.extraOutfits.raincoat.label);
  });
});
