# Security

## Report a problem
Use **Security > Report a vulnerability** on this repository. Please don't open a public issue. We fix the newest version only.

## How Hushplay protects you
- **No code is downloaded.** Updates are lists of domains and names, and each entry is checked.
- **Strict content security policy.** Extension pages run only their own scripts and contact only a short list of hosts.
- **Small permissions.** YouTube only by default. Hiding elements on another site asks for that one site.
- **Web pages can't reach your settings.** Content scripts can call only a short list of limited actions.
- **Nothing is trusted.** Backup files, cloud settings and filter lists are validated before use. A list that suddenly shrinks or grows 3x is refused.
- **Login tokens** are encrypted with a key the browser won't export, and web pages can't read them. This doesn't stop malware already running on your computer.
- **No dependencies.** No packages, so no supply chain to attack. Every change runs `tools/check.rb`.

## Known limits
YouTube can tell that an ad blocker is present, and can read the small `hp:cfg` entry Hushplay keeps in its site storage (mode, switches and the channels you allow ads on).
