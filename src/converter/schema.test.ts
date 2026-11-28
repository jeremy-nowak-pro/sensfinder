import { describe, expect, it } from "vitest";
import { parseGames } from "./schema";
import gamesJson from "./games.json";

const valid = {
  id: "cs2",
  name: "Counter-Strike 2",
  engine: "Source 2",
  yaw: 0.022,
  source: "m_yaw",
  verified: true,
  aims: [],
};

describe("games.json", () => {
  it("passes validation", () => {
    expect(() => parseGames(gamesJson)).not.toThrow();
  });

  it("keeps the reference values", () => {
    const games = parseGames(gamesJson);
    expect(games.find((g) => g.id === "cs2")).toMatchObject({ yaw: 0.022, verified: true });
    expect(games.find((g) => g.id === "abi")).toMatchObject({ yaw: 0.102375, verified: false });
  });
});

describe("parseGames", () => {
  it("accepts a minimal valid game", () => {
    expect(parseGames([valid])).toEqual([valid]);
  });

  it.each([
    ["empty list", []],
    ["not an array", { games: [] }],
    ["zero yaw", [{ ...valid, yaw: 0 }]],
    ["negative yaw", [{ ...valid, yaw: -0.022 }]],
    ["string yaw", [{ ...valid, yaw: "0.022" }]],
    ["absurd yaw", [{ ...valid, yaw: 1000 }]],
    ["missing source", [{ ...valid, source: "" }]],
    ["bad id", [{ ...valid, id: "CS 2" }]],
    ["unknown field", [{ ...valid, extra: 1 }]],
    ["missing verified", [{ ...valid, verified: undefined }]],
    ["duplicate id", [valid, { ...valid, name: "Copy" }]],
  ])("rejects %s", (_label, data) => {
    expect(() => parseGames(data)).toThrow(/Invalid games.json/);
  });
});

describe("parseGames — aims", () => {
  const hipFov = { fov: 90, fovType: "horizontal", aspectRatio: 4 / 3 };
  const aim = {
    id: "awp-1",
    name: "AWP — zoom 1",
    fov: 40,
    fovType: "horizontal",
    aspectRatio: 4 / 3,
    scaling: "fov_linear",
    setting: "zoom_sensitivity_ratio",
    source: "test",
    verified: false,
  };
  const withAims = { ...valid, hipFov, aims: [aim] };

  it("accepts a game with hipFov and aims", () => {
    expect(parseGames([withAims])).toEqual([withAims]);
  });

  it.each([
    ["aims without hipFov", [{ ...valid, aims: [aim] }]],
    ["zero aim FOV", [{ ...withAims, aims: [{ ...aim, fov: 0 }] }]],
    ["FOV ≥ 180", [{ ...withAims, aims: [{ ...aim, fov: 180 }] }]],
    ["unknown fovType", [{ ...withAims, aims: [{ ...aim, fovType: "diagonal" }] }]],
    ["unknown scaling", [{ ...withAims, aims: [{ ...aim, scaling: "magic" }] }]],
    ["absurd aspect ratio", [{ ...withAims, hipFov: { ...hipFov, aspectRatio: 10 } }]],
    ["fov_linear in another frame", [{ ...withAims, aims: [{ ...aim, fovType: "vertical" }] }]],
    ["duplicate aim id", [{ ...withAims, aims: [aim, { ...aim, name: "Copy" }] }]],
    ["missing setting", [{ ...withAims, aims: [{ ...aim, setting: "" }] }]],
  ])("rejects %s", (_label, data) => {
    expect(() => parseGames(data)).toThrow(/Invalid games.json/);
  });

  it("keeps ABI without aims (no reliable data)", () => {
    expect(parseGames(gamesJson).find((g) => g.id === "abi")?.aims).toEqual([]);
  });
});
