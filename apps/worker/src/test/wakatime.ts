import type { Stats } from "../wakatime/schemas.ts";

export function statsBody(overrides: Partial<Stats["data"]> = {}) {
  return {
    data: {
      total_seconds: 61_939.966,
      daily_average: 10_323,
      is_up_to_date: true,
      languages: [
        { name: "Python", total_seconds: 31_058.085, percent: 49.27 },
        { name: "TypeScript", total_seconds: 10_000, percent: 16.14 },
      ],
      ...overrides,
    },
  };
}

export function summariesBody(dates: string[]) {
  return {
    data: dates.map((date, i) => ({
      grand_total: { total_seconds: i * 600 },
      range: { date },
    })),
  };
}

export function userBody(lastHeartbeatAt: string | null) {
  return { data: { last_heartbeat_at: lastHeartbeatAt } };
}

// consecutive calendar dates ending at `end`, oldest first
export function lastDays(count: number, end = "2026-12-16"): string[] {
  const endTime = Date.parse(`${end}T00:00:00Z`);
  return Array.from({ length: count }, (_, i) =>
    new Date(endTime - (count - 1 - i) * 86_400_000).toISOString().slice(0, 10),
  );
}
