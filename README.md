# Figma Wrapped 🎁

Spotify-Wrapped-style story cards for your year in Figma: versions saved, longest streak, design hour, top files, palette of the year, fonts, collaborators and a designer persona.

**100% client-side.** Your personal access token is only ever sent to `api.figma.com`, straight from your browser. No backend, no tracking.

## Use it
1. Create a personal access token (Figma → Settings → Security) with read scopes: `file_content:read`, `file_versions:read`, `file_comments:read`, `projects:read`.
2. Grab your team ID(s) — the number after `/team/` in a Figma team URL (you can paste the whole URL).
3. Open the site, paste both, hit **Wrap my year**. Or click **Try demo data** first.

## How it works
| Stat | Source |
|---|---|
| Versions, streak, design hour, peak month, top files | `GET /v1/files/:key/versions` |
| Comments, resolved threads, collaborators | `GET /v1/files/:key/comments` |
| Palette, fonts, frames/components | `GET /v1/files/:key` on your 5 most-edited files |
| File discovery | `GET /v1/teams/:id/projects` → `GET /v1/projects/:id/files` |

Requests are capped at 4 concurrent and back off on `429 Retry-After`.

**Caveats:** Figma has no "all my files" endpoint, so only files in the teams you list are counted. Version history records saves, not time spent, so time-based stats are approximations.

## Run locally
```sh
python3 -m http.server 8000   # then open http://localhost:8000
```

## Structure
```
index.html, style.css
src/figma.js   REST client (rate limits, pagination, concurrency pool)
src/stats.js   pure stat computation + persona
src/demo.js    seeded fake data
src/app.js     UI, story cards, PNG share image
```

## Roadmap
- OAuth app so users don't handle tokens
- Team-wide Wrapped with leaderboards

MIT licensed.
