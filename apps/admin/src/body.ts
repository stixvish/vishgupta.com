import { z } from "zod";
import { error } from "./respond.ts";

// a small json body checked against a schema, or the response that refuses it.
// requiring json keeps other sites out: a browser won't send it cross-site without asking first
export async function readBody<T extends z.ZodType>(
  request: Request,
  schema: T,
  maxChars: number,
): Promise<{ value: z.output<T> } | { refused: Response }> {
  const type = request.headers.get("Content-Type")?.split(";")[0]?.trim();
  if (type !== "application/json") {
    return { refused: error(415, "send json") };
  }
  const text = await request.text();
  if (text.length > maxChars) {
    return { refused: error(413, "the body is too large") };
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { refused: error(400, "the body isn't valid json") };
  }
  const result = schema.safeParse(value);
  if (!result.success) {
    return { refused: error(400, z.prettifyError(result.error)) };
  }
  return { value: result.data };
}
