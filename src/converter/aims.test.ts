import { describe, expect, it } from "vitest";
import { aimSettingValue, convertAim, mdmMultiplier, toHorizontalFov, type FovSpec } from "./aims";
import { parseGames } from "./schema";
import gamesJson from "./games.json";

const R4_3 = 4 / 3;
const R16_9 = 16 / 9;
const h = (fov: number, aspectRatio = R4_3): FovSpec => ({ fov, fovType: "horizontal", aspectRatio });

const cs2 = parseGames(gamesJson).find((g) => g.id === "cs2");
if (!cs2?.hipFov) throw new Error("cs2 hipFov missing");
const cs2Hip = cs2.hipFov;
const cs2Aim = (id: string) => {
  const aim = cs2.aims.find((a) => a.id === id);
  if (!aim) throw new Error(`missing aim ${id}`);
  return aim;
};

describe("toHorizontalFov", () => {
  it("CS2 90° (4:3) is ≈ 106.26° on 16:9", () => {
    expect(toHorizontalFov(h(90), R16_9)).toBeCloseTo(106.26, 2);
  });

  it("is the identity on the reference aspect ratio", () => {
    expect(toHorizontalFov(h(73), R4_3)).toBeCloseTo(73, 10);
  });

  it("converts vertical FOV to horizontal", () => {
    // 59° vertical on 16:9 ≈ 90° horizontal
    expect(toHorizontalFov({ fov: 58.7155, fovType: "vertical", aspectRatio: R16_9 }, R16_9)).toBeCloseTo(90, 3);
  });
});

describe("mdmMultiplier", () => {
  it("0 % is the tan ratio", () => {
    expect(mdmMultiplier(90, 40, 0)).toBeCloseTo(Math.tan((20 * Math.PI) / 180), 10);
  });

  it("100 % is the linear ratio of half-angles", () => {
    expect(mdmMultiplier(90, 40, 1)).toBeCloseTo(20 / 45, 10);
  });

  it("is 1 when FOVs are equal", () => {
    for (const c of [0, 0.5625, 0.75, 1]) expect(mdmMultiplier(103, 103, c)).toBeCloseTo(1, 12);
  });

  it("increases with c when zooming in", () => {
    const values = [0, 0.5625, 0.75, 1].map((c) => mdmMultiplier(106.26, 51.78, c));
    for (let i = 1; i < values.length; i++) expect(values[i]).toBeGreaterThan(values[i - 1] ?? Infinity);
  });
});

describe("aimSettingValue", () => {
  it("multiplier scaling returns the MDM multiplier", () => {
    expect(aimSettingValue({ ...h(40), scaling: "multiplier" }, h(90), 0.42)).toBe(0.42);
  });

  it("fov_linear divides out the game's own FOV ratio", () => {
    expect(aimSettingValue({ ...h(40), scaling: "fov_linear" }, h(90), 0.4)).toBeCloseTo(0.9, 12);
  });
});

describe("CS2 zoom_sensitivity_ratio", () => {
  it("AWP zoom 1 at MDM 0 % ≈ 0.818933 (known community value)", () => {
    expect(convertAim(cs2Hip, cs2Aim("awp-1"), 0, R16_9)).toBeCloseTo(0.818933, 5);
  });

  it("AWP zoom 2 at MDM 0 % ≈ 0.7874", () => {
    expect(convertAim(cs2Hip, cs2Aim("awp-2"), 0, R16_9)).toBeCloseTo(0.787398, 5);
  });

  it("SSG 08 zoom 2 at MDM 0 % ≈ 0.7899", () => {
    expect(convertAim(cs2Hip, cs2Aim("ssg08-2"), 0, R16_9)).toBeCloseTo(0.789914, 5);
  });

  it("MDM 0 % does not depend on the screen format", () => {
    const a = convertAim(cs2Hip, cs2Aim("awp-1"), 0, R16_9);
    const b = convertAim(cs2Hip, cs2Aim("awp-1"), 0, R4_3);
    expect(a).toBeCloseTo(b, 12);
  });

  it("MDM 100 % on a 4:3 screen gives the default ratio 1.0", () => {
    expect(convertAim(cs2Hip, cs2Aim("awp-1"), 1, R4_3)).toBeCloseTo(1, 12);
  });

  it("MDM 100 % on 16:9 differs from 4:3", () => {
    expect(convertAim(cs2Hip, cs2Aim("awp-1"), 1, R16_9)).toBeCloseTo(1.0965, 3);
  });
});
