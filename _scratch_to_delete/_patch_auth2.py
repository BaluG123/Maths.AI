import sys
PATH = "src/context/AuthContext.tsx"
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
    """    const signOut = useCallback(async () => {
        try {
            await auth().signOut();
            // GoogleSignin.signOut() can fail if not signed in or not initialized correctly
            const currentUser = await GoogleSignin.getCurrentUser();
            if (currentUser) {
                await GoogleSignin.signOut();
            }
        } catch (error) {
            console.error('Sign-Out Error:', error);
        }
    }, []);""",
    """    const signOut = useCallback(async () => {
        try {
            await auth().signOut();
            // GoogleSignin.signOut() can fail if not signed in or not initialized correctly
            const currentUser = await GoogleSignin.getCurrentUser();
            if (currentUser) {
                await GoogleSignin.signOut();
            }
            NotificationService.cancelDailyReminder().catch(() => { });
        } catch (error) {
            console.error('Sign-Out Error:', error);
        }
    }, []);""",
    "cancel daily reminder on sign out",
)

with open(PATH, "w", encoding="utf-8") as f:
    f.write(src)
print("Done.")
