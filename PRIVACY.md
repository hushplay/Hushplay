# Privacy

Hushplay has no analytics and doesn't record what you watch.

| Data | Where it is | Leaves your device? |
|---|---|---|
| Settings, allowed channels and sites, hidden elements | Your browser | Only settings and allowed channels, and only if you sign in |
| Ads removed, sponsor parts skipped, seconds watched today | Your browser | No |
| A small copy of the blocking settings | YouTube's site storage in your browser | YouTube's own scripts could read it |
| Email address | Only if you sign in | Yes, to the sign-in service run by whoever built your copy. This repository's version has sign-in turned off |

**Connections Hushplay makes**
- `raw.githubusercontent.com`: once a day, a public list of bad domains. Turn off with *Block trackers*.
- `sponsor.ajay.app`: only if you turn on sponsor skipping. It receives your IP address and 4 characters of a hashed video ID, shared by many videos.

**Your controls:** Settings > Privacy and data lets you save a backup or erase everything. Uninstalling removes the extension's data; the `hp:cfg` entry goes when you clear YouTube's site data.
