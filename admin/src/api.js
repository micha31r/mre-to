// Calls the admin JSON API. A 401 anywhere means the session ended, so every
// caller is signed out through one handler instead of checking it themselves.

let onSignedOut = () => {};
export function setSignedOutHandler(fn) {
  onSignedOut = fn;
}

export class SignedOutError extends Error {}

export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/admin/api/${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== 'login') {
    onSignedOut({ totp: Boolean(data.totp), devNoPassword: Boolean(data.devNoPassword) });
    throw new SignedOutError('Signed out.');
  }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}
