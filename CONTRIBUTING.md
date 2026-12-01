# Contributing

No build step. Load `extension/` in `chrome://extensions`, change a file, click reload.

1. Run `ruby tools/check.rb`.
2. Try it on www.youtube.com and m.youtube.com.
3. Open a pull request that says what changed and how you tested it.

**Rules:** no remote code, no analytics, no new permission without discussing it first, and no code copied from GPL blockers (this project is MIT).

**Add a language:** copy `_locales/en`, translate the messages, then add the code in `pages/i18n.js`, `lib/settings.js`, `pages/options.js` and `content/youtube.js`.
