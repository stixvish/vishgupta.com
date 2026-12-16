import { z } from "zod";

export const ApiError = z.object({
  error: z.string(),
});

export type ApiError = z.infer<typeof ApiError>;
