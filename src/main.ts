import * as THREE from "three";
import { mountApp } from "./app";
import { createDraft } from "./draft";
import { createPreview } from "./preview";
import { STRINGS } from "./strings";
import "./style.css";

const root = document.getElementById("app");
const viewport = document.getElementById("viewport");
if (root && viewport) {
  viewport.setAttribute("aria-label", STRINGS.sceneLabel);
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
  // The draft is a preview. Nothing is confirmed or saved yet.
  const draft = createDraft();
  mountApp(root, {
    turnBy: (steps) => preview.turnBy(steps),
    look: () => draft.look(),
    choose(category, id) {
      draft.choose(category, id);
      preview.setLook(draft.look());
      return draft.look();
    },
  });

  window.addEventListener("resize", () => {
    preview.resize(...sizeOf());
    renderer.setSize(...sizeOf());
  });

  // One animation loop drives the whole game.
  let lastTime = 0;
  const loop = (time: number): void => {
    preview.step(Math.min((time - lastTime) / 1000, 0.1));
    lastTime = time;
    renderer.render(preview.scene, preview.camera);
    viewport.dataset.yaw = String(preview.yawDegrees());
    window.requestAnimationFrame(loop);
  };
  window.requestAnimationFrame(loop);
}
