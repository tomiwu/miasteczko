import { beforeEach, describe, expect, it, vi } from "vitest";
import { mountApp } from "./app";
import { STRINGS } from "./strings";

function click(id: string): void {
  document.getElementById(id)?.click();
}

function press(key: string, repeat = false): void {
  document.dispatchEvent(new KeyboardEvent("keydown", { key, repeat }));
}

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
    const app = mountApp(root, { turnBy });
    expect(app.current()).toBe("title");
    expect(document.getElementById("title")?.textContent).toBe(
      STRINGS.appTitle,
    );
    expect(document.getElementById("title-screen")?.hidden).toBe(false);
    expect(document.getElementById("creator-screen")?.hidden).toBe(true);
    expect(document.querySelectorAll("#title-screen button")).toHaveLength(1);
  });

  it("opens the creator from the start control and returns", () => {
    const app = mountApp(root, { turnBy });
    click("start-button");
    expect(app.current()).toBe("creator");
    expect(document.getElementById("title-screen")?.hidden).toBe(true);
    expect(document.getElementById("creator-screen")?.hidden).toBe(false);
    click("back-button");
    expect(app.current()).toBe("title");
  });

  it("turns the preview with the buttons", () => {
    mountApp(root, { turnBy });
    click("turn-left");
    click("turn-right");
    expect(turnBy.mock.calls).toEqual([[-1], [1]]);
  });

  it("labels each icon button with Polish text", () => {
    mountApp(root, { turnBy });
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
    const app = mountApp(root, { turnBy });
    press("ArrowLeft");
    expect(turnBy).not.toHaveBeenCalled();
    app.show("creator");
    press("ArrowLeft");
    press("ArrowRight");
    press("ArrowUp");
    expect(turnBy.mock.calls).toEqual([[-1], [1]]);
  });

  it("turns one step only while the player holds an arrow key", () => {
    const app = mountApp(root, { turnBy });
    app.show("creator");
    press("ArrowRight");
    press("ArrowRight", true);
    press("ArrowRight", true);
    expect(turnBy.mock.calls).toEqual([[1]]);
  });
});
