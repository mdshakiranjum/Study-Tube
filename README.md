# StudyTube

StudyTube is a focused learning workspace for studying with YouTube. Organize videos into playlists, capture notes at the moment an idea occurs, and review your study progress without the usual distractions.

## Features

- **Focused YouTube learning** — Add videos to a queue or your own playlists, and use Focus Mode to hide nonessential interface elements while you study.
- **Video and playlist support** — Add individual YouTube videos or import videos from a playlist link. Organize collections by subject and continue with the next video in your queue.
- **Timestamped study notes** — Save notes against the current playback position and jump back to that point in the video later.
- **Watch-completion tracking** — Mark videos complete or incomplete from the video actions menu and keep track of progress in your queue and playlists.
- **Study-time analytics** — Record time while a video is actively playing. Review daily and total study time, streaks, subject breakdowns, 7- or 30-day trends, and recent study sessions.
- **Personal study settings** — Set a daily study goal, choose a playback speed or theme, and optionally enable autoplay or video looping.
- **Portable workspace** — Playlists, notes, history, progress, and preferences are saved in browser storage, with JSON import and export available in Settings.

## Tech stack

- React.js
- Vite
- Tailwind CSS
- YouTube IFrame Player API
- JavaScript (ES modules)

## Local setup

You’ll need [Node.js](https://nodejs.org/) and npm.

1. Open a terminal in the project directory.
2. Install dependencies:

   ```sh
   npm install
   ```

3. Start the development server:

   ```sh
   npm run dev
   ```

4. Open the local URL printed by Vite in your browser.

No YouTube API key is required. Video playback uses YouTube’s embedded player.

## Project scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server. |
| `npm test` | Run the automated tests with Node’s test runner. |
| `npm run build` | Create a production build in `dist/`. |
| `npm run preview` | Preview the production build locally. |

## Data and playback

StudyTube stores your workspace in the browser’s local storage; it does not require a separate application server or database. YouTube provides the embedded playback experience, and video or playlist availability depends on YouTube and the content’s embed settings.
