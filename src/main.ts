import * as THREE from "three";
import { createMusic, createWebPlayer } from "./audio/music";
import { SAMPLE_RATE, renderLoop } from "./audio/loop";
import { mountApp, type AppHandle } from "./app";
import { createDraft } from "./draft";
import { createPreview } from "./preview";
import { browserStorage, createSaveStore } from "./save/store";
import { hairPrice } from "./logic/salon";
import { TOWN } from "./logic/townMap";
import { createTownView, type TownView } from "./render/townView";
import type { Look } from "./choices";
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
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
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
  // True while the salon mirror is open. The mirror shows the preview scene.
  let mirror = false;
  // Browser tests compare the hair in the mirror with the hair in the town.
  const tagHair = (look: Look): void => {
    viewport.dataset["hair"] = `${look.hairStyle},${look.hairColor}`;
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
      tagHair(look);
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
      town ??= createTownView(...sizeOf(), TOWN, (shop) => {
        mirror = shop === "salon";
        // The mirror shows the front of the character.
        preview.faceFront();
        app.openRoom(shop);
        setSceneLabel();
      });
      town.setLook(character.look);
      tagHair(character.look);
      const view = new URLSearchParams(window.location.search).get("view");
      town.setOverhead(view === "overhead");
      town.toSquare();
      town.visit(view);
    },
    leaveRoom() {
      mirror = false;
      town?.leaveRoom();
      const character = draft.confirmed();
      if (character) {
        preview.setLook(character.look);
        tagHair(character.look);
      }
    },
  });
  const inTown = (): TownView | undefined =>
    app.current() === "town" ? town : undefined;
  // The town view that draws now. The mirror and the other screens use the preview.
  const activeTown = (): TownView | undefined =>
    inTown() ?? (app.current() === "room" && !mirror ? town : undefined);
  const setSceneLabel = (): void => {
    const labels = {
      town: STRINGS.townSceneLabel,
      room: mirror ? STRINGS.mirrorSceneLabel : STRINGS.roomSceneLabel,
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

  // One animation loop drives the whole game.
  let lastTime = 0;
  let frameCount = 0;
  const loop = (time: number): void => {
    const delta = Math.min((time - lastTime) / 1000, 0.1);
    lastTime = time;
    // Browser tests count frames. A frame count does not depend on CI speed.
    frameCount += 1;
    viewport.dataset["frame"] = String(frameCount);
    // The town is drawn behind a room. It does not move while a room is open.
    const active = activeTown();
    setSceneLabel();
    if (active) {
      active.step(delta);
      renderer.render(active.scene, active.camera);
      viewport.dataset["pos"] =
        `${active.walker.x.toFixed(1)},${active.walker.z.toFixed(1)}`;
      viewport.dataset["heading"] = active.walker.heading.toFixed(2);
      // The end of the click route. It is empty when the walk is over.
      viewport.dataset["target"] = active.target.visible
        ? `${active.target.position.x.toFixed(1)},${active.target.position.z.toFixed(1)}`
        : "";
    } else {
      preview.step(delta);
      renderer.render(preview.scene, preview.camera);
    }
    viewport.dataset["yaw"] = String(preview.yawDegrees());
    window.requestAnimationFrame(loop);
  };
  window.requestAnimationFrame(loop);
}
