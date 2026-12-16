import { z } from "zod";

export const APIError = z.object({
  error: z.string(),
});

export type APIError = z.infer<typeof APIError>;
