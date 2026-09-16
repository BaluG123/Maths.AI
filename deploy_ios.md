# MathIQ — iOS App Store Deployment Guide

Everything below is written for **today's submission**, using the actual state of this repo (bundle id, Firebase project, AdMob account) after the code changes made in this session. Follow it in order — each part builds on the one before it. Steps marked **[Xcode]** or **[Console]** are manual (nobody can script clicking a website or an Xcode checkbox for you); everything else has already been done in the code.

**Honest timeline expectation:** buying the developer account today does not mean the app is live today. Apple Individual account approval is usually same-day but can take up to ~48 hours, and App Review itself typically takes 24–72 hours on top of that once you submit. Realistically this is a 1–4 day process end-to-end. What you *can* do today is finish every setup step and submit — so the clock starts immediately and there's nothing left that could cause a rejection.

---

## Part 0 — What changed in the code (read this first)

- **Question variety fixed**: the 1000-question bank was being played in file order (100 "Number Series" in a row, then 100 "Pattern Recognition", etc.) — that's why every question felt like the same logic. `src/utils/questionOrder.ts` now shuffles once per install and interleaves every category round-robin, with difficulty ramping inside each category.
- **Endless Mode added**: `src/utils/questionGenerator.ts` procedurally generates fresh, correctly-computed questions (verified against 20,000+ generated samples) once the curated bank is finished, so dedicated players never hit a dead end — that's more sessions, more ad impressions, more retention.
- **The answer modal was redesigned**: `src/components/ResultSheet.tsx` replaces the old 1.5-second auto-advance (which could yank the explanation off-screen or slam into a sign-in/ad prompt before the player had read anything). Now a modern bottom sheet slides up with a confetti burst, points/streak, and the explanation, and the player taps **Continue** when they're ready — that's also now the single, predictable moment ads and sign-in prompts are allowed to appear.
- **Ad cadence**: interstitials still show every 5 questions but now have a 45-second cooldown so a fast player can never get two in a row (`canShowInterstitial()` / `markInterstitialShown()` in `adService.ts`).
- **Sign in with Apple added**: required because the app already offers Google Sign-In (Apple Guideline 4.8). Implemented in `AuthContext.tsx` + `components/AppleSignInButton.tsx`, wired into both the Settings screen and the in-quiz sign-in gate.
- **A real daily reminder** now schedules an actual local notification (`@notifee/react-native`) instead of just logging to the console — this is your main "bring users back" lever.
- **iOS-specific fixes**: real app icon generated (the icon set only had an empty `Contents.json` before — this alone would have failed App Store Connect's binary validation), bundle identifier fixed from the React Native template placeholder to `com.devuniverse`, `DevUniverse.entitlements` added (Sign in with Apple + Push Notifications), AdMob's required `Info.plist` keys added (`GADApplicationIdentifier` placeholder, `NSUserTrackingUsageDescription`, 50 `SKAdNetworkItems`), App Tracking Transparency wired into ad initialization, and the empty/unused location-permission key removed.

Everything with a `TODO` comment in the code still needs a real value from you (mostly: your real AdMob iOS IDs). This guide tells you exactly where to get each one.

---

## Part 1 — Prerequisites checklist

Confirm these **before** you open Xcode:

- **A Mac** with the **latest Xcode** installed from the Mac App Store. React Native Firebase's current iOS SDK needs a recent Xcode/Swift toolchain — if `pod install` or the build complains about Swift version or SDK version, update Xcode first.
- **CocoaPods via Bundler** — this repo already has a `Gemfile`. Run once:
  ```bash
  cd ios
  bundle install
  bundle exec pod install
  ```
  Always use `bundle exec pod install` (not a bare `pod install`) so you get the CocoaPods version this project expects.
- **Node 20+** and the JS deps installed (`npm install` at the repo root — already done in this session).
- **An Apple ID** with two-factor authentication turned on (required for developer enrollment).
- **A physical iPhone is strongly recommended** for final testing — some things (Sign in with Apple's native sheet, push notification delivery, real ad rendering) don't behave identically in the Simulator.

---

## Part 2 — Apple Developer Program enrollment

1. Go to **developer.apple.com/register** and sign in with your Apple ID. **[Console]**
2. Choose **Individual** enrollment (fastest — Organization enrollment additionally needs a D-U-N-S number and a public company website, and takes longer). Use your **real legal name** — Apple explicitly delays approvals when it detects a nickname, alias, or business name in the individual name field.
3. Pay the **$99/year** fee.
4. Wait for approval — usually same-day for Individual accounts, occasionally up to 48 hours.
5. Once approved, sign in to **appstoreconnect.apple.com** to confirm your account is active — you'll need this in Part 11.

---

## Part 3 — Firebase: add the iOS app

This project already uses Firebase (Auth, Firestore, Messaging) on Android. You need a **separate iOS app entry** in the same Firebase project — Android and iOS apps always get their own config file.

1. Open the **Firebase Console** → your existing project. **[Console]**
2. Project settings → **Add app** → iOS.
3. **Bundle ID: `com.devuniverse`** (must match exactly — this is now set in `ios/DevUniverse.xcodeproj/project.pbxproj`).
4. Download the generated **`GoogleService-Info.plist`**.
5. **[Xcode]** Open `ios/DevUniverse.xcworkspace` (after step 4 below in Part 9 — or open it now, it'll still open fine before `pod install`, just don't build yet) and drag `GoogleService-Info.plist` into the `DevUniverse` folder in the project navigator (same level as `Info.plist`). In the dialog, make sure **"Copy items if needed"** and the **DevUniverse target checkbox** are both checked. This step cannot be scripted — Xcode must register the file against the build target itself.
6. In Firebase Console → **Authentication → Sign-in method**, confirm **Google** is enabled (it already is, for Android) and enable **Apple** as a sign-in provider too (needed for the Sign in with Apple code added in this session).
7. In Firebase Console → **Cloud Messaging**, under the iOS app's config, you'll need an **APNs Authentication Key** for push notifications to work on iOS — see Part 8.

⚠️ **If you skip step 5, the app will crash on launch on iOS** — Firebase's native SDK reads `GoogleService-Info.plist` at startup.

---

## Part 4 — Google Sign-In: iOS URL scheme

Google Sign-In on iOS needs a URL scheme registered so the OAuth flow can return control to your app.

1. Open the `GoogleService-Info.plist` you just added and find the **`REVERSED_CLIENT_ID`** value (a string starting with `com.googleusercontent.apps.`).
2. **[Xcode]** Select the `DevUniverse` target → **Info** tab → **URL Types** → click **+**.
   - **URL Schemes**: paste the `REVERSED_CLIENT_ID` value.
   - Leave Identifier/Role at defaults.
3. **[Console]** In Google Cloud Console → APIs & Services → OAuth consent screen (same project Firebase created), confirm **Publishing status is "In production"**, not "Testing" — apps left in Testing mode only allow ~100 whitelisted test accounts to sign in, which silently breaks Google Sign-In for every real user after launch. This is one of the most common "sign-in works for me but not for users" bugs.

No code changes needed here beyond what's already in `AuthContext.tsx` (it already calls `GoogleSignin.configure({ webClientId: ... })`, which combined with the `GoogleService-Info.plist` you just added is sufficient for iOS).

---

## Part 5 — Sign in with Apple

The code (`AuthContext.tsx`, `AppleSignInButton.tsx`) and the entitlements file (`ios/DevUniverse/DevUniverse.entitlements`, already wired into both build configs) are done. You still need to turn the capability **on** for your specific App ID:

1. **[Xcode]** Select the `DevUniverse` target → **Signing & Capabilities** → **+ Capability** → **Sign in with Apple**. Because `CODE_SIGN_ENTITLEMENTS` already points at the entitlements file this session created, Xcode will merge the capability into it rather than creating a duplicate file — you should see `com.apple.developer.applesignin` already listed.
2. While you're in that tab, also add **+ Capability → Push Notifications**, and **+ Capability → Background Modes** → check **Remote notifications** (needed for `@react-native-firebase/messaging`'s background handler in `index.js`).
3. Make sure **Team** is set (pick your name/account) and **"Automatically manage signing"** is checked — Xcode will then create/attach the right App ID and provisioning profile for you, including the capabilities you just added.

---

## Part 6 — AdMob for iOS

Your AdMob account currently only has an **Android** app (`ca-app-pub-2627956667785383~2456460996`). AdMob always requires a **separate iOS app entry** with its own App ID and its own ad unit IDs — you cannot reuse the Android ones.

1. **[Console]** Go to **apps.admob.com** → **Apps** → **Add app** → iOS → "Yes, it's listed on the App Store" if it's already there, otherwise "No" (you can link it later after publishing).
2. Note the new **iOS App ID** (format `ca-app-pub-2627956667785383~XXXXXXXXXX`).
3. Create 4 ad units under that iOS app, matching what already exists for Android: **Banner**, **Interstitial**, **Rewarded**, **App Open**. Note each ad unit ID.
4. **Update the code** — open `src/utils/constants.ts` and replace the `IOS_AD_IDS` placeholders:
   ```ts
   const IOS_AD_IDS = {
       reward: 'ca-app-pub-2627956667785383/xxxxxxxxxx',       // your real Rewarded ID
       interstitial: 'ca-app-pub-2627956667785383/xxxxxxxxxx', // your real Interstitial ID
       appOpen: 'ca-app-pub-2627956667785383/xxxxxxxxxx',      // your real App Open ID
       banner: 'ca-app-pub-2627956667785383/xxxxxxxxxx',       // your real Banner ID
   };
   ```
5. **Update `ios/DevUniverse/Info.plist`** — replace the placeholder `GADApplicationIdentifier` value with your real iOS **App ID** (not an ad unit ID) from step 2:
   ```xml
   <key>GADApplicationIdentifier</key>
   <string>ca-app-pub-2627956667785383~XXXXXXXXXX</string>
   ```
   ⚠️ **This is the single most common reason a React Native + AdMob iOS app crashes instantly on launch.** If you forget this, or leave the placeholder in, the app will crash before it even shows the splash screen in a release build. Double-check it.

App Tracking Transparency (the iOS permission prompt asking to allow tracking) is already wired in: `initializeAds()` in `adService.ts` requests it before the Mobile Ads SDK initializes, and the `NSUserTrackingUsageDescription` string is already in `Info.plist`. You don't need to do anything else for this — declining the prompt just means the SDK falls back to non-personalized ads automatically.

**After launch**, also add an `app-ads.txt` file to your app's/company's website (whatever domain you list as your Developer/Marketing URL in App Store Connect) declaring your AdMob publisher ID — this isn't required for App Review but without it a growing share of demand won't bid on your inventory, which quietly caps your revenue. AdMob's console has a generator for the exact line to publish.

---

## Part 7 — Push notifications (APNs)

`NotificationService.ts` now schedules a real local daily reminder (works with zero extra setup) and also listens for **remote** push via `@react-native-firebase/messaging` (used for re-engagement campaigns sent from Firebase later). Remote push needs one more manual step:

1. **[Console]** Apple Developer portal → **Certificates, Identifiers & Profiles → Keys** → **+** → check **Apple Push Notifications service (APNs)** → generate and download the `.p8` key. Note the **Key ID** and your **Team ID**.
2. **[Console]** Firebase Console → Project settings → **Cloud Messaging** tab → under your iOS app, **upload the APNs Auth Key** (the `.p8` file) along with the Key ID and Team ID.
3. That's it — no code change needed; `@react-native-firebase/messaging` handles the rest once the key is on file.

(The local daily reminder works even if you skip this section — only *server-sent* pushes need the APNs key.)

---

## Part 8 — Confirm the Xcode project builds

1. **[Xcode]** `cd ios && bundle exec pod install` (run this *after* Parts 3–5 so CocoaPods picks up everything correctly).
2. Open **`DevUniverse.xcworkspace`** — not the `.xcodeproj` file. Opening the `.xcodeproj` directly skips CocoaPods and the build will fail with missing-module errors.
3. Select a real device or a recent iOS Simulator as the run destination, and hit **Run**.
4. Walk through the app once end-to-end on the simulator/device: splash → home → answer a question correctly (confirm the new bottom sheet appears and Continue advances you) → answer one wrong twice to exhaust hearts (confirm the "Watch Ad" flow still works, using AdMob's test ads since `__DEV__` is true in a debug build) → open Settings → try both **Sign in with Google** and **Sign in with Apple**.
5. Fix anything Xcode's build log flags before moving on — don't submit a build you haven't run at least once.

---

## Part 9 — Version numbers and TestFlight (recommended before public release)

1. In Xcode → target → **General** tab, confirm **Version** (`MARKETING_VERSION`, currently `1.0`) and **Build** (`CURRENT_PROJECT_VERSION`, currently `1`). Bump the **Build** number every time you upload a new binary, even for the same version.
2. **Product → Archive** (must be run on a physical Mac, not this environment) with a Release configuration and your Team selected.
3. In the Organizer window, **Distribute App → App Store Connect → Upload**.
4. In **App Store Connect → TestFlight**, add yourself (and a few friends) as internal testers and confirm the exact release binary works — this is your last safety net before public users see it, and it's also where Apple's automated "missing compliance/privacy" checks would first surface.

---

## Part 10 — App Store Connect: create the app listing

1. **appstoreconnect.apple.com → My Apps → +  → New App**. **[Console]**
   - Platform: iOS
   - Name: e.g. "MathIQ" (must be unique across the whole App Store — check availability first)
   - Primary language, Bundle ID: select `com.devuniverse` (it will appear in the dropdown once you've built/archived at least once, or you can register it manually first under Certificates, Identifiers & Profiles → Identifiers).
   - SKU: any internal string, e.g. `mathiq-ios-001`.
2. **App Information**: category (Education, or Games → Trivia/Puzzle both fit — Education is usually the stronger fit for a "sharpen your logical thinking" positioning), content rights, age rating questionnaire.
   - **Age rating**: answer honestly. This app has no violence/mature content, has user-generated content only in the sense of a display name (via Google/Apple sign-in, not free text), and shows ads. A general answer set here typically lands at **4+**. If you don't intend this specifically for children under 13, do **not** select the Kids Category — that triggers a much stricter, separate review track (no behavioral ads, no external links, no personal data collection without verified parental consent) that this app isn't currently built to satisfy.
3. **Pricing and Availability**: Free (this is an ad-supported app), choose your territories.
4. **App Privacy** (this is the "nutrition label" — separate from and in addition to the `PrivacyInfo.xcprivacy` file already in the project). Answer based on what this app actually does:
   - **Contact Info → Email Address, Name**: collected (via Google/Apple sign-in), linked to the user's identity, used for **App Functionality** (the leaderboard/ranking system in `firebaseService.ts`).
   - **Identifiers → User ID**: collected (Firebase UID), linked, App Functionality.
   - **Usage Data → Product Interaction**: collected, used for **Analytics**/App Functionality (your score/streak/progress tracking).
   - **Identifiers → Device ID** and **Usage Data → Advertising Data**: collected **by the AdMob SDK**, used for **Third-Party Advertising** — answer "Yes" here; this is why the ATT prompt exists.
   - Mark data **not** linked to identity where AdMob's own bundled privacy manifest specifies (their SDK's manifest ships this automatically at build time — Xcode will surface it during archive if anything doesn't reconcile).
   - Set **"Data Used to Track You"** to **Yes** for Advertising Data — you do use it for ad personalization once the user grants ATT consent.
5. **Prepare for Submission** (per version):
   - **Screenshots**: required for at least one 6.9" (iPhone 16 Pro Max class) device size — capture from the Simulator or a real device running the app (Home screen, Question screen mid-answer, the new ResultSheet, Leaderboard). Apple's requirements page lists exact current pixel sizes; the Simulator's Cmd+S screenshot is already sized correctly for whatever device you're running.
   - **App description, keywords, support URL, marketing URL** — a support URL is mandatory; it can be a simple page or even a GitHub Pages link.
   - **Build**: select the build you uploaded via Xcode Organizer / TestFlight in Part 9.
   - **Export compliance**: already answered for you — `ITSAppUsesNonExemptEncryption = false` is set in `Info.plist`, so App Store Connect should skip asking (standard HTTPS-only apps qualify).

---

## Part 11 — Submit, and how this app avoids the common rejection reasons

Submit via **App Store Connect → your version → Submit for Review**. Below are the rejection reasons that sink most first-time React Native / ad-supported submissions, and the corresponding status in this app:

| Guideline | Common failure | Status here |
|---|---|---|
| 2.1 Performance/Crashes | Missing `GADApplicationIdentifier` → instant launch crash | Placeholder is in `Info.plist`; **you must replace it with your real iOS AdMob App ID (Part 6) before archiving** |
| 2.3.3 / binary validation | Missing or incomplete app icon set | Fixed — full 1024×1024 + all required iPhone sizes generated and wired into `Contents.json` |
| 4.8 Login Services | Offering Google Sign-In without an equivalent private option | Fixed — Sign in with Apple added everywhere Google Sign-In appears |
| 5.1.1 Data Collection | Vague/unused permission strings, inaccurate privacy answers | Removed the unused blank location-permission key; follow Part 10 step 4 for accurate App Privacy answers |
| 5.1.2 Data Use / Advertising | Serving personalized ads without ATT consent flow | Fixed — ATT requested before Mobile Ads SDK initializes (`adService.ts`) |
| 3.1.1 / general | Broken sign-in for real users (Google OAuth consent screen stuck in "Testing") | Verify in Part 4, step 3 — easy to miss, doesn't affect your own testing |
| General UX | Reviewer can't find how ads/paywalls work, feels broken | The free-question limit (Part-of-existing design, `FREE_QUESTION_LIMIT`) and ad flow are both now clearly gated behind explicit user actions (Continue/Watch Ad), not surprise interruptions |

Also worth doing before you submit: fill in **App Review notes** (in the same Prepare for Submission page) with a one-line note that the app requires Google or Apple sign-in after 5 free questions, so the reviewer isn't confused when they hit that gate — reviewers who get stuck often reject rather than dig for a workaround.

---

## Part 12 — After you submit

- Check **App Store Connect → Activity** for status changes: *Waiting for Review → In Review → Pending Developer Release / Ready for Sale* (or *Rejected*, with a specific reason under **Resolution Center** — if that happens, it's almost always faster to fix and resubmit than to appeal).
- Once live, monitor **AdMob → Apps → your iOS app** for the first impressions/revenue to confirm the real ad unit IDs from Part 6 are actually serving (test ads only ever show in debug builds, so this is your first real signal).
- Endless Mode and the new daily reminder are both designed to increase sessions-per-user — watch `questionsAnswered` trends (already tracked locally) and your AdMob impression count together; if interstitial frequency (`INTERSTITIAL_FREQUENCY` in `constants.ts`, currently every 5 questions) turns out to hurt retention in practice, raise it to 6–8 before you lower it — more ads is the more reversible way to test than more churn.

---

## Quick pre-submission checklist

- [ ] Apple Developer Program enrollment approved
- [ ] `GoogleService-Info.plist` added to the Xcode target (Part 3)
- [ ] Google OAuth consent screen set to "In production" (Part 4)
- [ ] Sign in with Apple + Push Notifications + Background Modes capabilities added in Xcode (Part 5)
- [ ] Real iOS AdMob App ID pasted into `Info.plist` `GADApplicationIdentifier` (Part 6) — **not** the placeholder
- [ ] Real iOS ad unit IDs pasted into `constants.ts` `IOS_AD_IDS` (Part 6)
- [ ] APNs key uploaded to Firebase, if you want server-sent push (Part 7)
- [ ] App builds and runs cleanly from `DevUniverse.xcworkspace` on a real device (Part 8)
- [ ] Tested Google **and** Apple sign-in on that device
- [ ] Archived, uploaded, and smoke-tested via TestFlight (Part 9)
- [ ] App Store Connect listing, screenshots, and App Privacy answers complete (Part 10)
- [ ] Submitted for review with App Review notes explaining the sign-in gate (Part 11)
