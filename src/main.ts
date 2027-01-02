import * as THREE from "three";
import { mountApp, type AppHandle } from "./app";
import { createDraft } from "./draft";
import { createPreview } from "./preview";
import { TOWN } from "./logic/townMap";
import { createTownView, type TownView } from "./render/townView";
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
  const draft = createDraft();
  // The town builds on the first visit. The title screen opens faster.
  let town: TownView | undefined;
  const app: AppHandle = mountApp(root, {
    turnBy: (steps) => preview.turnBy(steps),
    look: () => draft.look(),
    choose(category, id) {
      draft.choose(category, id);
      preview.setLook(draft.look());
      return draft.look();
    },
    confirm: () => draft.confirm().look,
    enterTown() {
      const character = draft.confirmed();
      if (!character) return;
      town ??= createTownView(...sizeOf(), TOWN, (shop) => {
        app.openRoom(shop);
        setSceneLabel();
      });
      town.setLook(character.look);
      const view = new URLSearchParams(window.location.search).get("view");
      town.setOverhead(view === "overhead");
      town.toSquare();
      town.visit(view);
    },
    leaveRoom: () => town?.leaveRoom(),
  });
  const inTown = (): TownView | undefined =>
    app.current() === "town" ? town : undefined;
  const setSceneLabel = (): void => {
    const labels = {
      town: STRINGS.townSceneLabel,
      room: STRINGS.roomSceneLabel,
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
  const loop = (time: number): void => {
    const delta = Math.min((time - lastTime) / 1000, 0.1);
    lastTime = time;
    // The town is drawn behind a room. It does not move while a room is open.
    const active = inTown() ?? (app.current() === "room" ? town : undefined);
    setSceneLabel();
    if (active) {
      stepTown(active, delta);
      renderer.render(active.scene, active.camera);
      viewport.dataset["pos"] =
        `${active.walker.x.toFixed(1)},${active.walker.z.toFixed(1)}`;
      viewport.dataset["heading"] = active.walker.heading.toFixed(2);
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
