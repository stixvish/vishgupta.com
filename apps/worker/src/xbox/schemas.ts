import { z } from "zod";

// every openxbl response wraps its data as { content, code }
function envelope<T extends z.ZodType>(content: T) {
  return z.object({ content });
}

const ProfileUser = z.object({
  // a list of { id, value } pairs, like Gamertag or GameDisplayPicRaw
  settings: z.array(z.object({ id: z.string(), value: z.string() })),
});

export const Account = envelope(
  z.object({
    // at least one user: the first is required, any more are allowed
    profileUsers: z.tuple([ProfileUser], ProfileUser),
  }),
);
export type AccountSettings = z.infer<
  typeof Account
>["content"]["profileUsers"][number]["settings"];

export const Presence = envelope(
  z.object({
    state: z.string(),
    // absent while offline
    devices: z
      .array(
        z.object({
          titles: z.array(
            z.object({
              id: z.string(),
              name: z.string(),
              placement: z.string(),
            }),
          ),
        }),
      )
      .default([]),
  }),
);
export type Presence = z.infer<typeof Presence>["content"];

export const TitleHistory = envelope(
  z.object({
    titles: z.array(
      z.object({
        titleId: z.string(),
        name: z.string(),
        type: z.string(),
        // http, not https; the mapping upgrades it
        displayImage: z.string().nullable(),
        titleHistory: z.object({
          lastTimePlayed: z.iso.datetime(),
          visible: z.boolean(),
        }),
      }),
    ),
  }),
);
export type Titles = z.infer<typeof TitleHistory>["content"]["titles"];
