import { z } from "zod";

export type Stored<T> =
  { status: "found"; value: T } | { status: "missing" } | { status: "broken" };

// a kv value read through its schema; every way it can be wrong gets its own log
export async function readStored<T extends z.ZodType>(
  env: Env,
  key: string,
  schema: T,
): Promise<Stored<z.output<T>>> {
  const text = await env.CONTENT.get(key);
  if (text === null) {
    return { status: "missing" };
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (err) {
    console.error(`"${key}" is not valid json`, err);
    return { status: "broken" };
  }
  const result = schema.safeParse(value);
  if (!result.success) {
    console.error(`"${key}" doesn't match the schema:\n${z.prettifyError(result.error)}`);
    return { status: "broken" };
  }
  return { status: "found", value: result.data };
}
