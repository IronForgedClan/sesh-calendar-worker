# Changelog

High-level release notes for **sesh-calendar-worker**. Session notes land in `CHANGELOG.pending.md` until a version ships.

## 1.0.9 — 2026-08-15

- Calendar sync looks up each host Discord ID in the cached Iron Forged / clan roster and writes the RSN.

## 1.0.8 — 2026-08-15

- Calendar sheet sync waits longer for Google so a slow write is less likely to abort mid-update.

## 1.0.7 — 2026-08-14

- Normalize sesh author IDs so sheet hosts resolve to mapped RSNs.
