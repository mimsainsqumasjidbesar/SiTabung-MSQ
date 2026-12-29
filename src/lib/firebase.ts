import { initializeApp, deleteApp, getApps } from 'firebase/app';
import { getAnalytics, isSupported as isAnalyticsSupported } from 'firebase/analytics';
import {
  getAuth,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signOut,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
} from 'firebase/firestore';

const envApiKey = import.meta.env.VITE_FIREBASE_API_KEY;
const envProjectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
const envDatabaseId = import.meta.env.VITE_FIREBASE_DATABASE_ID;

const USER_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyABg6QUL4BUvT6HP2cf2y47eeF69EXiZ5g',
  authDomain: 'sitabung-msq.firebaseapp.com',
  projectId: 'sitabung-msq',
  storageBucket: 'sitabung-msq.firebasestorage.app',
  messagingSenderId: '914581796010',
  appId: '1:914581796010:web:49150719696fbfd14f4cd3',
  measurementId: 'G-XT8M5DVFRT',
  firestoreDatabaseId: '(default)',
};

const firebaseConfig =
  envApiKey && envProjectId
    ? {
        apiKey: envApiKey,
        authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || `${envProjectId}.firebaseapp.com`,
        projectId: envProjectId,
        storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || `${envProjectId}.firebasestorage.app`,
        messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
        appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
        firestoreDatabaseId: envDatabaseId || '(default)',
      }
    : USER_FIREBASE_CONFIG;

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);

void isAnalyticsSupported().then((supported) => {
  if (supported && typeof window !== 'undefined') {
    try {
      getAnalytics(app);
    } catch {
      // Ignore analytics errors in sandboxed iframes
    }
  }
});

export const db = getFirestore(
  app,
  firebaseConfig.firestoreDatabaseId || '(default)',
);
export const auth = getAuth(app);
export const activeFirebaseProjectId = firebaseConfig.projectId;
export const activeFirestoreDatabaseId = firebaseConfig.firestoreDatabaseId;

export type FirebaseConnectionState = 'checking' | 'ready' | 'unconfigured';

let connectionState: FirebaseConnectionState = 'checking';
const connectionListeners = new Set<(state: FirebaseConnectionState) => void>();

export function getFirebaseConnectionState(): FirebaseConnectionState {
  return connectionState;
}

export function subscribeFirebaseConnectionState(
  listener: (state: FirebaseConnectionState) => void,
): () => void {
  connectionListeners.add(listener);
  listener(connectionState);
  return () => {
    connectionListeners.delete(listener);
  };
}

function setConnectionState(next: FirebaseConnectionState) {
  connectionState = next;
  connectionListeners.forEach((cb) => cb(next));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    setConnectionState('ready');
    return true;
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    if (
      msg.includes('the client is offline') ||
      msg.includes('unavailable') ||
      msg.includes('permission denied on the service') ||
      msg.includes('access_denied') ||
      msg.includes('not_found')
    ) {
      console.warn(
        `[SiTabung MSQ] Proyek Firebase "${activeFirebaseProjectId}" belum mengaktifkan Cloud Firestore atau sedang offline.`,
      );
      setConnectionState('unconfigured');
      return false;
    }
    setConnectionState('ready');
    return true;
  }
}

void testConnection();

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

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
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

/**
 * Creates a teacher Auth account using an isolated secondary Firebase App
 * so the currently signed-in Admin session is not disrupted.
 */
export async function createSecondaryAuthAccount(
  email: string,
  password: string,
): Promise<string> {
  const secondaryName = `SecondaryTeacherCreation_${Date.now()}`;
  const secondaryApp = initializeApp(firebaseConfig, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);
  try {
    const credential = await createUserWithEmailAndPassword(
      secondaryAuth,
      email,
      password,
    );
    try {
      await sendEmailVerification(credential.user);
    } catch {
      // Verification email is best-effort
    }
    const uid = credential.user.uid;
    await signOut(secondaryAuth);
    return uid;
  } finally {
    await deleteApp(secondaryApp);
  }
}
