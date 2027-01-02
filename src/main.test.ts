import { expect, it, vi } from "vitest";
import type { Camera, Mesh, MeshToonMaterial, Scene } from "three";
import { DEFAULT_LOOK, HAIR_COLORS } from "./choices";
import { serializeSave } from "./save/record";
import { TOWN } from "./logic/townMap";
import { buildShops } from "./logic/shops";
import type { TownView } from "./render/townView";
import { SAVE_KEY } from "./save/store";
import { STRINGS } from "./strings";

// Use the real input handlers and camera. Only the WebGL device is absent.
const setPixelRatio = vi.fn();
vi.mock("three", async (load) => ({
  ...(await load<typeof import("three")>()),
  WebGLRenderer: class {
    domElement = document.createElement("canvas");
    setPixelRatio = setPixelRatio;
    setSize = vi.fn();
    render(_scene: Scene, camera: Camera) {
      camera.updateMatrixWorld();
    }
  },
}));

// Keep the town view that main.ts makes. The test moves its walker.
let made: TownView | undefined;
vi.mock("./render/townView", async (load) => {
  const real = await load<typeof import("./render/townView")>();
  return {
    ...real,
    createTownView: (...args: Parameters<typeof real.createTownView>) =>
      (made = real.createTownView(...args)),
  };
});

it("starts each town visit on the square and sends input to the active scene", async () => {
  localStorage.clear();
  document.body.innerHTML = '<div id="viewport"></div><main id="app"></main>';
  const viewport = document.getElementById("viewport")!;
  const frames = vi.spyOn(window, "requestAnimationFrame").mockReturnValue(1);
  vi.spyOn(viewport, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 1280, 720),
  );
  const frame = (time: number) => frames.mock.lastCall![0](time);
  const click = (selector: string) =>
    document.querySelector<HTMLElement>(selector)!.click();
  const key = (type: string, key: string) =>
    document.dispatchEvent(new KeyboardEvent(type, { key }));
  const position = () => viewport.dataset["pos"];
  const square = `${TOWN.spawn.x.toFixed(1)},${TOWN.spawn.z.toFixed(1)}`;

  await import("./main");
  click("#start-button");
  click(".choice-skin");
  key("keydown", "ArrowRight");
  frame(100);
  expect(viewport.dataset["frame"]).toBe("1");
  expect(viewport.dataset["yaw"]).not.toBe("0");
  click("#outfit-button");
  click("#choice-outfit-overalls");
  click("#confirm-button");
  frame(150);
  expect(made).toBeUndefined();
  click("#town-button");
  window.dispatchEvent(new Event("resize"));
  frame(200);
  expect(position()).toBe(square);
  // The browser test compares these with walls. They must be exact.
  expect(viewport.dataset["crowd"]!.split(";")).toEqual(
    made!.others().map((o) => `${o.x},${o.z}`),
  );
  expect(made!.character.getObjectByName("outfit")?.userData["style"]).toBe(
    "overalls",
  );
  expect(viewport.getAttribute("aria-label")).toBe(STRINGS.townSceneLabel);
  key("keydown", "ArrowUp");
  frame(300);
  expect(position()).not.toBe(square);
  window.dispatchEvent(new Event("blur"));
  const stopped = position();
  frame(400);
  expect(position()).toBe(stopped);
  key("keyup", "ArrowUp");
  // A press on a control is not a walk command. The ring stays hidden.
  document.getElementById("town-back")!.dispatchEvent(
    new MouseEvent("pointerdown", {
      bubbles: true,
      clientX: 640,
      clientY: 330,
    }),
  );
  frame(450);
  expect(viewport.dataset["target"]).toBe("");
  viewport.dispatchEvent(
    new MouseEvent("pointerdown", { clientX: 640, clientY: 330 }),
  );
  frame(500);
  expect(position()).not.toBe(stopped);
  expect(viewport.dataset["target"]).toMatch(/^-?\d+\.\d,-?\d+\.\d$/);
  // An arrow key ends the walk and hides the ring.
  key("keydown", "ArrowLeft");
  frame(520);
  key("keyup", "ArrowLeft");
  expect(viewport.dataset["target"]).toBe("");
  // A shop button sets a route to the shop door.
  const shop = buildShops(TOWN)[0]!;
  click("#go-salon");
  expect(made!.walker.route.at(-1)).toEqual(shop.exit);
  // A walk into a shop door opens its room and stops the town.
  Object.assign(made!.walker, { x: shop.exit.x, z: shop.exit.z });
  frame(550);
  expect(document.getElementById("room-screen")?.hidden).toBe(false);
  // The first shop is the salon. Its room is a mirror.
  expect(viewport.getAttribute("aria-label")).toBe(STRINGS.mirrorSceneLabel);
  const inRoom = position();
  key("keydown", "ArrowUp");
  viewport.dispatchEvent(
    new MouseEvent("pointerdown", { clientX: 640, clientY: 330 }),
  );
  frame(560);
  expect(position()).toBe(inRoom);
  key("keyup", "ArrowUp");
  click("#room-exit");
  frame(570);
  expect(document.getElementById("town-screen")?.hidden).toBe(false);
  expect(viewport.getAttribute("aria-label")).toBe(STRINGS.townSceneLabel);
  // The character stands outside the same door.
  expect(position()).toBe(
    `${shop.exit.x.toFixed(1)},${shop.exit.z.toFixed(1)}`,
  );
  frame(580);
  expect(document.getElementById("room-screen")?.hidden).toBe(true);
  click("#town-back");
  frame(600);
  expect(viewport.getAttribute("aria-label")).toBe(STRINGS.sceneLabel);
  click("#town-button");
  frame(700);
  expect(position()).toBe(square);
  // Keep full detail at 60 FPS. Reduce the load only after a slow turn.
  key("keydown", "ArrowLeft");
  for (let i = 1; i <= 32; i++) frame(700 + i * 16);
  expect(setPixelRatio).toHaveBeenCalledTimes(1);
  for (let i = 1; i <= 64; i++) frame(1212 + i * 80);
  expect(setPixelRatio).toHaveBeenLastCalledWith(0.5);
  key("keyup", "ArrowLeft");
  frame(6400);
  expect(setPixelRatio).toHaveBeenLastCalledWith(1);
  vi.restoreAllMocks();
});

