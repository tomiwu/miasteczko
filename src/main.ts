import * as THREE from "three";
import { createTestScene } from "./scene";
import { STRINGS } from "./strings";
import "./style.css";

const titleElement = document.getElementById("title");
if (titleElement) {
  titleElement.textContent = STRINGS.appTitle;
}

const viewport = document.getElementById("viewport");
if (viewport) {
  const width = viewport.clientWidth || window.innerWidth;
  const height = viewport.clientHeight || window.innerHeight;
  const handle = createTestScene(width, height);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(width, height);
  viewport.appendChild(renderer.domElement);

  const renderFrame = (): void => {
    handle.step(1 / 60);
    renderer.render(handle.scene, handle.camera);
  };

  renderFrame();

  const onResize = (): void => {
    const nextWidth = viewport.clientWidth || window.innerWidth;
    const nextHeight = viewport.clientHeight || window.innerHeight;
    handle.resize(nextWidth, nextHeight);
    renderer.setSize(nextWidth, nextHeight);
    renderer.render(handle.scene, handle.camera);
  };

  window.addEventListener("resize", onResize);

  const loop = (): void => {
    renderFrame();
    window.requestAnimationFrame(loop);
  };
  window.requestAnimationFrame(loop);
}
