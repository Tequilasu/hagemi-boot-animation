---
name: hagemi-boot-animation
description: Install, preview, customize, or uninstall the cute Hagemi (catgirl) boot animation for the Antigravity desktop app. Use when the user asks to preview, install, reinstall after an app update, change wallpaper, or uninstall Hagemi Boot Animation.
---

# Hagemi Boot Animation

This plugin bundles a cute 16:9 pastel Hagemi boot animation (`assets/hagemi_boot.mp4`), a transparent `WebContentsView` transition page (`boot-overlay.html`) with an expanding Antigravity logo portal and persistent bottom-right sound toggle (default OFF), and a zero-dependency installer (`install-boot-animation.cjs`).

## Capabilities

1. **Preview in browser** (no installation required):
   Open `boot-overlay.html?demo=1` in any browser (or pass `&wp=<image-path>` to preview a custom portal background). Press `Esc` to skip; toggle the bottom-right sound button (saved via `localStorage`).
2. **Install onto Antigravity Desktop** (requires Antigravity to be fully closed via `Ctrl+Q` first because `app.asar` is locked while running):
   - Windows one-click: double-click `install.bat` (works even without standalone Node.js on PATH).
   - Cross-platform CLI: `node install-boot-animation.cjs` (supports `--wallpaper <path>`, `--asar <path>`, `--uninstall`).
3. **First-launch vs subsequent launches**:
   - First launch after installation maximizes once for a full-screen showcase, then clears `.first-run`.
   - Every subsequent launch inherits Antigravity's saved main window size while preserving strict `16:9` aspect ratio (`object-fit: cover`).
4. **Toggle & Uninstall directly from Settings → Plugins**:
   - Flipping the plugin toggle OFF in Antigravity Settings automatically disables the boot animation on the next launch (reads `plugins.<dir>.enabled` in `~/.gemini/config/config.json`).
   - Deleting the plugin from Settings removes the plugin folder and automatically falls back to Antigravity's native loading screen with zero errors.
   - To also remove the tiny hook from `app.asar`, run `uninstall.bat` or `node install-boot-animation.cjs --uninstall` while Antigravity is closed. An automatic backup (`app.asar.bak-before-hagemi-boot`) is always created before the first patch.
