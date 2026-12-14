import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  BarChart2,
  Check,
  MoreVertical,
  MoveDown,
  MoveUp,
  Pencil,
  Plus,
} from "lucide-react";
import {
  parseYouTubeLinks,
  parseYouTubePlaylistId,
  parseYouTubeVideoId,
} from "./youtube.js";
import { loadYouTubeIframeApi } from "./youtubePlayerApi.js";
import { fetchYouTubePlaylist } from "./youtubePlaylist.js";
import {
  DEFAULT_SUBJECT,
  normalizeAppData,
  readAppData,
  writeAppData,
} from "./appStorage.js";

const navigation = [
  { label: "Dashboard", icon: "grid" },
  { label: "My Playlists", icon: "stack" },
  { label: "Watch History", icon: "clock" },
  { label: "Study Tracker", icon: "tracker" },
  { label: "Settings", icon: "settings" },
];

const PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const COMMON_SUBJECTS = [
  DEFAULT_SUBJECT,
  "Python",
  "SQL",
  "Data Science",
  "AI/RAG",
  "Math",
];
const SUBJECT_COLORS = [
  "#a78bfa",
  "#38bdf8",
  "#34d399",
  "#fbbf24",
  "#fb7185",
  "#818cf8",
  "#2dd4bf",
  "#f472b6",
];

function createId() {
  return globalThis.crypto?.randomUUID?.() ??
    `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function createVideoEntry(videoId, title = `YouTube video ${videoId}`) {
  return {
    entryId: createId(),
    videoId,
    title,
    subject: DEFAULT_SUBJECT,
    addedAt: new Date().toISOString(),
  };
}

async function fetchYouTubeTitle(videoId) {
  const fallbackTitle = `YouTube video ${videoId}`;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8000);
  try {
    const url = new URL("https://www.youtube.com/oembed");
    url.searchParams.set("url", `https://www.youtube.com/watch?v=${videoId}`);
    url.searchParams.set("format", "json");
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      return fallbackTitle;
    }

    const result = await response.json();
    return typeof result.title === "string" && result.title.trim()
      ? result.title.trim()
      : fallbackTitle;
  } catch {
    return fallbackTitle;
  } finally {
    window.clearTimeout(timeout);
  }
}

async function fetchYouTubeTitles(videoIds) {
  const titles = new Array(videoIds.length);
  let nextIndex = 0;
  const workerCount = Math.min(5, videoIds.length);

  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (nextIndex < videoIds.length) {
        const index = nextIndex;
        nextIndex += 1;
        titles[index] = await fetchYouTubeTitle(videoIds[index]);
      }
    }),
  );
  return titles;
}

function getLocalDateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatStudyDuration(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  if (minutes > 0) {
    return `${minutes}m`;
  }
  return `${total}s`;
}

function formatStudyDate(dateKey) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
    new Date(year, month - 1, day),
  );
}

function getSubjectColor(subjects, subject) {
  return SUBJECT_COLORS[Math.max(0, subjects.indexOf(subject)) % SUBJECT_COLORS.length];
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Unknown date";
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function formatTimestamp(seconds) {
  const totalSeconds = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const remainder = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
  }

  return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}

function cx(...values) {
  return values.filter(Boolean).join(" ");
}

function ActionButton({
  children,
  className = "",
  onClick,
  type = "button",
  disabled = false,
  ...props
}) {
  return (
    <button
      className={cx("action-button", className)}
      disabled={disabled}
      onClick={onClick}
      type={type}
      {...props}
    >
      {children}
    </button>
  );
}

function SubjectTag({ subject = DEFAULT_SUBJECT }) {
  return <span className="subject-tag">{subject}</span>;
}

function Icon({ name, className = "" }) {
  const paths = {
    grid: (
      <>
        <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
        <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
        <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
        <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
      </>
    ),
    stack: (
      <>
        <path d="M12 3 3.5 7.5 12 12l8.5-4.5L12 3Z" />
        <path d="m3.5 12 8.5 4.5 8.5-4.5M3.5 16.5 12 21l8.5-4.5" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3.5 2" />
      </>
    ),
    settings: (
      <>
        <path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z" />
        <path d="m19.4 15 .1.1a1.8 1.8 0 1 1-2.5 2.5l-.1-.1a1.8 1.8 0 0 0-3 .9v.2a1.8 1.8 0 1 1-3.6 0v-.2a1.8 1.8 0 0 0-3-.9l-.1.1a1.8 1.8 0 1 1-2.5-2.5l.1-.1a1.8 1.8 0 0 0-.9-3H3.7a1.8 1.8 0 1 1 0-3.6h.2a1.8 1.8 0 0 0 .9-3l-.1-.1a1.8 1.8 0 1 1 2.5-2.5l.1.1a1.8 1.8 0 0 0 3-.9v-.2a1.8 1.8 0 1 1 3.6 0v.2a1.8 1.8 0 0 0 3 .9l.1-.1a1.8 1.8 0 1 1 2.5 2.5l-.1.1a1.8 1.8 0 0 0 .9 3h.2a1.8 1.8 0 1 1 0 3.6h-.2a1.8 1.8 0 0 0-.9 3Z" />
      </>
    ),
    sun: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
      </>
    ),
    arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
    play: <path d="m9 6 10 6-10 6V6Z" fill="currentColor" stroke="none" />,
    spark: (
      <>
        <path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" />
        <path d="m19 16 .9 2.1L22 19l-2.1.9L19 22l-.9-2.1L16 19l2.1-.9L19 16Z" />
      </>
    ),
    book: (
      <>
        <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 1 4 17.5v-12Z" />
        <path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20M8 7h7" />
      </>
    ),
    leaf: (
      <>
        <path d="M20 4c-8 0-14 3-14 10a6 6 0 0 0 6 6c7 0 10-6 8-16Z" />
        <path d="M4 21c3-5 7-8 12-11" />
      </>
    ),
  };

  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.7"
      viewBox="0 0 24 24"
    >
      {paths[name]}
    </svg>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-3">
      <div className="brand-mark grid h-10 w-10 place-items-center rounded-xl">
        <Icon className="h-[21px] w-[21px]" name="play" />
      </div>
      <div>
        <p className="text-[17px] font-semibold tracking-[-0.04em] text-white">
          Study<span className="text-violet-300">Tube</span>
        </p>
        <p className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.2em] text-slate-500">
          Learn with intention
        </p>
      </div>
    </div>
  );
}

function Sidebar({
  currentView,
  onNavigate,
  playlistCount,
  historyCount,
  onEnableFocusMode,
}) {
  return (
    <aside className="sidebar flex flex-col border-r border-white/[0.06] bg-[#0c0e14]">
      <div className="px-6 pb-9 pt-7">
        <Brand />
      </div>

      <div className="px-4">
        <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-600">
          Workspace
        </p>
        <nav aria-label="Main navigation" className="space-y-1">
          {navigation.map((item) => (
            <button
              aria-current={currentView === item.label ? "page" : undefined}
              className={`nav-item flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium ${
                currentView === item.label ? "nav-item-active" : ""
              }`}
              key={item.label}
              onClick={() => onNavigate(item.label)}
              type="button"
            >
              {item.icon === "tracker" ? (
                <BarChart2 aria-hidden="true" className="h-[18px] w-[18px]" />
              ) : (
                <Icon className="h-[18px] w-[18px]" name={item.icon} />
              )}
              <span>{item.label}</span>
              {item.label === "My Playlists" && playlistCount > 0 && (
                <span className="nav-count ml-auto">{playlistCount}</span>
              )}
              {item.label === "Watch History" && historyCount > 0 && (
                <span className="nav-count ml-auto">{historyCount}</span>
              )}
              {currentView === item.label && <span className="nav-indicator ml-auto" />}
            </button>
          ))}
        </nav>
      </div>

      <div className="mt-auto px-4 pb-5">
        <button
          aria-label="Enable Focus Mode"
          className="focus-card w-full rounded-2xl p-4 text-left transition hover:border-violet-300/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300"
          onClick={onEnableFocusMode}
          type="button"
        >
          <div className="mb-3 grid h-8 w-8 place-items-center rounded-lg bg-violet-400/10 text-violet-300">
            <Icon className="h-[17px] w-[17px]" name="sun" />
          </div>
          <p className="text-[12px] font-medium text-slate-200">
            Focus Mode
          </p>
          <p className="mt-1 text-[11px] leading-[1.65] text-slate-500">
            A little more focus. Hide the extras and settle in.
          </p>
        </button>
        <div className="mt-5 flex items-center gap-2 px-1 text-[10px] text-slate-600">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400/80" />
          Made for mindful learning
        </div>
      </div>
    </aside>
  );
}

function EmptyState({ icon, title, description }) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-5 py-9 text-center">
      <div className="empty-icon mb-4 grid h-12 w-12 place-items-center rounded-2xl text-slate-500">
        <Icon className="h-5 w-5" name={icon} />
      </div>
      <h3 className="text-[13px] font-medium text-slate-300">{title}</h3>
      <p className="mt-1.5 max-w-[230px] text-[11px] leading-[1.7] text-slate-500">
        {description}
      </p>
    </div>
  );
}

