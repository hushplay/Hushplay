# Hushplay

Free, open-source ad blocker for YouTube that also protects your time and privacy. English and বাংলা. **[বাংলায় পড়ুন](README.bn.md)**

### [⬇ Download for Chrome](https://github.com/hushplay/Hushplay/releases/latest/download/hushplay-chrome.zip)

Free, about 50 KB, no account. Works in Chrome, Edge, Brave and Opera on a computer. Chrome is the one we test.

<img src="docs/popup.png" width="300" alt="Hushplay popup with blocking on">

## What it does

- **Blocks ads**: video, overlay, banner, feed, Shorts and embedded-player ads
- **Skips sponsor parts inside videos** (optional)
- **Focus mode**: one switch hides the home feed, Shorts, related videos, comments and end cards
- **Daily watch limit**, counted only on your device
- **Data saver**: plays at 360p or lower
- **Cleans YouTube links** of tracking codes
- **Blocks about 80,000 ad, tracker and malware domains** on every site
- **Hide anything** on a page by tapping it
- **Allow ads** for creators you want to support
- **Back up or erase your data** at any time

No account, no analytics, no dependencies.

## Install (about a minute)

1. **[Download the zip](https://github.com/hushplay/Hushplay/releases/latest/download/hushplay-chrome.zip)** and unzip it. Put the folder somewhere permanent, such as Documents.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the unzipped folder.
4. Turn off other ad blockers on YouTube and reload your tabs.

Developer mode is needed because Hushplay isn't in the Chrome Web Store. Keep the folder: Chrome runs the extension from it. To update, replace its files and click reload.

**Phones:** Chrome on Android and iPhone doesn't support extensions. Use an Android browser that accepts Chrome extensions. A Firefox package is in Releases but isn't tested yet. The YouTube app can't be changed.

### Unzip

**Windows:** right-click the zip, choose **Extract All**, then pick Documents. **Mac:** double-click the zip, then move the folder to Documents. Choose the folder that has `manifest.json` directly inside it.

### Other browsers on a computer

The steps are the same. Open `edge://extensions` in Edge, `brave://extensions` in Brave or `opera://extensions` in Opera.

### Update

Download the new zip, replace the files in your folder, then click the reload icon on Hushplay in `chrome://extensions`. Your settings stay.

### Remove

Click **Remove** on Hushplay in `chrome://extensions`, then delete the folder.

### Not working?

**Manifest file is missing:** you chose the wrong folder. Open it and choose the one with `manifest.json` inside.

**Ads still show:** reload the YouTube tab, check that **Block ads** is on, and turn off other ad blockers.

**Icon not visible:** click the puzzle-piece icon in the toolbar and pin Hushplay.

**Chrome asks about Developer mode extensions:** choose to keep it. If it was turned off, switch it on again in `chrome://extensions`.

## Is it safe?

**You can read all of it.** Plain JavaScript, no hidden or packed code, no dependencies.

**Built in the open.** GitHub makes the zip from this code, and every build passes [safety checks](tools/check.rb).

**No data collection.** No analytics, no account. See [Privacy](PRIVACY.md) and [Security](SECURITY.md).

**Permissions.** Chrome says Hushplay can read and change your data on YouTube, and block content on pages. It needs the first to remove ads and the second to block trackers.

**Check your download.** Get it only from this page and compare it with `SHA256SUMS.txt` in the [latest release](https://github.com/hushplay/Hushplay/releases/latest). Mac: `shasum -a 256 hushplay-chrome.zip`. Windows: `certutil -hashfile hushplay-chrome.zip SHA256`.

## If YouTube pushes back

Ad data is removed before the player sees it. If a warning appears, it's closed. If the player refuses, Hushplay mutes and skips ads for 24 hours instead. If that fails too, the popup tells you. Please [report it](../../issues/new/choose).

## More

[Privacy](PRIVACY.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [Add email login to your own copy](docs/LOGIN.md)

Sponsor data: [SponsorBlock](https://sponsor.ajay.app), CC BY-NC-SA 4.0 (non-commercial). Domain list: [StevenBlack/hosts](https://github.com/StevenBlack/hosts), MIT.

MIT licensed. Not affiliated with YouTube or Google. Blocking ads may go against YouTube's terms.
