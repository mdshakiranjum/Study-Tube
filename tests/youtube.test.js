import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  parseYouTubeLinks,
  parseYouTubePlaylistId,
  parseYouTubeVideoId,
} from "../src/youtube.js";

describe("parseYouTubeVideoId", () => {
  it("extracts IDs from watch, short, embed, Shorts, and live links", () => {
    const urls = [
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30",
      "https://youtu.be/dQw4w9WgXcQ?si=share",
      "https://www.youtube.com/embed/dQw4w9WgXcQ",
      "https://m.youtube.com/shorts/dQw4w9WgXcQ",
      "https://www.youtube.com/live/dQw4w9WgXcQ",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    ];

    for (const url of urls) {
      assert.deepEqual(parseYouTubeVideoId(url), {
        videoId: "dQw4w9WgXcQ",
        error: null,
      });
    }
  });

  it("accepts whitespace around a video URL", () => {
    assert.deepEqual(parseYouTubeVideoId("  https://youtu.be/dQw4w9WgXcQ  "), {
      videoId: "dQw4w9WgXcQ",
      error: null,
    });
  });

  it("rejects empty or malformed input", () => {
    assert.ok(parseYouTubeVideoId("").error);
    assert.ok(parseYouTubeVideoId("not a URL").error);
    assert.ok(parseYouTubeVideoId("https://www.youtube.com/watch").error);
    assert.ok(
      parseYouTubeVideoId("https://www.youtube.com/watch?v=short").error,
    );
    assert.ok(
      parseYouTubeVideoId(
        "https://www.youtube.com/watch?v=dQw4w9WgXcQ&v=aaaaaaaaaaa",
      ).error,
    );
  });

  it("rejects non-YouTube hosts and unsupported URL schemes", () => {
    assert.ok(
      parseYouTubeVideoId("https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ")
        .error,
    );
    assert.ok(
      parseYouTubeVideoId("javascript://youtube.com/watch?v=dQw4w9WgXcQ").error,
    );
    assert.ok(
      parseYouTubeVideoId("https://example.com/watch?v=dQw4w9WgXcQ").error,
    );
  });
});

describe("parseYouTubePlaylistId", () => {
  it("extracts playlist IDs from playlist and watch URLs", () => {
    assert.deepEqual(
      parseYouTubePlaylistId("https://www.youtube.com/playlist?list=PLabc123"),
      { playlistId: "PLabc123", error: null },
    );
    assert.deepEqual(
      parseYouTubePlaylistId(
        "https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLabc123",
      ),
      { playlistId: "PLabc123", error: null },
    );
  });

  it("returns no playlist for ordinary video URLs and rejects unsafe hosts", () => {
    assert.deepEqual(
      parseYouTubePlaylistId("https://youtu.be/dQw4w9WgXcQ"),
      { playlistId: null, error: null },
    );
    assert.ok(
      parseYouTubePlaylistId("https://example.com/playlist?list=PLabc123").error,
    );
  });
});

describe("parseYouTubeLinks", () => {
  it("extracts and deduplicates video and playlist links across separators", () => {
    assert.deepEqual(
      parseYouTubeLinks(
        [
          "https://youtu.be/dQw4w9WgXcQ",
          "https://www.youtube.com/watch?v=M7lc1UVf-VE&list=PLabc123",
          "https://www.youtube.com/playlist?list=PLabc123",
          "https://example.com/not-a-video",
        ].join(" ,\n "),
      ),
      {
        videoIds: ["dQw4w9WgXcQ", "M7lc1UVf-VE"],
        playlistIds: ["PLabc123"],
      },
    );
  });
});
