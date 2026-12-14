import { loadYouTubeIframeApi } from "./youtubePlayerApi.js";

async function fetchPlaylistFeed(playlistId) {
  const url = new URL("https://www.youtube.com/feeds/videos.xml");
  url.searchParams.set("playlist_id", playlistId);
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error("YouTube playlist feed request failed.");
  }

  const xml = new DOMParser().parseFromString(await response.text(), "application/xml");
  if (xml.querySelector("parsererror")) {
    throw new Error("YouTube returned an invalid playlist feed.");
  }

  const entries = Array.from(
    xml.getElementsByTagNameNS("*", "entry"),
    (entry) => entry.getElementsByTagNameNS("*", "videoId")[0]?.textContent,
  ).filter(Boolean);
  if (entries.length === 0) {
    throw new Error("No public videos were found in this playlist feed.");
  }

  const title =
    xml.getElementsByTagNameNS("*", "title")[0]?.textContent?.trim() || "";
  return { title, videoIds: entries };
}

function fetchPlaylistFromPlayer(playlistId, youtube) {
  return new Promise((resolve, reject) => {
    const host = document.createElement("div");
    host.style.position = "fixed";
    host.style.left = "-10000px";
    host.style.top = "0";
    host.style.width = "1px";
    host.style.height = "1px";
    document.body.append(host);

    let player;
    let pollTimer;
    let timeout;
    let settled = false;

    function finish(error, videoIds = []) {
      if (settled) {
        return;
      }
      settled = true;
      window.clearInterval(pollTimer);
      window.clearTimeout(timeout);
      let cleanupError = null;
      try {
        player?.destroy();
      } catch (reason) {
        cleanupError = reason;
      } finally {
        host.remove();
      }
      if (error) {
        reject(error);
      } else if (cleanupError) {
        reject(cleanupError);
      } else {
        resolve({ title: "", videoIds });
      }
    }

    function readPlaylist() {
      try {
        const videoIds = player?.getPlaylist() ?? [];
        if (videoIds.length > 0) {
          finish(null, videoIds);
        }
      } catch {
        finish(new Error("YouTube could not read this playlist."));
      }
    }

    timeout = window.setTimeout(
      () => finish(new Error("Timed out while loading the YouTube playlist.")),
      12000,
    );

    try {
      player = new youtube.Player(host, {
        width: "1",
        height: "1",
        playerVars: { autoplay: 0, controls: 0, playsinline: 1 },
        events: {
          onReady: () => {
            try {
              player.cuePlaylist({ listType: "playlist", list: playlistId });
              pollTimer = window.setInterval(readPlaylist, 200);
            } catch (error) {
              finish(error);
            }
          },
          onStateChange: readPlaylist,
          onError: () => finish(new Error("YouTube could not load this playlist.")),
        },
      });
    } catch (error) {
      finish(error);
    }
  });
}

export async function fetchYouTubePlaylist(playlistId) {
  try {
    return await fetchPlaylistFeed(playlistId);
  } catch (feedError) {
    try {
      const youtube = await loadYouTubeIframeApi();
      return await fetchPlaylistFromPlayer(playlistId, youtube);
    } catch {
      throw new Error(
        feedError.message || "Could not load videos from this YouTube playlist.",
      );
    }
  }
}
