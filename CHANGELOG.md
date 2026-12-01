# Changelog

## What's new in v3.5
- Understands scene scripts: a title line like "SCENE 1 – 3 AM (00:00–00:03)" plus its description line(s) is ONE prompt. Blocks separated by an empty line are one prompt too.
- Only the description is sent to Flow by default (⚙ → "Also send scene titles" to include titles). Titles and time codes are used for filenames: 001_[00-00]_SCENE_1_3_AM.mp4
- ⚙ → "Style for every prompt": text added to the start of every prompt to keep one look (e.g. stick-figure doodle style).
- Results are saved about 2 seconds after they appear (video players' seek bars no longer count as "still generating"). If time runs out but a result did appear, it's saved anyway.

## What's new in v3.4
- New name: **Promptrain** (an unofficial helper for Google Flow; not made by Google).
- "Go to Google Flow →" button: when you're not on Flow, one click switches to your open Flow tab or opens Flow, and the panel connects automatically.

## What's new in v3.3
- Save anywhere: in "Save to" pick 📥 Downloads (default) or 📂 Choose a folder… (Desktop, Documents, an external drive…). The extension writes files straight into that folder and remembers it. The text box after "/" is the subfolder it creates there.
- If Chrome asks, click Allow so the extension can save into your folder. If a save into the folder ever fails, that file goes to Downloads instead, so nothing is lost.

## What's new in v3.2
- Keeps working when you switch tabs, windows or Chrome profiles (Flow is told its page is still visible while a queue runs, and Chrome won't unload the tab).
- Faster: results are checked twice as often, the "finished" safety wait is shorter (2.5 s for images), and the + menu opens only when a prompt names one of your characters.
- Bottom settings: folder and delay each get a full-width row with large, readable numbers.

## What's new in v3.1
- Filenames keep the time code: `001_[00-00]_Hand_drawn_2D_doodle….webp` (turn serial numbers off for `[00-00]_….webp`).
- No "debugging" bar unless it's needed: it first uses normal page events and switches to real clicks only if Flow ignores them. (Settings ⚙ → "Always use real clicks" forces it.)
- Character consistency: before each prompt it opens Flow's + menu and attaches every character whose name appears in the prompt (e.g. "Bob", "Lily"). ⚙ → "Find my characters" shows what it can see.
- One-screen, responsive panel: no scrolling at any panel size. While running, the prompt box becomes the live list. Use "Edit prompts" to go back.