it("restores the saved character on the square and keeps it on a second reload", async () => {
  // The earlier test saved a character. Load the game again.
  const saved = localStorage.getItem(SAVE_KEY);
  expect(saved).not.toBeNull();
  for (let reload = 0; reload < 2; reload += 1) {
    vi.resetModules();
    document.body.innerHTML = '<div id="viewport"></div><main id="app"></main>';
    const viewport = document.getElementById("viewport")!;
    const frames = vi.spyOn(window, "requestAnimationFrame").mockReturnValue(1);
    await import("./main");
    document.getElementById("start-button")!.click();
    frames.mock.lastCall![0](100);
    expect(document.getElementById("town-screen")?.hidden).toBe(false);
    expect(viewport.dataset["pos"]).toBe(
      `${TOWN.spawn.x.toFixed(1)},${TOWN.spawn.z.toFixed(1)}`,
    );
    expect(made!.character.getObjectByName("outfit")?.userData["style"]).toBe(
      "overalls",
    );
    expect(document.getElementById("coin-balance")?.textContent).toContain(
      "30",
    );
    expect(localStorage.getItem(SAVE_KEY)).toBe(saved);
    vi.restoreAllMocks();
  }
});

it("plays in memory and shows a warning when the storage is full", async () => {
  localStorage.clear();
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("full", "QuotaExceededError");
  });
  vi.resetModules();
  document.body.innerHTML = '<div id="viewport"></div><main id="app"></main>';
  vi.spyOn(window, "requestAnimationFrame").mockReturnValue(1);
  await import("./main");
  const click = (id: string) => document.getElementById(id)!.click();
  click("start-button");
  click("outfit-button");
  click("confirm-button");
  expect(document.getElementById("save-warning")?.hidden).toBe(false);
  expect(document.getElementById("coin-balance")?.textContent).toContain("30");
  click("town-button");
  expect(document.getElementById("town-screen")?.hidden).toBe(false);
  expect(localStorage.getItem(SAVE_KEY)).toBeNull();
  vi.restoreAllMocks();
});

