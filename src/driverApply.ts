export interface DriverDoc { type: string; originalName?: string | null; contentType?: string | null }
export interface DriverApplication {
  id: number; status: 'DRAFT' | 'SUBMITTED' | 'NEEDS_CHANGES' | 'APPROVED' | 'REJECTED' | 'SUSPENDED'; reviewNote?: string | null
  email: string; phoneNumber: string; fullName: string; city?: string | null; dateOfBirth?: string | null
  vehicleType?: string | null; vehicleNumber?: string | null; vehicleModel?: string | null
  licenseNumber?: string | null; licenseExpiry?: string | null; idProofType?: string | null; idProofNumber?: string | null
  payoutUpi?: string | null; payoutAccountName?: string | null; payoutAccountNumber?: string | null; payoutIfsc?: string | null
  missing: string[]; documents: DriverDoc[]
}
export interface DriverSession { token: string; application: DriverApplication }

export const DOC_LABELS: Record<string, string> = {
  LICENSE: 'Driving licence', RC: 'Vehicle RC (registration)', ID_PROOF: 'ID proof (Aadhaar, PAN or Voter ID)',
  SELFIE: 'Your photo (selfie)', VEHICLE: 'Vehicle photo',
}

const BASE = (import.meta.env.VITE_API_BASE_URL ?? (import.meta.env.DEV ? '' : 'http://localhost:8080')) + '/api/v1/go/driver-apply'
export const APPLICATION_KEY = 'manzilgo.application'

async function call<T>(method: string, path: string, body?: unknown, token?: string): Promise<T> {
  const headers = new Headers()
  const form = body instanceof FormData
  if (body !== undefined && !form) headers.set('Content-Type', 'application/json')
  if (token) headers.set('X-Application-Token', token)
  let response: Response
  try {
    response = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : form ? (body as FormData) : JSON.stringify(body) })
  } catch { throw new Error('Cannot reach the server. Check your connection and try again.') }
  const data = await response.json().catch(() => null) as { error?: string; message?: string } | null
  if (!response.ok) throw new Error(data?.error ?? data?.message ?? (response.status === 401 ? 'Your session expired. Please sign in again.' : 'Something went wrong'))
  return data as T
}

export const driverApply = {
  register: (body: { fullName: string; email: string; phoneNumber: string; password: string }) => call<DriverSession>('POST', '/register', body),
  login: (body: { email: string; password: string }) => call<DriverSession>('POST', '/login', body),
  me: (token: string) => call<DriverApplication>('GET', '/me', undefined, token),
  save: (token: string, body: Record<string, unknown>) => call<DriverApplication>('PUT', '/me', body, token),
  upload: (token: string, type: string, file: File) => { const form = new FormData(); form.append('file', file); return call<DriverApplication>('POST', `/me/documents/${type}`, form, token) },
  submit: (token: string) => call<DriverApplication>('POST', '/me/submit', undefined, token),
}
