/**
 * Google Drive access for the master CSV. Sign-in is Google's own (Google Identity Services, token model):
 * no server, so a sign-in lasts about an hour and is renewed with one tap. The only permission asked for is
 * drive.file: the app sees the files it created and nothing else in the Drive.
 */
export const CLIENT_ID = '719155774281-vnq9hvhrp2t3kcot287cevojl33r380b.apps.googleusercontent.com'
const SCOPE = 'https://www.googleapis.com/auth/drive.file'
const API = 'https://www.googleapis.com'
export const FOLDER_NAME = 'Inventory App'
export const FILE_NAME = 'parts_master.csv'

/** Thrown when Drive needs the user to tap "Connect" again (no sign-in, or it ran out). */
export class NeedSignIn extends Error {
  constructor() { super('Sign in to Google Drive again') }
}

interface TokenResponse { access_token?: string; expires_in?: number; scope?: string; error?: string; error_description?: string }
interface TokenClient { requestAccessToken: (o?: { prompt?: string; login_hint?: string }) => void }
interface Gis {
  accounts: { oauth2: {
    initTokenClient: (c: { client_id: string; scope: string; callback: (r: TokenResponse) => void; error_callback?: (e: { type: string; message?: string }) => void; login_hint?: string }) => TokenClient
    revoke: (token: string, done?: () => void) => void
  } }
}
declare global { interface Window { google?: Gis } }

const TOKEN_KEY = 'inv.driveToken'
function readToken(): { value: string; exp: number } | undefined {
  try { const t = JSON.parse(localStorage.getItem(TOKEN_KEY) ?? ''); return t?.value && t.exp > Date.now() + 60_000 ? t : undefined } catch { return undefined }
}
export const signedIn = () => !!readToken()

let gis: Promise<void> | undefined
function loadGis(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  gis ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => { gis = undefined; reject(new Error('Couldn’t reach Google. Check the phone has signal, then try again.')) }
    document.head.appendChild(s)
  })
  return gis
}

/** Opens Google's sign-in (needs a tap: browsers block it otherwise). `hint` skips the account list. */
export async function signIn(hint?: string): Promise<void> {
  await loadGis()
  await new Promise<void>((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      login_hint: hint,
      callback: (r) => {
        if (r.error || !r.access_token) return reject(new Error(r.error_description || r.error || 'Google sign-in didn’t finish.'))
        // Google's consent screen lets the Drive box be unticked; without it every Drive call would fail.
        if (r.scope && !r.scope.split(' ').includes(SCOPE)) return reject(new Error('Google Drive access wasn’t allowed. Tap Connect again and tick the box that lets the app see its own Drive files.'))
        localStorage.setItem(TOKEN_KEY, JSON.stringify({ value: r.access_token, exp: Date.now() + (r.expires_in ?? 3600) * 1000 }))
        resolve()
      },
      error_callback: (e) => reject(new Error(e.type === 'popup_closed' ? 'Sign-in was closed before it finished.' : e.message || 'Google sign-in didn’t finish.')),
    })
    client.requestAccessToken({ prompt: '', login_hint: hint })
  })
}

