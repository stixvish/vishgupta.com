import { STATUS_KEY, StoredStatus } from "@vishgupta/shared";
import { z } from "zod";
import { readBody } from "../body.ts";
import { json } from "../respond.ts";
import { readStored } from "../store.ts";
import { nextStatus, presenceFor } from "./focus.ts";

// what the shortcut sends: the current focus's name; with no focus on, shortcuts may send "", null or nothing
const Report = z.object({
  focus: z.string().max(64).nullish(),
});

export async function putStatus(request: Request, env: Env): Promise<Response> {
  const body = await readBody(request, Report, 1_000);
  if ("refused" in body) {
    return body.refused;
  }
  const focus = body.value.focus ?? "";
  const { presence, known } = presenceFor(focus);
  if (!known) {
    // only i can read these logs; it's the hint to map a focus i've just created
    console.warn(`status: no mapping for the "${focus}" focus; showing away`);
  }
  const stored = await readStored(env.CONTENT, STATUS_KEY, StoredStatus);
  // a broken value is just replaced; the next report is the truth anyway
  const previous = stored.status === "found" ? stored.value : undefined;
  const next = nextStatus(previous, presence, new Date());
  await env.CONTENT.put(STATUS_KEY, JSON.stringify(next));
  return json(next);
}
