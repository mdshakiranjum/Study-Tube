export const STORAGE_KEY = "studytube.app.v1";
export const LEGACY_STORAGE_KEY = "besttube.app.v1";
export const OLDER_LEGACY_STORAGE_KEY = "focustube.app.v1";

export const DEFAULT_SETTINGS = {
  autoplayNext: false,
  loopCurrentVideo: false,
  autoFocusOnPlay: false,
  playbackSpeed: 1,
  theme: "midnight-indigo",
  dailyGoalMinutes: 60,
};

export const DEFAULT_SUBJECT = "General Study";

export const DEFAULT_APP_DATA = {
  playlists: [],
  history: [],
  queue: [],
  activeQueueIndex: -1,
  notes: {},
  customTitles: {},
  studyTime: {},
  studyLog: [],
  settings: DEFAULT_SETTINGS,
};

const THEMES = new Set(["midnight-indigo", "oled-pure-black", "calm-slate"]);

function isVideoId(value) {
  return typeof value === "string" && /^[A-Za-z0-9_-]{11}$/.test(value);
}

function normalizeCustomTitles(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value)
      .filter(
        ([videoId, title]) =>
          isVideoId(videoId) &&
          typeof title === "string" &&
          title.trim().length > 0,
      )
      .map(([videoId, title]) => [videoId, title.trim().slice(0, 160)]),
  );
}

function normalizeEntry(entry, defaultSubject = DEFAULT_SUBJECT) {
  if (!entry || !isVideoId(entry.videoId)) {
    return null;
  }

  return {
    entryId:
      typeof entry.entryId === "string" && entry.entryId
        ? entry.entryId
        : `${entry.videoId}-${Math.random().toString(36).slice(2)}`,
    videoId: entry.videoId,
    title:
      typeof entry.title === "string" && entry.title.trim()
        ? entry.title.trim()
        : `YouTube video ${entry.videoId}`,
    subject:
      typeof entry.subject === "string" && entry.subject.trim()
        ? entry.subject.trim().slice(0, 60)
        : defaultSubject,
    addedAt:
      typeof entry.addedAt === "string" ? entry.addedAt : new Date().toISOString(),
    completed: entry.completed === true,
    completedAt:
      entry.completed === true
        ? typeof entry.completedAt === "string"
          ? entry.completedAt
          : typeof entry.addedAt === "string"
            ? entry.addedAt
            : new Date().toISOString()
        : null,
  };
}

function normalizePlaylist(playlist) {
  if (
    !playlist ||
    typeof playlist.id !== "string" ||
    typeof playlist.name !== "string" ||
    !playlist.name.trim()
  ) {
    return null;
  }

  const subject =
    typeof playlist.subject === "string" && playlist.subject.trim()
      ? playlist.subject.trim().slice(0, 60)
      : DEFAULT_SUBJECT;

  return {
    id: playlist.id,
    name: playlist.name.trim(),
    subject,
    videos: Array.isArray(playlist.videos)
      ? playlist.videos.map((video) => normalizeEntry(video, subject)).filter(Boolean)
      : [],
    createdAt:
      typeof playlist.createdAt === "string"
        ? playlist.createdAt
        : new Date().toISOString(),
  };
}

function normalizeStudyTime(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value)
      .filter(([date, subjects]) =>
        /^\d{4}-\d{2}-\d{2}$/.test(date) &&
        subjects &&
        typeof subjects === "object" &&
        !Array.isArray(subjects),
      )
      .map(([date, subjects]) => [
        date,
        Object.fromEntries(
          Object.entries(subjects)
            .filter(
              ([subject, seconds]) =>
                subject.trim() &&
                Number.isFinite(seconds) &&
                seconds > 0,
            )
            .map(([subject, seconds]) => [
              subject.trim().slice(0, 60),
              Math.floor(seconds),
            ]),
        ),
      ])
      .filter(([, subjects]) => Object.keys(subjects).length > 0),
  );
}

function normalizeStudyLog(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter(
      (entry) =>
        entry &&
        typeof entry.date === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(entry.date) &&
        isVideoId(entry.videoId) &&
        Number.isFinite(entry.seconds) &&
        entry.seconds >= 0,
    )
    .map((entry) => ({
      id:
        typeof entry.id === "string" && entry.id
          ? entry.id
          : `${entry.videoId}-${Math.random().toString(36).slice(2)}`,
      date: entry.date,
      videoId: entry.videoId,
      title:
        typeof entry.title === "string" && entry.title.trim()
          ? entry.title.trim()
          : `YouTube video ${entry.videoId}`,
      subject:
        typeof entry.subject === "string" && entry.subject.trim()
          ? entry.subject.trim().slice(0, 60)
          : DEFAULT_SUBJECT,
      seconds: Math.floor(entry.seconds),
      startedAt:
        typeof entry.startedAt === "string"
          ? entry.startedAt
          : `${entry.date}T00:00:00.000Z`,
    }))
    .sort((left, right) => right.startedAt.localeCompare(left.startedAt));
}

