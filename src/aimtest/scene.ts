import {
  BoxGeometry,
  Color,
  GridHelper,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from "three";
import type { Look } from "./input";

const RAD = Math.PI / 180;

/** CS2 hipfire: 90° horizontal at 4:3, i.e. ≈ 73.74° vertical, widened Hor+ on wider screens. */
export const VERTICAL_FOV = (2 * Math.atan(Math.tan(45 * RAD) / (4 / 3))) / RAD;

const PILLAR_DISTANCE = 30;
const PILLAR_STEP_DEG = 30;

export interface AimScene {
  setLook(look: Look): void;
  /** Starts the render loop; onFps is called about twice per second. */
  start(onFps?: (fps: number) => void): void;
  stop(): void;
  dispose(): void;
}

/** Builds a deliberately minimal scene (unlit materials, no shadows) to stay well above 144 fps. */
function buildWorld(scene: Scene): void {
  scene.background = new Color(0x15181c);
  scene.add(new GridHelper(200, 100, 0x3a414b, 0x252a31));

  const geometry = new BoxGeometry(1, 6, 1);
  const materials = {
    start: new MeshBasicMaterial({ color: 0xff4d4d }),
    quarter: new MeshBasicMaterial({ color: 0x4fb3ff }),
    other: new MeshBasicMaterial({ color: 0x59606b }),
  };
  for (let deg = 0; deg < 360; deg += PILLAR_STEP_DEG) {
    const material = deg === 0 ? materials.start : deg % 90 === 0 ? materials.quarter : materials.other;
    const pillar = new Mesh(geometry, material);
    // Yaw 0 looks down -Z; positive yaw turns right (clockwise seen from above).
    pillar.position.set(Math.sin(deg * RAD) * PILLAR_DISTANCE, 3, -Math.cos(deg * RAD) * PILLAR_DISTANCE);
    scene.add(pillar);
  }
}

export function createAimScene(canvas: HTMLCanvasElement): AimScene {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new Scene();
  buildWorld(scene);

  const camera = new PerspectiveCamera(VERTICAL_FOV, 16 / 9, 0.1, 500);
  camera.position.set(0, 1.7, 0);
  camera.rotation.order = "YXZ";

  const resize = (): void => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (width === 0 || height === 0) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  let frameId = 0;
  let frames = 0;
  let windowStart = 0;

  return {
    setLook(look) {
      camera.rotation.y = -look.yaw * RAD;
      camera.rotation.x = look.pitch * RAD;
    },
    start(onFps) {
      if (frameId !== 0) return;
      windowStart = performance.now();
      frames = 0;
      const loop = (now: number): void => {
        renderer.render(scene, camera);
        frames++;
        if (onFps && now - windowStart >= 500) {
          onFps((frames * 1000) / (now - windowStart));
          frames = 0;
          windowStart = now;
        }
        frameId = requestAnimationFrame(loop);
      };
      frameId = requestAnimationFrame(loop);
    },
    stop() {
      cancelAnimationFrame(frameId);
      frameId = 0;
    },
    dispose() {
      this.stop();
      observer.disconnect();
      renderer.dispose();
    },
  };
}
