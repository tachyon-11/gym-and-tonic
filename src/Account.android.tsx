import { useEffect, useState } from 'react';
import { SignIn } from './SignIn';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signOut,
} from '@react-native-firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  runTransaction,
} from '@react-native-firebase/firestore';
import { GoogleSignin, isSuccessResponse } from '@react-native-google-signin/google-signin';
import { restore } from './restore';
import { clearOtherWorkoutReminders } from './workoutReminders';
import type { Account, AccountProps } from './Account';
import type { Profile } from './session';
import type { Mutation } from './workoutSync';

const client = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
const auth = getAuth();

async function append(uid: string, event: Mutation) {
  const db = getFirestore();
  const path = `owners/${uid}/training/head`;
  await runTransaction(db, async (tx) => {
    if (auth.currentUser?.uid !== uid) throw new Error('Account changed');
    const receipt = doc(db, `${path}/receipts/${event.key}`);
    const head = doc(db, path);
    const existing = await tx.get(receipt);
    if (existing.exists()) {
      const prior = await tx.get(doc(db, `${path}/changes/${existing.data()?.revision}`));
      if (prior.data()?.body !== event.body) throw new Error('Workout ID collision');
      return;
    }
    const current = await tx.get(head);
    const revision = (current.data()?.revision ?? 0) + 1;
    if (!Number.isSafeInteger(revision) || revision < 1 || auth.currentUser?.uid !== uid)
      throw new Error('Invalid sync state');
    tx.set(head, { revision, key: event.key });
    tx.set(doc(db, `${path}/changes/${revision}`), event);
    tx.set(receipt, { revision });
  });
}

async function readHistory(uid: string, prior: Profile) {
  const db = getFirestore();
  const path = `owners/${uid}/training/head`;
  async function readDocument(route: string) {
    if (auth.currentUser?.uid !== uid) throw new Error('Account changed');
    const result = await getDocFromServer(doc(db, route));
    if (auth.currentUser?.uid !== uid) throw new Error('Account changed');
    return result.data();
  }
  const head = await readDocument(path);
  return restore(head ?? { revision: 0 }, (n) => readDocument(`${path}/changes/${n}`), prior);
}

export function AccountGate({ children }: AccountProps) {
  const [account, setAccount] = useState<Account | null>();
  const [adult, setAdult] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (client) GoogleSignin.configure({ webClientId: client });
    return onAuthStateChanged(auth, (user) => {
      setAdult(false);
      setAccount(
        user?.providerData.some((p) => p.providerId === 'google.com')
          ? {
              uid: user.uid,
              name: user.displayName || 'Member',
              read: (prior) => readHistory(user.uid, prior),
              append: (event) => append(user.uid, event),
              token: async () => {
                if (auth.currentUser?.uid !== user.uid) throw new Error('Signed out');
                return user.getIdToken();
              },
              signOut: async () => {
                await signOut(auth);
                await GoogleSignin.signOut();
              },
            }
          : null,
      );
    });
  }, []);
  useEffect(() => {
    if (account === undefined) return;
    void clearOtherWorkoutReminders(account?.uid).catch((cause) => {
      console.warn('Could not clear old workout reminders.', cause);
    });
  }, [account]);
  async function login() {
    setBusy(true);
    setError('');
    try {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const result = await GoogleSignin.signIn();
      if (!isSuccessResponse(result)) return;
      if (!result.data.idToken) throw new Error('No Google ID token');
      await signInWithCredential(auth, GoogleAuthProvider.credential(result.data.idToken));
    } catch {
      setError(
        'Google sign-in failed. Check your connection and the app’s registered signing certificate.',
      );
    } finally {
      setBusy(false);
    }
  }
  if (account) return <>{children(account)}</>;
  return <SignIn ready={account === null} adult={adult} setAdult={setAdult} busy={busy}
    configured={!!client} login={login} error={error} />;
}
