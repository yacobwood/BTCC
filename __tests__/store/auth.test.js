import React from 'react';
import {act, create} from 'react-test-renderer';
import {Linking} from 'react-native';
import auth, {EmailAuthProvider} from '@react-native-firebase/auth';
import {logEvent} from '@react-native-firebase/analytics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {GoogleSignin} from '@react-native-google-signin/google-signin';
import {AuthProvider, useAuth} from '../../src/store/auth';

jest.mock('../../src/utils/userProfile', () => ({
  loadProfile:           jest.fn(() => Promise.resolve(null)),
  uploadLocalProfile:    jest.fn(() => Promise.resolve()),
  applyProfileToStorage: jest.fn(() => Promise.resolve()),
}));

function renderProvider() {
  let hook;
  function Tester() {
    hook = useAuth();
    return null;
  }
  create(
    <AuthProvider>
      <Tester />
    </AuthProvider>,
  );
  return () => hook;
}

describe('AuthProvider', () => {
  describe('initial state', () => {
    it('signs in anonymously on mount when no user exists', async () => {
      const mockAuth = auth();
      mockAuth.onAuthStateChanged.mockImplementationOnce(cb => {
        cb(null);
        return jest.fn();
      });

      let getHook;
      await act(async () => {
        getHook = renderProvider();
      });

      expect(mockAuth.signInAnonymously).toHaveBeenCalled();
    });

    it('uses existing user from onAuthStateChanged without signing in again', async () => {
      const mockAuth = auth();
      const existingUser = {uid: 'existing-uid', isAnonymous: true, providerData: []};
      mockAuth.onAuthStateChanged.mockImplementationOnce(cb => {
        cb(existingUser);
        return jest.fn();
      });

      let getHook;
      await act(async () => {
        getHook = renderProvider();
      });

      expect(mockAuth.signInAnonymously).not.toHaveBeenCalled();
      expect(getHook().user).toEqual(existingUser);
    });

    it('exposes isAnonymous: true for anonymous user', async () => {
      let getHook;
      await act(async () => {
        getHook = renderProvider();
      });
      expect(getHook().isAnonymous).toBe(true);
    });
  });

  describe('profile sync', () => {
    it('uploads local profile when no Firestore doc exists (first sign-in)', async () => {
      const {loadProfile, uploadLocalProfile} = require('../../src/utils/userProfile');
      loadProfile.mockResolvedValueOnce(null);
      await act(async () => { renderProvider(); });
      expect(uploadLocalProfile).toHaveBeenCalledWith('test-uid-123');
    });

    it('applies Firestore profile to storage when doc exists (returning user)', async () => {
      const {loadProfile, applyProfileToStorage} = require('../../src/utils/userProfile');
      const saved = {unitKm: true, commenterName: 'Jake'};
      loadProfile.mockResolvedValueOnce(saved);
      await act(async () => { renderProvider(); });
      expect(applyProfileToStorage).toHaveBeenCalledWith(saved);
    });

    it('sets user only after applyProfileToStorage completes', async () => {
      const {loadProfile, applyProfileToStorage} = require('../../src/utils/userProfile');
      const saved = {unitKm: true};
      loadProfile.mockResolvedValueOnce(saved);

      // Use a deferred promise so we can control when applyProfileToStorage resolves
      let resolveApply;
      const applyPromise = new Promise(resolve => { resolveApply = resolve; });
      applyProfileToStorage.mockImplementationOnce(() => applyPromise);

      let getHook;
      // Mount the provider - applyProfileToStorage will be called but not yet resolved
      await act(async () => {
        getHook = renderProvider();
      });

      expect(applyProfileToStorage).toHaveBeenCalledWith(saved);

      // Now resolve and allow the user to be set
      await act(async () => {
        resolveApply();
      });

      expect(getHook().user).not.toBeNull();
    });

    it('sets user only after uploadLocalProfile completes for new user', async () => {
      const {loadProfile, uploadLocalProfile} = require('../../src/utils/userProfile');
      loadProfile.mockResolvedValueOnce(null);

      let getHook;
      await act(async () => {
        getHook = renderProvider();
      });

      expect(uploadLocalProfile).toHaveBeenCalledWith('test-uid-123');
      expect(getHook().user).not.toBeNull();
    });
  });

  describe('signInWithGoogle', () => {
    it('calls GoogleSignin.signIn and links credential when user is anonymous', async () => {
      const mockAuthInstance = auth();
      const linkFn = jest.fn(() => Promise.resolve());
      const anonUser = {uid: 'anon-uid', isAnonymous: true, linkWithCredential: linkFn, providerData: []};
      mockAuthInstance.onAuthStateChanged.mockImplementationOnce(cb => {
        cb(anonUser);
        return jest.fn();
      });
      // In the real SDK, auth().currentUser is the same object onAuthStateChanged
      // just fired with - keep the mock consistent with that.
      mockAuthInstance.currentUser = anonUser;

      let getHook;
      await act(async () => {
        getHook = renderProvider();
      });

      await act(async () => {
        await getHook().signInWithGoogle();
      });

      expect(GoogleSignin.signIn).toHaveBeenCalled();
      expect(linkFn).toHaveBeenCalled();
    });

    it('links via auth().currentUser (not the stale null user state) when called before onAuthStateChanged resolves', async () => {
      const mockAuthInstance = auth();
      const {loadProfile} = require('../../src/utils/userProfile');

      // Keep onAuthStateChanged's callback suspended on its first await so
      // setUser(u) never runs - the provider's `user` state stays null even
      // though auth().currentUser already holds a real anonymous user.
      let resolveLoadProfile;
      loadProfile.mockImplementationOnce(() => new Promise(resolve => { resolveLoadProfile = resolve; }));

      const linkFn = jest.fn(() => Promise.resolve());
      const anonUser = {uid: 'anon-uid', isAnonymous: true, linkWithCredential: linkFn, providerData: []};
      mockAuthInstance.onAuthStateChanged.mockImplementationOnce(cb => {
        cb(anonUser);
        return jest.fn();
      });
      mockAuthInstance.currentUser = anonUser;

      let getHook;
      await act(async () => {
        getHook = renderProvider();
      });

      // Confirm the race window is real: state hasn't caught up yet.
      expect(getHook().user).toBeNull();

      await act(async () => {
        await getHook().signInWithGoogle();
      });

      expect(linkFn).toHaveBeenCalled();
      expect(mockAuthInstance.signInWithCredential).not.toHaveBeenCalled();

      // Let the suspended onAuthStateChanged callback finish so it doesn't leak into other tests.
      await act(async () => { resolveLoadProfile(null); });
    });
  });

  describe('signInWithApple', () => {
    // Same race as signInWithGoogle above (both read the identical stale
    // `user` state before this fix) - kept as its own test since the two
    // functions are independent call sites, not a shared helper.
    it('links via auth().currentUser (not the stale null user state) when called before onAuthStateChanged resolves', async () => {
      const mockAuthInstance = auth();
      const {loadProfile} = require('../../src/utils/userProfile');

      let resolveLoadProfile;
      loadProfile.mockImplementationOnce(() => new Promise(resolve => { resolveLoadProfile = resolve; }));

      const linkFn = jest.fn(() => Promise.resolve());
      const anonUser = {uid: 'anon-uid', isAnonymous: true, linkWithCredential: linkFn, providerData: []};
      mockAuthInstance.onAuthStateChanged.mockImplementationOnce(cb => {
        cb(anonUser);
        return jest.fn();
      });
      mockAuthInstance.currentUser = anonUser;

      let getHook;
      await act(async () => {
        getHook = renderProvider();
      });

      expect(getHook().user).toBeNull();

      await act(async () => {
        await getHook().signInWithApple();
      });

      expect(linkFn).toHaveBeenCalled();
      expect(mockAuthInstance.signInWithCredential).not.toHaveBeenCalled();

      await act(async () => { resolveLoadProfile(null); });
    });
  });

  describe('signOut', () => {
    it('calls auth().signOut', async () => {
      const mockAuthInstance = auth();
      let getHook;
      await act(async () => {
        getHook = renderProvider();
      });

      await act(async () => {
        await getHook().signOut();
      });

      expect(mockAuthInstance.signOut).toHaveBeenCalled();
    });

    it('uploads local profile before signing out when user is not anonymous', async () => {
      const {uploadLocalProfile} = require('../../src/utils/userProfile');
      const mockAuthInstance = auth();
      const nonAnonUser = {uid: 'real-uid-456', isAnonymous: false, providerData: [{providerId: 'google.com'}]};
      mockAuthInstance.onAuthStateChanged.mockImplementationOnce(cb => {
        cb(nonAnonUser);
        return jest.fn();
      });

      let getHook;
      await act(async () => {
        getHook = renderProvider();
      });

      uploadLocalProfile.mockClear();

      await act(async () => {
        await getHook().signOut();
      });

      expect(uploadLocalProfile).toHaveBeenCalledWith('real-uid-456');
      expect(mockAuthInstance.signOut).toHaveBeenCalled();
    });

    it('does not upload profile when signing out as anonymous user', async () => {
      const {uploadLocalProfile} = require('../../src/utils/userProfile');

      let getHook;
      await act(async () => {
        getHook = renderProvider();
      });

      uploadLocalProfile.mockClear();

      await act(async () => {
        await getHook().signOut();
      });

      expect(uploadLocalProfile).not.toHaveBeenCalled();
    });
  });

  describe('sendMagicLink', () => {
    it('stores email in AsyncStorage before calling the Cloud Function', async () => {
      let getHook;
      await act(async () => {
        getHook = renderProvider();
      });

      await act(async () => {
        await getHook().sendMagicLink('user@example.com');
      });

      expect(AsyncStorage.setItem).toHaveBeenCalledWith(
        'magic_link_pending_email',
        'user@example.com',
      );
    });

    it('POSTs the email to the sendMagicLinkEmail Cloud Function', async () => {
      let getHook;
      await act(async () => {
        getHook = renderProvider();
      });

      await act(async () => {
        await getHook().sendMagicLink('user@example.com');
      });

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('sendMagicLinkEmail'),
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({email: 'user@example.com'}),
        }),
      );
    });

    it('throws with auth/network-request-failed when the Cloud Function returns an error', async () => {
      global.fetch.mockResolvedValueOnce({
        ok: false,
        json: jest.fn(() => Promise.resolve({error: 'Failed to send email'})),
      });

      let getHook;
      await act(async () => {
        getHook = renderProvider();
      });

      await expect(
        act(async () => { await getHook().sendMagicLink('user@example.com'); }),
      ).rejects.toThrow();
    });
  });

  describe('magic link completion (Linking handler)', () => {
    const MAGIC_URL = 'https://btcchub-af77a.firebaseapp.com/__/auth/action?mode=signIn&oobCode=abc123';

    it('upgrades anonymous user via linkWithCredential when cold-start URL is a magic link', async () => {
      const mockAuthInstance = auth();
      const linkedUser = {uid: 'test-uid-123', isAnonymous: false, providerData: [{providerId: 'emailLink'}]};
      const linkFn = jest.fn(() => Promise.resolve({user: linkedUser}));
      const anonUser = {uid: 'test-uid-123', isAnonymous: true, providerData: [], linkWithCredential: linkFn};

      mockAuthInstance.onAuthStateChanged.mockImplementationOnce(cb => { cb(anonUser); return jest.fn(); });
      mockAuthInstance.currentUser = anonUser;
      mockAuthInstance.isSignInWithEmailLink.mockReturnValueOnce(true);
      AsyncStorage.getItem.mockResolvedValueOnce('user@example.com');
      Linking.getInitialURL.mockResolvedValueOnce(MAGIC_URL);

      await act(async () => { renderProvider(); });
      await act(async () => {});

      expect(EmailAuthProvider.credentialWithLink).toHaveBeenCalledWith('user@example.com', MAGIC_URL);
      expect(linkFn).toHaveBeenCalled();
    });

    it('clears the pending email from AsyncStorage after completing sign-in', async () => {
      const mockAuthInstance = auth();
      const linkFn = jest.fn(() => Promise.resolve({user: {uid: 'test-uid-123', isAnonymous: false, providerData: []}}));
      const anonUser = {uid: 'test-uid-123', isAnonymous: true, providerData: [], linkWithCredential: linkFn};

      mockAuthInstance.onAuthStateChanged.mockImplementationOnce(cb => { cb(anonUser); return jest.fn(); });
      mockAuthInstance.currentUser = anonUser;
      mockAuthInstance.isSignInWithEmailLink.mockReturnValueOnce(true);
      AsyncStorage.getItem.mockResolvedValueOnce('user@example.com');
      Linking.getInitialURL.mockResolvedValueOnce(MAGIC_URL);

      await act(async () => { renderProvider(); });
      await act(async () => {});

      expect(AsyncStorage.removeItem).toHaveBeenCalledWith('magic_link_pending_email');
    });

    it('calls signInWithEmailLink for a non-anonymous current user', async () => {
      const mockAuthInstance = auth();
      const nonAnonUser = {uid: 'real-uid', isAnonymous: false, providerData: [{providerId: 'google.com'}]};

      mockAuthInstance.onAuthStateChanged.mockImplementationOnce(cb => { cb(nonAnonUser); return jest.fn(); });
      mockAuthInstance.currentUser = nonAnonUser;
      mockAuthInstance.isSignInWithEmailLink.mockReturnValueOnce(true);
      AsyncStorage.getItem.mockResolvedValueOnce('user@example.com');
      Linking.getInitialURL.mockResolvedValueOnce(MAGIC_URL);

      await act(async () => { renderProvider(); });
      await act(async () => {});

      expect(mockAuthInstance.signInWithEmailLink).toHaveBeenCalledWith('user@example.com', MAGIC_URL);
    });

    it('is a no-op when the URL is not a magic link', async () => {
      const mockAuthInstance = auth();
      mockAuthInstance.isSignInWithEmailLink.mockReturnValueOnce(false);
      Linking.getInitialURL.mockResolvedValueOnce('https://example.com/not-a-link');

      await act(async () => { renderProvider(); });
      await act(async () => {});

      expect(mockAuthInstance.signInWithEmailLink).not.toHaveBeenCalled();
      expect(EmailAuthProvider.credentialWithLink).not.toHaveBeenCalled();
    });

    it('is a no-op when getInitialURL resolves to null', async () => {
      const mockAuthInstance = auth();
      Linking.getInitialURL.mockResolvedValueOnce(null);

      await act(async () => { renderProvider(); });
      await act(async () => {});

      expect(mockAuthInstance.isSignInWithEmailLink).not.toHaveBeenCalled();
    });

    it('is a no-op when no pending email is stored', async () => {
      const mockAuthInstance = auth();
      mockAuthInstance.isSignInWithEmailLink.mockReturnValueOnce(true);
      AsyncStorage.getItem.mockResolvedValueOnce(null);
      Linking.getInitialURL.mockResolvedValueOnce(MAGIC_URL);

      await act(async () => { renderProvider(); });
      await act(async () => {});

      expect(mockAuthInstance.signInWithEmailLink).not.toHaveBeenCalled();
      expect(EmailAuthProvider.credentialWithLink).not.toHaveBeenCalled();
    });

    it('falls back to signInWithEmailLink when linkWithCredential throws auth/email-already-in-use', async () => {
      const mockAuthInstance = auth();
      const linkFn = jest.fn(() => {
        const err = new Error('email already in use');
        err.code = 'auth/email-already-in-use';
        return Promise.reject(err);
      });
      const anonUser = {uid: 'test-uid-123', isAnonymous: true, providerData: [], linkWithCredential: linkFn};

      mockAuthInstance.onAuthStateChanged.mockImplementationOnce(cb => { cb(anonUser); return jest.fn(); });
      mockAuthInstance.currentUser = anonUser;
      mockAuthInstance.isSignInWithEmailLink.mockReturnValueOnce(true);
      AsyncStorage.getItem.mockResolvedValueOnce('user@example.com');
      Linking.getInitialURL.mockResolvedValueOnce(MAGIC_URL);

      await act(async () => { renderProvider(); });
      await act(async () => {});

      expect(linkFn).toHaveBeenCalled();
      expect(mockAuthInstance.signInWithEmailLink).toHaveBeenCalledWith('user@example.com', MAGIC_URL);
    });

    it('unwraps btccfanhub:// custom scheme URL and uses the inner Firebase link', async () => {
      const mockAuthInstance = auth();
      const linkFn = jest.fn(() => Promise.resolve({user: {uid: 'test-uid-123', isAnonymous: false, providerData: []}}));
      const anonUser = {uid: 'test-uid-123', isAnonymous: true, providerData: [], linkWithCredential: linkFn};

      const customSchemeUrl = `btccfanhub://magic-link?link=${encodeURIComponent(MAGIC_URL)}`;

      mockAuthInstance.onAuthStateChanged.mockImplementationOnce(cb => { cb(anonUser); return jest.fn(); });
      mockAuthInstance.currentUser = anonUser;
      mockAuthInstance.isSignInWithEmailLink.mockReturnValueOnce(true);
      AsyncStorage.getItem.mockResolvedValueOnce('user@example.com');
      Linking.getInitialURL.mockResolvedValueOnce(customSchemeUrl);

      await act(async () => { renderProvider(); });
      await act(async () => {});

      // Must pass the inner Firebase URL to the SDK, not the custom scheme wrapper
      expect(EmailAuthProvider.credentialWithLink).toHaveBeenCalledWith('user@example.com', MAGIC_URL);
      expect(linkFn).toHaveBeenCalled();
    });

    it('is a no-op when btccfanhub:// URL has no inner link param', async () => {
      const mockAuthInstance = auth();
      // No ?link= param — unwrapAuthUrl returns null, handleUrl exits early
      Linking.getInitialURL.mockResolvedValueOnce('btccfanhub://magic-link');

      await act(async () => { renderProvider(); });
      await act(async () => {});

      expect(mockAuthInstance.isSignInWithEmailLink).not.toHaveBeenCalled();
    });
  });

  // 12-22: a minified bundle mangles RNFirebase's `firebaseModuleWithApp`, so
  // its deprecation Proxy returns a bare wrapper function for auth.X statics.
  // Magic link sign-in threw "TypeError: undefined is not a function" and
  // failed silently. These tests reproduce that and the error surfacing.
  describe('minified bundle and magic link failures (2026-12-22)', () => {
    const MAGIC_URL = 'https://btcchub-af77a.firebaseapp.com/__/auth/action?mode=signIn&oobCode=abc123';
    let consoleErrorSpy;

    beforeEach(() => {
      consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    });
    afterEach(() => {
      consoleErrorSpy.mockRestore();
    });

    // What a mangled Proxy hands back: callable, but with no static methods.
    function withMinifiedStatics(run) {
      const saved = {
        EmailAuthProvider: auth.EmailAuthProvider,
        GoogleAuthProvider: auth.GoogleAuthProvider,
        AppleAuthProvider: auth.AppleAuthProvider,
      };
      auth.EmailAuthProvider = function c() {};
      auth.GoogleAuthProvider = function c() {};
      auth.AppleAuthProvider = function c() {};
      return Promise.resolve(run()).finally(() => Object.assign(auth, saved));
    }

    function setUpAnonymousLink(linkFn, url = MAGIC_URL) {
      const mockAuthInstance = auth();
      const anonUser = {uid: 'test-uid-123', isAnonymous: true, providerData: [], linkWithCredential: linkFn};
      mockAuthInstance.onAuthStateChanged.mockImplementationOnce(cb => { cb(anonUser); return jest.fn(); });
      mockAuthInstance.currentUser = anonUser;
      mockAuthInstance.isSignInWithEmailLink.mockReturnValueOnce(true);
      AsyncStorage.getItem.mockResolvedValueOnce('user@example.com');
      Linking.getInitialURL.mockResolvedValueOnce(url);
      return mockAuthInstance;
    }

    it('completes magic link sign-in when the namespaced statics are mangled', async () => {
      await withMinifiedStatics(async () => {
        const linkFn = jest.fn(() => Promise.resolve({user: {uid: 'test-uid-123', isAnonymous: false, providerData: []}}));
        setUpAnonymousLink(linkFn);

        let getHook;
        await act(async () => { getHook = renderProvider(); });
        await act(async () => {});

        expect(EmailAuthProvider.credentialWithLink).toHaveBeenCalledWith('user@example.com', MAGIC_URL);
        expect(linkFn).toHaveBeenCalledWith({providerId: 'emailLink'});
        expect(AsyncStorage.removeItem).toHaveBeenCalledWith('magic_link_pending_email');
        expect(getHook().magicLinkError).toBeNull();
      });
    });

    it('completes Google sign-in when the namespaced statics are mangled', async () => {
      await withMinifiedStatics(async () => {
        const linkFn = jest.fn(() => Promise.resolve());
        const mockAuthInstance = auth();
        const anonUser = {uid: 'anon-uid', isAnonymous: true, linkWithCredential: linkFn, providerData: []};
        mockAuthInstance.onAuthStateChanged.mockImplementationOnce(cb => { cb(anonUser); return jest.fn(); });
        mockAuthInstance.currentUser = anonUser;

        let getHook;
        await act(async () => { getHook = renderProvider(); });
        await act(async () => { await getHook().signInWithGoogle(); });

        expect(linkFn).toHaveBeenCalledWith({providerId: 'google.com'});
      });
    });

    it('exposes the exception name and logs it when completion throws without a code', async () => {
      EmailAuthProvider.credentialWithLink.mockImplementationOnce(() => {
        throw new TypeError('undefined is not a function');
      });
      setUpAnonymousLink(jest.fn());

      let getHook;
      await act(async () => { getHook = renderProvider(); });
      await act(async () => {});

      expect(getHook().magicLinkError).toBe('TypeError');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'sign_in_failed', {method: 'email_link', error_code: 'TypeError'});
      expect(AsyncStorage.removeItem).not.toHaveBeenCalledWith('magic_link_pending_email');
    });

    it('catches a rejection from isSignInWithEmailLink instead of leaving it unhandled', async () => {
      const mockAuthInstance = auth();
      const err = Object.assign(new Error('bad link'), {code: 'auth/argument-error'});
      mockAuthInstance.isSignInWithEmailLink.mockImplementationOnce(() => Promise.reject(err));
      Linking.getInitialURL.mockResolvedValueOnce(MAGIC_URL);

      let getHook;
      await act(async () => { getHook = renderProvider(); });
      await act(async () => {});

      expect(getHook().magicLinkError).toBe('auth/argument-error');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'sign_in_failed', {method: 'email_link', error_code: 'auth/argument-error'});
    });

    it('reports no_pending_email when a real link arrives but no email is stored', async () => {
      const mockAuthInstance = auth();
      mockAuthInstance.isSignInWithEmailLink.mockReturnValueOnce(true);
      AsyncStorage.getItem.mockResolvedValueOnce(null);
      Linking.getInitialURL.mockResolvedValueOnce(MAGIC_URL);

      let getHook;
      await act(async () => { getHook = renderProvider(); });
      await act(async () => {});

      expect(getHook().magicLinkError).toBe('no_pending_email');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'sign_in_failed', {method: 'email_link', error_code: 'no_pending_email'});
    });

    it('exposes auth/invalid-action-code from a spent link and keeps the pending email', async () => {
      const mockAuthInstance = auth();
      const nonAnonUser = {uid: 'real-uid', isAnonymous: false, providerData: [{providerId: 'google.com'}]};
      mockAuthInstance.onAuthStateChanged.mockImplementationOnce(cb => { cb(nonAnonUser); return jest.fn(); });
      mockAuthInstance.currentUser = nonAnonUser;
      mockAuthInstance.isSignInWithEmailLink.mockReturnValueOnce(true);
      AsyncStorage.getItem.mockResolvedValueOnce('user@example.com');
      mockAuthInstance.signInWithEmailLink.mockImplementationOnce(() =>
        Promise.reject(Object.assign(new Error('spent'), {code: 'auth/invalid-action-code'})));
      Linking.getInitialURL.mockResolvedValueOnce(MAGIC_URL);

      let getHook;
      await act(async () => { getHook = renderProvider(); });
      await act(async () => {});

      expect(getHook().magicLinkError).toBe('auth/invalid-action-code');
      expect(AsyncStorage.removeItem).not.toHaveBeenCalledWith('magic_link_pending_email');
    });

    it('clearMagicLinkError resets the error to null', async () => {
      EmailAuthProvider.credentialWithLink.mockImplementationOnce(() => {
        throw new TypeError('undefined is not a function');
      });
      setUpAnonymousLink(jest.fn());

      let getHook;
      await act(async () => { getHook = renderProvider(); });
      await act(async () => {});
      expect(getHook().magicLinkError).toBe('TypeError');

      await act(async () => { getHook().clearMagicLinkError(); });
      expect(getHook().magicLinkError).toBeNull();
    });

    it('stays silent for a URL that is not a sign-in link', async () => {
      const mockAuthInstance = auth();
      mockAuthInstance.isSignInWithEmailLink.mockReturnValueOnce(false);
      Linking.getInitialURL.mockResolvedValueOnce('https://btcchub.vercel.app/news/some-story');

      let getHook;
      await act(async () => { getHook = renderProvider(); });
      await act(async () => {});

      expect(getHook().magicLinkError).toBeNull();
      expect(logEvent).not.toHaveBeenCalledWith(expect.anything(), 'sign_in_failed', expect.anything());
    });
  });
});
