import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  getRedirectResult,
  signOut,
  User as FirebaseUser,
  setPersistence,
  browserLocalPersistence,
  indexedDBLocalPersistence,
  inMemoryPersistence,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  setDoc,
  serverTimestamp,
  collection,
  addDoc,
  increment,
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { ADMIN_EMAIL, User } from '../types';
import firebaseConfig from '../../firebase-applet-config.json';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
export const auth = getAuth(app);

// Gracefully configure persistence across standard browsers and sandboxed preview iframes
setPersistence(auth, indexedDBLocalPersistence)
  .catch(() => setPersistence(auth, browserLocalPersistence))
  .catch((e) => {
    console.warn('Storage restricted, falling back to inMemory persistence.', e);
    return setPersistence(auth, inMemoryPersistence);
  });

// Explicitly bind to the provisioned Firestore database ID
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const storage = getStorage(app);

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Startup connectivity verification
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const loginWithGoogle = async () => {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return await handleAuthResult(result.user);
  } catch (error: any) {
    console.error('Popup login error:', error);
    throw error;
  }
};

export const checkRedirectResult = async () => {
  try {
    const result = await getRedirectResult(auth);
    if (result?.user) {
      await handleAuthResult(result.user);
    }
    return result?.user || null;
  } catch (error: any) {
    if (error?.message?.includes('closing') || error?.message?.includes('hidden')) {
      console.warn('Redirect result skipped due to restricted storage access.');
    }
    return null;
  }
};

const handleAuthResult = async (user: FirebaseUser) => {
  const path = `users/${user.uid}`;
  try {
    const userRef = doc(db, 'users', user.uid);
    const isVerifiedAdmin = user.email === ADMIN_EMAIL && user.emailVerified;
    await setDoc(
      userRef,
      {
        uid: user.uid,
        email: (user.email || '').slice(0, 254),
        displayName: (user.displayName || '').slice(0, 120),
        photoURL: (user.photoURL || '').slice(0, 500),
        lastLogin: serverTimestamp(),
        role: isVerifiedAdmin ? 'admin' : 'user',
      },
      { merge: true }
    );
  } catch (dbError) {
    console.warn('Firestore user sync warning:', dbError);
  }
  return user;
};

export const logout = () => signOut(auth);

export const formatUser = (user: FirebaseUser | null): User | null => {
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
    role: user.email === ADMIN_EMAIL && user.emailVerified ? 'admin' : 'user',
  };
};

const ALLOWED_TOOL_STAT_KEYS = new Set([
  'pdf',
  'compress',
  'merge',
  'split',
  'chunk',
  'edit',
  'watermark',
  'convert',
]);

export const logActivity = async (userId: string, action: string, details: Record<string, any> = {}) => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const safeAction = String(action || 'unknown').slice(0, 80);
  const safeDetails: Record<string, any> = {};
  for (const [k, v] of Object.entries(details || {}).slice(0, 10)) {
    const key = String(k).slice(0, 40);
    if (typeof v === 'string') safeDetails[key] = v.slice(0, 200);
    else if (typeof v === 'number' || typeof v === 'boolean') safeDetails[key] = v;
  }

  try {
    await addDoc(collection(db, 'activity_logs'), {
      userId,
      action: safeAction,
      details: safeDetails,
      timestamp: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Activity log skipped:', error);
  }
};

export const logToolAccess = async (toolId: string) => {
  const safeTool = String(toolId || '').toLowerCase();
  if (!ALLOWED_TOOL_STAT_KEYS.has(safeTool)) return;
  if (!auth.currentUser) return;

  try {
    const statsRef = doc(db, 'stats', 'toolUsage');
    await setDoc(
      statsRef,
      {
        [safeTool]: increment(1),
      },
      { merge: true }
    );
  } catch (error) {
    console.warn('Tool stats increment skipped:', error);
  }
};
