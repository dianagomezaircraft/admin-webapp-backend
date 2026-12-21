import { HttpError } from '../utils/http-error';

const BUCKET = process.env.SUPABASE_STORAGE_BUCKET || 'claim-attachments';

function storageConfig() {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) {
    throw new HttpError(
      'File storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_KEY on the server.',
      500
    );
  }
  return { url, key };
}

function objectUrl(storagePath: string) {
  const { url } = storageConfig();
  const encoded = storagePath.split('/').map(encodeURIComponent).join('/');
  return `${url}/storage/v1/object/${encodeURIComponent(BUCKET)}/${encoded}`;
}

function authHeaders(contentType?: string) {
  const { key } = storageConfig();
  return {
    Authorization: `Bearer ${key}`,
    apikey: key,
    ...(contentType ? { 'Content-Type': contentType } : {}),
  };
}

async function storageError(response: Response, action: string) {
  const detail = (await response.text()).slice(0, 300);
  throw new HttpError(`Could not ${action} the attachment (${response.status}). ${detail}`, 502);
}

export async function uploadClaimFile(storagePath: string, body: Buffer, contentType: string) {
  const response = await fetch(objectUrl(storagePath), {
    method: 'POST',
    headers: authHeaders(contentType || 'application/octet-stream'),
    body: new Uint8Array(body),
  });
  if (!response.ok) await storageError(response, 'store');
}

export async function downloadClaimFile(storagePath: string) {
  const response = await fetch(objectUrl(storagePath), {
    method: 'GET',
    headers: authHeaders(),
  });
  if (!response.ok) await storageError(response, 'download');
  const data = Buffer.from(await response.arrayBuffer());
  return {
    data,
    contentType: response.headers.get('content-type'),
  };
}

export async function deleteClaimFile(storagePath: string) {
  const { url } = storageConfig();
  const response = await fetch(`${url}/storage/v1/object/${encodeURIComponent(BUCKET)}`, {
    method: 'DELETE',
    headers: {
      ...authHeaders('application/json'),
    },
    body: JSON.stringify({ prefixes: [storagePath] }),
  });
  if (response.ok || response.status === 404) return;
  await storageError(response, 'delete');
}
