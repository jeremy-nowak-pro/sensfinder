import { describe, expect, it } from "vitest";
import { cmPer360 } from "../converter/converter";
import { applyMouseDelta, countsToDegrees, INTERNAL_YAW, PITCH_LIMIT } from "./input";

describe("countsToDegrees", () => {
  it("uses the CS2 yaw by default", () => {
    expect(countsToDegrees(1, 1)).toBe(0.022);
  });

  it("one full turn = 360 / (sens × yaw) counts", () => {
    const sens = 1.5;
    expect(countsToDegrees(360 / (sens * INTERNAL_YAW), sens)).toBeCloseTo(360, 10);
  });

  it("matches the converter's cm/360 at a given DPI", () => {
    const sens = 1;
    const dpi = 800;
    const countsPerTurn = (cmPer360(INTERNAL_YAW, sens, dpi) / 2.54) * dpi;
    expect(countsToDegrees(countsPerTurn, sens)).toBeCloseTo(360, 8);
  });
});

describe("applyMouseDelta", () => {
  const origin = { yaw: 0, pitch: 0 };

  it("moving right increases yaw, moving down lowers pitch", () => {
    const look = applyMouseDelta(origin, 100, 100, 1);
    expect(look.yaw).toBeCloseTo(2.2, 10);
    expect(look.pitch).toBeCloseTo(-2.2, 10);
  });

  it("keeps yaw unwrapped past 360°", () => {
    let look = origin;
    for (let i = 0; i < 3; i++) look = applyMouseDelta(look, 360 / INTERNAL_YAW, 0, 1);
    expect(look.yaw).toBeCloseTo(1080, 8);
  });

  it("clamps pitch", () => {
    expect(applyMouseDelta(origin, 0, -1e6, 1).pitch).toBe(PITCH_LIMIT);
    expect(applyMouseDelta(origin, 0, 1e6, 1).pitch).toBe(-PITCH_LIMIT);
  });

  it("does not mutate its input", () => {
    const look = { yaw: 10, pitch: 5 };
    applyMouseDelta(look, 50, 50, 1);
    expect(look).toEqual({ yaw: 10, pitch: 5 });
  });
});
