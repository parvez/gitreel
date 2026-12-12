# Security

## Reporting a problem

If you find a security problem in gitreel, please report it privately through GitHub: open the repository's **Security** tab and choose **Report a vulnerability**. Please don't open a public issue for it.

Include what you found and how to reproduce it. You'll get a reply as soon as possible.

## What gitreel touches

- It reads public GitHub data with one read-only token, stored as an encrypted environment variable on Vercel. The token is never sent to visitors.
- Cards are SVG images built only from that public data; all text from GitHub is escaped.
- The only outside hosts it contacts are `api.github.com` and, when `avatar=1` is used, `avatars.githubusercontent.com`.

## Supported versions

Fixes go into `main`, which is what the public instance runs.
