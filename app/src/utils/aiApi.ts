import type { User } from 'firebase/auth';

/**
 * Authenticated call to a DociPDF AI endpoint.
 *
 * The server validates the Firebase ID token on every AI request (backend
 * authorization — never trust a frontend success message alone), so the token
 * must travel with the payload. Signed-out visitors get a clear, actionable
 * error instead of a silent failure.
 */
export async function aiFetch<T = unknown>(
  path: string,
  body: unknown,
  user: User | null,
  options: { signInHint?: string } = {}
): Promise<T> {
  if (!user) {
    throw new Error(
      options.signInHint || 'Please sign in to use this AI-powered feature.'
    );
  }

  const idToken = await user.getIdToken();
  const resp = await fetch(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(body),
  });

  const data = (await resp.json().catch(() => ({}))) as T & { error?: string };
  if (!resp.ok) {
    throw new Error(data?.error || 'The AI service is unavailable right now. Please try again.');
  }
  return data;
}
