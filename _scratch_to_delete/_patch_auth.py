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
    """// Auth Context — Google Sign-In with Firebase Auth

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, ReactNode } from 'react';
import auth, { FirebaseAuthTypes } from '@react-native-firebase/auth';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import NotificationService from '../services/NotificationService';
import { deleteUserData } from '../services/firebaseService';

interface AuthContextType {
    user: FirebaseAuthTypes.User | null;
    isSignedIn: boolean;
    isLoading: boolean;
    signInWithGoogle: () => Promise<void>;
    signOut: () => Promise<void>;
    deleteAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
    user: null,
    isSignedIn: false,
    isLoading: true,
    signInWithGoogle: async () => { },
    signOut: async () => { },
    deleteAccount: async () => { },
});""",
    """// Auth Context — Google Sign-In + Sign in with Apple, backed by Firebase Auth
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
});""",
    "type + default context",
)

apply(
    """    const signOut = useCallback(async () => {""",
    """    const signInWithApple = useCallback(async () => {
        if (Platform.OS !== 'ios') {
            throw new Error('Sign in with Apple is only available on iOS');
        }
        try {
            const appleAuthRequestResponse = await appleAuth.performRequest({
                requestedOperation: appleAuth.Operation.LOGIN,
                requestedScopes: [appleAuth.Scope.FULL_NAME, appleAuth.Scope.EMAIL],
            });

            const { identityToken, nonce } = appleAuthRequestResponse;
            if (!identityToken) {
                throw new Error('Apple Sign-In failed — no identity token returned');
            }

            const appleCredential = auth.AppleAuthProvider.credential(identityToken, nonce);
            await auth().signInWithCredential(appleCredential);
        } catch (error: any) {
            if (error?.code === appleAuth.Error.CANCELED) {
                return; // user dismissed the native sheet — not an error
            }
            console.error('Apple Sign-In Error:', error);
            throw error;
        }
    }, []);

    const signOut = useCallback(async () => {""",
    "add signInWithApple",
)

apply(
    """    const value = useMemo(() => ({
        user,
        isSignedIn: !!user,
        isLoading,
        signInWithGoogle,
        signOut,
        deleteAccount,
    }), [user, isLoading, signInWithGoogle, signOut, deleteAccount]);""",
    """    const value = useMemo(() => ({
        user,
        isSignedIn: !!user,
        isLoading,
        signInWithGoogle,
        signInWithApple,
        signOut,
        deleteAccount,
    }), [user, isLoading, signInWithGoogle, signInWithApple, signOut, deleteAccount]);""",
    "context value",
)

with open(PATH, "w", encoding="utf-8") as f:
    f.write(src)
print("Done.")
