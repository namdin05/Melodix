import { describe, expect, it } from "vitest";
import { initials } from "./utils";
import { searchString } from "@melodix/shared/api-client";

describe("client utilities", () => {
  it("builds repeated query parameters without empty values", () => {
    expect(searchString({ q: "son tung", tags: ["Chill", "Dễ hát"], page: 1, favorite: undefined })).toBe("?q=son+tung&tags=Chill&tags=D%E1%BB%85+h%C3%A1t&page=1");
  });

  it("builds initials from a display name", () => {
    expect(initials("Nam Nguyễn", "nam@example.com")).toBe("NN");
  });
});
