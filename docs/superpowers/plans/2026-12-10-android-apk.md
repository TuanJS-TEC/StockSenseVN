# Android APK (EAS Build) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An installable Android APK of `mobile/` that talks to production, with a download link for testers.

**Architecture:** No app code changes. Add `mobile/eas.json` (profile `preview` → APK, production API URL baked in
via `EXPO_PUBLIC_API_URL`), link the project to the owner's Expo account, build on EAS, document how testers install.

**Tech Stack:** Expo SDK 58, expo-router, EAS CLI (via `npx eas-cli`), Node 22.

**Spec:** `docs/superpowers/specs/2026-12-10-android-apk-design.md`

## Global Constraints

- API URL in the APK: `https://stocksense.id.vn` (no trailing slash; `config.js` strips it anyway).
- Android package stays `vn.stocksense.app` (from `app.json`); signing key is generated and kept by EAS.
- Never switch branch in the live tree (`/home/administrator/TLS/tuanhm@linux/StockSenseVN`); work on the current branch.
- `mobile/` has its own `node_modules` and lockfile; it is not an npm workspace.

## Review Focus

- APK calls a LAN address instead of production → Task 1 greps the exported bundle for `https://stocksense.id.vn`.
- Production rejects mobile login shape → Task 1 posts `client: "mobile"` with wrong password, expects 401 `INVALID_CREDENTIALS` (not 422).
- A second APK refuses to install over the first (key changed) → Task 2 keeps credentials remote on EAS; README says so.
- Bundle fails on EAS but nobody noticed locally → Task 1 runs `check:bundle` before spending a cloud build.
- Testers without an account get stuck at login → README tells them to register on the website first.

---

### Task 1: Local bundle check against production

**Files:** none changed (verification only).

- [ ] **Step 1:** `cd mobile && npm ci` — Expected: exits 0.
- [ ] **Step 2:** `EXPO_PUBLIC_API_URL=https://stocksense.id.vn npm run check:bundle` — Expected: exits 0, `dist/` written.
- [ ] **Step 3:** `grep -rl "https://stocksense.id.vn" dist/_expo/static/js/android` — Expected: at least one file.
- [ ] **Step 4:** `curl -s -X POST https://stocksense.id.vn/api/v1/auth/login -H 'Content-Type: application/json' -d '{"email":"nobody@example.com","password":"wrong-password","client":"mobile"}'`
  — Expected: `"code":"INVALID_CREDENTIALS"`.
- [ ] **Step 5:** `rm -rf dist` (it is gitignored; just keep the tree clean).

### Task 2: EAS config and first cloud build

**Files:**
- Create: `mobile/eas.json`
- Modify: `mobile/app.json` (`expo.extra.eas.projectId`, written by `eas init`; `expo.owner` if it adds one)

**Interfaces:** Produces the build profile name `preview` used in the README.

- [ ] **Step 1:** Create `mobile/eas.json`: `cli.version ">= 16.0.0"`, `cli.appVersionSource "remote"`;
  `build.preview = { distribution: "internal", android: { buildType: "apk" }, autoIncrement: true, env: { EXPO_PUBLIC_API_URL: "https://stocksense.id.vn" } }`.
- [ ] **Step 2 (owner):** `! cd mobile && npx eas-cli login` — Expected: `npx eas-cli whoami` prints the account.
- [ ] **Step 3:** `cd mobile && npx eas-cli init --non-interactive --force` — Expected: `app.json` gains `extra.eas.projectId`.
- [ ] **Step 4:** `cd mobile && npx eas-cli build -p android --profile preview --non-interactive --no-wait`
  — Expected: build queued, prints a build URL; first run generates the Android keystore on EAS.
- [ ] **Step 5:** `npx eas-cli build:list -p android --limit 1` until status `finished` — Expected: an `.apk` artifact URL.
- [ ] **Step 6 (owner):** install the APK on an Android phone, log in with a real account — Expected: Tổng quan loads live data.

### Task 3: Tester instructions and commit

**Files:**
- Modify: `mobile/README.md` (new section "Bản APK cho người dùng thử (Android)")

- [ ] **Step 1:** Add the section: how to build (`npx eas-cli build -p android --profile preview`), where the link
  comes from, tester steps (open link → allow "cài ứng dụng không rõ nguồn gốc" → install → register on
  stocksense.id.vn first if no account), the placeholder tabs, and that updates install over the old APK
  only because EAS keeps the same key (do not delete EAS credentials).
- [ ] **Step 2:** Commit:

```bash
git add mobile/eas.json mobile/app.json mobile/README.md docs/superpowers/specs/2026-12-10-android-apk-design.md docs/superpowers/plans/2026-12-10-android-apk.md
git commit -m "build(mobile): EAS preview profile for an Android APK against production"
```
