# Compound Android app — design (short)

## Intent
Turn the existing Compound web app into a real Android app the user can install on their own phone over USB debugging, so it looks and feels native, without rebuilding the product.

## Goals
- An installable APK named **Compound** with its own icon and splash screen, built from this repo.
- One command to build, install and connect it to the phone: `npm run android`.
- It feels like a phone app: themed status bar, Android back button moves back through pages (and leaves the app from the root), no web-page quirks such as pinch zoom, tap flashes or input zoom.
- A friendly "can't reach Compound" screen with a retry button when the laptop server isn't reachable, instead of a browser error.
- Mobile design pass on the web screens, fixing whatever looks off at phone width while staying in Compound's existing visual language (dark ink, value-green accent, ladder mark).

## Non-goals
- No native rewrite and no second codebase. Every screen stays the Next.js app.
- No hosting or deployment of the server. The app talks to the Next.js server running on the laptop.
- No Play Store release, signing keys or iOS build.

## Anti-goals
- A redesign that changes Compound's brand or breaks the desktop layout.
- Features that only work in the app and diverge from the web.

## Constraints
- The server (Next.js, plus the Lens worker for video) runs on the laptop. Over USB the phone reaches it through `adb reverse tcp:3000 tcp:3000`, so the app loads `http://localhost:3000`. A LAN address can be passed at build time (`CAP_SERVER_URL`) for Wi-Fi use.
- Cookies are not `Secure` outside production, so session cookies work over plain `http://localhost` in the WebView. Cleartext is allowed only for that dev server.
- Google sign-in is blocked inside WebViews by Google. Email sign-in codes are the in-app path (dev OTP shows the code on screen).
- Android SDK 34/36, build-tools 36, Java 22 and adb are installed. The phone is connected and authorized.

## Approaches
1. **Capacitor shell around the existing app (chosen by the user).** Native Android project via Capacitor that loads the Next.js server, plus native plugins (status bar, splash, back button) and a mobile design pass. Ships today and stays in sync with the web.
2. **React Native rewrite.** Possibly slightly smoother, but rebuilds ~20 screens and every feature, which is weeks of work and leaves two codebases to keep in sync. Rejected.
3. **PWA / Trusted Web Activity.** Needs HTTPS and a hosted origin to install properly. Doesn't fit a laptop-hosted dev server. Rejected.

## Decided
- Capacitor, `android/` project at the repo root, `capacitor.config.ts`, app id `app.compound.mobile`, name "Compound".
- Icon and splash drawn from the existing ladder mark on Compound's dark background.
- Server URL defaults to `http://localhost:3000` with `adb reverse`.

## Left to the builder
- Exact plugin set and versions, and the specific mobile fixes found while testing each screen at phone width.
- How the in-app shell detects native mode (e.g. `Capacitor.isNativePlatform()`) for back button and status bar.
