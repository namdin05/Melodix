import { formatRelativeTime } from "../src/format";

const now = new Date("2026-12-19T12:00:00Z");
const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000);

describe("formatRelativeTime", () => {
  it.each([
    [0, "just now"],
    [-5, "just now"],
    [1, "1 minute ago"],
    [59, "59 minutes ago"],
    [60, "1 hour ago"],
    [23 * 60, "23 hours ago"],
    [24 * 60, "yesterday"],
    [3 * 24 * 60, "3 days ago"],
    [7 * 24 * 60, "last week"],
    [20 * 24 * 60, "2 weeks ago"],
    [45 * 24 * 60, "last month"],
    [100 * 24 * 60, "3 months ago"],
    [400 * 24 * 60, "last year"],
    [1000 * 24 * 60, "2 years ago"]
  ])("%i minutes ago reads as %s", (minutes, text) => {
    expect(formatRelativeTime(ago(minutes), now)).toBe(text);
  });

  it("accepts ISO strings and ignores invalid dates", () => {
    expect(formatRelativeTime("2026-12-19T09:00:00Z", now)).toBe("3 hours ago");
    expect(formatRelativeTime("not a date", now)).toBe("just now");
  });
});