export function signOut(): void {
  const t = readToken()
  localStorage.removeItem(TOKEN_KEY)
  if (t && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(t.value)
}

async function api(path: string, init: RequestInit = {}): Promise<Response> {
  const t = readToken()
  if (!t) throw new NeedSignIn()
  let r: Response
  try {
    r = await fetch(API + path, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${t.value}` } })
  } catch {
    throw new Error('No connection to Google Drive right now.')
  }
  if (r.status === 401) { localStorage.removeItem(TOKEN_KEY); throw new NeedSignIn() }
  if (!r.ok && r.status !== 404) throw new Error(`Google Drive said no (${r.status}). Try again in a minute.`)
  return r
}

export interface DriveFile { id: string; modifiedTime: string }
const q = (s: string) => encodeURIComponent(s)

export async function whoAmI(): Promise<string | undefined> {
  const r = await api('/drive/v3/about?fields=user(emailAddress)')
  return r.ok ? (await r.json()).user?.emailAddress : undefined
}

/** The file's current version stamp, or undefined if it's gone (deleted or in the bin). */
export async function fileMeta(id: string): Promise<DriveFile | undefined> {
  const r = await api(`/drive/v3/files/${q(id)}?fields=id,modifiedTime,trashed`)
  if (r.status === 404) return undefined
  const f = await r.json()
  return f.trashed ? undefined : { id: f.id, modifiedTime: f.modifiedTime }
}

export async function readFile(id: string): Promise<string> {
  const r = await api(`/drive/v3/files/${q(id)}?alt=media`)
  if (r.status === 404) throw new Error('The CSV on Drive has gone.')
  return r.text()
}

export async function writeFile(id: string, text: string): Promise<DriveFile> {
  const r = await api(`/upload/drive/v3/files/${q(id)}?uploadType=media&fields=id,modifiedTime`, { method: 'PATCH', headers: { 'Content-Type': 'text/csv; charset=utf-8' }, body: text })
  if (r.status === 404) throw new Error('The CSV on Drive has gone.')
  return r.json()
}

async function create(meta: Record<string, unknown>, text?: string): Promise<DriveFile> {
  if (text === undefined) {
    const r = await api('/drive/v3/files?fields=id,modifiedTime', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(meta) })
    return r.json()
  }
  const boundary = 'inv' + Math.random().toString(36).slice(2)
  const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: text/csv; charset=UTF-8\r\n\r\n${text}\r\n--${boundary}--`
  const r = await api('/upload/drive/v3/files?uploadType=multipart&fields=id,modifiedTime', { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body })
  return r.json()
}

async function findOne(query: string): Promise<DriveFile | undefined> {
  const r = await api(`/drive/v3/files?q=${q(query)}&fields=files(id,modifiedTime)&orderBy=modifiedTime desc&pageSize=1&spaces=drive`)
  return (await r.json()).files?.[0]
}

/** The master CSV: the one remembered, else one this app made earlier (another phone, a reinstall), else undefined. */
export async function findMaster(knownId?: string): Promise<DriveFile | undefined> {
  if (knownId) { const f = await fileMeta(knownId); if (f) return f }
  return findOne(`name='${FILE_NAME}' and mimeType!='application/vnd.google-apps.folder' and trashed=false`)
}

const FOLDER_MIME = 'application/vnd.google-apps.folder'

/** A folder this app made (found or made now); `parent` for one inside another. */
async function folder(name: string, parent?: string): Promise<string> {
  const f = await findOne(`name='${name}' and mimeType='${FOLDER_MIME}' and trashed=false${parent ? ` and '${parent}' in parents` : ''}`)
  return (f ?? (await create({ name, mimeType: FOLDER_MIME, ...(parent ? { parents: [parent] } : {}) }))).id
}

/** Makes "Inventory App/parts_master.csv" holding `text`. */
export async function createMaster(text: string): Promise<DriveFile> {
  return create({ name: FILE_NAME, parents: [await folder(FOLDER_NAME)], mimeType: 'text/csv' }, text)
}

/**
 * Saves a file of any size in "Inventory App/<sub>" (a file of the same name there is replaced).
 * Google's resumable upload: one request opens the upload, one sends the file.
 */
export async function saveToDrive(sub: string, name: string, blob: Blob): Promise<DriveFile> {
  const parent = await folder(sub, await folder(FOLDER_NAME))
  const same = await findOne(`name='${name}' and '${parent}' in parents and trashed=false`)
  const type = blob.type || 'application/octet-stream'
  const headers = { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': type }
  const start = same
    ? await api(`/upload/drive/v3/files/${q(same.id)}?uploadType=resumable&fields=id,modifiedTime`, { method: 'PATCH', headers, body: '{}' })
    : await api('/upload/drive/v3/files?uploadType=resumable&fields=id,modifiedTime', { method: 'POST', headers, body: JSON.stringify({ name, parents: [parent] }) })
  const at = start.ok ? start.headers.get('Location') : null
  if (!at) throw new Error('Google Drive didn’t take the upload. Try again in a minute.')
  let r: Response
  try {
    r = await fetch(at, { method: 'PUT', headers: { 'Content-Type': type }, body: blob })
  } catch {
    throw new Error('The upload to Google Drive was cut off. Try again where there’s good signal.')
  }
  if (!r.ok) throw new Error(`Google Drive said no (${r.status}). Try again in a minute.`)
  return r.json()
}

/** Keeps the newest `keep` files in "Inventory App/<sub>"; older ones go to Drive's bin (recoverable for 30 days). */
export async function keepNewest(sub: string, keep: number): Promise<void> {
  const parent = await folder(sub, await folder(FOLDER_NAME))
  const r = await api(`/drive/v3/files?q=${q(`'${parent}' in parents and trashed=false`)}&fields=files(id)&orderBy=createdTime desc&pageSize=100&spaces=drive`)
  for (const f of ((await r.json()).files ?? []).slice(keep) as { id: string }[]) {
    await api(`/drive/v3/files/${q(f.id)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) })
  }
}
