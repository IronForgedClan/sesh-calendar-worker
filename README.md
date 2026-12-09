# sesh-calendar-worker

Cloudflare Worker for the Iron Forged sesh.fyi calendar, served at `https://sesh.ironforged.dev`.
It serves the calendar as JSON and syncs it into a Google Sheet every 2 hours. The Google write
goes through the `ironforged-services` gateway (`IF_API_ORIGIN`), so the only secret here is
`SERVICE_KEY`.

The cron is off (`triggers.crons: []`) until this Worker replaces the one currently writing the
sheet; turn it on with `["0 */2 * * *"]` at cutover.

## Layout

- `src/index.js`: fetch and scheduled handlers, the sesh.fyi and gateway calls, in-memory caches.
- `src/lib/`: pure helpers (`events` parsing and sheet rows, `calendarRange`, `cache`, `auth`, `meta`), each with a `*.test.js`.
- `scripts/`: CI summary writers and the Doppler-to-Worker secrets filter.

## Routes

| Route                                    | What                                                                                    |
| ---------------------------------------- | --------------------------------------------------------------------------------------- |
| `GET /events`                            | Public calendar JSON (hosts resolved to RSN), cached 2 min; used by the site and plugin |
| `POST /sync`                             | Manual sync; needs `X-Sync-Secret`, Bearer `SYNC_SECRET` or `X-Service-Key` when set    |
| `GET /`, `/status`, `/health`, `/config` | Status, health and non-secret config                                                    |

## Configuration

Vars (`wrangler.jsonc`): `GUILD_ID`, `SHEET_NAME`, `IF_API_ORIGIN`.
Secrets: `SERVICE_KEY` (must equal ironforged-services' `SERVICE_KEY`), `SPREADSHEET_ID` (the sheet the sync writes; kept out of this public repo), optional `SYNC_SECRET`.

## Commands

`npm test`, `npm run lint`, `npm run format:check`, `npx wrangler deploy --dry-run --outdir .wrangler/dry-run`
(what CI runs). Pushing `main` runs CI only. Deploys are by hand:

- `npm run secrets:doppler`: pushes the secrets from Doppler (`sesh-calendar-worker/prd`) to the Worker.
- `npm run deploy:doppler`: deploys with the Cloudflare token from Doppler (`ironforged-ci/prd`).

Built with AI assistance (Claude Code).
