import sys
PATH = "ios/DevUniverse.xcodeproj/project.pbxproj"
with open(PATH, "r", encoding="utf-8") as f:
    src = f.read()

def apply(old, new, label, expected=1):
    global src
    c = src.count(old)
    if c != expected:
        print(f"!!! ABORT at '{label}': expected {expected}, found {c}", file=sys.stderr)
        sys.exit(1)
    src = src.replace(old, new)
    print("OK:", label, f"(x{expected})")

# Fix the placeholder bundle identifier — it MUST be a unique reverse-DNS id
# you control and register in App Store Connect / Apple Developer. Using
# com.devuniverse to match the already-shipping Android applicationId.
apply(
    'PRODUCT_BUNDLE_IDENTIFIER = "org.reactjs.native.example.$(PRODUCT_NAME:rfc1034identifier)";',
    'PRODUCT_BUNDLE_IDENTIFIER = com.devuniverse;',
    "fix bundle id (Debug + Release)",
    expected=2,
)

# Wire the entitlements file (Sign in with Apple + Push Notifications) into
# both build configurations.
apply(
    "\t\t\t\tINFOPLIST_FILE = DevUniverse/Info.plist;\n\t\t\t\tIPHONEOS_DEPLOYMENT_TARGET = 15.1;\n\t\t\t\tLD_RUNPATH_SEARCH_PATHS = (\n\t\t\t\t\t\"$(inherited)\",\n\t\t\t\t\t\"@executable_path/Frameworks\",\n\t\t\t\t);\n\t\t\t\tMARKETING_VERSION = 1.0;\n\t\t\t\tOTHER_LDFLAGS = (\n\t\t\t\t\t\"$(inherited)\",\n\t\t\t\t\t\"-ObjC\",\n\t\t\t\t\t\"-lc++\",\n\t\t\t\t);\n\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = com.devuniverse;",
    "\t\t\t\tCODE_SIGN_ENTITLEMENTS = DevUniverse/DevUniverse.entitlements;\n\t\t\t\tINFOPLIST_FILE = DevUniverse/Info.plist;\n\t\t\t\tIPHONEOS_DEPLOYMENT_TARGET = 15.1;\n\t\t\t\tLD_RUNPATH_SEARCH_PATHS = (\n\t\t\t\t\t\"$(inherited)\",\n\t\t\t\t\t\"@executable_path/Frameworks\",\n\t\t\t\t);\n\t\t\t\tMARKETING_VERSION = 1.0;\n\t\t\t\tOTHER_LDFLAGS = (\n\t\t\t\t\t\"$(inherited)\",\n\t\t\t\t\t\"-ObjC\",\n\t\t\t\t\t\"-lc++\",\n\t\t\t\t);\n\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = com.devuniverse;",
    "add CODE_SIGN_ENTITLEMENTS (Debug + Release)",
    expected=2,
)

with open(PATH, "w", encoding="utf-8") as f:
    f.write(src)
print("Done.")
