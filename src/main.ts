import * as THREE from "three";
import { createMusic, createWebPlayer } from "./audio/music";
import { SAMPLE_RATE, renderLoop } from "./audio/loop";
import { mountApp, type AppHandle } from "./app";
import { createDraft } from "./draft";
import { createPreview } from "./preview";
import { browserStorage, createSaveStore } from "./save/store";
import { hairPrice } from "./logic/salon";
import { outfitPrice } from "./logic/wardrobe";
import { TOWN } from "./logic/townMap";
import { createTownView, type TownView } from "./render/townView";
import type { Look } from "./choices";
import type { ShopId } from "./logic/shops";
import { STRINGS } from "./strings";
import "./style.css";

const root = document.getElementById("app");
const viewport = document.getElementById("viewport");
if (root && viewport) {
  const sizeOf = (): [number, number] => [
    viewport.clientWidth || window.innerWidth,
    viewport.clientHeight || window.innerHeight,
  ];

  const preview = createPreview(...sizeOf());
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    preserveDrawingBuffer: true,
  });
  const fullRatio = Math.min(window.devicePixelRatio, 2);
  let ratio = fullRatio;
  renderer.setPixelRatio(fullRatio);
  renderer.setSize(...sizeOf());
  viewport.appendChild(renderer.domElement);
  // A saved character comes back. The town always starts on the square.
  const store = createSaveStore(browserStorage());
  const draft = createDraft(store.load());
  // The music starts at the first input. The mute setting has its own key.
  const music = createMusic(
    createWebPlayer(window.AudioContext, renderLoop, SAMPLE_RATE),
    browserStorage(),
  );
  for (const type of ["pointerdown", "keydown"]) {
    document.addEventListener(type, () => music.unlock(), { once: true });
  }
  preview.setLook(draft.look());
  // The town builds on the first visit. The title screen opens faster.
  let town: TownView | undefined;
  // The shop that is open. A shop room shows the preview scene.
  let shop: ShopId | undefined;
  // Browser tests compare the look in a shop with the look in the town.
  const tagLook = (look: Look): void => {
    viewport.dataset["hair"] = `${look.hairStyle},${look.hairColor}`;
    viewport.dataset["outfit"] = look.outfit;
  };
  const app: AppHandle = mountApp(root, {
    turnBy: (steps) => preview.turnBy(steps),
    look: () => draft.look(),
    choose(category, id) {
      draft.choose(category, id);
      preview.setLook(draft.look());
      return draft.look();
    },
    confirm() {
      const character = draft.confirm();
      store.save(character);
      return character.look;
    },
    confirmed: () => draft.confirmed()?.look,
    hairPrice: (style) => hairPrice(draft.confirmed(), style),
    previewHair(look) {
      preview.setLook(look);
      tagLook(look);
    },
    outfitPrice: (outfit) => outfitPrice(draft.confirmed(), outfit),
    previewOutfit(look) {
      preview.setLook(look);
      tagLook(look);
    },
    wearOutfit(outfit) {
      const character = draft.wear(outfit);
      if (character) {
        store.save(character);
        town?.setLook(character.look);
      }
      return character?.look;
    },
    confirmHair(style, color) {
      const character = draft.restyle(style, color);
      if (character) {
        store.save(character);
        town?.setLook(character.look);
      }
      return character?.look;
    },
    coins: () => draft.confirmed()?.coins ?? 0,
    warning: () => store.warning(),
    resetSave: () => store.reset(),
    muted: () => music.muted(),
    toggleMute() {
      music.setMuted(!music.muted());
      return music.muted();
    },
    enterTown() {
      const character = draft.confirmed();
      if (!character) return;
      town ??= createTownView(...sizeOf(), TOWN, (opened) => {
        shop = opened;
        // The mirror shows the front of the character.
        preview.faceFront();
        app.openRoom(opened);
        setSceneLabel();
      });
      town.setLook(character.look);
      town.setOwned(character.parcels);
      tagLook(character.look);
      const view = new URLSearchParams(window.location.search).get("view");
      town.setOverhead(view === "overhead");
      town.toSquare();
      town.visit(view);
    },
    goToShop: (id) => town?.walkToShop(id),
    leaveRoom() {
      shop = undefined;
      town?.leaveRoom();
      const character = draft.confirmed();
      if (character) {
        preview.setLook(character.look);
        tagLook(character.look);
      }
    },
  });
  const inTown = (): TownView | undefined =>
    app.current() === "town" ? town : undefined;
  const setSceneLabel = (): void => {
    const labels = {
      town: STRINGS.townSceneLabel,
      room:
        shop === "clothes"
          ? STRINGS.wardrobeSceneLabel
          : STRINGS.mirrorSceneLabel,
      title: STRINGS.sceneLabel,
      creator: STRINGS.sceneLabel,
      outfit: STRINGS.sceneLabel,
      confirmed: STRINGS.sceneLabel,
    };
    const label = labels[app.current()];
    viewport.setAttribute("aria-label", label);
  };
  setSceneLabel();

  // Arrow keys move the character in town. The page must not scroll.
  const onKey = (event: KeyboardEvent, down: boolean): void => {
    if (event.key.startsWith("Arrow") && inTown()) {
      event.preventDefault();
      town?.press(event.key, down);
    }
  };
  document.addEventListener("keydown", (event) => onKey(event, true));
  document.addEventListener("keyup", (event) => onKey(event, false));
  window.addEventListener("blur", () => town?.releaseKeys());
  viewport.addEventListener("pointerdown", (event) => {
    const rect = viewport.getBoundingClientRect();
    inTown()?.click(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -(((event.clientY - rect.top) / rect.height) * 2 - 1),
    );
  });

  window.addEventListener("resize", () => {
    preview.resize(...sizeOf());
    town?.resize(...sizeOf());
    renderer.setSize(...sizeOf());
  });

  // Measure 16 frames at a time. Keep the controls at full resolution.
  let walkRatio = fullRatio;
  let frames = 0;
  let elapsed = 0;
  const sample = (delta: number): void => {
    elapsed += delta;
    frames++;
    if (frames < 16) return;
    if (elapsed > frames / 30) walkRatio = Math.max(0.5, walkRatio * 0.75);
    elapsed = 0;
    frames = 0;
  };
  const setResolution = (next: number): void => {
    if (ratio === next) return;
    ratio = next;
    renderer.setPixelRatio(ratio);
  };
  const before = new THREE.Vector3();
  const stepTown = (view: TownView, delta: number): void => {
    before.copy(view.camera.position);
    view.step(delta);
    const moving = !before.equals(view.camera.position);
    if (moving) sample(delta);
    setResolution(moving ? walkRatio : fullRatio);
  };

  // One animation loop drives the whole game.
  let lastTime = 0;
  let frameCount = 0;
  const loop = (time: number): void => {
    const delta = Math.min((time - lastTime) / 1000, 0.1);
    lastTime = time;
    // Browser tests count frames. A frame count does not depend on CI speed.
    frameCount += 1;
    viewport.dataset["frame"] = String(frameCount);
    // A shop room shows the preview scene. The town stands still behind it.
    const active = inTown();
    setSceneLabel();
    if (active) {
      stepTown(active, delta);
      renderer.render(active.scene, active.camera);
      viewport.dataset["pos"] =
        `${active.walker.x.toFixed(1)},${active.walker.z.toFixed(1)}`;
      viewport.dataset["heading"] = active.walker.heading.toFixed(2);
      // The size of the leg swing. It is zero when the character stands.
      viewport.dataset["swing"] = active.gait().swing.toFixed(2);
      // The exact townspeople positions. Browser tests check them against walls.
      // A rounded position can be in a wall when the townsperson is not.
      viewport.dataset["crowd"] = active
        .others()
        .map((o) => `${o.x},${o.z}`)
        .join(";");
      // The end of the click route. It is empty when the walk is over.
      viewport.dataset["target"] = active.target.visible
        ? `${active.target.position.x.toFixed(1)},${active.target.position.z.toFixed(1)}`
        : "";
    } else {
      setResolution(fullRatio);
      preview.step(delta);
      renderer.render(preview.scene, preview.camera);
    }
    viewport.dataset["yaw"] = String(preview.yawDegrees());
    window.requestAnimationFrame(loop);
  };
  window.requestAnimationFrame(loop);
}