function VideoForm({
  playlists,
  onAdd,
  onBulkImport,
  subjects,
  preferredPlaylistId,
}) {
  const [videoUrl, setVideoUrl] = useState("");
  const [target, setTarget] = useState("queue");
  const [validation, setValidation] = useState(null);
  const [mode, setMode] = useState("single");
  const [subject, setSubject] = useState(DEFAULT_SUBJECT);
  const [bulkText, setBulkText] = useState("");
  const [bulkTarget, setBulkTarget] = useState("queue");
  const [bulkSubject, setBulkSubject] = useState(DEFAULT_SUBJECT);
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkFeedback, setBulkFeedback] = useState("");

  useEffect(() => {
    if (
      target !== "queue" &&
      !playlists.some((playlist) => playlist.id === target)
    ) {
      setTarget("queue");
    }
  }, [playlists, target]);

  useEffect(() => {
    if (
      bulkTarget !== "queue" &&
      bulkTarget !== "create" &&
      !playlists.some((playlist) => playlist.id === bulkTarget)
    ) {
      setBulkTarget("queue");
    }
  }, [bulkTarget, playlists]);

  useEffect(() => {
    const playlist = playlists.find(
      (item) => item.id === preferredPlaylistId,
    );
    if (playlist) {
      setTarget(playlist.id);
      setSubject(playlist.subject);
      setBulkTarget(playlist.id);
      setBulkSubject(playlist.subject);
    }
  }, [playlists, preferredPlaylistId]);

  async function handleSubmit(event) {
    event.preventDefault();
    const playlist = parseYouTubePlaylistId(videoUrl);
    if (playlist.playlistId) {
      setBulkLoading(true);
      setBulkFeedback("");
      try {
        const result = await onBulkImport({
          text: videoUrl,
          destination: target,
          subject,
        });
        setValidation({ error: null, message: `Imported ${result.count} videos.` });
        setVideoUrl("");
      } catch (error) {
        setValidation({ error: error.message });
      } finally {
        setBulkLoading(false);
      }
      return;
    }

    const result = parseYouTubeVideoId(videoUrl);
    setValidation(result);
    if (!result.error) {
      onAdd(result.videoId, target, subject);
      setVideoUrl("");
    }
  }

  async function handleBulkSubmit(event) {
    event.preventDefault();
    setBulkLoading(true);
    setBulkFeedback("");
    try {
      const result = await onBulkImport({
        text: bulkText,
        destination: bulkTarget,
        subject: bulkSubject,
        newPlaylistName,
      });
      setBulkFeedback(`Imported ${result.count} videos.`);
      setBulkText("");
    } catch (error) {
      setBulkFeedback(error.message);
    } finally {
      setBulkLoading(false);
    }
  }

  const subjectOptions = [...new Set([...COMMON_SUBJECTS, ...subjects])];

  return (
    <section
      aria-labelledby="add-video-title"
      className="url-panel mb-6 rounded-[18px] border border-white/[0.07] p-5 sm:p-6"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
        <span className="panel-icon grid h-9 w-9 shrink-0 place-items-center rounded-xl text-violet-200">
          <Icon className="h-[17px] w-[17px]" name="play" />
        </span>
        <div>
          <h2 className="text-[13px] font-semibold text-slate-200" id="add-video-title">
            Add a video
          </h2>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
            Add a validated YouTube link to your queue or a playlist.
          </p>
        </div>
        </div>
        <div aria-label="Add mode" className="video-form-tabs" role="group">
          <button
            aria-pressed={mode === "single"}
            className={cx("video-form-tab", mode === "single" && "video-form-tab-active")}
            onClick={() => setMode("single")}
            type="button"
          >
            Add a video
          </button>
          <button
            aria-pressed={mode === "bulk"}
            className={cx("video-form-tab", mode === "bulk" && "video-form-tab-active")}
            onClick={() => setMode("bulk")}
            type="button"
          >
            Bulk Import / Playlist
          </button>
        </div>
      </div>

      {mode === "single" ? (
        <>
          <form className="url-form flex flex-col gap-2 sm:flex-row sm:flex-wrap" onSubmit={handleSubmit} noValidate>
            <label className="sr-only" htmlFor="youtube-video-url">YouTube video or playlist URL</label>
            <input
              aria-invalid={Boolean(validation?.error)}
              autoComplete="off"
              className="url-input min-w-0 flex-1 rounded-xl px-4 py-3 text-[12px] text-slate-200 outline-none transition placeholder:text-slate-600 focus:border-violet-300/40 focus:ring-2 focus:ring-violet-300/10"
              id="youtube-video-url"
              inputMode="url"
              onChange={(event) => {
                setVideoUrl(event.target.value);
                setValidation(null);
              }}
              placeholder="YouTube video or playlist URL"
              spellCheck="false"
              type="text"
              value={videoUrl}
            />
            <label className="sr-only" htmlFor="video-destination">Add video to</label>
            <select
              className="url-select rounded-xl px-3 py-3 text-[11px] text-slate-300 outline-none focus:border-violet-300/40 focus:ring-2 focus:ring-violet-300/10"
              id="video-destination"
              onChange={(event) => {
                const nextTarget = event.target.value;
                setTarget(nextTarget);
                setSubject(
                  playlists.find((playlist) => playlist.id === nextTarget)?.subject ??
                    DEFAULT_SUBJECT,
                );
              }}
              value={target}
            >
              <option value="queue">Study queue</option>
              {playlists.map((playlist) => (
                <option key={playlist.id} value={playlist.id}>{playlist.name}</option>
              ))}
            </select>
            <label className="sr-only" htmlFor="single-video-subject">Subject</label>
            <input
              className="url-input subject-input rounded-xl px-3 py-3 text-[11px] text-slate-200 outline-none"
              id="single-video-subject"
              list="studytube-subjects"
              maxLength={60}
              onChange={(event) => setSubject(event.target.value)}
              placeholder="Subject"
              value={subject}
            />
            <button className="url-submit inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-3 text-[11px] font-semibold text-white transition" disabled={bulkLoading} type="submit">
              {bulkLoading ? "Importing…" : "Add video"}
              {!bulkLoading && <Icon className="h-4 w-4" name="arrow" />}
            </button>
          </form>
          {validation ? (
            <p aria-live="polite" className={cx("mt-3 text-[11px]", validation.error ? "url-feedback-error" : "url-feedback-success")} role="status">
              {validation.error || validation.message || <>Added video <code className="ml-1 font-mono">{validation.videoId}</code></>}
            </p>
          ) : (
            <p className="mt-2 px-1 text-[10px] text-slate-600">
              Supports YouTube videos and playlist links.
            </p>
          )}
        </>
      ) : (
        <form aria-busy={bulkLoading} className="bulk-import-form grid gap-3" onSubmit={handleBulkSubmit}>
          <label className="sr-only" htmlFor="bulk-youtube-links">YouTube playlist URL or video links</label>
          <textarea
            className="notes-input min-h-28 w-full resize-y rounded-xl px-4 py-3 text-[11px] leading-relaxed text-slate-200 outline-none placeholder:text-slate-600 focus:border-violet-300/40"
            id="bulk-youtube-links"
            onChange={(event) => setBulkText(event.target.value)}
            placeholder={"Paste a YouTube playlist URL, or video links separated by lines, spaces, or commas."}
            value={bulkText}
          />
          <div className="flex flex-wrap gap-2">
            <label className="sr-only" htmlFor="bulk-video-target">Import videos to</label>
            <select
              className="url-select rounded-xl px-3 py-2.5 text-[11px] text-slate-300 outline-none"
              id="bulk-video-target"
              onChange={(event) => {
                const nextTarget = event.target.value;
                setBulkTarget(nextTarget);
                if (nextTarget !== "queue" && nextTarget !== "create") {
                  setBulkSubject(
                    playlists.find((playlist) => playlist.id === nextTarget)?.subject ??
                      DEFAULT_SUBJECT,
                  );
                }
              }}
              value={bulkTarget}
            >
              <option value="queue">Study queue</option>
              <option value="create">Create a new playlist</option>
              {playlists.map((playlist) => (
                <option key={playlist.id} value={playlist.id}>{playlist.name}</option>
              ))}
            </select>
            {bulkTarget === "create" && (
              <input
                className="url-input min-w-[180px] flex-1 rounded-xl px-3 py-2.5 text-[11px] text-slate-200 outline-none"
                maxLength={60}
                onChange={(event) => setNewPlaylistName(event.target.value)}
                placeholder="New playlist name"
                value={newPlaylistName}
              />
            )}
            <label className="sr-only" htmlFor="bulk-subject">Subject</label>
            <input
              className="url-input min-w-[150px] flex-1 rounded-xl px-3 py-2.5 text-[11px] text-slate-200 outline-none"
              id="bulk-subject"
              list="studytube-subjects"
              maxLength={60}
              onChange={(event) => setBulkSubject(event.target.value)}
              placeholder="Subject"
              value={bulkSubject}
            />
            <button className="url-submit rounded-xl px-4 py-2.5 text-[11px] font-semibold text-white" disabled={bulkLoading || !bulkText.trim()} type="submit">
              {bulkLoading ? "Importing…" : "Import All"}
            </button>
          </div>
          {bulkFeedback && (
            <p aria-live="polite" className={cx("text-[11px]", bulkFeedback.startsWith("Imported") ? "url-feedback-success" : "url-feedback-error")} role="status">
              {bulkFeedback}
            </p>
          )}
        </form>
      )}
      <datalist id="studytube-subjects">
        {subjectOptions.map((option) => <option key={option} value={option} />)}
      </datalist>
    </section>
  );
}

