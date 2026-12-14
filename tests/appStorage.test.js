import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  clearAppData,
  DEFAULT_APP_DATA,
  LEGACY_STORAGE_KEY,
  normalizeAppData,
  OLDER_LEGACY_STORAGE_KEY,
  readAppData,
  STORAGE_KEY,
  writeAppData,
} from "../src/appStorage.js";

function createStorage(initialValues = {}) {
  const values = new Map(Object.entries(initialValues));
  return {
    getItem(key) {
      return values.get(key) ?? null;
    },
    setItem(key, nextValue) {
      values.set(key, nextValue);
    },
    removeItem(key) {
      values.delete(key);
    },
    read(key = STORAGE_KEY) {
      return values.get(key) ?? null;
    },
  };
}

describe("StudyTube local data", () => {
  it("reads defaults when nothing has been saved", () => {
    assert.deepEqual(readAppData(createStorage()), {
      data: DEFAULT_APP_DATA,
      warning: null,
    });
  });

  it("persists and restores playlists, queue, history, and settings", () => {
    const storage = createStorage();
    const state = {
      playlists: [
        {
          id: "playlist-1",
          name: "Study",
          subject: "Python",
          createdAt: "2026-01-01T10:00:00.000Z",
          videos: [
            {
              entryId: "video-1",
              videoId: "dQw4w9WgXcQ",
              title: "Video one",
              subject: "Python",
              addedAt: "2026-01-01T10:00:00.000Z",
              completed: false,
              completedAt: null,
            },
          ],
        },
      ],
      history: [
        {
          entryId: "history-1",
          videoId: "dQw4w9WgXcQ",
          title: "Video one",
          subject: "Python",
          addedAt: "2026-01-01T10:00:00.000Z",
          playedAt: "2026-01-01T10:30:00.000Z",
          completed: false,
          completedAt: null,
        },
      ],
      queue: [
        {
          entryId: "queue-1",
          videoId: "dQw4w9WgXcQ",
          title: "Video one",
          subject: "Python",
          addedAt: "2026-01-01T10:00:00.000Z",
          completed: true,
          completedAt: "2026-01-01T11:00:00.000Z",
        },
      ],
      activeQueueIndex: 0,
      notes: {
        dQw4w9WgXcQ: [
          {
            id: "note-1",
            timestamp: 255,
            text: "Review this explanation",
            createdAt: "2026-01-01T10:35:00.000Z",
          },
        ],
      },
      customTitles: { dQw4w9WgXcQ: "A custom video title" },
      studyTime: { "2026-01-01": { Python: 120 } },
      studyLog: [
        {
          id: "session-1",
          date: "2026-01-01",
          videoId: "dQw4w9WgXcQ",
          title: "Video one",
          subject: "Python",
          seconds: 120,
          startedAt: "2026-01-01T10:30:00.000Z",
        },
      ],
      settings: {
        autoplayNext: true,
        loopCurrentVideo: true,
        autoFocusOnPlay: true,
        playbackSpeed: 1.5,
        theme: "calm-slate",
        dailyGoalMinutes: 45,
      },
    };

    writeAppData(state, storage);

    assert.deepEqual(readAppData(storage), {
      data: state,
      warning: null,
    });
  });

  it("persists edited playlist details and reordered video order", () => {
    const storage = createStorage();
    const playlist = {
      id: "playlist-edit",
      name: "Renamed course",
      subject: "Data Science",
      createdAt: "2026-03-01T10:00:00.000Z",
      videos: [
        {
          entryId: "video-second",
          videoId: "M7lc1UVf-VE",
          title: "Second lesson",
          subject: "Data Science",
          addedAt: "2026-03-01T10:02:00.000Z",
        },
        {
          entryId: "video-first",
          videoId: "dQw4w9WgXcQ",
          title: "First lesson",
          subject: "Data Science",
          addedAt: "2026-03-01T10:01:00.000Z",
        },
      ],
    };

    writeAppData({ playlists: [playlist] }, storage);

    const savedPlaylist = readAppData(storage).data.playlists[0];
    assert.equal(savedPlaylist.name, "Renamed course");
    assert.equal(savedPlaylist.subject, "Data Science");
    assert.deepEqual(
      savedPlaylist.videos.map((video) => video.entryId),
      ["video-second", "video-first"],
    );
  });

  it("drops malformed entries and clamps the active queue index", () => {
    const normalized = normalizeAppData({
      queue: [{ videoId: "bad" }, { videoId: "dQw4w9WgXcQ" }],
      activeQueueIndex: 30,
      customTitles: {
        dQw4w9WgXcQ: "   Saved custom title   ",
        invalid: "Not a video",
      },
      studyTime: {
        "2026-02-01": { Python: 75, Invalid: -10 },
        bad: { Python: 30 },
      },
      studyLog: [
        {
          id: "tracked",
          date: "2026-02-01",
          videoId: "dQw4w9WgXcQ",
          seconds: 61,
        },
        { date: "bad-date", videoId: "dQw4w9WgXcQ", seconds: 30 },
      ],
      settings: { autoplayNext: "yes", playbackSpeed: 4, theme: "unknown" },
    });

    assert.equal(normalized.queue.length, 1);
    assert.equal(normalized.activeQueueIndex, 0);
    assert.deepEqual(normalized.notes, {});
    assert.deepEqual(normalized.customTitles, {
      dQw4w9WgXcQ: "Saved custom title",
    });
    assert.deepEqual(normalized.studyTime, {
      "2026-02-01": { Python: 75 },
    });
    assert.equal(normalized.studyLog.length, 1);
    assert.equal(normalized.studyLog[0].seconds, 61);
    assert.deepEqual(normalized.settings, {
      autoplayNext: false,
      loopCurrentVideo: false,
      autoFocusOnPlay: false,
      playbackSpeed: 1,
      theme: "midnight-indigo",
      dailyGoalMinutes: 60,
    });
  });

  it("inherits playlist subjects for videos without an explicit subject", () => {
    const normalized = normalizeAppData({
      playlists: [
        {
          id: "playlist-subject",
          name: "SQL lessons",
          subject: "SQL",
          videos: [{ videoId: "dQw4w9WgXcQ" }],
        },
      ],
    });

    assert.equal(normalized.playlists[0].subject, "SQL");
    assert.equal(normalized.playlists[0].videos[0].subject, "SQL");
  });

  it("adds incomplete defaults to previously saved video entries", () => {
    const normalized = normalizeAppData({
      queue: [{ videoId: "dQw4w9WgXcQ" }],
      history: [{ videoId: "M7lc1UVf-VE" }],
      playlists: [
        {
          id: "playlist-defaults",
          name: "Saved lessons",
          videos: [{ videoId: "dQw4w9WgXcQ" }],
        },
      ],
    });

    for (const video of [
      normalized.queue[0],
      normalized.history[0],
      normalized.playlists[0].videos[0],
    ]) {
      assert.equal(video.completed, false);
      assert.equal(video.completedAt, null);
    }
  });

  it("reports corrupt saved JSON and clears StudyTube and legacy keys", () => {
    const storage = createStorage({
      [STORAGE_KEY]: "{not valid json",
      [LEGACY_STORAGE_KEY]: "legacy",
      [OLDER_LEGACY_STORAGE_KEY]: "older legacy",
    });
    assert.ok(readAppData(storage).warning);

    writeAppData(DEFAULT_APP_DATA, storage);
    clearAppData(storage);
    assert.equal(storage.read(STORAGE_KEY), null);
    assert.equal(storage.read(LEGACY_STORAGE_KEY), null);
    assert.equal(storage.read(OLDER_LEGACY_STORAGE_KEY), null);
  });

  it("migrates the previous primary key into StudyTube storage", () => {
    const savedData = {
      playlists: [
        {
          id: "legacy-playlist",
          name: "Saved lessons",
          subject: "Python",
          videos: [{ videoId: "dQw4w9WgXcQ", title: "Saved lesson" }],
        },
      ],
      history: [
        {
          videoId: "dQw4w9WgXcQ",
          title: "Watched lesson",
          playedAt: "2026-03-01T10:00:00.000Z",
        },
      ],
      queue: [{ videoId: "dQw4w9WgXcQ", title: "Queued lesson" }],
      activeQueueIndex: 0,
      notes: {
        dQw4w9WgXcQ: [
          { id: "saved-note", timestamp: 42, text: "Keep this note" },
        ],
      },
      studyTime: { "2026-03-01": { Python: 75 } },
      studyLog: [
        {
          id: "saved-session",
          date: "2026-03-01",
          videoId: "dQw4w9WgXcQ",
          title: "Tracked lesson",
          subject: "Python",
          seconds: 75,
        },
      ],
      settings: { theme: "calm-slate", dailyGoalMinutes: 45 },
    };
    const storage = createStorage({
      [LEGACY_STORAGE_KEY]: JSON.stringify(savedData),
    });

    const result = readAppData(storage);

    assert.equal(result.warning, null);
    assert.equal(result.data.playlists[0].name, "Saved lessons");
    assert.equal(result.data.history[0].title, "Watched lesson");
    assert.equal(result.data.queue[0].title, "Queued lesson");
    assert.equal(result.data.notes.dQw4w9WgXcQ[0].text, "Keep this note");
    assert.deepEqual(result.data.studyTime, {
      "2026-03-01": { Python: 75 },
    });
    assert.equal(result.data.studyLog[0].seconds, 75);
    assert.equal(result.data.settings.theme, "calm-slate");
    assert.ok(storage.read(STORAGE_KEY));
    assert.equal(storage.read(LEGACY_STORAGE_KEY), null);
  });

  it("migrates existing FocusTube data to the StudyTube storage key", () => {
    const legacyData = {
      queue: [{ videoId: "dQw4w9WgXcQ" }],
      activeQueueIndex: 0,
      notes: {
        dQw4w9WgXcQ: [
          { id: "legacy-note", timestamp: 42, text: "Keep this note" },
        ],
      },
    };
    const storage = createStorage({
      [OLDER_LEGACY_STORAGE_KEY]: JSON.stringify(legacyData),
    });

    const result = readAppData(storage);

    assert.equal(result.warning, null);
    assert.equal(result.data.queue[0].videoId, "dQw4w9WgXcQ");
    assert.equal(result.data.notes.dQw4w9WgXcQ[0].text, "Keep this note");
    assert.ok(storage.read(STORAGE_KEY));
    assert.equal(storage.read(OLDER_LEGACY_STORAGE_KEY), null);
  });

  it("reports storage access errors instead of failing silently", () => {
    const storage = {
      getItem() {
        throw new Error("storage disabled");
      },
    };

    assert.ok(readAppData(storage).warning);
  });

  it("normalizes timestamped notes and rejects invalid timestamps", () => {
    const normalized = normalizeAppData({
      notes: {
        dQw4w9WgXcQ: [
          { id: "later", timestamp: 120, text: "Later" },
          { id: "bad", timestamp: -1, text: "Bad time" },
          { id: "first", timestamp: 15, text: "First" },
        ],
        invalid: [{ id: "orphan", timestamp: 2, text: "Invalid video" }],
      },
    });

    assert.deepEqual(
      normalized.notes.dQw4w9WgXcQ.map((note) => note.id),
      ["first", "later"],
    );
    assert.equal(normalized.notes.invalid, undefined);
  });
});