it("previews hair in the mirror, saves changes and drops the rest", async () => {
  // A saved character owns the ponytail only. The color is pink.
  localStorage.setItem(
    SAVE_KEY,
    serializeSave({
      look: DEFAULT_LOOK,
      outfits: ["sweater", "sports", "dress", "overalls"],
      hairStyles: ["ponytail"],
      parcels: [],
      coins: 30,
    }),
  );
  vi.resetModules();
  document.body.innerHTML = '<div id="viewport"></div><main id="app"></main>';
  const viewport = document.getElementById("viewport")!;
  const frames = vi.spyOn(window, "requestAnimationFrame").mockReturnValue(1);
  const frame = (time: number) => frames.mock.lastCall![0](time);
  const click = (id: string) => document.getElementById(id)!.click();
  const saved = () => JSON.parse(localStorage.getItem(SAVE_KEY) ?? "{}");
  await import("./main");
  click("start-button");
  frame(100);
  const salon = buildShops(TOWN)[0]!;
  const openSalon = (time: number) => {
    Object.assign(made!.walker, { x: salon.exit.x, z: salon.exit.z });
    frame(time);
  };
  // The color of the first hair part on the town character.
  const townColor = (): number | undefined => {
    let color: number | undefined;
    made!.character.getObjectByName("hair")?.traverse((node) => {
      if (color === undefined && node.userData["hair"]) {
        color = ((node as Mesh).material as MeshToonMaterial).color.getHex();
      }
    });
    return color;
  };
  openSalon(200);
  expect(viewport.dataset["hair"]).toBe("ponytail,pink");
  const before = localStorage.getItem(SAVE_KEY);

  // A preview and a cancel change nothing.
  click("mirror-hairColor-mint");
  click("mirror-hairStyle-curls");
  expect(viewport.dataset["hair"]).toBe("curls,mint");
  click("mirror-cancel");
  expect(viewport.dataset["hair"]).toBe("ponytail,pink");
  expect(localStorage.getItem(SAVE_KEY)).toBe(before);

  // An exit drops an unfinished preview.
  click("mirror-hairColor-blue");
  click("room-exit");
  frame(300);
  expect(viewport.dataset["hair"]).toBe("ponytail,pink");
  expect(localStorage.getItem(SAVE_KEY)).toBe(before);
  expect(townColor()).toBe(HAIR_COLORS[0].color);

  // A free color change on the owned style stays in the town and in the save.
  openSalon(400);
  click("mirror-hairColor-red");
  click("mirror-confirm");
  expect(saved().look).toMatchObject({
    hairStyle: "ponytail",
    hairColor: "red",
  });
  expect(saved().coins).toBe(30);
  click("room-exit");
  frame(500);
  expect(viewport.dataset["hair"]).toBe("ponytail,red");
  expect(townColor()).toBe(HAIR_COLORS.find((c) => c.id === "red")?.color);
  expect(document.getElementById("coin-count")?.textContent).toBe("30");

  // A new style costs 2 coins once. The save keeps the whole result.
  openSalon(600);
  click("mirror-hairStyle-curls");
  click("mirror-confirm");
  click("mirror-confirm");
  expect(saved()).toMatchObject({
    coins: 28,
    hairStyles: ["ponytail", "curls"],
    parcels: [],
    look: { hairStyle: "curls", hairColor: "red" },
  });
  click("room-exit");
  frame(700);
  expect(viewport.dataset["hair"]).toBe("curls,red");
  expect(document.getElementById("coin-count")?.textContent).toBe("28");
  vi.restoreAllMocks();
});

it("previews outfits in the fitting room, saves an owned one and drops the rest", async () => {
  // A saved character owns the hoodie. The dress is on.
  localStorage.setItem(
    SAVE_KEY,
    serializeSave({
      look: { ...DEFAULT_LOOK, outfit: "dress" },
      outfits: ["sweater", "sports", "dress", "overalls", "hoodie"],
      hairStyles: ["ponytail"],
      parcels: [],
      coins: 30,
    }),
  );
  vi.resetModules();
  document.body.innerHTML = '<div id="viewport"></div><main id="app"></main>';
  const viewport = document.getElementById("viewport")!;
  const frames = vi.spyOn(window, "requestAnimationFrame").mockReturnValue(1);
  const frame = (time: number) => frames.mock.lastCall![0](time);
  const click = (id: string) => document.getElementById(id)!.click();
  const saved = () => JSON.parse(localStorage.getItem(SAVE_KEY) ?? "{}");
  const townOutfit = () =>
    made!.character.getObjectByName("outfit")?.userData["style"];
  await import("./main");
  click("start-button");
  frame(100);
  const shop = buildShops(TOWN)[1]!;
  const openShop = (time: number) => {
    Object.assign(made!.walker, { x: shop.exit.x, z: shop.exit.z });
    frame(time);
  };
  openShop(200);
  expect(document.getElementById("wardrobe")?.hidden).toBe(false);
  expect(viewport.getAttribute("aria-label")).toBe(STRINGS.wardrobeSceneLabel);
  expect(viewport.dataset["outfit"]).toBe("dress");
  const before = localStorage.getItem(SAVE_KEY);

  // A preview, a cancel and an exit change nothing. The balance stays.
  click("wardrobe-outfit-plaid");
  expect(viewport.dataset["outfit"]).toBe("plaid");
  click("wardrobe-cancel");
  expect(viewport.dataset["outfit"]).toBe("dress");
  click("wardrobe-outfit-raincoat");
  click("room-exit");
  frame(300);
  expect(viewport.dataset["outfit"]).toBe("dress");
  expect(townOutfit()).toBe("dress");
  expect(localStorage.getItem(SAVE_KEY)).toBe(before);

  // An owned outfit is free. The town and the save keep it.
  openShop(400);
  click("wardrobe-outfit-hoodie");
  click("wardrobe-confirm");
  expect(saved().look.outfit).toBe("hoodie");
  expect(saved().coins).toBe(30);
  click("room-exit");
  frame(500);
  expect(townOutfit()).toBe("hoodie");
  expect(viewport.dataset["outfit"]).toBe("hoodie");
  expect(document.getElementById("coin-count")?.textContent).toBe("30");

  // A new outfit costs 4 coins once. The town, the save and the balance agree.
  openShop(600);
  click("wardrobe-outfit-plaid");
  click("wardrobe-confirm");
  click("wardrobe-confirm");
  expect(saved().coins).toBe(26);
  expect(saved().outfits).toContain("plaid");
  expect(document.getElementById("coin-count")?.textContent).toBe("26");
  click("room-exit");
  frame(700);
  expect(townOutfit()).toBe("plaid");
  vi.restoreAllMocks();
});
