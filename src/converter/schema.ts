import { z } from "zod";

// Yaw = degrees turned per mouse count at sensitivity 1. Real games sit
// roughly between 0.001 and 1; anything outside is a data-entry error.
export const YAW_MIN = 0.0001;
export const YAW_MAX = 10;

const id = z.string().regex(/^[a-z0-9-]+$/, "id must be lowercase letters, digits or dashes");

const fovFields = {
  fov: z.number().gt(0).lt(180),
  fovType: z.enum(["horizontal", "vertical"]),
  aspectRatio: z.number().min(0.5).max(4),
};

export const FovSpecSchema = z.strictObject(fovFields);

export const AimSchema = z.strictObject({
  id,
  name: z.string().trim().min(1),
  ...fovFields,
  scaling: z.enum(["multiplier", "fov_linear"]),
  /** Name of the in-game setting the converted value goes into. */
  setting: z.string().trim().min(1),
  source: z.string().trim().min(1),
  verified: z.boolean(),
});

export const GameSchema = z
  .strictObject({
    id,
    name: z.string().trim().min(1),
    engine: z.string().trim().min(1),
    yaw: z.number().min(YAW_MIN).max(YAW_MAX),
    source: z.string().trim().min(1),
    verified: z.boolean(),
    /** Hipfire FOV; required as soon as the game has aims. */
    hipFov: FovSpecSchema.optional(),
    /** Empty when aim FOVs or scaling are not reliably known: aim conversion stays disabled. */
    aims: z.array(AimSchema),
  })
  .superRefine((game, ctx) => {
    if (game.aims.length > 0 && !game.hipFov) {
      ctx.addIssue({ code: "custom", message: "hipFov is required when aims are defined", path: ["hipFov"] });
    }
    const seen = new Set<string>();
    for (const [i, aim] of game.aims.entries()) {
      if (seen.has(aim.id)) {
        ctx.addIssue({ code: "custom", message: `duplicate aim id "${aim.id}"`, path: ["aims", i, "id"] });
      }
      seen.add(aim.id);
      // fov_linear divides nominal FOV values, so both must be expressed in the same frame.
      const hip = game.hipFov;
      if (aim.scaling === "fov_linear" && hip && (aim.fovType !== hip.fovType || aim.aspectRatio !== hip.aspectRatio)) {
        ctx.addIssue({
          code: "custom",
          message: "fov_linear aims must use the same fovType and aspectRatio as hipFov",
          path: ["aims", i],
        });
      }
    }
  });

export const GamesSchema = z
  .array(GameSchema)
  .min(1)
  .superRefine((games, ctx) => {
    const seen = new Set<string>();
    for (const [i, game] of games.entries()) {
      if (seen.has(game.id)) {
        ctx.addIssue({ code: "custom", message: `duplicate game id "${game.id}"`, path: [i, "id"] });
      }
      seen.add(game.id);
    }
  });

export type Game = z.infer<typeof GameSchema>;
export type Aim = z.infer<typeof AimSchema>;

/** Validates raw game data; throws with a readable message on bad data. */
export function parseGames(raw: unknown): Game[] {
  const result = GamesSchema.safeParse(raw);
  if (!result.success) {
    throw new Error(`Invalid games.json:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
