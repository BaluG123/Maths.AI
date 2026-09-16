import sys
PATH = "App.tsx"
with open(PATH, "r", encoding="utf-8") as f:
    src = f.read()

def apply(old, new, label):
    global src
    c = src.count(old)
    if c != 1:
        print(f"!!! ABORT at '{label}': found {c}", file=sys.stderr)
        sys.exit(1)
    src = src.replace(old, new, 1)
    print("OK:", label)

apply(
    "import { loadAppOpenAd, showAppOpenAd } from './src/services/adService';",
    "import { initializeAds, loadAppOpenAd, showAppOpenAd } from './src/services/adService';",
    "import initializeAds",
)

apply(
    """    // Initialize notification service
    NotificationService.initialize();

    // Pre-load App Open ad
    loadAppOpenAd().catch(() => { });
  }, []);""",
    """    // Initialize notification service
    NotificationService.initialize();

    // Ask for tracking permission (iOS) and start the Mobile Ads SDK before
    // any ad unit tries to load — required by Apple's App Tracking
    // Transparency policy and avoids "SDK not initialized" ad failures.
    initializeAds().then(() => {
      loadAppOpenAd().catch(() => { });
    });
  }, []);""",
    "call initializeAds before loadAppOpenAd",
)

with open(PATH, "w", encoding="utf-8") as f:
    f.write(src)
print("Done.")
