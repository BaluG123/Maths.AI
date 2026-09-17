# MathIQ — iOS App Store Submission Guide
**Build 8 · Marketing version 1.1 · `com.devuniverse` · Written Sept 17, 2026, for today's submission**

This replaces the earlier `deploy_ios.md` in this repo, which was written before the crash fixes, icon, and sign-in work done this session — most of what it listed as TODO is now done. This version reflects the actual current state and only lists what's still left.

---

## TL;DR — do these in order today

1. Read **Part 1** (ads) — it's not a bug, don't let it stall you.
2. Fix the placeholder App Store link — **Part 2**, 5 minutes.
3. Fill in App Privacy (nutrition label) exactly as written in **Part 4** — this is the #1 cause of first-time rejections and it's fully mapped out for you below.
4. Write your App Review notes using the exact text in **Part 5** — this heads off a login-wall rejection before it happens.
5. Finish the App Store Connect listing (**Part 3**), select build 8, submit.
6. Do **not** touch Android today (**Part 6**) — it's a separate, later job.

---

## Part 1 — Why ads aren't showing in TestFlight (this is not a bug)

I checked the actual code and config, not just guessed:

- `constants.ts` has real, live AdMob ad unit IDs for iOS (reward/interstitial/appOpen/banner), not placeholders.
- `adService.ts` and `AdBanner.tsx` correctly use `__DEV__ ? TestIds.X : ADMOB_X_AD_ID` — and TestFlight builds are release builds, so `__DEV__` is `false`, which means they correctly request your **real production ad units**, not test ads. That's the right behavior, not a mistake.
- `Info.plist`'s `GADApplicationIdentifier` is your real iOS AdMob App ID, not a placeholder.
- App Tracking Transparency is wired in before ad init.
- Every ad call is wrapped so a failed/empty load never blocks gameplay — `AdBanner` collapses to zero height, interstitials/rewarded just silently don't show. Confirmed in code: nothing awaits or blocks on ad success.

So the code is correct. The reason you're seeing no ads is almost certainly **AdMob's known pre-launch fill behavior**, not something wrong in the app:

- A brand-new iOS AdMob app + brand-new ad units go through a warm-up period — Google explicitly documents that fill can be low or zero for the first few hours to ~48 hours after creation.
- Fill is also much lower for apps that AdMob doesn't yet see as **live on the App Store**. Since MathIQ iOS hasn't been approved/published yet, most demand simply won't bid on it. This is normal, expected, and resolves after you go live — it is *not* something you can fix in code.
- If you declined the App Tracking Transparency prompt while testing, that also reduces fill (falls back to non-personalized ads) but shouldn't cause literal zero ads by itself.

**This does not block submission.** Apple doesn't reject apps for showing no ads during review — reviewers know ad SDKs behave this way in sandbox/pre-launch conditions, and your ad slots degrade gracefully (no blank grey boxes, no crashes, no blocked gameplay). Submit today; expect ad fill to pick up within 24–48 hours of going live, sometimes sooner.

One thing worth a 2-minute check before you submit: open **apps.admob.com → Apps → your iOS app** and confirm it doesn't show a policy warning or "action needed" banner. If it's just "waiting for first ad request" or similar, you're fine.

---

## Part 2 — Fix the placeholder App Store link (do this today)

`src/screens/QuestionScreen.tsx` line 327 has a placeholder Apple ID in the "Rate Us" prompt (shown after 10/25/50 questions answered):

```ts
? 'https://apps.apple.com/app/id0000000000'
```

It's wrapped in `.catch(() => {})` so it can't crash anything, and it's very unlikely a reviewer hits it (needs 10+ questions answered in one sitting). It's not a rejection risk. But your real numeric Apple ID is available **right now** — you get it the moment an app record exists in App Store Connect, which yours already does since TestFlight is live:

1. **App Store Connect → My Apps → MathIQ → App Information.**
2. Copy the **Apple ID** field (a number like `6478...`, near the top).
3. Replace `id0000000000` in that line with `id<your real number>`.
4. This doesn't require a new build/archive for App Review purposes (it only affects an in-app link), but roll it into your next build whenever convenient so real users don't hit a dead link.

---

## Part 3 — App Store Connect listing checklist

Since TestFlight is already working, your Developer Program membership and app record already exist — skip account setup. What's left on the **App Store Connect → your app → version page**:

- [x] **Screenshots** — done.
- [ ] **iPad screenshots**: skip — this project doesn't set `TARGETED_DEVICE_FAMILY` for iPad, so it's iPhone-only. Don't upload iPad screenshots for a device the app doesn't run on.
- [ ] **App Preview video**: optional, skip if short on time.
- [ ] **Subtitle / Promotional text / Description / Keywords** — ready-to-paste copy in **Part 3a** below.
- [x] **Support URL** — done.
- [ ] **Privacy Policy URL** — **required**, must be live and publicly reachable, and it must actually describe what Part 4 below lists (Firebase auth/Firestore, AdMob, tracking). A missing or inaccurate privacy policy is an automatic rejection.
- [ ] **Category** — Primary: **Games → Trivia**. Secondary: **Education**. This combination is what most math/quiz games use and gets you discoverability in both charts.
- [ ] **Age Rating questionnaire** — answer honestly: no gambling, no UGC, no mature content, "Unrestricted Web Access: No". Ads alone don't push the rating up. Should land at **4+**.
- [ ] **App Privacy (Data Collection)** — see Part 4, don't skip this.
- [ ] **Export Compliance** — this app only uses standard HTTPS/TLS (Firebase, AdMob, Google/Apple sign-in all use standard OS-level encryption, no custom crypto). Answer **"Yes, uses encryption"** → **"Exempt"** (standard encryption exemption). This is the normal answer for the vast majority of apps and matches what's actually in this codebase.
- [ ] **Pricing** — Free.
- [ ] **Copyright** — format `2026 <your legal name as registered on your Apple Developer account>` (e.g. `2026 Balu Goudi` if that's your registered individual account name — must match exactly, Apple checks this against your account).
- [ ] **Build** — select build **8** (`CURRENT_PROJECT_VERSION = 8`) under the version's Build section.
- [ ] **App Review Notes** — use Part 5 below.
- [ ] Submit for review.

---

## Part 3a — Marketing copy (ready to paste, exact character counts verified)

**Subtitle** (30 char max) — 26/30:
```
Math Quiz & IQ Brain Games
```

**Promotional Text** (170 char max, editable anytime without a new review) — 151/170:
```
1000+ math puzzles across every category & difficulty. Climb the global leaderboard, track your IQ rank, sign in to save progress, play in 7 languages.
```

**Keywords** (100 char max, comma-separated, no spaces — Apple already indexes your app name "MathIQ" and Subtitle words, so these deliberately don't repeat math/quiz/iq/brain/games) — 97/100:
```
puzzle,riddles,mentalmath,numbers,logic,trivia,mind,challenge,pattern,algebra,numeracy,braintrain
```

**Description** (4000 char max) — 1717/4000:
```
Sharpen your mind, one question at a time. MathIQ is a fast, focused math quiz that turns everyday numbers into a game — perfect for a quick mental workout on your commute, your break, or right before bed.

WHY YOU'LL LIKE IT
- 1000+ hand-picked questions spanning number series, pattern recognition, logic, and arithmetic — shuffled and mixed so it never feels repetitive
- Difficulty ramps naturally from Easy to Hard as you improve
- Endless Mode generates fresh, freshly-checked questions once you've cleared the curated set, so dedicated players never run out
- A hearts (lives) system with hints keeps every round fair — get stuck, tap Show Hint instead of losing a life
- Instant feedback with a clear explanation after every answer, so you actually learn, not just guess

TRACK YOUR PROGRESS
- Earn points for every correct answer, with streak bonuses for staying sharp
- Climb seven IQ rank tiers — Beginner, Thinker, Analyst, Genius, Mastermind, Legendary, and Grandmaster
- Compete on the global leaderboard and see exactly where you stand

PLAY YOUR WAY
- Jump in as a guest and try the first 5 questions instantly — no account needed
- Sign in with Google or Sign in with Apple to save your progress, sync across devices, and appear on the leaderboard
- Available in English, Hindi, Marathi, Telugu, Kannada, Tamil, and Bengali
- Dark mode, sound effects, and an optional daily reminder to keep your streak alive — all fully customizable in Settings

MathIQ is free to play and supported by ads. No math homework, no pressure — just a quick, satisfying way to keep your brain sharp every day.

Have feedback or run into an issue? We read every message — reach us right from the Support link on this page.
```

A few notes so nothing about this copy causes a rejection:
- Every claim in the description matches what's actually in the code this session (rank tiers, languages, hearts/hints, endless mode, sign-in options) — nothing invented.
- No pricing/currency claims, no "#1", no competitor names, no medical/educational-outcome claims (e.g. never say it "improves your IQ" as fact) — all of that risks a metadata rejection.
- "Free to play and supported by ads" is a one-line transparency note Apple likes seeing when a free app monetizes with ads — keep it.

---

## Part 4 — App Privacy (nutrition label): exact answers for this app

This is the single most common reason first submissions get rejected (Guideline 5.1.1 — inaccurate data-collection disclosure), so this is mapped directly from what's actually in the code, not guessed:

**What actually collects data in this app**, confirmed from the codebase:
- `@react-native-firebase/auth` — Google & Apple Sign-In → email, name, user ID
- `@react-native-firebase/firestore` (`firebaseService.ts`, `rankings` collection) — stores per-user: `userId`, `displayName`, `photoURL`, `email`, `score`, `questionsAnswered`, `correctAnswers`, `streak`
- `react-native-google-mobile-ads` (AdMob) + `react-native-tracking-transparency` (ATT) — advertising identifier, ads shown/interacted with
- No Crashlytics, no Analytics package, no IAP/payments in this app — don't declare data types you don't actually collect, that's also a rejection risk (over-disclosure isn't "safe," it just has to be accurate).

Fill out the questionnaire as:

| Data type | Collected? | Linked to identity? | Used for tracking? | Purpose |
|---|---|---|---|---|
| Email Address | Yes | Linked | No | App Functionality (account) |
| Name | Yes | Linked | No | App Functionality (account, display name/leaderboard) |
| User ID | Yes | Linked | No | App Functionality |
| Photos or Videos (profile photo URL from Google/Apple) | Yes | Linked | No | App Functionality |
| Other User Content — game score, streak, questions answered | Yes | Linked | No | App Functionality (leaderboard/ranking) |
| Advertising Data | Yes | Linked | **Yes** (if ATT permission granted) | Third-Party Advertising, Analytics |
| Identifiers — Device ID (IDFA) | Yes | Linked | **Yes** (if ATT permission granted) | Third-Party Advertising |
| Purchases | No | — | — | — |
| Location | No | — | — | — |
| Contacts | No | — | — | — |

Two things Apple checks closely:
- Because you request ATT and (when granted) use the advertising identifier for ad targeting, you must mark the **"Used to Track You"** toggle **Yes** for Advertising Data/Device ID, and your `NSUserTrackingUsageDescription` string (already in `Info.plist`) must match what you disclose here — it does.
- Your live privacy policy page (the URL from Part 3) needs to describe the same things listed above in plain language. If it's a generic template that doesn't mention ads/tracking/Firebase, fix that before submitting — mismatches between the privacy policy and the nutrition label are a common rejection reason.

---

## Part 5 — App Review notes (paste this in verbatim)

App Store Connect has a "Notes" box for the reviewer under App Review Information. Paste something like this — it preempts the two most likely rejection reasons for this app (login walls, and ads/tracking questions):

```
MathIQ is a math quiz game. No account is required to evaluate core functionality:
the first 5 questions are playable immediately with no sign-in. After that, users
can continue by signing in with Google or Sign in with Apple (both fully
functional — please feel free to test with your own Apple ID / Google account).

The app shows AdMob banner/interstitial ads and requests App Tracking
Transparency permission before ad personalization. Since this build has not yet
been published live on the App Store, ad fill may be low or absent during
review — this is expected AdMob pre-launch behavior, not an error, and ad slots
fail gracefully (no blank/broken UI) when no ad is available.

No in-app purchases. No user-generated content.
```

---

## Part 6 — Do NOT touch today (separate, later job)

These are real but they're not part of today's iOS submission — don't let urgency push you into doing them right now:

- **Android `versionCode`** is currently `3` (`versionName "1.0.3"`) in `android/app/build.gradle`. If that's not already what's live on Play Console, it must be bumped *before* any new Android upload — confirm the live value in Play Console first, I haven't touched this file.
- **Don't ship the current Android build to your 100+ live users yet.** The shared JS (auth, ads, `GradientBackground`, `QuestionScreen`, sound handling) changed substantially this session while fixing the iOS crashes. It needs its own Android device test pass before going to production — the same JS bundle runs on both platforms.
- The new app icon was generated for Android too (adaptive icon + Play Store icon) but hasn't been confirmed on-device yet — check that when you do the Android test pass.

---

## Part 7 — Final 5-minute smoke test before you hit Submit

Do this on the actual TestFlight build on a real device, since these are the exact things that were crashing earlier this session:

- [ ] Answer several questions correctly in a row, tapping "Next" fast — confirm no crash (this was the `LinearGradient`/Fabric crash; fixed in build 8).
- [ ] Sign in with Google, then sign out, then sign in with Apple — confirm both work and Apple shows your real name.
- [ ] Hit the 5-question free limit signed out — confirm the sign-in overlay appears cleanly, not a blank/stuck screen.
- [ ] Background and foreground the app a few times mid-quiz — confirm no crash (animation cleanup fix).
- [ ] Let an interstitial slot try to show (every 5 questions) even with no fill — confirm gameplay isn't blocked.

If all five pass, you're good to submit.
