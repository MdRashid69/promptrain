# Chrome Web Store: text to copy and paste

## Name
Promptrain

## Summary (132 characters max)
Paste a script, press Start: Promptrain runs your prompts on Google Flow one by one and saves every image and video automatically.

## Category
Workflow & Planning

## Language
English (the extension itself also supports Hindi, Spanish, Portuguese, French and Indonesian)

## Description
Promptrain turns Google Flow into a batch machine. Paste your whole script, press Start, and get every image or video saved in order.

HOW IT WORKS
1. Open your Google Flow project.
2. Paste your prompts, one per line or as scene blocks.
3. Press START GENERATION. Promptrain types each prompt, waits until the result is ready, saves it, and moves on.

FEATURES
• Understands scripts: scene titles and time codes like "SCENE 1 – 3 AM (00:00–00:03)" stay together with their description
• Images or videos with one click
• Saves each result as soon as it's ready, named like 001_[00-00]_SCENE_1_3_AM.mp4
• Save to Downloads or any folder you choose
• Style for every prompt: keep the same look across a whole video
• Character consistency: adds your Flow characters named in each prompt
• Random delay between prompts, automatic retry, pause and stop
• Keeps working while you use other tabs
• Live progress for every prompt and a CSV report
• Simple one-screen panel in 6 languages

PRIVACY
Everything stays in your browser. No accounts, no tracking, no data sent anywhere.

Promptrain is an independent tool and is not affiliated with or endorsed by Google.

---

## Privacy practices tab

**Single purpose:**
Promptrain automates sending a list of prompts to Google Flow and saves the generated images and videos to the user's computer.

**Permission justifications:**

| Permission | Why it's needed |
|---|---|
| `storage` | Saves the user's settings and prompt list locally, so they're still there next time. |
| `downloads` | Saves the generated images and videos to the user's Downloads folder. |
| `sidePanel` | Shows the extension's interface in Chrome's side panel next to Google Flow. |
| `tabs` | Finds the user's Google Flow tab, switches to it ("Go to Google Flow" button) and keeps it from being unloaded during a run. |
| `scripting` | Injects the helper script into an already-open Google Flow tab, so the user doesn't have to reload it. |
| `debugger` | Used only on the Google Flow tab while a queue runs, to send real keyboard and mouse input (Input.insertText / Input.dispatchMouseEvent) when Flow ignores simulated events. Chrome shows its notice bar while active. It's never used on other sites, and the extension tries normal events first. |
| Host permission `flow.google.com`, `labs.google` | The extension only operates on Google Flow pages. |
| Host permission `*.googleusercontent.com`, `storage.googleapis.com` | Downloads the generated media files that Google Flow serves from these addresses. |

**Remote code:** No. All code is included in the package.

**Data usage:** Tick nothing. The extension collects no user data. Confirm all three certifications: not sold, not used for unrelated purposes, not used for credit decisions.

**Privacy policy URL:** paste the public link to `docs/PRIVACY.md`. On GitHub, open the file and copy the address from the browser bar. The repository must be public, or use GitHub Pages.
