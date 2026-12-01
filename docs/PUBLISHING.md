# How to publish Promptrain on the Chrome Web Store

## One-time setup
1. Go to the **Chrome Web Store Developer Dashboard** (chrome.google.com/webstore/devconsole) and sign in with the Google account you want to publish with.
2. Accept the developer agreement and pay the **one-time registration fee** (US $5).
3. Verify your email address in the **Account** section.

## First upload
1. Run `./build.sh`. It creates `dist/promptrain-<version>.zip`. You can also zip just the **contents** of the `extension` folder yourself.
2. In the dashboard click **New item** and upload the zip.
3. **Store listing** tab: copy the name, summary and description from `docs/STORE_LISTING.md`. Upload:
   - Icon: `store-assets/store-icon-128.png`
   - Screenshots: `store-assets/screenshot-1-paste.png`, `-2-running.png`, `-3-settings.png` (1280×800)
   - Small promo tile: `store-assets/promo-small-440x280.png`
4. **Privacy practices** tab: copy the single purpose and the reason for each permission from `docs/STORE_LISTING.md`, and add your privacy policy link.
5. **Distribution** tab: choose **Public** (anyone can find it) or **Unlisted** (only people with the link).
6. Click **Submit for review**.

Review usually takes from a few days to a few weeks. The `debugger` permission often gets a closer review, so the clear explanation in the store listing matters.

## Updating later (users keep their settings)
1. Make your change in `extension/` and test it (Load unpacked → Reload).
2. Raise `"version"` in `extension/manifest.json`. Every upload needs a higher number.
3. Run `./build.sh`.
4. In the dashboard open Promptrain → **Package** → **Upload new package** → **Submit for review**.
5. Commit and push to GitHub, so the code and the store stay in sync.

After approval, Chrome updates everyone's copy automatically, and their settings are kept.
