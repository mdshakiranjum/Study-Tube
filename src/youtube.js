const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "www.youtu.be",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
]);

export function parseYouTubeVideoId(input) {
  const value = input.trim();

  if (!value) {
    return { videoId: null, error: "Paste a YouTube video URL to continue." };
  }

  let url;
  try {
    url = new URL(value);
  } catch {
    return { videoId: null, error: "Enter a valid YouTube video URL." };
  }

  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.port ||
    !YOUTUBE_HOSTS.has(url.hostname.toLowerCase())
  ) {
    return {
      videoId: null,
      error: "Use a supported YouTube video link.",
    };
  }

  const segments = url.pathname.split("/").filter(Boolean);
  let videoId = null;

  if (url.hostname.endsWith("youtu.be")) {
    if (segments.length === 1) {
      videoId = segments[0];
    }
  } else if (segments.length === 1 && segments[0] === "watch") {
    const ids = url.searchParams.getAll("v");
    if (ids.length === 1) {
      videoId = ids[0];
    }
  } else if (
    segments.length === 2 &&
    ["embed", "shorts", "live"].includes(segments[0]) &&
    (!url.hostname.includes("youtube-nocookie.com") || segments[0] === "embed")
  ) {
    videoId = segments[1];
  }

  if (!videoId || !VIDEO_ID_PATTERN.test(videoId)) {
    return {
      videoId: null,
      error: "That link doesn't contain a valid YouTube video ID.",
    };
  }

  return { videoId, error: null };
}

export function parseYouTubePlaylistId(input) {
  const value = input.trim();
  if (!value) {
    return { playlistId: null, error: null };
  }

  let url;
  try {
    url = new URL(value);
  } catch {
    return { playlistId: null, error: "Enter a valid YouTube playlist URL." };
  }

  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.port ||
    !YOUTUBE_HOSTS.has(url.hostname.toLowerCase())
  ) {
    return {
      playlistId: null,
      error: "Use a supported YouTube playlist link.",
    };
  }

  const ids = url.searchParams.getAll("list");
  if (ids.length === 0) {
    return { playlistId: null, error: null };
  }
  if (ids.length !== 1 || !/^[A-Za-z0-9_-]{3,}$/.test(ids[0])) {
    return { playlistId: null, error: "That link doesn't contain a valid playlist ID." };
  }

  return { playlistId: ids[0], error: null };
}

export function parseYouTubeLinks(input) {
  const videoIds = new Set();
  const playlistIds = new Set();

  for (const token of input.split(/[\s,]+/).filter(Boolean)) {
    const video = parseYouTubeVideoId(token);
    if (!video.error) {
      videoIds.add(video.videoId);
    }

    const playlist = parseYouTubePlaylistId(token);
    if (playlist.playlistId) {
      playlistIds.add(playlist.playlistId);
    }
  }

  return {
    videoIds: [...videoIds],
    playlistIds: [...playlistIds],
  };
}
