import { extractYoutubeVideoId } from "../src/youtube";

describe("extractYoutubeVideoId", () => {
  it.each([
    ["https://www.youtube.com/watch?v=FN7ALfpGxiI&t=10", "FN7ALfpGxiI"],
    ["https://youtu.be/FN7ALfpGxiI?si=x", "FN7ALfpGxiI"],
    ["https://m.youtube.com/watch?v=FN7ALfpGxiI", "FN7ALfpGxiI"],
    ["https://www.youtube.com/embed/FN7ALfpGxiI", "FN7ALfpGxiI"],
    ["https://www.youtube.com/shorts/FN7ALfpGxiI", "FN7ALfpGxiI"],
    ["FN7ALfpGxiI", "FN7ALfpGxiI"]
  ])("extracts %s", (input, id) => expect(extractYoutubeVideoId(input)).toBe(id));

  it.each(["", "https://vimeo.com/123", "https://youtube.com/watch?v=short", "not a url", null])("rejects %s", (input) => {
    expect(extractYoutubeVideoId(input)).toBeNull();
  });
});
