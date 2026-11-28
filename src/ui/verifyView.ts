import { applyMouseDelta, INTERNAL_YAW, lockPointer, onLockedMove, type Look } from "../aimtest/input";
import { createAimScene, type AimScene } from "../aimtest/scene";
import { cmPer360, parseDpi, parseSens } from "../converter/converter";
import { el } from "./dom";
import { formatCm } from "./format";

const angleFormat = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const fpsFormat = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

export interface TabView {
  element: HTMLElement;
  activate(): void;
  deactivate(): void;
}

function input(id: string, value: string): HTMLInputElement {
  return el("input", { id, type: "text", inputMode: "decimal", autocomplete: "off", spellcheck: false, value });
}

export function verifyView(): TabView {
  const sensInput = input("verify-sens", "1");
  const dpiInput = input("verify-dpi", "800");
  const expected = el("p", { className: "result-cm" });
  const formError = el("p", { className: "field-error" });
  const debugToggle = el("input", { id: "verify-debug", type: "checkbox" });

  const canvas = el("canvas", { className: "aim-canvas" });
  const angle = el("span", { textContent: "0,0°" });
  const turns = el("span", { textContent: "0,00 tour" });
  const rawStatus = el("span");
  const fps = el("span", { className: "hud-fps" });
  const message = el("p", { className: "overlay-message" });
  const startButton = el("button", { type: "button", className: "button", textContent: "Cliquer pour commencer" });
  const fallbackButton = el("button", {
    type: "button",
    className: "button button-secondary",
    textContent: "Continuer sans mouvement brut",
  });
  fallbackButton.hidden = true;
  const overlay = el("div", { className: "aim-overlay" }, [message, startButton, fallbackButton]);

  const stage = el("div", { className: "aim-stage" }, [
    canvas,
    el("div", { className: "crosshair" }),
    el("div", { className: "hud" }, [angle, turns, rawStatus, fps]),
    overlay,
  ]);

  let look: Look = { yaw: 0, pitch: 0 };
  let sens: number | null = 1;
  let scene: AimScene | null = null;
  let unsubscribeMove: (() => void) | null = null;

  function readSettings(): void {
    const sensResult = parseSens(sensInput.value);
    const dpiResult = parseDpi(dpiInput.value);
    sens = sensResult.ok ? sensResult.value : null;
    const errors = [sensResult, dpiResult].flatMap((r) => (r.ok ? [] : [r.error]));
    formError.textContent = errors.join(" ");
    expected.textContent =
      sensResult.ok && dpiResult.ok
        ? `Tour complet attendu : ${formatCm(cmPer360(INTERNAL_YAW, sensResult.value, dpiResult.value))}`
        : "";
    startButton.disabled = sens === null;
  }

  function updateHud(): void {
    angle.textContent = `${angleFormat.format(look.yaw)}°`;
    const t = look.yaw / 360;
    turns.textContent = `${t.toFixed(2).replace(".", ",")} tour${Math.abs(t) >= 2 ? "s" : ""}`;
  }

  function reset(): void {
    look = { yaw: 0, pitch: 0 };
    scene?.setLook(look);
    updateHud();
  }

  async function start(allowAdjusted: boolean): Promise<void> {
    readSettings();
    if (sens === null) return;
    const result = await lockPointer(canvas, allowAdjusted);
    if (!result.ok) {
      message.textContent = result.message;
      fallbackButton.hidden = result.reason !== "unsupported";
      return;
    }
    message.textContent = "";
    fallbackButton.hidden = true;
    rawStatus.textContent = result.raw ? "Mouvement brut : actif" : "Mouvement brut : INACTIF";
    rawStatus.className = result.raw ? "" : "hud-warning";
  }

  function onLockChange(): void {
    const locked = document.pointerLockElement === canvas;
    overlay.hidden = locked;
    if (!locked) startButton.textContent = "Cliquer pour reprendre";
  }

  function onKey(event: KeyboardEvent): void {
    if (event.key === "r" || event.key === "R") reset();
  }

  sensInput.addEventListener("input", readSettings);
  dpiInput.addEventListener("input", readSettings);
  debugToggle.addEventListener("change", () => {
    fps.hidden = !debugToggle.checked;
  });
  startButton.addEventListener("click", () => void start(false));
  fallbackButton.addEventListener("click", () => void start(true));
  fps.hidden = true;
  readSettings();
  updateHud();

  const element = el("section", { className: "panel" }, [
    el("h2", { textContent: "Vérification du cm/360" }),
    el("p", {
      className: "help",
      textContent:
        "Clique dans la scène, place le viseur sur le pilier rouge, puis déplace ta souris de la distance attendue " +
        "(mesure-la sur ton tapis). Si tout est correct, tu reviens exactement sur le pilier rouge après un tour. " +
        "R : remettre à zéro. Échap : libérer la souris.",
    }),
    el("div", { className: "form-row" }, [
      el("div", { className: "field" }, [
        el("label", { htmlFor: "verify-sens", textContent: "Sensibilité (échelle CS2)" }),
        sensInput,
      ]),
      el("div", { className: "field" }, [el("label", { htmlFor: "verify-dpi", textContent: "DPI" }), dpiInput]),
      el("label", { className: "checkbox", htmlFor: "verify-debug" }, [debugToggle, el("span", { textContent: "Debug (fps)" })]),
    ]),
    formError,
    expected,
    stage,
  ]);

  return {
    element,
    activate() {
      if (!scene) scene = createAimScene(canvas);
      scene.setLook(look);
      scene.start((value) => {
        fps.textContent = `${fpsFormat.format(value)} fps`;
      });
      unsubscribeMove = onLockedMove(canvas, (dx, dy) => {
        if (sens === null) return;
        look = applyMouseDelta(look, dx, dy, sens);
        scene?.setLook(look);
        updateHud();
      });
      document.addEventListener("pointerlockchange", onLockChange);
      document.addEventListener("keydown", onKey);
    },
    deactivate() {
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      scene?.stop();
      unsubscribeMove?.();
      unsubscribeMove = null;
      document.removeEventListener("pointerlockchange", onLockChange);
      document.removeEventListener("keydown", onKey);
    },
  };
}
