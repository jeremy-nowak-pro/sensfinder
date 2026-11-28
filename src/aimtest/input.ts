// Raw mouse capture through the Pointer Lock API.
// The pure helpers at the top are unit-tested; lockPointer() needs a real DOM.

/** Internal yaw of the aim test, in degrees per count at sensitivity 1 (CS2 scale). */
export const INTERNAL_YAW = 0.022;
export const PITCH_LIMIT = 89;

/** Camera orientation in degrees. yaw is unwrapped (720 = two turns right); pitch > 0 looks up. */
export interface Look {
  yaw: number;
  pitch: number;
}

export function countsToDegrees(counts: number, sens: number, yaw: number = INTERNAL_YAW): number {
  return counts * sens * yaw;
}

/** Applies a mouse delta (movementX/Y, in counts) to the camera orientation. */
export function applyMouseDelta(look: Look, dx: number, dy: number, sens: number, yaw: number = INTERNAL_YAW): Look {
  const pitch = look.pitch - countsToDegrees(dy, sens, yaw);
  return {
    yaw: look.yaw + countsToDegrees(dx, sens, yaw),
    pitch: Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pitch)),
  };
}

export type LockResult =
  | { ok: true; raw: boolean }
  | { ok: false; reason: "unsupported" | "error"; message: string };

/**
 * Locks the pointer on the element. Asks for unadjusted (raw) movement, which bypasses
 * Windows pointer acceleration. If raw movement is unsupported, fails with "unsupported"
 * unless allowAdjusted is true, in which case it falls back to a normal lock.
 */
export async function lockPointer(element: HTMLElement, allowAdjusted: boolean): Promise<LockResult> {
  try {
    await element.requestPointerLock({ unadjustedMovement: true });
    return { ok: true, raw: true };
  } catch (err) {
    const name = err instanceof DOMException ? err.name : "";
    if (name !== "NotSupportedError") {
      // Most common case: re-locking too soon after Esc; Chromium needs about a second.
      return { ok: false, reason: "error", message: "Impossible de capturer la souris. Réessaie dans une seconde." };
    }
    if (!allowAdjusted) {
      return {
        ok: false,
        reason: "unsupported",
        message:
          "Le mouvement brut de la souris n'est pas disponible sur ce système. Les mesures seront faussées si " +
          "« Améliorer la précision du pointeur » est activé dans Windows.",
      };
    }
  }
  try {
    await element.requestPointerLock();
    return { ok: true, raw: false };
  } catch {
    return { ok: false, reason: "error", message: "Impossible de capturer la souris. Réessaie dans une seconde." };
  }
}

/**
 * Subscribes to mouse movement while the pointer is locked on the element.
 * Uses pointerrawupdate when available (lower latency), mousemove otherwise; never both.
 */
export function onLockedMove(element: HTMLElement, handler: (dx: number, dy: number) => void): () => void {
  const type = "onpointerrawupdate" in window ? "pointerrawupdate" : "mousemove";
  const listener = (event: Event): void => {
    if (document.pointerLockElement !== element) return;
    const { movementX, movementY } = event as MouseEvent;
    handler(movementX, movementY);
  };
  document.addEventListener(type, listener);
  return () => document.removeEventListener(type, listener);
}
