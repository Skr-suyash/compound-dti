# Handoff: Compound Android app (5 Dec 2026)

## Where things stand
- A native Expo / React Native app lives in `mobile/`. All web screens are ported (`docs/feature-map.md`). Typecheck and lint are clean.
- Build and install: `cd mobile && npm run android`. Your phone (USB) was attached.
- The last build/install was stopped part-way. The phone may still have the previous APK, which has the old long landing page and the database bug below.

## Uncommitted changes, not yet run on the phone
1. **Welcome screen** (`src/ui/landing.tsx`): replaced the long web-style page with a single screen. It has the logo, "Your feed should end.", one line of copy, Get started, and Sign in.
2. **Database connection fix** (`patches/react-native-tcp-socket+6.4.3.patch`, applied on `npm install` through the `postinstall` script). The phone couldn't reach Neon: logcat showed `SSLException: Unable to parse TLS packet header`. The cause is in the library's native `startTLS`:
   - its plain-text reader thread keeps reading during the TLS handshake and steals the server's bytes;
   - it sends the IP address instead of the hostname, so there is no SNI.

   The patch stops the reader first, uses the hostname (with certificate checks), then restarts reading on the TLS socket.
3. **Private one-tap sign-in** (`app/login.tsx`): when `OWNER_EMAIL` is set in `compound.env`, opening the login screen signs that account in automatically. No email is sent.
   - Your git-ignored `compound.env` sets `OWNER_EMAIL=me@compound.local`. It also sets `ADMIN_EMAILS` to the same address.
   - Before building an APK for anyone else, remove `OWNER_EMAIL` from `compound.env`.
4. Small items:
   - polyfills only fill globals that are missing;
   - `LadderMark` has a `tint` prop;
   - the login screen has a fixed header, so content no longer scrolls under the status bar;
   - README covers the hosted database.

## Next steps
1. `cd mobile && npm run android`, then open the app and tap Get started.
2. If it still fails, run `adb logcat -d | grep -E "ReactNativeJS|TcpSockets"`. The database fix has not been seen working on a device yet.
3. Test the feed, posting and Lens.

## Config notes
- Database: Neon database `compound`, which is already migrated and seeded. `neondb` belongs to another app; don't use it. Keep `channel_binding` out of the URL.
- `GROQ_API_KEY` is still empty, so the quality gate and Lens analysis won't work until it's added to `compound.env`.
- Keys are bundled in the APK. Don't share the APK publicly.
