# Changelog

## 0.2.0

### Upgrading

In the PairPrep folder, run:

```bash
git pull && docker compose pull && docker compose up -d && docker compose restart proxy
```

`git pull` matters this time: `docker-compose.yml` and the proxy's settings changed along with the
images. If you downloaded a ZIP instead, unzip the new one over the old folder and run the three
`docker compose` commands.
Database migrations run by themselves, and rooms are kept.

If you run the production stack (`infra/docker-compose.prod.yml`): `ROOM_RETENTION_DAYS` now
defaults to `0`, which keeps rooms forever, as documented. The file used to default to 30 days. Set
`ROOM_RETENTION_DAYS=30` if you want inactive rooms deleted.

### Added

- The landing page lists the last five rooms opened in this browser, so a lost link no longer
  means a lost room.
- Four practice problems on topics that were missing: Slowest Reading Pace (binary search), Join
  the Ropes (heap), Stretches With Total (prefix sums) and Trace the Word (backtracking).
- `Ctrl+Y` redoes, as people on Windows and Linux expect.
- A message when a room already has as many people connected as it allows.
- Images tagged with the release version: set `PAIRPREP_VERSION=0.2.0` to pin it.

### Fixed

- **Images:** the API and realtime images on GHCR had stopped updating while the web image moved
  on, so `docker compose up` ran versions that did not belong together. Images are now published
  only when all of them have built. The API and realtime images also run natively on ARM.
- **Problems nobody could solve:** Best Contiguous Stretch, Merge Booking Slots, Can the Build Finish?
  and Rainwater Between Walls had hidden tests too large for the code runner, so even a correct
  solution failed. Their largest inputs, and the limits in their statements, are now smaller. Shortest Way
  Through the Warehouse was close to the limit and is smaller too.
- **Lost edits:** edits made while the database was unavailable for more than about a minute, or
  just before the last person left, could be dropped. They are now kept and retried until stored,
  including while the server is shutting down.
- **Lost notes:** interviewer notes typed when the session expired were replaced by the last saved
  version. They are now kept and saved, even if you join again under another name.
- **Stuck offline:** a room whose session expired while the server was unreachable stayed offline
  until the page was reloaded. It now reconnects by itself.
- **Realtime server crashes:** a malformed request or WebSocket frame could stop the server for
  everyone.
- **Redis outages:** `/health` never answered and other requests failed with "Internal server
  error". Both now answer with 503 and a clear message.
- **Large programs:** code and input that are too large for the runner together now say so, instead
  of "could not run this code".
- **Code runs:** a run whose request had already timed out while queued is no longer executed.
- **Custom tests:** two people editing a case at the same moment no longer creates a duplicate.
- **Workspace:** wide side panels no longer cover the editor in a smaller window, the pane dividers
  stay under the pointer, and the editor settings fit on phones.
- **Replay:** it scrolls to the right place on Windows, no longer garbles emoji, keeps line breaks in
  chat, survives malformed data, and leaves the browser's Back shortcut alone.
- **Stats:** each chart is one Tab stop with arrow keys to move between days, a failed refresh keeps
  the numbers on screen, and "Today" says that days are counted in UTC.
- **Server deploys:** a failed migration, missing image or invalid Caddyfile no longer takes the site
  down, Caddyfile changes take effect, and old PairPrep images are cleaned up.
- **Backups:** the `deploy` user can read and restore them, and a failed backup is tried again after 5
  minutes instead of a day later.
- **Language runtimes:** each one now has 20 minutes to install instead of 3, for slow connections.
