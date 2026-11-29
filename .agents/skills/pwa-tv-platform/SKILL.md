---
name: pwa-tv-platform
description: >-
  Engineering patterns for ProjektBox client platforms: apps/tv (Smart TV & Beamer D-Pad focus navigation, 2-3 m legibility, QR code pairing) and apps/smartphone (VitePWA manifest, Workbox service worker lifecycle, installability, offline handling, touch ergonomics, right-handed Landscape, and Safe Areas).
---

# PWA, Smartphone & Smart-TV Platform Engineering

Use alongside `.agents/rules/05-ui-ux-design.md`, `react`, and `accessibility` whenever working in `apps/tv`, `apps/smartphone`, or shared host UI in `packages/ui`.

## 1. Smartphone App & PWA (`apps/smartphone`)

Inspect `apps/smartphone/vite.config.ts` and `apps/smartphone/src/` first (`VitePWA` with `registerType: 'autoUpdate'`, Workbox `cleanupOutdatedCaches`, `skipWaiting`, `clientsClaim`).

- **Manifest & Icons:** Maintain valid `manifest` (`name`, `short_name`, `display: 'standalone'`, `orientation: 'any'`, `theme_color`, `background_color`, `pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`, `apple-touch-icon.png`).
- **Update & Cache Hygiene:** Remember `autoUpdate` does not guarantee atomic version equality across all connected phones — keep shared Socket/API contracts backward-compatible across rapid client updates and avoid caching `/api/*` or `/socket.io/*` in Workbox runtime caching.
- **Offline UX & Secure Storage:** Provide clear German offline/reconnecting status banners; never store secret credentials or session tokens in unencrypted `localStorage` where `HttpOnly` cookies / server sessions belong (cross-origin bearer fallback only in scoped session storage / memory as designed).
- **Mobile Ergonomics:** Touch targets `>= 48x48 px`, `env(safe-area-inset-*)` padding, single-screen fit on `375x667..430x932` Portrait and `667x375..932x430` Landscape, right-handed primary action in Landscape, zero `scroll` trap in active gameplay.

## 2. Smart-TV App (`apps/tv`, `[data-tv-app="true"]`)

- **D-Pad / Remote Navigation:** Support `ArrowUp/Down/Left/Right`, `Enter`/OK, and `Escape`/Back seamlessly across lobby, game selection, settings, and game overlays.
- **CSS Safety:** Never apply `position: relative` globally onto `.fixed`, `.absolute`, or `.sticky` inside TV focus rules (breaks overlays and floating `MENÜ` buttons!).
- **Couch Legibility:** High-contrast typography readable at 2–3 meters, zero tiny crowded touch controls, clear focus ring without overflow clipping (`p-1`), and reliable QR pairing (`qrcode`) for smartphone join.
- **Game Integration:** Both `TvGameView.tsx` and `MultiplayerGameView.tsx` must wrap full-bleed games without unintended outer host padding (`p-0`) and theme the floating `MENÜ` trigger cohesively.
