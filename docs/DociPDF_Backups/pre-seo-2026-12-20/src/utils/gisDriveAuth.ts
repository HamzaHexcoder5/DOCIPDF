/**
 * Google Drive access token via Google Identity Services (GIS).
 *
 * This is the fallback used when the Firebase popup/redirect sign-in refuses
 * the current origin (e.g. `auth/unauthorized-domain`). GIS talks to Google
 * directly with the project's OAuth client id, so Drive import keeps working
 * on whichever address the site is deployed to — no per-client configuration
 * work needed from the app user.
 */

const DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
].join(' ');

interface GisWindow {
  google?: {
    accounts?: {
      oauth2?: {
        initTokenClient: (config: {
          client_id: string;
          scope: string;
          callback: (resp: { access_token?: string; error?: string; expires_in?: number }) => void;
          error_callback?: (err: { type?: string; message?: string }) => void;
        }) => { requestAccessToken: (options?: { prompt?: string }) => void };
      };
    };
  };
}

const gisWindow = (): GisWindow => window as unknown as GisWindow;

let gisLoader: Promise<void> | null = null;

function loadGisScript(): Promise<void> {
  if (gisWindow().google?.accounts?.oauth2) return Promise.resolve();
  if (gisLoader) return gisLoader;

  gisLoader = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoader = null;
      reject(new Error('gis-script-unavailable'));
    };
    document.head.appendChild(script);

    window.setTimeout(() => {
      if (gisWindow().google?.accounts?.oauth2) {
        resolve();
      } else if (gisLoader) {
        gisLoader = null;
        reject(new Error('gis-script-timeout'));
      }
    }, 12000);
  });

  return gisLoader;
}

/** True when the failure means Google rejected this page's address. */
export function isGoogleOriginRejection(message: string): boolean {
  return /unauthorized-domain|idpiframe|origin is not allowed|given origin is not allowed|javascript_origin/i.test(
    message
  );
}

/**
 * Requests a Drive-scoped access token straight from Google (no Firebase
 * involvement). Resolves with the token, rejects with a message describing
 * what went wrong in developer terms (mapped to friendly copy by callers).
 */
export async function getDriveAccessTokenViaGoogleIdentity(clientId: string): Promise<string> {
  if (!clientId) {
    throw new Error('google-oauth-client-missing');
  }

  await loadGisScript();
  const oauth2 = gisWindow().google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('gis-unavailable');
  }

  return new Promise<string>((resolve, reject) => {
    let settled = false;
    const settle = (fn: () => void) => {
      if (settled) return;
      settled = true;
      fn();
    };

    try {
      const tokenClient = oauth2.initTokenClient({
        client_id: clientId,
        scope: DRIVE_SCOPES,
        callback: (resp) => {
          settle(() => {
            if (resp.access_token) {
              resolve(resp.access_token);
            } else {
              reject(new Error(resp.error || 'google-signin-declined'));
            }
          });
        },
        error_callback: (err) => {
          settle(() => reject(new Error(err.type || err.message || 'google-signin-blocked')));
        },
      });
      tokenClient.requestAccessToken({ prompt: '' });
    } catch (err) {
      settle(() => reject(err instanceof Error ? err : new Error('google-signin-unavailable')));
    }
  });
}
