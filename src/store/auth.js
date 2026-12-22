import React, {createContext, useContext, useState, useEffect} from 'react';
// The providers MUST be named imports, never `auth.EmailAuthProvider` etc.
// RNFirebase v22+ wraps the default export in a deprecation Proxy that only
// returns statics when the wrapped function is still named
// `firebaseModuleWithApp`. In a minified bundle that name is mangled, so the
// Proxy hands back a plain wrapper function in place of the provider class
// and `.credentialWithLink` is undefined (12-22 bug: magic link sign-in threw
// "TypeError: undefined is not a function"). Named exports skip the Proxy.
import auth, {EmailAuthProvider, GoogleAuthProvider, AppleAuthProvider} from '@react-native-firebase/auth';
import {GoogleSignin} from '@react-native-google-signin/google-signin';
import appleAuth from '@invertase/react-native-apple-authentication';
import {Platform, Linking} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {Analytics} from '../utils/analytics';
import {loadProfile, uploadLocalProfile, applyProfileToStorage} from '../utils/userProfile';
import {MAGIC_LINK_URL} from '../config/firebase';

const GOOGLE_WEB_CLIENT_ID = '399066588683-1d1bpqv7616h2f68lg78s4jufl7g528j.apps.googleusercontent.com';
const MAGIC_LINK_EMAIL_KEY = 'magic_link_pending_email';


GoogleSignin.configure({webClientId: GOOGLE_WEB_CLIENT_ID});

const AuthContext = createContext({
  user: null,
  isAnonymous: true,
  sendMagicLink: async () => {},
  magicLinkError: null,
  clearMagicLinkError: () => {},
  signInWithGoogle: async () => {},
  signInWithApple: async () => {},
  signOut: async () => {},
});

export function AuthProvider({children}) {
  const [user, setUser] = useState(null);
  // Why the last magic link could not be completed (an auth/* code or our own
  // reason such as 'no_pending_email'). Held here rather than in
  // SettingsScreen because the link can open the app while Settings is not
  // mounted. Settings shows it in the sign-in modal and then clears it.
  const [magicLinkError, setMagicLinkError] = useState(null);

  useEffect(() => {
    const unsubscribe = auth().onAuthStateChanged(async u => {
      if (u) {
        const provider = u.isAnonymous ? 'anonymous' : (u.providerData[0]?.providerId || 'unknown');
        Analytics.setAuthUser(u.uid, provider);
        const existing = await loadProfile(u.uid);
        if (!existing) {
          await uploadLocalProfile(u.uid);
        } else {
          await applyProfileToStorage(existing);
        }
        setUser(u);
      } else {
        try {
          const cred = await auth().signInAnonymously();
          setUser(cred.user);
        } catch {
          setUser(null);
        }
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    function unwrapAuthUrl(url) {
      // btccfanhub://magic-link?link=<encoded-full-links-url>
      // Use regex — Hermes doesn't parse custom schemes with new URL() reliably.
      if (url.startsWith('btccfanhub://magic-link')) {
        const match = url.match(/[?&]link=([^&]*)/);
        return match ? decodeURIComponent(match[1]) : null;
      }
      // Firebase domain direct (btcchub-af77a.firebaseapp.com): pass through as-is.
      return url;
    }

    async function handleUrl(raw) {
      if (!raw) {return;}
      // Everything past the null check sits inside the try. A throw from
      // isSignInWithEmailLink or getItem used to escape as an unhandled
      // rejection: no analytics and nothing on screen.
      try {
        const url = unwrapAuthUrl(raw);
        // Not a sign-in link (e.g. a /news/ App Link): stay silent.
        if (!url || !(await auth().isSignInWithEmailLink(url))) {return;}
        const email = await AsyncStorage.getItem(MAGIC_LINK_EMAIL_KEY);
        if (!email) {
          // A real sign-in link but no email saved on this install (opened on
          // another device or after a reinstall). It cannot be completed here.
          Analytics.signInFailed('email_link', 'no_pending_email');
          setMagicLinkError('no_pending_email');
          return;
        }
        const currentUser = auth().currentUser;
        if (currentUser?.isAnonymous) {
          const credential = EmailAuthProvider.credentialWithLink(email, url);
          try {
            const result = await currentUser.linkWithCredential(credential);
            setUser(result.user);
            Analytics.signInCompleted('email_link');
          } catch (linkErr) {
            if (linkErr.code === 'auth/email-already-in-use') {
              await auth().signInWithEmailLink(email, url);
              Analytics.signInCompleted('email_link');
            } else {
              throw linkErr;
            }
          }
        } else {
          await auth().signInWithEmailLink(email, url);
          Analytics.signInCompleted('email_link');
        }
        await AsyncStorage.removeItem(MAGIC_LINK_EMAIL_KEY);
        setMagicLinkError(null);
      } catch (e) {
        // Fall back to the exception name: the 12-22 TypeError had no .code
        // and was logged as 'unknown', which hid what went wrong.
        const code = e?.code || e?.name || 'unknown';
        Analytics.signInFailed('email_link', code);
        console.error('Magic link completion error:', e);
        setMagicLinkError(code);
      }
    }
    Linking.getInitialURL().then(handleUrl);
    const sub = Linking.addEventListener('url', ({url}) => handleUrl(url));
    return () => sub.remove();
  }, []);

  async function sendMagicLink(email) {
    await AsyncStorage.setItem(MAGIC_LINK_EMAIL_KEY, email);
    const res = await fetch(MAGIC_LINK_URL, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({email}),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      const err = new Error(body.error || 'Failed to send magic link');
      err.code = body.error?.startsWith('auth/') ? body.error : 'auth/network-request-failed';
      throw err;
    }
  }

  async function signInWithGoogle() {
    try {
      await GoogleSignin.hasPlayServices();
      const {data} = await GoogleSignin.signIn();
      const credential = GoogleAuthProvider.credential(data.idToken);
      const currentUser = auth().currentUser;
      if (currentUser?.isAnonymous) {
        await currentUser.linkWithCredential(credential);
      } else {
        await auth().signInWithCredential(credential);
      }
      Analytics.signInCompleted('google');
    } catch (e) {
      Analytics.signInFailed('google', e?.code);
      throw e;
    }
  }

  async function signInWithApple() {
    try {
      const appleReq = await appleAuth.performRequest({
        requestedOperation: appleAuth.Operation.LOGIN,
        requestedScopes: [appleAuth.Scope.EMAIL, appleAuth.Scope.FULL_NAME],
      });
      const credential = AppleAuthProvider.credential(
        appleReq.identityToken,
        appleReq.nonce,
      );
      const currentUser = auth().currentUser;
      if (currentUser?.isAnonymous) {
        await currentUser.linkWithCredential(credential);
      } else {
        await auth().signInWithCredential(credential);
      }
      Analytics.signInCompleted('apple');
    } catch (e) {
      Analytics.signInFailed('apple', e?.code);
      throw e;
    }
  }

  async function signOut() {
    if (user && !user.isAnonymous) {
      await uploadLocalProfile(user.uid);
    }
    await auth().signOut();
  }

  const isAnonymous = user?.isAnonymous ?? true;
  const providerIds = user?.providerData?.map(p => p.providerId) ?? [];

  return (
    <AuthContext.Provider value={{
      user,
      isAnonymous,
      providerIds,
      sendMagicLink,
      magicLinkError,
      clearMagicLinkError: () => setMagicLinkError(null),
      signInWithGoogle,
      signInWithApple: Platform.OS === 'ios' ? signInWithApple : null,
      signOut,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