function VideoItemMenu({
  video,
  playlists,
  onPlay,
  onAddToPlaylist,
  onCreatePlaylistWithVideo,
  onRenameTitle,
  onSubjectChange,
  onToggleComplete,
  subjects,
  onDelete,
}) {
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const copyTimeoutRef = useRef(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState({ top: 0, right: 8 });
  const [showPlaylists, setShowPlaylists] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showRenameForm, setShowRenameForm] = useState(false);
  const [showSubjectForm, setShowSubjectForm] = useState(false);
  const [playlistName, setPlaylistName] = useState("");
  const [videoTitle, setVideoTitle] = useState(video.title);
  const [videoSubject, setVideoSubject] = useState(video.subject || DEFAULT_SUBJECT);
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    if (!menuOpen && !confirmOpen) {
      return undefined;
    }

    function handlePointerDown(event) {
      if (
        !buttonRef.current?.contains(event.target) &&
        !menuRef.current?.contains(event.target)
      ) {
        setMenuOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        if (confirmOpen) {
          setConfirmOpen(false);
        } else {
          setMenuOpen(false);
        }
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen, confirmOpen]);

  useEffect(() => () => window.clearTimeout(copyTimeoutRef.current), []);

  function toggleMenu(event) {
    event.stopPropagation();
    if (menuOpen) {
      setMenuOpen(false);
      return;
    }

    const rect = buttonRef.current.getBoundingClientRect();
    setMenuPosition({
      top: Math.min(rect.bottom + 8, Math.max(8, window.innerHeight - 360)),
      right: Math.max(8, window.innerWidth - rect.right),
    });
    setShowPlaylists(false);
    setShowCreateForm(false);
    setShowRenameForm(false);
    setShowSubjectForm(false);
    setVideoTitle(video.title);
    setVideoSubject(video.subject || DEFAULT_SUBJECT);
    setFeedback("");
    setMenuOpen(true);
  }

  async function copyYouTubeLink() {
    try {
      await navigator.clipboard.writeText(
        `https://www.youtube.com/watch?v=${video.videoId}`,
      );
      setFeedback("Copied!");
      window.clearTimeout(copyTimeoutRef.current);
      copyTimeoutRef.current = window.setTimeout(() => setFeedback(""), 1800);
    } catch {
      setFeedback("Could not copy link.");
    }
  }

  function createPlaylist(event) {
    event.preventDefault();
    const name = playlistName.trim();
    if (!name) {
      setFeedback("Enter a playlist name.");
      return;
    }
    if (playlists.some((playlist) => playlist.name.toLowerCase() === name.toLowerCase())) {
      setFeedback("A playlist with that name already exists.");
      return;
    }

    onCreatePlaylistWithVideo(video, name);
    setMenuOpen(false);
  }

  function renameVideo(event) {
    event.preventDefault();
    const title = videoTitle.trim();
    if (!title) {
      setFeedback("Enter a title.");
      return;
    }

    onRenameTitle(video.videoId, title);
    setMenuOpen(false);
  }

  function saveSubject(event) {
    event.preventDefault();
    onSubjectChange(video.entryId, videoSubject.trim() || DEFAULT_SUBJECT);
    setMenuOpen(false);
  }

  function confirmDelete() {
    onDelete();
    setConfirmOpen(false);
  }

  return (
    <>
      <button
        aria-expanded={menuOpen}
        aria-label={`More actions for ${video.title}`}
        className="video-menu-trigger"
        onClick={toggleMenu}
        ref={buttonRef}
        type="button"
      >
        <MoreVertical aria-hidden="true" size={18} />
      </button>
      {menuOpen && createPortal(
        <div
          aria-label={`Actions for ${video.title}`}
          className="video-actions-menu"
          onClick={(event) => event.stopPropagation()}
          ref={menuRef}
          role="menu"
          style={{ top: menuPosition.top, right: menuPosition.right }}
        >
          <button
            className="video-menu-item"
            onClick={() => {
              setMenuOpen(false);
              onPlay();
            }}
            role="menuitem"
            type="button"
          >
            Play now
          </button>
          <button
            aria-expanded={showPlaylists}
            className="video-menu-item"
            onClick={() => {
              setShowPlaylists((open) => !open);
              setShowCreateForm(false);
              setShowRenameForm(false);
              setShowSubjectForm(false);
              setFeedback("");
            }}
            role="menuitem"
            type="button"
          >
            Add to playlist
            <span aria-hidden="true" className="video-menu-chevron">{showPlaylists ? "−" : "+"}</span>
          </button>
          {showPlaylists && (
            <div className="video-playlist-picker">
              {playlists.length > 0 ? (
                playlists.map((playlist) => (
                  <button
                    className="video-menu-subitem"
                    key={playlist.id}
                    onClick={() => {
                      onAddToPlaylist(video, playlist.id);
                      setMenuOpen(false);
                    }}
                    role="menuitem"
                    type="button"
                  >
                    {playlist.name}
                  </button>
                ))
              ) : (
                <p className="video-menu-hint">No playlists yet.</p>
              )}
              {showCreateForm ? (
                <form className="video-playlist-create" onSubmit={createPlaylist}>
                  <label className="sr-only" htmlFor={`new-playlist-${video.entryId}`}>
                    New playlist name
                  </label>
                  <input
                    autoFocus
                    id={`new-playlist-${video.entryId}`}
                    maxLength={60}
                    onChange={(event) => {
                      setPlaylistName(event.target.value);
                      setFeedback("");
                    }}
                    placeholder="Playlist name"
                    value={playlistName}
                  />
                  <button className="video-playlist-save" type="submit">Create</button>
                </form>
              ) : (
                <button
                  className="video-menu-subitem video-menu-create"
                  onClick={() => setShowCreateForm(true)}
                  role="menuitem"
                  type="button"
                >
                  + Create playlist
                </button>
              )}
            </div>
          )}
          <button
            className="video-menu-item"
            onClick={() => {
              setShowRenameForm((show) => !show);
              setShowPlaylists(false);
              setShowCreateForm(false);
              setShowSubjectForm(false);
              setVideoTitle(video.title);
              setFeedback("");
            }}
            role="menuitem"
            type="button"
          >
            Rename title
          </button>
          {showRenameForm && (
            <form className="video-playlist-create video-title-rename" onSubmit={renameVideo}>
              <label className="sr-only" htmlFor={`rename-video-${video.entryId}`}>
                Custom video title
              </label>
              <input
                autoFocus
                id={`rename-video-${video.entryId}`}
                maxLength={160}
                onChange={(event) => {
                  setVideoTitle(event.target.value);
                  setFeedback("");
                }}
                value={videoTitle}
              />
              <button className="video-playlist-save" type="submit">Save</button>
            </form>
          )}
          <button
            className="video-menu-item"
            onClick={() => {
              setShowSubjectForm((show) => !show);
              setShowPlaylists(false);
              setShowCreateForm(false);
              setShowRenameForm(false);
              setVideoSubject(video.subject || DEFAULT_SUBJECT);
              setFeedback("");
            }}
            role="menuitem"
            type="button"
          >
            Set subject
          </button>
          {showSubjectForm && (
            <form className="video-playlist-create video-title-rename" onSubmit={saveSubject}>
              <label className="sr-only" htmlFor={`subject-video-${video.entryId}`}>
                Video subject
              </label>
              <input
                autoFocus
                id={`subject-video-${video.entryId}`}
                list={`menu-subjects-${video.entryId}`}
                maxLength={60}
                onChange={(event) => setVideoSubject(event.target.value)}
                value={videoSubject}
              />
              <datalist id={`menu-subjects-${video.entryId}`}>
                {[...new Set([...COMMON_SUBJECTS, ...subjects])].map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
              <button className="video-playlist-save" type="submit">Save</button>
            </form>
          )}
          <button className="video-menu-item" onClick={copyYouTubeLink} role="menuitem" type="button">
            Copy YouTube link
          </button>
          <button
            className="video-menu-item"
            onClick={() => {
              setMenuOpen(false);
              onToggleComplete(video.videoId, !video.completed);
            }}
            role="menuitem"
            type="button"
          >
            <span className="inline-flex items-center gap-2">
              <Check aria-hidden="true" className="h-3.5 w-3.5 text-emerald-400" />
              {video.completed ? "Mark as Incomplete" : "Mark as Complete"}
            </span>
          </button>
          {feedback && <p aria-live="polite" className="video-menu-feedback" role="status">{feedback}</p>}
          <div className="video-menu-divider" />
          <button
            className="video-menu-item video-menu-delete"
            onClick={() => {
              setMenuOpen(false);
              setConfirmOpen(true);
            }}
            role="menuitem"
            type="button"
          >
            Delete
          </button>
        </div>,
        document.body,
      )}
      {confirmOpen && createPortal(
        <div
          className="video-delete-backdrop"
          onClick={() => setConfirmOpen(false)}
        >
          <section
            aria-labelledby={`delete-video-title-${video.entryId}`}
            aria-modal="true"
            className="video-delete-dialog"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <h2 id={`delete-video-title-${video.entryId}`}>Delete video</h2>
            <p>Are you sure you want to delete this video?</p>
            <div className="video-delete-actions">
              <button onClick={() => setConfirmOpen(false)} type="button">Cancel</button>
              <button className="video-delete-confirm" onClick={confirmDelete} type="button">Delete</button>
            </div>
          </section>
        </div>,
        document.body,
      )}
    </>
  );
}

function PlaylistCardMenu({ playlist, onEdit, onDelete }) {
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState({ top: 0, right: 8 });

  useEffect(() => {
    if (!menuOpen) {
      return undefined;
    }

    function handlePointerDown(event) {
      if (
        !buttonRef.current?.contains(event.target) &&
        !menuRef.current?.contains(event.target)
      ) {
        setMenuOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  function toggleMenu(event) {
    event.stopPropagation();
    if (menuOpen) {
      setMenuOpen(false);
      return;
    }
    const rect = buttonRef.current.getBoundingClientRect();
    setMenuPosition({
      top: Math.min(rect.bottom + 8, Math.max(8, window.innerHeight - 100)),
      right: Math.max(8, window.innerWidth - rect.right),
    });
    setMenuOpen(true);
  }

  return (
    <>
      <button
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        aria-label={`Playlist actions for ${playlist.name}`}
        className="video-menu-trigger playlist-menu-trigger"
        onClick={toggleMenu}
        ref={buttonRef}
        type="button"
      >
        <MoreVertical aria-hidden="true" className="h-[18px] w-[18px]" />
      </button>
      {menuOpen && createPortal(
        <div
          className="video-actions-menu playlist-actions-menu"
          ref={menuRef}
          role="menu"
          style={{ top: menuPosition.top, right: menuPosition.right }}
        >
          <button
            className="video-menu-item"
            onClick={() => {
              setMenuOpen(false);
              onEdit(playlist);
            }}
            role="menuitem"
            type="button"
          >
            <span className="inline-flex items-center gap-2">
              <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
              Edit Playlist
            </span>
          </button>
          <div className="video-menu-divider" />
          <button
            className="video-menu-item video-menu-delete"
            onClick={() => {
              setMenuOpen(false);
              onDelete(playlist);
            }}
            role="menuitem"
            type="button"
          >
            Delete Playlist
          </button>
        </div>,
        document.body,
      )}
    </>
  );
}

function PlaylistEditorModal({ playlist, playlists, subjects, onClose, onSave }) {
  const [name, setName] = useState(playlist.name);
  const [subject, setSubject] = useState(playlist.subject);
  const [updateVideoSubjects, setUpdateVideoSubjects] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  function handleSubmit(event) {
    event.preventDefault();
    const normalizedName = name.trim();
    if (!normalizedName) {
      setError("Enter a playlist name.");
      return;
    }
    if (
      playlists.some(
        (item) =>
          item.id !== playlist.id &&
          item.name.toLowerCase() === normalizedName.toLowerCase(),
      )
    ) {
      setError("A playlist with that name already exists.");
      return;
    }

    onSave({
      id: playlist.id,
      name: normalizedName,
      subject: subject.trim().slice(0, 60) || DEFAULT_SUBJECT,
      updateVideoSubjects,
    });
  }

  return createPortal(
    <div className="video-delete-backdrop" onClick={onClose}>
      <section
        aria-labelledby="playlist-editor-title"
        aria-modal="true"
        className="video-delete-dialog playlist-editor-dialog"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <h2 id="playlist-editor-title">Edit Playlist</h2>
        <form className="playlist-editor-form" onSubmit={handleSubmit}>
          <label htmlFor="edit-playlist-name">Playlist name</label>
          <input
            autoFocus
            id="edit-playlist-name"
            maxLength={60}
            onChange={(event) => {
              setName(event.target.value);
              setError("");
            }}
            value={name}
          />
          <label htmlFor="edit-playlist-subject">Subject / category</label>
          <input
            id="edit-playlist-subject"
            list="playlist-editor-subjects"
            maxLength={60}
            onChange={(event) => setSubject(event.target.value)}
            value={subject}
          />
          <datalist id="playlist-editor-subjects">
            {[...new Set([...COMMON_SUBJECTS, ...subjects])].map((item) => (
              <option key={item} value={item} />
            ))}
          </datalist>
          <label className="playlist-editor-inherit">
            <input
              checked={updateVideoSubjects}
              onChange={(event) => setUpdateVideoSubjects(event.target.checked)}
              type="checkbox"
            />
            Update videos using the playlist subject
          </label>
          {error && <p className="url-feedback-error" role="alert">{error}</p>}
          <div className="video-delete-actions">
            <button onClick={onClose} type="button">Cancel</button>
            <button className="playlist-editor-save" type="submit">Save changes</button>
          </div>
        </form>
      </section>
    </div>,
    document.body,
  );
}

function VideoRows({
  videos,
  activeEntryId,
  onPlay,
  onRemove,
  onMoveUp,
  onMoveDown,
  onAddToPlaylist,
  onCreatePlaylistWithVideo,
  onRenameTitle,
  onSubjectChange,
  onToggleComplete,
  subjects,
  playlists,
  emptyLabel,
}) {
  if (videos.length === 0) {
    return (
      <p className="px-5 py-8 text-center text-[11px] text-slate-500">
        {emptyLabel}
      </p>
    );
  }

  return (
    <div className="divide-y divide-white/[0.05]">
      {videos.map((video, index) => (
        <div
          className={cx(
            "video-row flex items-center gap-3 px-4 py-3 sm:px-5",
            activeEntryId === video.entryId && "video-row-active",
            video.completed && "video-row-completed opacity-60",
          )}
          key={video.entryId}
        >
          <span className="video-row-index">{String(index + 1).padStart(2, "0")}</span>
          <button className="min-w-0 flex-1 text-left" onClick={() => onPlay(video, index)} type="button">
            <span className="block truncate text-[11px] font-medium text-slate-200">
              {video.title}
            </span>
            <span className="mt-1 flex min-w-0 items-center gap-2">
              <span className="truncate font-mono text-[9px] text-slate-600">
                youtube.com/watch?v={video.videoId}
              </span>
              <SubjectTag subject={video.subject} />
              {video.completed && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-400/10 px-1.5 py-0.5 text-[9px] font-medium text-emerald-300">
                  <Check aria-hidden="true" className="h-3 w-3" />
                  Completed
                </span>
              )}
            </span>
          </button>
          {onMoveUp && onMoveDown && (
            <div className="playlist-reorder-actions">
              <ActionButton
                aria-label={`Move ${video.title} up`}
                className="icon-action"
                disabled={index === 0}
                onClick={() => onMoveUp(index)}
              >
                <MoveUp aria-hidden="true" className="h-4 w-4" />
              </ActionButton>
              <ActionButton
                aria-label={`Move ${video.title} down`}
                className="icon-action"
                disabled={index === videos.length - 1}
                onClick={() => onMoveDown(index)}
              >
                <MoveDown aria-hidden="true" className="h-4 w-4" />
              </ActionButton>
            </div>
          )}
          <ActionButton aria-label={`Play ${video.title}`} className="icon-action" onClick={() => onPlay(video, index)}>
            <Icon className="h-4 w-4" name="play" />
          </ActionButton>
          <VideoItemMenu
            onAddToPlaylist={onAddToPlaylist}
            onCreatePlaylistWithVideo={onCreatePlaylistWithVideo}
            onDelete={() => onRemove(video.entryId)}
            onPlay={() => onPlay(video, index)}
            onRenameTitle={onRenameTitle}
            onSubjectChange={onSubjectChange}
            onToggleComplete={onToggleComplete}
            subjects={subjects}
            playlists={playlists}
            video={video}
          />
        </div>
      ))}
    </div>
  );
}

function YouTubePlayer({
  video,
  playRequest,
  playbackSpeed,
  onPlaybackStart,
  onPlaybackStateChange,
  onEnded,
  controllerRef,
  todayStudySeconds,
}) {
  const playerHostRef = useRef(null);
  const playerRef = useRef(null);
  const videoRef = useRef(video);
  const playRequestRef = useRef(playRequest);
  const playbackSpeedRef = useRef(playbackSpeed);
  const onPlaybackStartRef = useRef(onPlaybackStart);
  const onPlaybackStateChangeRef = useRef(onPlaybackStateChange);
  const onEndedRef = useRef(onEnded);
  const lastLoggedRequestRef = useRef(null);
  const [playerStatus, setPlayerStatus] = useState("loading");
  const [playerError, setPlayerError] = useState("");

  playRequestRef.current = playRequest;
  videoRef.current = video;
  playbackSpeedRef.current = playbackSpeed;
  onPlaybackStartRef.current = onPlaybackStart;
  onPlaybackStateChangeRef.current = onPlaybackStateChange;
  onEndedRef.current = onEnded;

  useEffect(() => {
    let active = true;

    setPlayerStatus("loading");
    setPlayerError("");

    loadYouTubeIframeApi()
      .then((youtube) => {
        if (!active || !playerHostRef.current) {
          return;
        }

        const playerMount = document.createElement("div");
        playerHostRef.current.replaceChildren(playerMount);
        const player = new youtube.Player(playerMount, {
          width: "100%",
          height: "100%",
          playerVars: {
            autoplay: 0,
            controls: 1,
            origin: window.location.origin,
            playsinline: 1,
          },
          events: {
            onReady: () => {
              if (active) {
                playerRef.current = player;
                controllerRef.current = {
                  getCurrentTime: () => player.getCurrentTime(),
                  seekTo: (seconds) => player.seekTo(seconds, true),
                };
                setPlayerStatus("ready");
                if (playRequestRef.current > 0) {
                  player.loadVideoById(video.videoId);
                } else {
                  player.cueVideoById(video.videoId);
                }
                player.setPlaybackRate(playbackSpeedRef.current);
              }
            },
            onStateChange: (event) => {
              if (!active) {
                return;
              }
              onPlaybackStateChangeRef.current(
                event.data === youtube.PlayerState.PLAYING,
                videoRef.current,
              );
              if (event.data === youtube.PlayerState.CUED) {
                player.setPlaybackRate(playbackSpeedRef.current);
              } else if (event.data === youtube.PlayerState.PLAYING) {
                if (lastLoggedRequestRef.current !== playRequestRef.current) {
                  lastLoggedRequestRef.current = playRequestRef.current;
                  onPlaybackStartRef.current(videoRef.current);
                }
              } else if (
                event.data === youtube.PlayerState.ENDED ||
                event.data === 0
              ) {
                onEndedRef.current(videoRef.current);
              }
            },
            onError: () => {
              if (active) {
                onPlaybackStateChangeRef.current(false, { entryId: video.entryId });
                setPlayerStatus("error");
                setPlayerError(
                  "YouTube couldn't play this video. It may be unavailable or embedding may be disabled.",
                );
              }
            },
          },
        });
      })
      .catch(() => {
        if (active) {
          setPlayerStatus("error");
          setPlayerError(
            "The YouTube player couldn't be loaded. Check your connection and try again.",
          );
        }
      });

    return () => {
      active = false;
      onPlaybackStateChangeRef.current(false, { entryId: video.entryId });
      controllerRef.current = null;
      playerRef.current?.destroy();
      playerRef.current = null;
      playerHostRef.current?.replaceChildren();
    };
  }, [controllerRef, video.entryId, video.videoId]);

  useEffect(() => {
    if (playRequest === 0) {
      return;
    }
    playerRef.current?.loadVideoById(video.videoId);
  }, [playRequest, video.videoId]);

  useEffect(() => {
    playerRef.current?.setPlaybackRate(playbackSpeed);
  }, [playbackSpeed]);

  return (
    <section
      aria-labelledby="youtube-player-title"
      className="player-panel mb-6 overflow-hidden rounded-[18px] border border-white/[0.07]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
        <div>
          <h2
            className="text-[13px] font-semibold text-slate-200"
            id="youtube-player-title"
          >
            Official YouTube player
          </h2>
          <p className="mt-1 text-[10px] text-slate-500">
            Playback controls and ad experience are provided by YouTube.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="session-timer-pill">Studied today: {formatStudyDuration(todayStudySeconds)}</span>
          <code className="rounded-md bg-white/[0.04] px-2.5 py-1.5 font-mono text-[10px] text-slate-400">
            {video.videoId}
          </code>
        </div>
      </div>

      <div className="youtube-player-frame">
        <div className="youtube-player-host" ref={playerHostRef} />
        {playerStatus !== "ready" && (
          <div
            aria-live="polite"
            className={`player-message ${
              playerStatus === "error" ? "player-message-error" : ""
            }`}
            role="status"
          >
            {playerStatus === "error"
              ? playerError
              : "Connecting to YouTube…"}
          </div>
        )}
      </div>
    </section>
  );
}

function StudyNotes({ videoId, notes, onAdd, onDelete, onSeek }) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");

  function handleSubmit(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) {
      setError("Write a note before adding it.");
      return;
    }

    try {
      onAdd(videoId, text);
      setDraft("");
      setError("");
    } catch (reason) {
      setError(reason.message);
    }
  }

  return (
    <section
      aria-labelledby="study-notes-title"
      className="notes-panel mb-6 overflow-hidden rounded-[18px] border border-white/[0.07]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
        <div>
          <h2
            className="text-[13px] font-semibold text-slate-200"
            id="study-notes-title"
          >
            Study Notes
          </h2>
          <p className="mt-1 text-[10px] text-slate-500">
            Notes are saved for this video and linked to the current player time.
          </p>
        </div>
        <span className="rounded-md bg-white/[0.04] px-2.5 py-1.5 font-mono text-[10px] text-slate-500">
          {videoId}
        </span>
      </div>
      <form className="notes-form flex items-center gap-2 p-4 sm:p-5" onSubmit={handleSubmit}>
        <label className="sr-only" htmlFor="study-note-input">
          Study note
        </label>
        <textarea
          className="notes-input min-h-11 min-w-0 flex-1 resize-y rounded-xl px-3.5 py-3 text-[11px] leading-relaxed text-slate-200 outline-none placeholder:text-slate-600 focus:border-violet-300/40 focus:ring-2 focus:ring-violet-300/10"
          id="study-note-input"
          maxLength={1000}
          onChange={(event) => {
            setDraft(event.target.value);
            setError("");
          }}
          placeholder="Capture an idea or key takeaway…"
          value={draft}
        />
        <button
          className="url-submit inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-[10px] font-semibold text-white transition"
          type="submit"
        >
          <Plus aria-hidden="true" className="h-4 w-4" />
          Add Note
        </button>
      </form>
      {error && (
        <p className="url-feedback-error px-5 pb-3 text-[10px]" role="alert">
          {error}
        </p>
      )}
      {notes.length === 0 ? (
        <p className="px-5 pb-5 text-[10px] text-slate-600">
          No notes for this video yet.
        </p>
      ) : (
        <div className="divide-y divide-white/[0.05]">
          {notes.map((note) => (
            <div className="note-row flex items-start gap-3 px-4 py-3 sm:px-5" key={note.id}>
              <button
                aria-label={`Jump to ${formatTimestamp(note.timestamp)}`}
                className="note-timestamp shrink-0 rounded-lg px-2.5 py-1.5 font-mono text-[10px] font-medium"
                onClick={() => onSeek(note.timestamp)}
                type="button"
              >
                {formatTimestamp(note.timestamp)}
              </button>
              <p className="min-w-0 flex-1 whitespace-pre-wrap break-words py-1 text-[11px] leading-relaxed text-slate-300">
                {note.text}
              </p>
              <ActionButton
                aria-label={`Delete note at ${formatTimestamp(note.timestamp)}`}
                className="icon-action icon-action-danger shrink-0"
                onClick={() => onDelete(videoId, note.id)}
              >
                <span aria-hidden="true">×</span>
              </ActionButton>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function StudyTracker({ data, onGoalChange }) {
  const [trendRange, setTrendRange] = useState(7);
  const totalsBySubject = {};
  const secondsByDate = {};
  for (const [date, subjects] of Object.entries(data.studyTime)) {
    secondsByDate[date] = Object.values(subjects).reduce(
      (total, seconds) => total + seconds,
      0,
    );
    for (const [subject, seconds] of Object.entries(subjects)) {
      totalsBySubject[subject] = (totalsBySubject[subject] ?? 0) + seconds;
    }
  }

  const sortedSubjects = Object.entries(totalsBySubject)
    .sort((left, right) => right[1] - left[1])
    .map(([subject]) => subject);
  const totalSeconds = Object.values(secondsByDate).reduce(
    (total, seconds) => total + seconds,
    0,
  );
  const today = getLocalDateKey();
  const todaySeconds = secondsByDate[today] ?? 0;
  const goalSeconds = data.settings.dailyGoalMinutes * 60;
  const goalPercent = Math.min(100, (todaySeconds / goalSeconds) * 100);
  const mostStudiedSubject = sortedSubjects[0] ?? "Not enough data yet";
  let streak = 0;
  const streakDate = new Date();
  if (!secondsByDate[today]) {
    streakDate.setDate(streakDate.getDate() - 1);
  }
  while (secondsByDate[getLocalDateKey(streakDate)] > 0) {
    streak += 1;
    streakDate.setDate(streakDate.getDate() - 1);
  }

  const videoCounts = Object.fromEntries(
    sortedSubjects.map((subject) => [
      subject,
      new Set(
        data.studyLog
          .filter((session) => session.subject === subject)
          .map((session) => session.videoId),
      ).size,
    ]),
  );
  const trendDays = Array.from({ length: trendRange }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (trendRange - index - 1));
    const key = getLocalDateKey(date);
    return {
      date: key,
      subjects: data.studyTime[key] ?? {},
      total: secondsByDate[key] ?? 0,
    };
  });
  const maxTrendSeconds = Math.max(60, ...trendDays.map((day) => day.total));
  const circleRadius = 49;
  const circumference = 2 * Math.PI * circleRadius;
  let offset = 0;

  return (
    <div className="study-tracker">
      <div className="tracker-kpi-grid mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <section className="tracker-panel tracker-kpi">
          <span>Total hours studied</span>
          <strong>{(totalSeconds / 3600).toFixed(1)}h</strong>
          <small>Across all recorded sessions</small>
        </section>
        <section className="tracker-panel tracker-kpi">
          <span>Today's study time</span>
          <strong>{formatStudyDuration(todaySeconds)}</strong>
          <div className="tracker-goal-meter"><span style={{ width: `${goalPercent}%` }} /></div>
          <small>{Math.floor(todaySeconds / 60)} of {data.settings.dailyGoalMinutes} goal minutes</small>
        </section>
        <section className="tracker-panel tracker-kpi">
          <span>Current study streak</span>
          <strong>{streak} {streak === 1 ? "day" : "days"}</strong>
          <small>Consecutive days with study time</small>
        </section>
        <section className="tracker-panel tracker-kpi">
          <span>Most studied subject</span>
          <strong className="tracker-kpi-subject">{mostStudiedSubject}</strong>
          <small>{totalsBySubject[mostStudiedSubject] ? formatStudyDuration(totalsBySubject[mostStudiedSubject]) : "Keep studying to build your stats"}</small>
        </section>
      </div>

      <div className="tracker-chart-grid mb-5 grid gap-4 xl:grid-cols-2">
        <section aria-labelledby="subject-distribution-title" className="tracker-panel tracker-chart-panel">
          <div className="tracker-panel-heading">
            <div>
              <h2 id="subject-distribution-title">Subject distribution</h2>
              <p>How your study time is divided.</p>
            </div>
          </div>
          {sortedSubjects.length === 0 ? (
            <p className="tracker-empty">Your subject chart will appear after your first study session.</p>
          ) : (
            <div className="tracker-donut-layout">
              <svg aria-label="Study time by subject" className="tracker-donut" role="img" viewBox="0 0 140 140">
                <circle cx="70" cy="70" r={circleRadius} fill="none" stroke="rgb(255 255 255 / 6%)" strokeWidth="14" />
                {sortedSubjects.map((subject) => {
                  const seconds = totalsBySubject[subject];
                  const length = (seconds / totalSeconds) * circumference;
                  const segment = (
                    <circle
                      cx="70"
                      cy="70"
                      fill="none"
                      key={subject}
                      r={circleRadius}
                      stroke={getSubjectColor(sortedSubjects, subject)}
                      strokeDasharray={`${length} ${circumference - length}`}
                      strokeDashoffset={-offset}
                      strokeWidth="14"
                      transform="rotate(-90 70 70)"
                    />
                  );
                  offset += length;
                  return segment;
                })}
                <text className="tracker-donut-total" textAnchor="middle" x="70" y="67">
                  {(totalSeconds / 3600).toFixed(1)}h
                </text>
                <text className="tracker-donut-caption" textAnchor="middle" x="70" y="83">total</text>
              </svg>
              <div className="tracker-legend">
                {sortedSubjects.map((subject) => {
                  const seconds = totalsBySubject[subject];
                  return (
                    <div className="tracker-legend-item" key={subject}>
                      <span className="tracker-legend-dot" style={{ backgroundColor: getSubjectColor(sortedSubjects, subject) }} />
                      <span className="tracker-legend-name">{subject}</span>
                      <span>{formatStudyDuration(seconds)} · {Math.round((seconds / totalSeconds) * 100)}%</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        <section aria-labelledby="subject-comparison-title" className="tracker-panel tracker-chart-panel">
          <div className="tracker-panel-heading">
            <div>
              <h2 id="subject-comparison-title">Subject comparison</h2>
              <p>Study time and distinct videos by subject.</p>
            </div>
          </div>
          {sortedSubjects.length === 0 ? (
            <p className="tracker-empty">Subject comparisons will appear here as you study.</p>
          ) : (
            <div className="tracker-subject-bars">
              {sortedSubjects.map((subject) => (
                <div className="tracker-subject-bar-row" key={subject}>
                  <div className="tracker-subject-bar-label">
                    <span>{subject}</span>
                    <small>{formatStudyDuration(totalsBySubject[subject])} · {videoCounts[subject]} {videoCounts[subject] === 1 ? "video" : "videos"}</small>
                  </div>
                  <div className="tracker-bar-track">
                    <span
                      style={{
                        backgroundColor: getSubjectColor(sortedSubjects, subject),
                        width: `${(totalsBySubject[subject] / totalsBySubject[sortedSubjects[0]]) * 100}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section aria-labelledby="daily-trend-title" className="tracker-panel tracker-chart-panel mb-5">
        <div className="tracker-panel-heading">
          <div>
            <h2 id="daily-trend-title">Daily study trend</h2>
            <p>Study minutes per day, stacked by subject.</p>
          </div>
          <div aria-label="Trend range" className="tracker-range-toggle" role="group">
            {[7, 30].map((days) => (
              <button
                aria-pressed={trendRange === days}
                className={trendRange === days ? "active" : ""}
                key={days}
                onClick={() => setTrendRange(days)}
                type="button"
              >
                {days} days
              </button>
            ))}
          </div>
        </div>
        <div className="tracker-trend-scroll">
          <svg
            aria-label={`Daily study time for the last ${trendRange} days`}
            className="tracker-trend-chart"
            role="img"
            viewBox="0 0 720 240"
            preserveAspectRatio="none"
          >
            {[0, 1, 2, 3].map((tick) => {
              const y = 16 + 172 - (tick / 3) * 172;
              return (
                <g key={tick}>
                  <line x1="42" x2="710" y1={y} y2={y} />
                  <text x="0" y={y + 3}>{Math.round((maxTrendSeconds / 60) * (tick / 3))}m</text>
                </g>
              );
            })}
            {trendDays.map((day, index) => {
              const slotWidth = 668 / trendRange;
              const barWidth = Math.max(4, slotWidth * 0.68);
              const x = 42 + index * slotWidth + (slotWidth - barWidth) / 2;
              let stackedHeight = 0;
              return (
                <g key={day.date}>
                  {sortedSubjects.map((subject) => {
                    const seconds = day.subjects[subject] ?? 0;
                    if (seconds === 0) {
                      return null;
                    }
                    const height = (seconds / maxTrendSeconds) * 172;
                    const y = 188 - stackedHeight - height;
                    stackedHeight += height;
                    return (
                      <rect
                        fill={getSubjectColor(sortedSubjects, subject)}
                        key={subject}
                        rx="2"
                        x={x}
                        y={y}
                        width={barWidth}
                        height={height}
                      />
                    );
                  })}
                  {(trendRange === 7 || index % 5 === 0 || index === trendRange - 1) && (
                    <text className="tracker-trend-day" textAnchor="middle" x={x + barWidth / 2} y="216">
                      {`${Number(day.date.slice(5, 7))}/${Number(day.date.slice(8, 10))}`}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </section>

      <section aria-labelledby="recent-study-title" className="tracker-panel tracker-log-panel">
        <div className="tracker-panel-heading">
          <div>
            <h2 id="recent-study-title">Recent study log</h2>
            <p>Your latest active playback sessions.</p>
          </div>
        </div>
        {data.studyLog.length === 0 ? (
          <p className="tracker-empty">No study sessions recorded yet. Time is tracked while a video is playing.</p>
        ) : (
          <div className="tracker-table-wrap">
            <table className="tracker-table">
              <thead>
                <tr><th>Date</th><th>Video</th><th>Subject</th><th>Duration</th></tr>
              </thead>
              <tbody>
                {data.studyLog.slice(0, 15).map((session) => (
                  <tr key={session.id}>
                    <td>{formatStudyDate(session.date)}</td>
                    <td className="tracker-log-title">{session.title}</td>
                    <td><SubjectTag subject={session.subject} /></td>
                    <td>{formatStudyDuration(session.seconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function App() {
  const [initialLoad] = useState(() => readAppData());
  const [data, setData] = useState(initialLoad.data);
  const [currentView, setCurrentView] = useState("Dashboard");
  const [selectedPlaylistId, setSelectedPlaylistId] = useState(null);
  const [editingPlaylistId, setEditingPlaylistId] = useState(null);
  const [deletingPlaylistId, setDeletingPlaylistId] = useState(null);
  const [playlistName, setPlaylistName] = useState("");
  const [playlistSubject, setPlaylistSubject] = useState(DEFAULT_SUBJECT);
  const [playlistError, setPlaylistError] = useState("");
  const [playRequest, setPlayRequest] = useState(0);
  const [storageMessage, setStorageMessage] = useState(initialLoad.warning);
  const [focusMode, setFocusMode] = useState(false);
  const [isActivelyPlaying, setIsActivelyPlaying] = useState(false);
  const [activeStudySession, setActiveStudySession] = useState(null);
  const playerControllerRef = useRef(null);
  const importFileRef = useRef(null);
  const activeStudySessionRef = useRef(null);

  useEffect(() => {
    try {
      writeAppData(data);
      setStorageMessage(null);
    } catch {
      setStorageMessage(
        "Your changes are active, but StudyTube could not save them in this browser.",
      );
    }
  }, [data]);

  useEffect(() => {
    if (!deletingPlaylistId) {
      return undefined;
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setDeletingPlaylistId(null);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [deletingPlaylistId]);

  const selectedPlaylist =
    data.playlists.find((playlist) => playlist.id === selectedPlaylistId) ?? null;
  const editingPlaylist =
    data.playlists.find((playlist) => playlist.id === editingPlaylistId) ?? null;
  const deletingPlaylist =
    data.playlists.find((playlist) => playlist.id === deletingPlaylistId) ?? null;
  const activeVideo =
    data.activeQueueIndex >= 0
      ? data.queue[data.activeQueueIndex] ?? null
      : null;
  const todayDate = getLocalDateKey();
  const todayStudySeconds = Object.values(data.studyTime[todayDate] ?? {}).reduce(
    (total, seconds) => total + seconds,
    0,
  );
  const subjects = [...new Set([
    ...COMMON_SUBJECTS,
    ...data.playlists.map((playlist) => playlist.subject),
    ...data.playlists.flatMap((playlist) =>
      playlist.videos.map((video) => video.subject),
    ),
    ...data.queue.map((video) => video.subject),
    ...data.history.map((video) => video.subject),
    ...data.studyLog.map((session) => session.subject),
    ...Object.values(data.studyTime).flatMap((daily) => Object.keys(daily)),
  ])];

  useEffect(() => {
    if (!isActivelyPlaying || !activeStudySession) {
      return undefined;
    }

    const timer = window.setInterval(() => {
      const date = getLocalDateKey();
      const sessionId = activeStudySession.id;
      const subject = activeStudySession.subject;
      setData((previous) => {
        const studyLog = previous.studyLog.map((session) =>
          session.id === sessionId
            ? { ...session, seconds: session.seconds + 1 }
            : session,
        );
        const daily = previous.studyTime[date] ?? {};
        return {
          ...previous,
          studyLog,
          studyTime: {
            ...previous.studyTime,
            [date]: { ...daily, [subject]: (daily[subject] ?? 0) + 1 },
          },
        };
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [activeStudySession, isActivelyPlaying]);

  function handlePlaybackStateChange(isPlaying, video) {
    const currentSession = activeStudySessionRef.current;
    if (!isPlaying) {
      if (currentSession?.entryId === video.entryId) {
        setIsActivelyPlaying(false);
      }
      return;
    }

    setIsActivelyPlaying(true);
    if (currentSession?.entryId === video.entryId) {
      setActiveStudySession(currentSession);
      return;
    }

    const session = {
      id: createId(),
      entryId: video.entryId,
      date: getLocalDateKey(),
      videoId: video.videoId,
      title: video.title,
      subject: video.subject || DEFAULT_SUBJECT,
      seconds: 0,
      startedAt: new Date().toISOString(),
    };
    activeStudySessionRef.current = session;
    setActiveStudySession(session);
    setData((previous) => ({
      ...previous,
      studyLog: [session, ...previous.studyLog],
    }));
  }

  function addVideo(videoId, destination, subject = DEFAULT_SUBJECT) {
    const targetPlaylist = data.playlists.find((item) => item.id === destination);
    if (destination !== "queue" && !targetPlaylist) {
      setStorageMessage("Select a playlist that still exists, then try again.");
      return;
    }

    const resolvedSubject =
      destination === "queue"
        ? subject.trim() || DEFAULT_SUBJECT
        : subject.trim() || targetPlaylist.subject || DEFAULT_SUBJECT;
    const video = {
      ...createVideoEntry(
      videoId,
      data.customTitles[videoId] ?? `YouTube video ${videoId}`,
      ),
      subject: resolvedSubject,
    };
    if (destination === "queue") {
      setData((previous) => ({
        ...previous,
        queue: [...previous.queue, video],
        activeQueueIndex:
          previous.activeQueueIndex < 0 ? 0 : previous.activeQueueIndex,
      }));
      setCurrentView("Dashboard");
    } else {
      setData((previous) => ({
        ...previous,
        playlists: previous.playlists.map((item) =>
          item.id === destination
            ? { ...item, videos: [...item.videos, video] }
            : item,
        ),
      }));
      setSelectedPlaylistId(destination);
      setCurrentView("My Playlists");
    }

    const fallbackTitle = `YouTube video ${videoId}`;
    void fetchYouTubeTitle(videoId).then((title) => {
      if (title === fallbackTitle) {
        return;
      }

      setData((previous) => {
        if (previous.customTitles[videoId]) {
          return previous;
        }

        let changed = false;
        const updateTitle = (entry) => {
          if (entry.videoId !== videoId || entry.title !== fallbackTitle) {
            return entry;
          }
          changed = true;
          return { ...entry, title };
        };
        const queue = previous.queue.map(updateTitle);
        const history = previous.history.map(updateTitle);
        const playlists = previous.playlists.map((playlist) => ({
          ...playlist,
          videos: playlist.videos.map(updateTitle),
        }));
        return changed ? { ...previous, queue, history, playlists } : previous;
      });
    });
  }

  async function importVideos({
    text,
    destination,
    subject = DEFAULT_SUBJECT,
    newPlaylistName = "",
  }) {
    const { videoIds, playlistIds } = parseYouTubeLinks(text);
    const feeds = await Promise.all(
      playlistIds.map(fetchYouTubePlaylist),
    );
    const playlistVideoIds = feeds.flatMap((feed) => feed.videoIds);
    const uniqueIds = [...new Set([...videoIds, ...playlistVideoIds])].filter(
      (videoId) => /^[A-Za-z0-9_-]{11}$/.test(videoId),
    );
    if (uniqueIds.length === 0) {
      throw new Error("Paste at least one valid YouTube video or playlist URL.");
    }

    let targetPlaylist =
      destination !== "queue" && destination !== "create"
        ? data.playlists.find((playlist) => playlist.id === destination)
        : null;
    if (destination !== "queue" && destination !== "create" && !targetPlaylist) {
      throw new Error("Select a playlist that still exists, then try again.");
    }

    const subjectTag = subject.trim().slice(0, 60) || DEFAULT_SUBJECT;
    const titles = await fetchYouTubeTitles(uniqueIds);
    const videos = uniqueIds.map((videoId, index) => ({
      ...createVideoEntry(
        videoId,
        data.customTitles[videoId] ?? titles[index],
      ),
      subject: subjectTag,
    }));

    if (destination === "queue") {
      setData((previous) => ({
        ...previous,
        queue: [...previous.queue, ...videos],
        activeQueueIndex:
          previous.activeQueueIndex < 0 ? 0 : previous.activeQueueIndex,
      }));
      setCurrentView("Dashboard");
    } else if (destination === "create") {
      const name =
        newPlaylistName.trim() ||
        feeds.find((feed) => feed.title)?.title ||
        "Imported YouTube Playlist";
      if (data.playlists.some((playlist) => playlist.name.toLowerCase() === name.toLowerCase())) {
        throw new Error("A playlist with that name already exists.");
      }
      const playlist = {
        id: createId(),
        name,
        subject: subjectTag,
        videos,
        createdAt: new Date().toISOString(),
      };
      setData((previous) => ({
        ...previous,
        playlists: [...previous.playlists, playlist],
      }));
      setSelectedPlaylistId(playlist.id);
      setCurrentView("My Playlists");
    } else {
      setData((previous) => ({
        ...previous,
        playlists: previous.playlists.map((playlist) =>
          playlist.id === targetPlaylist.id
            ? { ...playlist, videos: [...playlist.videos, ...videos] }
            : playlist,
        ),
      }));
      setSelectedPlaylistId(targetPlaylist.id);
      setCurrentView("My Playlists");
    }

    return { count: videos.length };
  }

  function renameVideoTitle(videoId, title) {
    setData((previous) => {
      const rename = (video) =>
        video.videoId === videoId ? { ...video, title } : video;
      return {
        ...previous,
        queue: previous.queue.map(rename),
        history: previous.history.map(rename),
        playlists: previous.playlists.map((playlist) => ({
          ...playlist,
          videos: playlist.videos.map(rename),
        })),
        customTitles: { ...previous.customTitles, [videoId]: title },
      };
    });
  }

  function addVideoToPlaylist(video, playlistId) {
    setData((previous) => ({
      ...previous,
      playlists: previous.playlists.map((playlist) =>
        playlist.id === playlistId
          ? {
              ...playlist,
              videos: [
                ...playlist.videos,
                {
                  ...video,
                  entryId: createId(),
                  subject:
                    video.subject === DEFAULT_SUBJECT
                      ? playlist.subject
                      : video.subject,
                },
              ],
            }
          : playlist,
      ),
    }));
  }

  function updateVideoSubject(entryId, subject) {
    let updatedSession = null;
    const activeSession = activeStudySessionRef.current;
    const activeEntry = data.queue.find((video) => video.entryId === entryId);
    if (
      activeSession?.entryId === entryId &&
      activeEntry &&
      activeSession.subject !== subject
    ) {
      updatedSession = {
        ...activeSession,
        id: createId(),
        subject,
        title: activeEntry.title,
        seconds: 0,
        startedAt: new Date().toISOString(),
      };
      activeStudySessionRef.current = updatedSession;
      setActiveStudySession(updatedSession);
    }

    setData((previous) => {
      const update = (video) =>
        video.entryId === entryId ? { ...video, subject } : video;
      return {
        ...previous,
        queue: previous.queue.map(update),
        history: previous.history.map(update),
        playlists: previous.playlists.map((playlist) => ({
          ...playlist,
          videos: playlist.videos.map(update),
        })),
        studyLog: updatedSession
          ? [updatedSession, ...previous.studyLog]
          : previous.studyLog,
      };
    });
  }

  function updateVideoCompletion(videoId, completed) {
    const completedAt = completed ? new Date().toISOString() : null;
    setData((previous) => {
      const update = (video) => {
        if (video.videoId !== videoId || video.completed === completed) {
          return video;
        }
        return { ...video, completed, completedAt };
      };
      return {
        ...previous,
        queue: previous.queue.map(update),
        history: previous.history.map(update),
        playlists: previous.playlists.map((playlist) => ({
          ...playlist,
          videos: playlist.videos.map(update),
        })),
      };
    });
  }

  function savePlaylistDetails({
    id,
    name,
    subject,
    updateVideoSubjects,
  }) {
    setData((previous) => ({
      ...previous,
      playlists: previous.playlists.map((playlist) => {
        if (playlist.id !== id) {
          return playlist;
        }
        return {
          ...playlist,
          name,
          subject,
          videos: updateVideoSubjects
            ? playlist.videos.map((video) =>
                video.subject === playlist.subject
                  ? { ...video, subject }
                  : video,
              )
            : playlist.videos,
        };
      }),
    }));
    setEditingPlaylistId(null);
  }

  function movePlaylistEntry(playlistId, index, direction) {
    setData((previous) => ({
      ...previous,
      playlists: previous.playlists.map((playlist) => {
        if (
          playlist.id !== playlistId ||
          index + direction < 0 ||
          index + direction >= playlist.videos.length
        ) {
          return playlist;
        }
        const videos = [...playlist.videos];
        [videos[index], videos[index + direction]] = [
          videos[index + direction],
          videos[index],
        ];
        return { ...playlist, videos };
      }),
    }));
  }

  function createPlaylistWithVideo(video, name) {
    const playlist = {
      id: createId(),
      name,
      subject: video.subject || DEFAULT_SUBJECT,
      videos: [{ ...video, entryId: createId() }],
      createdAt: new Date().toISOString(),
    };
    setData((previous) => ({
      ...previous,
      playlists: [...previous.playlists, playlist],
    }));
    setSelectedPlaylistId(playlist.id);
    setCurrentView("My Playlists");
  }

  function createPlaylist(event) {
    event.preventDefault();
    const name = playlistName.trim();
    if (!name) {
      setPlaylistError("Give your playlist a name first.");
      return;
    }
    if (data.playlists.some((playlist) => playlist.name.toLowerCase() === name.toLowerCase())) {
      setPlaylistError("A playlist with that name already exists.");
      return;
    }

    const playlist = {
      id: createId(),
      name,
      subject: playlistSubject.trim() || DEFAULT_SUBJECT,
      videos: [],
      createdAt: new Date().toISOString(),
    };
    setData((previous) => ({
      ...previous,
      playlists: [...previous.playlists, playlist],
    }));
    setSelectedPlaylistId(playlist.id);
    setPlaylistName("");
    setPlaylistSubject(DEFAULT_SUBJECT);
    setPlaylistError("");
  }

  function startQueue(videos, startIndex = 0) {
    if (videos.length === 0) {
      return;
    }
    const queue = videos.map((video) => ({ ...video, entryId: createId() }));
    setData((previous) => ({
      ...previous,
      queue,
      activeQueueIndex: Math.min(Math.max(startIndex, 0), queue.length - 1),
    }));
    setPlayRequest((request) => request + 1);
    setCurrentView("Dashboard");
  }

  function playQueueIndex(index) {
    if (index < 0 || index >= data.queue.length) {
      return;
    }
    setData((previous) => ({ ...previous, activeQueueIndex: index }));
    setPlayRequest((request) => request + 1);
    setCurrentView("Dashboard");
  }

  function stepQueue(direction) {
    playQueueIndex(data.activeQueueIndex + direction);
  }

  function appendPlaylistToQueue(playlist) {
    if (playlist.videos.length === 0) {
      return;
    }
    setData((previous) => ({
      ...previous,
      queue: [
        ...previous.queue,
        ...playlist.videos.map((video) => ({ ...video, entryId: createId() })),
      ],
      activeQueueIndex:
        previous.activeQueueIndex < 0 ? 0 : previous.activeQueueIndex,
    }));
    setCurrentView("Dashboard");
  }

  function removeQueueEntry(entryId) {
    setData((previous) => {
      const removedIndex = previous.queue.findIndex(
        (video) => video.entryId === entryId,
      );
      if (removedIndex < 0) {
        return previous;
      }

      const queue = previous.queue.filter((video) => video.entryId !== entryId);
      let activeQueueIndex = previous.activeQueueIndex;
      if (queue.length === 0) {
        activeQueueIndex = -1;
      } else if (removedIndex < activeQueueIndex) {
        activeQueueIndex -= 1;
      } else if (removedIndex === activeQueueIndex) {
        activeQueueIndex = Math.min(activeQueueIndex, queue.length - 1);
      }
      return { ...previous, queue, activeQueueIndex };
    });
  }

  function removePlaylistEntry(playlistId, entryId) {
    setData((previous) => ({
      ...previous,
      playlists: previous.playlists.map((playlist) =>
        playlist.id === playlistId
          ? {
              ...playlist,
              videos: playlist.videos.filter(
                (video) => video.entryId !== entryId,
              ),
            }
          : playlist,
      ),
    }));
  }

  function deletePlaylist(playlistId) {
    setData((previous) => ({
      ...previous,
      playlists: previous.playlists.filter(
        (playlist) => playlist.id !== playlistId,
      ),
    }));
    if (selectedPlaylistId === playlistId) {
      setSelectedPlaylistId(null);
    }
  }

  function confirmDeletePlaylist() {
    if (deletingPlaylist) {
      deletePlaylist(deletingPlaylist.id);
      setDeletingPlaylistId(null);
    }
  }

  function recordPlayback(video) {
    const historyEntry = {
      ...video,
      entryId: createId(),
      playedAt: new Date().toISOString(),
    };
    setData((previous) => ({
      ...previous,
      history: [historyEntry, ...previous.history],
    }));
    if (data.settings.autoFocusOnPlay) {
      setFocusMode(true);
    }
  }

  function replayHistoryEntry(video) {
    startQueue([video]);
  }

  function clearHistory() {
    setData((previous) => ({ ...previous, history: [] }));
  }

  function removeHistoryEntry(entryId) {
    setData((previous) => ({
      ...previous,
      history: previous.history.filter((video) => video.entryId !== entryId),
    }));
  }

  function exportData() {
    try {
      const backup = {
        format: "studytube-backup",
        version: 1,
        exportedAt: new Date().toISOString(),
        data,
      };
      const blob = new Blob([JSON.stringify(backup, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `studytube-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
      setStorageMessage("Backup exported.");
    } catch {
      setStorageMessage("StudyTube could not export a backup in this browser.");
    }
  }

  async function importData(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    try {
      const parsed = JSON.parse(await file.text());
      const supportedBackupFormats = ["studytube-backup", "besttube-backup"];
      const backup = supportedBackupFormats.includes(parsed?.format)
        ? parsed
        : { data: parsed };
      if (
        (backup.format && !supportedBackupFormats.includes(backup.format)) ||
        (backup.format && backup.version !== 1)
      ) {
        throw new Error("Unsupported backup format.");
      }

      const imported = backup.data;
      const recognizedKeys = [
        "playlists",
        "history",
        "queue",
        "notes",
        "settings",
        "customTitles",
        "studyTime",
        "studyLog",
      ];
      if (
        !imported ||
        typeof imported !== "object" ||
        Array.isArray(imported) ||
        !recognizedKeys.some((key) => Object.prototype.hasOwnProperty.call(imported, key)) ||
        (imported.playlists !== undefined && !Array.isArray(imported.playlists)) ||
        (imported.history !== undefined && !Array.isArray(imported.history)) ||
        (imported.queue !== undefined && !Array.isArray(imported.queue)) ||
        (imported.notes !== undefined &&
          (!imported.notes || typeof imported.notes !== "object" || Array.isArray(imported.notes))) ||
        (imported.settings !== undefined &&
          (!imported.settings || typeof imported.settings !== "object" || Array.isArray(imported.settings))) ||
        (imported.studyTime !== undefined &&
          (!imported.studyTime || typeof imported.studyTime !== "object" || Array.isArray(imported.studyTime))) ||
        (imported.studyLog !== undefined && !Array.isArray(imported.studyLog))
      ) {
        throw new Error("The selected file is not a valid StudyTube backup.");
      }

      if (!window.confirm("Importing this backup will replace your current StudyTube data. Continue?")) {
        return;
      }

      const restored = normalizeAppData(imported);
      setData(restored);
      setSelectedPlaylistId(restored.playlists[0]?.id ?? null);
      setCurrentView("Dashboard");
      setFocusMode(false);
      setPlayRequest(0);
      setStorageMessage("Backup restored.");
    } catch {
      setStorageMessage("That file could not be imported. Choose a valid StudyTube JSON backup.");
    }
  }

  function updateSetting(name, value) {
    setData((previous) => ({
      ...previous,
      settings: { ...previous.settings, [name]: value },
    }));
  }

  function addStudyNote(videoId, text) {
    if (!playerControllerRef.current) {
      throw new Error("The video player is still loading. Try again in a moment.");
    }

    const timestamp = playerControllerRef.current.getCurrentTime();
    if (!Number.isFinite(timestamp) || timestamp < 0) {
      throw new Error("Could not read the current video time. Try again.");
    }

    const note = {
      id: createId(),
      timestamp,
      text,
      createdAt: new Date().toISOString(),
    };
    setData((previous) => ({
      ...previous,
      notes: {
        ...previous.notes,
        [videoId]: [...(previous.notes[videoId] ?? []), note].sort(
          (left, right) => left.timestamp - right.timestamp,
        ),
      },
    }));
  }

  function deleteStudyNote(videoId, noteId) {
    setData((previous) => {
      const remaining = (previous.notes[videoId] ?? []).filter(
        (note) => note.id !== noteId,
      );
      const notes = { ...previous.notes };
      if (remaining.length === 0) {
        delete notes[videoId];
      } else {
        notes[videoId] = remaining;
      }
      return { ...previous, notes };
    });
  }

  function seekToNote(seconds) {
    if (!playerControllerRef.current) {
      setStorageMessage("The video player is still loading. Try again in a moment.");
      return;
    }
    playerControllerRef.current.seekTo(seconds);
  }

  function enterFocusMode() {
    setCurrentView("Dashboard");
    setFocusMode(true);
  }

  function exitFocusMode() {
    setFocusMode(false);
  }

  function navigateTo(view) {
    setFocusMode(false);
    if (view !== "Dashboard") {
      setPlayRequest(0);
    }
    setCurrentView(view);
  }

  const title =
    currentView === "Dashboard"
      ? "Your learning dashboard"
      : currentView === "My Playlists"
        ? "My Playlists"
        : currentView === "Watch History"
          ? "Watch History"
          : currentView === "Study Tracker"
            ? "Study Tracker"
            : "Settings";

  return (
    <div
      className={cx("app-shell min-h-screen text-slate-200", focusMode && "focus-mode")}
      data-theme={data.settings.theme}
    >
      <Sidebar
        currentView={currentView}
        historyCount={data.history.length}
        onEnableFocusMode={enterFocusMode}
        onNavigate={navigateTo}
        playlistCount={data.playlists.length}
      />

      <main className="main-content min-w-0">
        <header className="topbar flex items-center justify-between border-b border-white/[0.06] px-8 py-[18px]">
          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <span className="text-slate-600">Workspace</span>
            <span className="text-slate-700">/</span>
            <span className="text-slate-300">{currentView}</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="quiet-badge hidden items-center gap-2 rounded-full px-3 py-1.5 sm:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-violet-300" />
              <span className="text-[10px] font-medium tracking-wide text-slate-400">
                Your quiet corner
              </span>
            </div>
            <div
              aria-label="StudyTube profile"
              className="grid h-8 w-8 place-items-center rounded-full border border-white/10 bg-[#20202e] text-[10px] font-semibold text-violet-200"
            >
              ST
            </div>
          </div>
        </header>

        <div className="dashboard-content mx-auto max-w-[1440px] px-8 pb-10 pt-9">
          <section className="dashboard-heading mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="mb-2 text-[11px] font-medium tracking-wide text-violet-300/80">
                {currentView === "Dashboard" ? "A fresh start" : "Your workspace"}
              </p>
              <h1 className="text-[27px] font-semibold tracking-[-0.045em] text-white sm:text-[30px]">
                {currentView === "Dashboard"
                  ? "Welcome to StudyTube"
                  : title}
              </h1>
              <p className="mt-2 text-[13px] text-slate-500">
                {currentView === "Dashboard"
                  ? "A calmer place to spend time learning."
                  : currentView === "My Playlists"
                    ? "Build focused collections for what you want to learn."
                    : currentView === "Watch History"
                      ? "Return to a lesson you have already watched."
                      : currentView === "Study Tracker"
                        ? "See how your study time and subject focus build over time."
                      : "Shape playback and manage your saved learning data."}
              </p>
            </div>
            {currentView === "Dashboard" && (
              <div className="date-chip rounded-xl px-3.5 py-2 text-[11px] text-slate-400">
                {title}
              </div>
            )}
          </section>

          {storageMessage && !focusMode && (
            <p className="storage-message mb-5 rounded-xl px-4 py-3 text-[11px]" role="status">
              {storageMessage}
            </p>
          )}

          {currentView === "Dashboard" && (
            <>
              <section
                aria-label="StudyTube introduction"
                className="hero-panel nonessential-dashboard-header relative mb-6 overflow-hidden rounded-[22px] border border-violet-300/[0.13]"
              >
                <div className="hero-glow" />
                <div className="hero-grid" />
                <div className="relative z-10 flex min-h-[218px] items-center justify-between gap-8 px-8 py-8 sm:px-10">
                  <div className="max-w-[510px]">
                    <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-violet-200/10 bg-violet-200/[0.06] px-3 py-1.5 text-[10px] font-medium tracking-wide text-violet-200/80">
                      <Icon className="h-3.5 w-3.5" name="spark" />
                      YOUR SPACE TO LEARN
                    </div>
                    <h2 className="max-w-[460px] text-[23px] font-semibold leading-[1.24] tracking-[-0.04em] text-white sm:text-[27px]">
                      Less browsing.
                      <br className="hidden sm:block" /> More{" "}
                      <span className="text-violet-200">becoming.</span>
                    </h2>
                    <p className="mt-3 max-w-[410px] text-[12px] leading-[1.8] text-slate-400">
                      Keep your attention on what you came to learn. This is your
                      simple, distraction-free home for focused study.
                    </p>
                  </div>
                  <div aria-hidden="true" className="hero-art relative hidden h-[158px] w-[220px] shrink-0 items-center justify-center lg:flex">
                    <div className="orbit orbit-one" />
                    <div className="orbit orbit-two" />
                    <div className="art-glow" />
                    <div className="art-card art-card-back"><Icon className="h-4 w-4" name="book" /></div>
                    <div className="art-card art-card-front">
                      <div className="art-play"><Icon className="h-5 w-5" name="play" /></div>
                      <div className="mt-3 h-1 w-16 rounded-full bg-white/15" />
                      <div className="mt-1.5 h-1 w-10 rounded-full bg-white/[0.08]" />
                    </div>
                    <span className="art-dot art-dot-one" />
                    <span className="art-dot art-dot-two" />
                  </div>
                </div>
                <div className="relative z-10 flex items-center gap-2 border-t border-white/[0.06] px-8 py-3 sm:px-10">
                  <span className="h-1.5 w-1.5 rounded-full bg-violet-300/80" />
                  <p className="text-[10px] text-slate-500">
                    Built to keep the noise out and the curiosity in.
                  </p>
                </div>
              </section>
              <div className="focus-hide">
                <VideoForm
                  onAdd={addVideo}
                  onBulkImport={importVideos}
                  playlists={data.playlists}
                  subjects={subjects}
                  preferredPlaylistId={selectedPlaylistId}
                />
              </div>
              {activeVideo ? (
                <YouTubePlayer
                  key={activeVideo.entryId}
                  onEnded={(video) => {
                    updateVideoCompletion(video.videoId, true);
                    if (data.settings.loopCurrentVideo) {
                      setPlayRequest((request) => request + 1);
                    } else if (
                      data.settings.autoplayNext &&
                      data.activeQueueIndex < data.queue.length - 1
                    ) {
                      stepQueue(1);
                    }
                  }}
                  onPlaybackStart={recordPlayback}
                  onPlaybackStateChange={handlePlaybackStateChange}
                  playRequest={playRequest}
                  playbackSpeed={data.settings.playbackSpeed}
                  controllerRef={playerControllerRef}
                  todayStudySeconds={todayStudySeconds}
                  video={activeVideo}
                />
              ) : (
                <section className="dashboard-panel mb-6 rounded-[18px] border border-white/[0.07]">
                  <EmptyState
                    description="Add a validated video to your study queue to get started."
                    icon="book"
                    title="Your queue is ready"
                  />
                </section>
              )}
              {activeVideo && (
                <StudyNotes
                  videoId={activeVideo.videoId}
                  notes={data.notes[activeVideo.videoId] ?? []}
                  onAdd={addStudyNote}
                  onDelete={deleteStudyNote}
                  onSeek={seekToNote}
                />
              )}
              <section className="queue-panel dashboard-panel mb-6 overflow-hidden rounded-[18px] border border-white/[0.07]">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
                  <div>
                    <h2 className="text-[12px] font-semibold text-slate-200">Study queue</h2>
                    <p className="mt-1 text-[10px] text-slate-600">
                      {data.queue.length} {data.queue.length === 1 ? "video" : "videos"} ·{" "}
                      {data.queue.filter((video) => video.completed).length} / {data.queue.length} Completed ·{" "}
                      {data.settings.autoplayNext ? "Autoplay next is on" : "Manual playback"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <ActionButton disabled={data.activeQueueIndex <= 0} onClick={() => stepQueue(-1)}>
                      Previous
                    </ActionButton>
                    <ActionButton disabled={data.activeQueueIndex < 0 || data.activeQueueIndex >= data.queue.length - 1} onClick={() => stepQueue(1)}>
                      Next
                    </ActionButton>
                  </div>
                </div>
                <VideoRows
                  activeEntryId={activeVideo?.entryId}
                  emptyLabel="Videos you add to the queue will appear here."
                  onAddToPlaylist={addVideoToPlaylist}
                  onCreatePlaylistWithVideo={createPlaylistWithVideo}
                  onRenameTitle={renameVideoTitle}
                  onSubjectChange={updateVideoSubject}
                  onToggleComplete={updateVideoCompletion}
                  onPlay={(_, index) => playQueueIndex(index)}
                  onRemove={removeQueueEntry}
                  playlists={data.playlists}
                  subjects={subjects}
                  videos={data.queue}
                />
              </section>
            </>
          )}

          {currentView === "My Playlists" && (
            <>
              <VideoForm
                onAdd={addVideo}
                onBulkImport={importVideos}
                playlists={data.playlists}
                subjects={subjects}
              />
              <div className="playlist-layout grid gap-5 lg:grid-cols-[minmax(230px,0.8fr)_minmax(0,1.5fr)]">
                <section className="dashboard-panel overflow-hidden rounded-[18px] border border-white/[0.07]">
                  <div className="border-b border-white/[0.06] px-5 py-4">
                    <h2 className="text-[12px] font-semibold text-slate-200">Your playlists</h2>
                  </div>
                  <form className="playlist-create flex gap-2 p-4" onSubmit={createPlaylist}>
                    <label className="sr-only" htmlFor="playlist-name">New playlist name</label>
                    <input
                      className="url-input min-w-0 flex-1 rounded-xl px-3 py-2.5 text-[11px] text-slate-200 outline-none"
                      id="playlist-name"
                      maxLength={60}
                      onChange={(event) => {
                        setPlaylistName(event.target.value);
                        setPlaylistError("");
                      }}
                      placeholder="Name a playlist"
                      value={playlistName}
                    />
                    <label className="sr-only" htmlFor="playlist-subject">Playlist subject</label>
                    <input
                      className="url-input min-w-[120px] flex-1 rounded-xl px-3 py-2.5 text-[11px] text-slate-200 outline-none"
                      id="playlist-subject"
                      list="studytube-subjects"
                      maxLength={60}
                      onChange={(event) => setPlaylistSubject(event.target.value)}
                      placeholder="Subject"
                      value={playlistSubject}
                    />
                    <button className="url-submit rounded-xl px-3 py-2 text-[11px] font-semibold text-white" type="submit">
                      Create
                    </button>
                  </form>
                  {playlistError && <p className="url-feedback-error px-4 pb-3 text-[10px]" role="alert">{playlistError}</p>}
                  {data.playlists.length === 0 ? (
                    <p className="px-5 pb-6 text-[11px] leading-relaxed text-slate-500">
                      Create a playlist to group videos around a topic or course.
                    </p>
                  ) : (
                    <div className="divide-y divide-white/[0.05]">
                      {data.playlists.map((playlist) => (
                        <div className="playlist-card-row flex items-center gap-2 px-3 py-2" key={playlist.id}>
                          <button
                            aria-pressed={selectedPlaylistId === playlist.id}
                            className={cx("playlist-select flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2 text-left", selectedPlaylistId === playlist.id && "playlist-select-active")}
                            onClick={() => setSelectedPlaylistId(playlist.id)}
                            type="button"
                          >
                            <Icon className="h-4 w-4 shrink-0 text-violet-200" name="stack" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[11px] font-medium text-slate-200">{playlist.name}</span>
                              <span className="mt-1 flex items-center gap-2 text-[9px] text-slate-600">
                                {playlist.videos.length} videos
                                <SubjectTag subject={playlist.subject} />
                              </span>
                            </span>
                            <Icon className="h-4 w-4 text-slate-600" name="arrow" />
                          </button>
                          <PlaylistCardMenu
                            onDelete={(item) => setDeletingPlaylistId(item.id)}
                            onEdit={(item) => setEditingPlaylistId(item.id)}
                            playlist={playlist}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </section>
                <section className="dashboard-panel min-h-[300px] overflow-hidden rounded-[18px] border border-white/[0.07]">
                  {selectedPlaylist ? (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-[13px] font-semibold text-slate-200">{selectedPlaylist.name}</h2>
                            <ActionButton
                              aria-label="Edit Playlist"
                              className="playlist-edit-button"
                              onClick={() => setEditingPlaylistId(selectedPlaylist.id)}
                            >
                              <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
                              Edit Playlist
                            </ActionButton>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2">
                            <span className="text-[10px] text-slate-600">{selectedPlaylist.videos.length} videos</span>
                            <SubjectTag subject={selectedPlaylist.subject} />
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <ActionButton disabled={selectedPlaylist.videos.length === 0} onClick={() => appendPlaylistToQueue(selectedPlaylist)}>Add to queue</ActionButton>
                          <ActionButton className="url-submit-button" disabled={selectedPlaylist.videos.length === 0} onClick={() => startQueue(selectedPlaylist.videos)}>Play playlist</ActionButton>
                        </div>
                      </div>
                      <VideoRows
                        emptyLabel="Use the Add a video form above to add videos directly to this playlist."
                        onAddToPlaylist={addVideoToPlaylist}
                        onCreatePlaylistWithVideo={createPlaylistWithVideo}
                        onRenameTitle={renameVideoTitle}
                        onSubjectChange={updateVideoSubject}
                        onToggleComplete={updateVideoCompletion}
                        onPlay={(_, index) => startQueue(selectedPlaylist.videos, index)}
                        onRemove={(entryId) => removePlaylistEntry(selectedPlaylist.id, entryId)}
                        onMoveUp={(index) => movePlaylistEntry(selectedPlaylist.id, index, -1)}
                        onMoveDown={(index) => movePlaylistEntry(selectedPlaylist.id, index, 1)}
                        playlists={data.playlists}
                        subjects={subjects}
                        videos={selectedPlaylist.videos}
                      />
                    </>
                  ) : (
                    <EmptyState
                      description="Create a playlist or select one from the list to manage its videos."
                      icon="stack"
                      title="Choose a playlist"
                    />
                  )}
                </section>
              </div>
            </>
          )}

          {currentView === "Watch History" && (
            <section className="dashboard-panel overflow-hidden rounded-[18px] border border-white/[0.07]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
                <div>
                  <h2 className="text-[12px] font-semibold text-slate-200">Recently watched</h2>
                  <p className="mt-1 text-[10px] text-slate-600">Videos are added when playback starts.</p>
                </div>
                <ActionButton className="text-action-danger" disabled={data.history.length === 0} onClick={clearHistory}>
                  Clear history
                </ActionButton>
              </div>
              {data.history.length === 0 ? (
                <EmptyState description="Start a video and it will appear here for quick replay." icon="clock" title="No watch history yet" />
              ) : (
                <div className="divide-y divide-white/[0.05]">
                  {data.history.map((video) => (
                    <div className="video-row flex items-center gap-3 px-4 py-3 sm:px-5" key={video.entryId}>
                      <span className="history-play-mark"><Icon className="h-4 w-4" name="play" /></span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11px] font-medium text-slate-200">{video.title}</p>
                        <div className="mt-1 flex items-center gap-2">
                          <span className="text-[9px] text-slate-600">{formatDate(video.playedAt)}</span>
                          <SubjectTag subject={video.subject} />
                        </div>
                      </div>
                      <ActionButton onClick={() => replayHistoryEntry(video)}>Replay</ActionButton>
                      <VideoItemMenu
                        onAddToPlaylist={addVideoToPlaylist}
                        onCreatePlaylistWithVideo={createPlaylistWithVideo}
                        onDelete={() => removeHistoryEntry(video.entryId)}
                        onPlay={() => replayHistoryEntry(video)}
                        onRenameTitle={renameVideoTitle}
                        onSubjectChange={updateVideoSubject}
                        onToggleComplete={updateVideoCompletion}
                        subjects={subjects}
                        playlists={data.playlists}
                        video={video}
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {currentView === "Settings" && (
            <section className="dashboard-panel overflow-hidden rounded-[18px] border border-white/[0.07]">
              <div className="border-b border-white/[0.06] px-5 py-4">
                <h2 className="settings-title flex items-center gap-2 text-[12px] font-semibold text-slate-200">
                  <Icon className="h-4 w-4 text-violet-300" name="spark" />
                  Study preferences
                </h2>
                <p className="mt-1 text-[10px] text-slate-600">Saved on this device.</p>
              </div>
              <div className="divide-y divide-white/[0.05]">
                <label className="setting-row flex flex-wrap items-center justify-between gap-4 px-5 py-5">
                  <span>
                    <span className="block text-[12px] font-medium text-slate-200">Theme</span>
                    <span className="mt-1 block text-[10px] leading-relaxed text-slate-500">Choose a comfortable look for your study space.</span>
                  </span>
                  <select
                    aria-label="Theme"
                    className="url-select rounded-xl px-3 py-2.5 text-[11px] text-slate-300 outline-none focus:border-violet-300/40"
                    onChange={(event) => updateSetting("theme", event.target.value)}
                    value={data.settings.theme}
                  >
                    <option value="midnight-indigo">Midnight Indigo</option>
                    <option value="oled-pure-black">OLED Pure Black</option>
                    <option value="calm-slate">Calm Slate</option>
                  </select>
                </label>
                <label className="setting-row flex cursor-pointer items-center justify-between gap-5 px-5 py-5">
                  <span>
                    <span className="block text-[12px] font-medium text-slate-200">Autoplay next video</span>
                    <span className="mt-1 block text-[10px] leading-relaxed text-slate-500">Start the next item in your queue when a video finishes.</span>
                  </span>
                  <span className="setting-switch-control">
                    <input
                      aria-label="Autoplay next video"
                      checked={data.settings.autoplayNext}
                      className="setting-toggle"
                      onChange={(event) => updateSetting("autoplayNext", event.target.checked)}
                      role="switch"
                      type="checkbox"
                    />
                    <span aria-hidden="true">{data.settings.autoplayNext ? "On" : "Off"}</span>
                  </span>
                </label>
                <label className="setting-row flex cursor-pointer items-center justify-between gap-5 px-5 py-5">
                  <span>
                    <span className="block text-[12px] font-medium text-slate-200">Loop current video</span>
                    <span className="mt-1 block text-[10px] leading-relaxed text-slate-500">Replay the current video when it ends.</span>
                  </span>
                  <span className="setting-switch-control">
                    <input
                      aria-label="Loop current video"
                      checked={data.settings.loopCurrentVideo}
                      className="setting-toggle"
                      onChange={(event) => updateSetting("loopCurrentVideo", event.target.checked)}
                      role="switch"
                      type="checkbox"
                    />
                    <span aria-hidden="true">{data.settings.loopCurrentVideo ? "On" : "Off"}</span>
                  </span>
                </label>
                <label className="setting-row flex cursor-pointer items-center justify-between gap-5 px-5 py-5">
                  <span>
                    <span className="block text-[12px] font-medium text-slate-200">Auto-enter Focus Mode on play</span>
                    <span className="mt-1 block text-[10px] leading-relaxed text-slate-500">Hide the sidebar and extras when video playback starts.</span>
                  </span>
                  <span className="setting-switch-control">
                    <input
                      aria-label="Auto-enter Focus Mode on play"
                      checked={data.settings.autoFocusOnPlay}
                      className="setting-toggle"
                      onChange={(event) => updateSetting("autoFocusOnPlay", event.target.checked)}
                      role="switch"
                      type="checkbox"
                    />
                    <span aria-hidden="true">{data.settings.autoFocusOnPlay ? "On" : "Off"}</span>
                  </span>
                </label>
                <label className="setting-row flex flex-wrap items-center justify-between gap-4 px-5 py-5">
                  <span>
                    <span className="block text-[12px] font-medium text-slate-200">Default playback speed</span>
                    <span className="mt-1 block text-[10px] leading-relaxed text-slate-500">Applied to videos as they load. You can also change speed in the YouTube player.</span>
                  </span>
                  <select
                    className="url-select rounded-xl px-3 py-2.5 text-[11px] text-slate-300 outline-none focus:border-violet-300/40"
                    onChange={(event) => updateSetting("playbackSpeed", Number(event.target.value))}
                    value={data.settings.playbackSpeed}
                  >
                    {PLAYBACK_SPEEDS.map((speed) => <option key={speed} value={speed}>{speed}x</option>)}
                  </select>
                </label>
                <label className="setting-row flex flex-wrap items-center justify-between gap-4 px-5 py-5">
                  <span>
                    <span className="block text-[12px] font-medium text-slate-200">Daily study goal</span>
                    <span className="mt-1 block text-[10px] leading-relaxed text-slate-500">Set your daily target in minutes for the Study Tracker.</span>
                  </span>
                  <span className="daily-goal-control">
                    <input
                      aria-label="Daily study goal in minutes"
                      max="1440"
                      min="1"
                      onChange={(event) => {
                        const minutes = Number(event.target.value);
                        if (Number.isInteger(minutes) && minutes >= 1 && minutes <= 1440) {
                          updateSetting("dailyGoalMinutes", minutes);
                        }
                      }}
                      type="number"
                      value={data.settings.dailyGoalMinutes}
                    />
                    <span>min/day</span>
                  </span>
                </label>
                <div className="setting-row flex flex-wrap items-center justify-between gap-4 px-5 py-5">
                  <span>
                    <span className="block text-[12px] font-medium text-slate-200">Backup &amp; Restore Data</span>
                    <span className="mt-1 block text-[10px] leading-relaxed text-slate-500">Export or restore your playlists, queue, history, notes, and preferences.</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <ActionButton onClick={exportData}>Export JSON</ActionButton>
                    <ActionButton onClick={() => importFileRef.current?.click()}>Import JSON</ActionButton>
                    <input
                      accept="application/json,.json"
                      className="sr-only"
                      onChange={importData}
                      ref={importFileRef}
                      type="file"
                    />
                  </div>
                </div>
              </div>
            </section>
          )}

          {currentView === "Study Tracker" && (
            <StudyTracker data={data} onGoalChange={(minutes) => updateSetting("dailyGoalMinutes", minutes)} />
          )}

          {currentView === "Dashboard" && (
            <footer className="nonessential-dashboard-header mt-7 flex items-center justify-center gap-2 text-[10px] text-slate-600">
              <Icon className="h-3.5 w-3.5 text-violet-300/60" name="spark" />
              <span>StudyTube · Make space for what matters.</span>
            </footer>
          )}
        </div>
      </main>
      {focusMode && (
        <button className="exit-focus-button" onClick={exitFocusMode} type="button">
          Exit Focus Mode
        </button>
      )}
      {editingPlaylist && (
        <PlaylistEditorModal
          onClose={() => setEditingPlaylistId(null)}
          onSave={savePlaylistDetails}
          playlist={editingPlaylist}
          playlists={data.playlists}
          subjects={subjects}
        />
      )}
      {deletingPlaylist && createPortal(
        <div
          className="video-delete-backdrop"
          onClick={() => setDeletingPlaylistId(null)}
        >
          <section
            aria-labelledby="delete-playlist-title"
            aria-modal="true"
            className="video-delete-dialog"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <h2 id="delete-playlist-title">Delete Playlist</h2>
            <p>Are you sure you want to delete this playlist?</p>
            <div className="video-delete-actions">
              <button onClick={() => setDeletingPlaylistId(null)} type="button">
                Cancel
              </button>
              <button
                className="video-delete-confirm"
                onClick={confirmDeletePlaylist}
                type="button"
              >
                Delete
              </button>
            </div>
          </section>
        </div>,
        document.body,
      )}
    </div>
  );
}

export default App;
