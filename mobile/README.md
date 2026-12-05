# Compound for Android

A native Expo / React Native build of Compound. There is no web view and no server: the app runs the
web app's API code (`../src/server`) in-process and talks to Postgres directly from the phone.
`docs/feature-map.md` maps each web screen to its native one.

## Build and install over USB

Needs Node, JDK 21, the Android SDK and Python (used once, to fetch a long-path-aware `ninja` on Windows).
Turn on USB debugging and connect the phone (`adb devices` should list it).

```
cd mobile
npm install
cp compound.env.example compound.env     # then fill it in
npm run android                          # builds a release APK, installs it, opens it
```

`npm run android -- --local` also runs `adb reverse tcp:55432`, so the phone can reach a laptop
database started with `npm run db:local` from the repo root. Add `--clean` to regenerate `android/`.

## Hosted database (current setup)

`compound.env` points at a Neon database named `compound` (a separate database on the same Neon
project). It is already migrated and seeded. The project's default `neondb` database holds another
app's tables and is left untouched, so don't point `DATABASE_URL` at it.

- Drop `channel_binding=require` from Neon URLs: the phone's TLS layer can't do channel binding.
  Keep `sslmode=require`.
- To reload the schema and seed: `DATABASE_URL="<url>" npm run db:setup` from the repo root. This
  needs direct access to port 5432. On a network that only allows HTTPS through a proxy, that port
  is blocked. In that case, run it from another network, or use Neon's SQL editor.
- After editing `compound.env`, run `npm run android` (without `--local`) to rebuild.

`GROQ_API_KEY` is still empty. Without it the quality gate and Compound Lens analysis can't run.
`ADMIN_EMAILS` (comma-separated) decides who sees Moderation.

The keys end up inside the APK. That's fine for a demo, but don't publish the APK.

## Not available on the phone

- Video upload in Compound Lens and YouTube caption fetching need the desktop Python worker.
  Transcript analysis (Groq) works.
- Training the Lens classifier needs local Ollama embeddings.
- Sign-in codes are shown on screen (development OTP), since there is no SMTP.
