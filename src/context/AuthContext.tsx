// Auth Context — Google Sign-In + Sign in with Apple, backed by Firebase Auth
//
// Apple App Review guideline 4.8 requires that any app offering a
// third-party login (we offer Google) also offer an equivalent option that
// limits data collection and lets the user keep their email private — Sign
// in with Apple satisfies this and is required for iOS approval.

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, ReactNode } from 'react';
import { Platform } from 'react-native';
import auth, { FirebaseAuthTypes } from '@react-native-firebase/auth';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { appleAuth } from '@invertase/react-native-apple-authentication';
import NotificationService from '../services/NotificationService';
import { deleteUserData } from '../services/firebaseService';

// ─── Google Sign-In configuration ───────────────────────────────
//
// iosClientId is not optional in practice. With no client ID on the native
// side, GIDSignIn raises an Objective-C exception ("No active configuration")
// the moment signIn() is called. An ObjC exception is NOT a JS error: no
// try/catch here can intercept it, and the app terminates instantly. So we
// assert the configuration at startup AND immediately before every call that
// reaches GIDSignIn.
const GOOGLE_WEB_CLIENT_ID =
    '645495318161-1jmgfggpo4sqr18e7fbvcq8egfa8q5dc.apps.googleusercontent.com';
const GOOGLE_IOS_CLIENT_ID =
    '645495318161-mep1bi7f3oqk3hthimu1kl6k1t2qcf5g.apps.googleusercontent.com';

let googleConfigured = false;

function configureGoogleSignin(): boolean {
    try {
        GoogleSignin.configure({
            webClientId: GOOGLE_WEB_CLIENT_ID,
            iosClientId: GOOGLE_IOS_CLIENT_ID,
            offlineAccess: false,
        });
        googleConfigured = true;
    } catch (error) {
        googleConfigured = false;
        console.warn('[Auth] Google Sign-In configure failed:', error);
    }
    return googleConfigured;
}

interface AuthContextType {
    user: FirebaseAuthTypes.User | null;
    isSignedIn: boolean;
    isLoading: boolean;
    signInWithGoogle: () => Promise<void>;
    signInWithApple: () => Promise<void>;
    signOut: () => Promise<void>;
    deleteAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
    user: null,
    isSignedIn: false,
    isLoading: true,
    signInWithGoogle: async () => { },
    signInWithApple: async () => { },
    signOut: async () => { },
    deleteAccount: async () => { },
});

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<FirebaseAuthTypes.User | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        // Configure Google Sign-In before anything can reach the native SDK.
        const ready = configureGoogleSignin();

        // Check for existing Google session
        const checkUser = async () => {
            if (!ready) return;
            try {
                const currentUser = await GoogleSignin.getCurrentUser();
                if (!currentUser) {
                    await GoogleSignin.signInSilently();
                }
            } catch {
                // Not signed in silently
            }
        };
        checkUser();

        // Listen for auth state changes
        const unsubscribe = auth().onAuthStateChanged(firebaseUser => {
            const isNewLogin = !user && firebaseUser;
            setUser(firebaseUser);
            setIsLoading(false);

            if (isNewLogin && firebaseUser.displayName) {
                NotificationService.sendWelcomeNotification(firebaseUser.displayName);
                NotificationService.scheduleDailyReminder(firebaseUser.displayName);
            }
        });

        return unsubscribe;
    }, []);

    const signInWithGoogle = useCallback(async () => {
        // Re-assert configuration right before the call. If it cannot be
        // configured we refuse to call signIn() at all — reaching GIDSignIn
        // unconfigured is an instant, uncatchable native crash, so failing
        // cleanly here is the only safe option.
        if (!configureGoogleSignin()) {
            throw new Error('Google Sign-In is unavailable right now.');
        }

        try {
            // Play Services only exists on Android; calling it on iOS is a no-op.
            if (Platform.OS === 'android') {
                await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
            }

            // Sign in with Google
            const response = await GoogleSignin.signIn();
            const idToken = response?.data?.idToken;

            if (!idToken) {
                throw new Error('No ID token found');
            }

            // Create a Google credential with the token
            const googleCredential = auth.GoogleAuthProvider.credential(idToken);

            // Sign-in the user with the credential
            await auth().signInWithCredential(googleCredential);
        } catch (error) {
            console.error('Google Sign-In Error:', error);
            throw error;
        }
    }, []);

    const signInWithApple = useCallback(async () => {
        if (Platform.OS !== 'ios') {
            throw new Error('Sign in with Apple is only available on iOS');
        }
        try {
            const appleAuthRequestResponse = await appleAuth.performRequest({
                requestedOperation: appleAuth.Operation.LOGIN,
                requestedScopes: [appleAuth.Scope.FULL_NAME, appleAuth.Scope.EMAIL],
            });

            const { identityToken, nonce, fullName } = appleAuthRequestResponse;
            if (!identityToken) {
                throw new Error('Apple Sign-In failed — no identity token returned');
            }

            const appleCredential = auth.AppleAuthProvider.credential(identityToken, nonce);
            const userCredential = await auth().signInWithCredential(appleCredential);

            // Apple returns the user's name ONLY on the first authorization, and
            // never inside the identity token — so capture it here and persist it
            // to the Firebase profile ourselves. On later sign-ins fullName is
            // null and the already-saved displayName is kept.
            const appleDisplayName = [fullName?.givenName, fullName?.familyName]
                .filter(Boolean)
                .join(' ')
                .trim();
            if (appleDisplayName && !userCredential.user.displayName) {
                await userCredential.user.updateProfile({ displayName: appleDisplayName });
                await userCredential.user.reload();
                setUser(auth().currentUser);
            }
        } catch (error: any) {
            if (error?.code === appleAuth.Error.CANCELED) {
                return; // user dismissed the native sheet — not an error
            }
            console.error('Apple Sign-In Error:', error);
            throw error;
        }
    }, []);

    const signOut = useCallback(async () => {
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
    }, []);

    const deleteAccount = useCallback(async () => {
        try {
            const currentUser = auth().currentUser;
            if (currentUser) {
                // 1. Delete Firestore ranking data
                await deleteUserData(currentUser.uid);

                // 2. Delete the Firebase Auth account
                await currentUser.delete();

                // 3. Significance of signing out from Google as well
                await GoogleSignin.signOut();
            }
        } catch (error: any) {
            console.error('Delete Account Error:', error);
            if (error.code === 'auth/requires-recent-login') {
                throw new Error('Please sign in again to delete your account.');
            }
            throw error;
        }
    }, []);

    const value = useMemo(() => ({
        user,
        isSignedIn: !!user,
        isLoading,
        signInWithGoogle,
        signInWithApple,
        signOut,
        deleteAccount,
    }), [user, isLoading, signInWithGoogle, signInWithApple, signOut, deleteAccount]);

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    return useContext(AuthContext);
}
