<p align="center">
  <img src="assets/banner.png" alt="Promptrain — batch prompts for Google Flow" width="100%">
</p>

<p align="center">
  <b>Paste your whole script. Press Start. Get every image and video saved, in order.</b><br>
  A free Chrome extension that runs your prompts on Google Flow one after another, automatically.
</p>

<p align="center">
  <img alt="Version" src="https://img.shields.io/badge/version-3.5.0-8b5cf6">
  <img alt="Chrome" src="https://img.shields.io/badge/Chrome-116%2B-22d3ee">
  <img alt="Manifest" src="https://img.shields.io/badge/Manifest-V3-6366f1">
  <img alt="Languages" src="https://img.shields.io/badge/languages-6-22c55e">
  <img alt="Privacy" src="https://img.shields.io/badge/data%20collected-none-22c55e">
</p>

---

## What is Promptrain?

Making a video with Google Flow often means typing **dozens of prompts one at a time**: paste, generate, wait, download, rename, repeat.

**Promptrain does that for you.** Paste all your prompts (or a full scene-by-scene script) into the side panel and press **Start**. Promptrain then, for each prompt:

1. types it into Google Flow,
2. presses send,
3. waits until the image or video is finished,
4. saves it with a clean, numbered name like `001_[00-00]_SCENE_1_3_AM.mp4`,
5. moves on to the next one.

You can keep working in other tabs while it runs.

> **Promptrain is an independent tool.** It is not made by, affiliated with, or endorsed by Google. "Google Flow" is a trademark of Google LLC.

---

## Features

| | |
|---|---|
| 🧾 **Understands scripts** | Scene titles with time codes, like `SCENE 1 – 3 AM (00:00–00:03)`, stay together with their description as **one** prompt. |
| 🖼️ 🎬 **Images or videos** | Switch with one click. Videos automatically get a longer waiting time. |
| ⚡ **Saves as soon as ready** | Each file is saved about 2 seconds after it appears, with no manual downloading. |
| 🏷️ **Smart file names** | `001_[00-00]_SCENE_1_3_AM.mp4`: serial number, time code and scene name, so files sort in the right order. |
| 📁 **Save anywhere** | Downloads, Desktop, Documents, a USB drive: choose any folder. |
| 🎨 **One style for every prompt** | Add a style once (e.g. *"hand-drawn stick-figure doodle"*) and every scene keeps the same look. |
| 🧑‍🤝‍🧑 **Character consistency** | Automatically attaches your Flow characters whose names appear in a prompt. |
| ⏱️ **Random delay** | Waits a random time between prompts (you choose the range). |
| 🔁 **Retry, pause, stop** | Retries a failed prompt once; pause or stop at any moment. |
| 🌙 **Works in the background** | Keeps going while you use other tabs. |
| 📊 **Live progress & report** | See every prompt's status live; export a CSV report at the end. |
| 🌍 **6 languages** | English, हिन्दी, Español, Português, Français, Bahasa Indonesia. |
| 🔒 **Private** | No account, no tracking. Nothing leaves your computer. |

---

## Screenshots

<p align="center">
  <img src="assets/screenshot-paste.png" alt="Paste your script" width="32%">
  <img src="assets/screenshot-running.png" alt="Generating with live progress" width="32%">
  <img src="assets/screenshot-settings.png" alt="Settings" width="32%">
</p>

---

## Install

### From the Chrome Web Store
_Coming soon._ The link will be added here once it's published.

### Manually (takes 1 minute)
1. **Download** this project: green **Code** button → **Download ZIP**, then unzip it.
2. Open **`chrome://extensions`** in Chrome.
3. Switch on **Developer mode** (top-right corner).
4. Click **Load unpacked** and choose the **`extension`** folder inside the project.
5. Pin it: click the 🧩 puzzle icon in Chrome's toolbar → 📌 next to **Promptrain**.

> Keep the folder somewhere permanent (e.g. Documents). Chrome runs the extension from it.

---

## How to use

1. **Open Google Flow** and open (or create) a project.
   _Not there yet? Click the Promptrain icon → **Go to Google Flow →**._
2. **Click the Promptrain icon.** The panel opens on the right and shows **"Connected to Google Flow project"**.
3. In Flow itself, choose your **model, aspect ratio and number of outputs**.
4. **Paste your prompts** into **Prompt queue** (or click **Upload .txt file**).
5. Choose **🖼️ Images** or **🎬 Videos**.
6. Press **START GENERATION**. That's it. ☕

Your files appear in **Downloads → FlowImages** (or the folder you chose).

### How to write your prompts