function normalizeHistoryEntry(entry) {
  const video = normalizeEntry(entry);
  if (!video) {
    return null;
  }

  return {
    ...video,
    playedAt:
      typeof entry.playedAt === "string" ? entry.playedAt : video.addedAt,
  };
}

function normalizeNotes(notes) {
  if (!notes || typeof notes !== "object" || Array.isArray(notes)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(notes)
      .filter(([videoId, entries]) => isVideoId(videoId) && Array.isArray(entries))
      .map(([videoId, entries]) => [
        videoId,
        entries
          .filter(
            (entry) =>
              entry &&
              typeof entry.text === "string" &&
              entry.text.trim() &&
              Number.isFinite(entry.timestamp) &&
              entry.timestamp >= 0,
          )
          .map((entry) => ({
            id:
              typeof entry.id === "string" && entry.id
                ? entry.id
                : `${videoId}-${Math.random().toString(36).slice(2)}`,
            timestamp: entry.timestamp,
            text: entry.text.trim(),
            createdAt:
              typeof entry.createdAt === "string"
                ? entry.createdAt
                : new Date().toISOString(),
          }))
          .sort((left, right) => left.timestamp - right.timestamp),
      ]),
  );
}

export function normalizeAppData(value) {
  const data = value && typeof value === "object" ? value : {};
  const queue = Array.isArray(data.queue)
    ? data.queue.map(normalizeEntry).filter(Boolean)
    : [];
  const requestedIndex = Number.isInteger(data.activeQueueIndex)
    ? data.activeQueueIndex
    : -1;

  return {
    playlists: Array.isArray(data.playlists)
      ? data.playlists.map(normalizePlaylist).filter(Boolean)
      : [],
    history: Array.isArray(data.history)
      ? data.history.map(normalizeHistoryEntry).filter(Boolean)
      : [],
    queue,
    activeQueueIndex:
      queue.length === 0
        ? -1
        : Math.min(Math.max(requestedIndex, 0), queue.length - 1),
    notes: normalizeNotes(data.notes),
    customTitles: normalizeCustomTitles(data.customTitles),
    studyTime: normalizeStudyTime(data.studyTime),
    studyLog: normalizeStudyLog(data.studyLog),
    settings: {
      autoplayNext:
        typeof data.settings?.autoplayNext === "boolean"
          ? data.settings.autoplayNext
          : DEFAULT_SETTINGS.autoplayNext,
      loopCurrentVideo:
        typeof data.settings?.loopCurrentVideo === "boolean"
          ? data.settings.loopCurrentVideo
          : DEFAULT_SETTINGS.loopCurrentVideo,
      autoFocusOnPlay:
        typeof data.settings?.autoFocusOnPlay === "boolean"
          ? data.settings.autoFocusOnPlay
          : DEFAULT_SETTINGS.autoFocusOnPlay,
      playbackSpeed: [0.75, 1, 1.25, 1.5, 2].includes(
        data.settings?.playbackSpeed,
      )
        ? data.settings.playbackSpeed
        : DEFAULT_SETTINGS.playbackSpeed,
      theme: THEMES.has(data.settings?.theme)
        ? data.settings.theme
        : DEFAULT_SETTINGS.theme,
      dailyGoalMinutes:
        Number.isInteger(data.settings?.dailyGoalMinutes) &&
        data.settings.dailyGoalMinutes >= 1 &&
        data.settings.dailyGoalMinutes <= 1440
          ? data.settings.dailyGoalMinutes
          : DEFAULT_SETTINGS.dailyGoalMinutes,
    },
  };
}

export function readAppData(storage) {
  try {
    if (!storage) {
      storage = window.localStorage;
    }
    const saved = storage.getItem(STORAGE_KEY);
    if (!saved) {
      const legacyKeys = [LEGACY_STORAGE_KEY, OLDER_LEGACY_STORAGE_KEY];
      let legacySaved = null;
      let legacyKey = null;
      for (const key of legacyKeys) {
        legacySaved = storage.getItem(key);
        if (legacySaved) {
          legacyKey = key;
          break;
        }
      }
      if (!legacySaved) {
        return { data: DEFAULT_APP_DATA, warning: null };
      }

      const data = normalizeAppData(JSON.parse(legacySaved));
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(data));
        storage.removeItem(legacyKey);
        return { data, warning: null };
      } catch {
        return {
          data,
          warning:
            "Your previous saved data was loaded, but StudyTube could not migrate it to the new storage key.",
        };
      }
    }

    return { data: normalizeAppData(JSON.parse(saved)), warning: null };
  } catch {
    return {
      data: DEFAULT_APP_DATA,
      warning: "Saved data could not be read. You can continue with a fresh workspace.",
    };
  }
}

export function writeAppData(data, storage) {
  if (!storage) {
    storage = window.localStorage;
  }
  storage.setItem(STORAGE_KEY, JSON.stringify(normalizeAppData(data)));
}

export function clearAppData(storage) {
  if (!storage) {
    storage = window.localStorage;
  }
  storage.removeItem(STORAGE_KEY);
  storage.removeItem(LEGACY_STORAGE_KEY);
  storage.removeItem(OLDER_LEGACY_STORAGE_KEY);
}
