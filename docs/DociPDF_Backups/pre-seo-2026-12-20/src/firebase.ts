import { initializeApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  type User,
  type UserCredential,
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { toUserFacingError, AppError } from './utils/userFacingError';

const app = initializeApp(firebaseConfig);
const firestoreDatabaseId = (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId;
export const db = firestoreDatabaseId ? getFirestore(app, firestoreDatabaseId) : getFirestore(app);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const GOOGLE_DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
] as const;

export const driveGoogleProvider = new GoogleAuthProvider();
for (const scope of GOOGLE_DRIVE_SCOPES) {
  driveGoogleProvider.addScope(scope);
}
driveGoogleProvider.setCustomParameters({ prompt: 'select_account' });

/** OAuth client id used by the Google Identity Services fallback for Drive. */
export const GOOGLE_OAUTH_CLIENT_ID = String(
  (firebaseConfig as { oAuthClientId?: string }).oAuthClientId || ''
);

// Ephemeral in-memory access token cache ONLY (never stored in localStorage/sessionStorage)
let cachedDriveAccessToken: string | null = null;

onAuthStateChanged(auth, (firebaseUser) => {
  if (!firebaseUser) {
    cachedDriveAccessToken = null;
  }
});

export function getCachedGoogleDriveToken(): string | null {
  return cachedDriveAccessToken;
}

export function clearCachedGoogleDriveToken(): void {
  cachedDriveAccessToken = null;
}

export function setCachedGoogleDriveToken(token: string): void {
  cachedDriveAccessToken = token;
}

/**
 * The full-window (redirect) sign-in result, read exactly once.
 *
 * Firebase only exposes `getRedirectResult` a single time — every caller must
 * share this promise, otherwise the first reader clears it and everyone else
 * sees `null`.
 */
let redirectResultPromise: Promise<UserCredential | null> | null = null;
export function getPendingRedirectResult(): Promise<UserCredential | null> {
  if (!redirectResultPromise) {
    redirectResultPromise = getRedirectResult(auth).catch(() => null);
  }
  return redirectResultPromise;
}

/**
 * Falls back to the full-window Google flow when the sign-in popup is blocked.
 * Stores nothing itself — callers persist their intent so the flow can resume
 * once the browser returns to this app.
 */
export async function startGoogleDriveRedirectFlow(): Promise<void> {
  await signInWithRedirect(auth, driveGoogleProvider);
}

export async function connectGoogleDriveWithPopup(): Promise<{ user: User; accessToken: string }> {
  const result = await signInWithPopup(auth, driveGoogleProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Google Drive permission was not granted. Please allow file selection access and try again.');
  }
  cachedDriveAccessToken = credential.accessToken;
  return { user: result.user, accessToken: cachedDriveAccessToken };
}

export const ADMIN_EMAIL = 'shreyaravikumar29@gmail.com';

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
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
  // Full diagnostics stay in the developer console only — the thrown message
  // is what reaches the UI, so it must never carry user identifiers, paths or
  // raw SDK payloads.
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new AppError(
    toUserFacingError(
      error,
      'We could not save that change right now. Please try again in a moment.'
    ),
    errInfo.error
  );
}