Promptrain understands all of these:

**One prompt per line**
```
A red fox in the snow, cinematic
A lighthouse at sunset, watercolor
```

**A script with scene titles** (title + description = one prompt)
```
SCENE 1 – 3 AM (00:00–00:03)
A solid cobalt blue night background, a stick figure lying awake in bed.
SCENE 2 – SILENCE (00:03–00:04)
The stick figure stares at the ceiling, flat colors, bold black outlines.
```

**Blocks separated by an empty line** (each block = one prompt)
```
A cat on a sofa,
watercolor style.

A dog in a park,
sunny day.
```

Time codes such as `[00:00]` or `(00:00–00:03)` are used for the **file name** and are **not** sent to Flow, so they won't appear inside your video.

---

## Settings

**On the main screen**

| Setting | What it does |
|---|---|
| Images / Videos | What you're generating. |
| Character consistency | Before each prompt, attaches the Flow characters whose names appear in it (e.g. "Bob", "Lily"). |
| Auto download | Saves every result automatically. |
| Serial numbers | Adds `001_`, `002_`… to file names. |
| Save to | 📥 Downloads, or 📂 *Choose a folder…* for any other folder. The box after `/` is the subfolder name. |
| Random delay | Waits a random number of seconds between prompts. |

**Under ⚙️ More options**

| Setting | What it does |
|---|---|
| Don't start if Agent mode is on | Stops if Flow's Agent mode is switched on. |
| Try again once if a prompt fails | Retries prompts that couldn't be typed or sent. |
| Always use real clicks | Leave **off**. Promptrain switches automatically when Flow needs it. |
| Give up after (seconds) | The longest wait for one result (180 for images, 600 for videos). |
| Style for every prompt | Text added to the start of every prompt to keep one look. |
| Also send scene titles | Sends `SCENE 1 – 3 AM` to Flow together with the description (off by default). |
| Find my characters | Shows which Flow characters Promptrain can see. |
| Fix detection | Only if the prompt box or send button isn't found: show it once by clicking it. |
| Save a report (CSV) | A list of every prompt, its status and its files. |

---

## Troubleshooting

| Problem | Fix |
|---|---|
| **"Not on Google Flow"** | Click **Go to Google Flow →**, sign in, and open a project. |
| **Prompts are typed but not sent** | ⚙️ → **Show it the send button**, then click Flow's ➜ arrow. |
| **A yellow bar says "Promptrain started debugging this browser"** | That's normal: Chrome shows it when the extension clicks for you. **Don't press Cancel.** It disappears when the run ends. |
| **The style looks wrong** | Check that the queue shows the right number of prompts (one per scene). Add a **Style for every prompt** under ⚙️. |
| **Chrome asks for folder access again** | Click **Allow** (choose "Allow on every visit" if offered). |
| **It stopped** | Keep the Promptrain panel and the Flow window open. Switching tabs is fine; minimising the window may slow it down. |
| **Still stuck?** | ⚙️ → **Copy info for support**, and paste it into a [new issue](../../issues). |

---

## FAQ

**Is it free?** Yes.

**Does it collect my data?** No. Everything stays in your browser. See the [Privacy Policy](docs/PRIVACY.md).

**Does it work with other AI tools?** It's built for Google Flow only.

**Will I lose my settings when I update?** No. Store updates keep your settings. In developer mode, always load the same folder and click **↻ Reload** instead of removing the extension.

**Is automating Flow allowed?** Promptrain only does what you could do by hand, but please follow Google's terms of service and use reasonable delays.

---

## For developers

```
extension/        The extension (Manifest V3)
  manifest.json   Permissions, side panel, content scripts
  sidepanel.*     UI and the queue runner
  content.js      Runs inside Flow: finds the prompt box & send button, detects results
  keepawake.js    Keeps Flow active in background tabs while a queue runs
  i18n.js         Interface text in 6 languages
docs/             Privacy policy, store listing, publishing guide
store-assets/     Chrome Web Store images
build.sh          Builds dist/promptrain-<version>.zip for the store
```

**Making a change:** edit files in `extension/` → `chrome://extensions` → **↻ Reload** → refresh Flow.
**Releasing:** raise `version` in `manifest.json` → `./build.sh` → upload the zip (see [docs/PUBLISHING.md](docs/PUBLISHING.md)) → add a note to [CHANGELOG.md](CHANGELOG.md).

---

<p align="center">Made with ☕ by <a href="https://github.com/MdRashid69">MdRashid69</a> · <a href="docs/PRIVACY.md">Privacy</a> · <a href="CHANGELOG.md">Changelog</a></p>
