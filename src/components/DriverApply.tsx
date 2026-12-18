import { compressImage } from '../imageCompress'
import { useEffect, useState, type FormEvent } from 'react'
import { Alert, Box, Button, Chip, MenuItem, Stack, Step, StepLabel, Stepper, Tab, Tabs, TextField, Typography } from '@mui/material'
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded'
import { APPLICATION_KEY, DOC_LABELS, driverApply, type DriverApplication } from '../driverApply'

const steps = ['You and your vehicle', 'Licence, ID and payout', 'Documents']
const vehicles = [['BIKE', 'Bike'], ['AUTO', 'Auto'], ['MINI_TRUCK', 'Mini truck']]
const idTypes = [['AADHAAR', 'Aadhaar'], ['PAN', 'PAN'], ['VOTER_ID', 'Voter ID'], ['PASSPORT', 'Passport']]

function readToken() { try { return localStorage.getItem(APPLICATION_KEY) } catch { return null } }
function writeToken(token: string | null) { try { if (token) localStorage.setItem(APPLICATION_KEY, token); else localStorage.removeItem(APPLICATION_KEY) } catch { /* ignore */ } }

export default function DriverApply({ onBack, onApprovedSignIn }: { onBack: () => void; onApprovedSignIn: () => void }) {
  const [token, setToken] = useState<string | null>(readToken)
  const [app, setApp] = useState<DriverApplication | null>(null)
  const [loading, setLoading] = useState(!!readToken())

  useEffect(() => {
    if (!token) return
    let live = true
    driverApply.me(token).then((a) => { if (live) setApp(a) }).catch(() => { writeToken(null); if (live) setToken(null) }).finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [token])

  function signedIn(newToken: string, a: DriverApplication) { writeToken(newToken); setApp(a); setToken(newToken) }
  function signOut() { writeToken(null); setToken(null); setApp(null) }

  if (loading) return <Box sx={{ p: 4 }}>Loading your application…</Box>
  return (
    <Box sx={{ maxWidth: 520, mx: 'auto', p: 3, pt: 6 }}>
      <Button startIcon={<ArrowBackRoundedIcon />} onClick={onBack} sx={{ mb: 2 }}>Driver sign in</Button>
      {!token || !app ? <AuthStep onDone={signedIn} /> : <Application token={token} app={app} onChange={setApp} onSignOut={signOut} onApprovedSignIn={() => { signOut(); onApprovedSignIn() }} />}
    </Box>
  )
}

function AuthStep({ onDone }: { onDone: (token: string, app: DriverApplication) => void }) {
  const [tab, setTab] = useState<'new' | 'existing'>('new')
  const [fullName, setFullName] = useState(''); const [email, setEmail] = useState(''); const [phone, setPhone] = useState(''); const [password, setPassword] = useState('')
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault(); setError(''); setBusy(true)
    try {
      const session = tab === 'new' ? await driverApply.register({ fullName, email, phoneNumber: phone, password }) : await driverApply.login({ email, password })
      onDone(session.token, session.application)
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed') } finally { setBusy(false) }
  }

  return (
    <>
      <Typography variant="h4" sx={{ fontWeight: 800 }}>Drive with ManzilFlow Go</Typography>
      <Typography color="text.secondary" sx={{ mb: 2 }}>Earn by delivering parcels in your town. Apply in a few minutes, our team verifies your documents.</Typography>
      <Tabs value={tab} onChange={(_, v) => { setTab(v); setError('') }} sx={{ mb: 2 }}><Tab value="new" label="New application" /><Tab value="existing" label="Continue application" /></Tabs>
      <Stack component="form" spacing={2} onSubmit={submit}>
        {error && <Alert severity="error">{error}</Alert>}
        {tab === 'new' && <TextField required label="Full name (as on licence)" value={fullName} onChange={(e) => setFullName(e.target.value)} />}
        <TextField required label="Email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
        {tab === 'new' && <TextField required label="Mobile number" type="tel" helperText="With country code, for example +919800000001. You will sign in with it." value={phone} onChange={(e) => setPhone(e.target.value)} />}
        <TextField required label={tab === 'new' ? 'Create a password (min 8 characters)' : 'Password'} type="password" autoComplete={tab === 'new' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
        <Button type="submit" size="large" variant="contained" disabled={busy}>{busy ? 'Please wait…' : tab === 'new' ? 'Start application' : 'Continue'}</Button>
      </Stack>
    </>
  )
}

function Application({ token, app, onChange, onSignOut, onApprovedSignIn }: { token: string; app: DriverApplication; onChange: (a: DriverApplication) => void; onSignOut: () => void; onApprovedSignIn: () => void }) {
  if (app.status === 'SUBMITTED') return <Result title="Application under review" text="Thanks! Our team is verifying your documents. We will email you as soon as there is a decision." onSignOut={onSignOut} />
  if (app.status === 'APPROVED') return <Result title="You are approved!" text="Sign in with your phone number or email to start receiving jobs." action={<Button variant="contained" size="large" onClick={onApprovedSignIn}>Go to driver sign in</Button>} onSignOut={onSignOut} />
  if (app.status === 'REJECTED') return <Result title="Application not approved" text={app.reviewNote ?? 'Please contact support for details.'} onSignOut={onSignOut} />
  if (app.status === 'SUSPENDED') return <Result title="Account suspended" text="Please contact support." onSignOut={onSignOut} />
  return <Wizard token={token} app={app} onChange={onChange} onSignOut={onSignOut} />
}

function Result({ title, text, action, onSignOut }: { title: string; text: string; action?: React.ReactNode; onSignOut: () => void }) {
  return (
    <Stack spacing={2}>
      <Typography variant="h4" sx={{ fontWeight: 800 }}>{title}</Typography>
      <Typography color="text.secondary">{text}</Typography>
      {action}
      <Button onClick={onSignOut}>Sign out of application</Button>
    </Stack>
  )
}

function Wizard({ token, app, onChange, onSignOut }: { token: string; app: DriverApplication; onChange: (a: DriverApplication) => void; onSignOut: () => void }) {
  const [step, setStep] = useState(0)
  const [f, setF] = useState({
    city: app.city ?? '', dateOfBirth: app.dateOfBirth ?? '', vehicleType: app.vehicleType ?? '', vehicleNumber: app.vehicleNumber ?? '', vehicleModel: app.vehicleModel ?? '',
    licenseNumber: app.licenseNumber ?? '', licenseExpiry: app.licenseExpiry ?? '', idProofType: app.idProofType ?? '', idProofNumber: app.idProofNumber ?? '',
    payoutUpi: app.payoutUpi ?? '', payoutAccountName: app.payoutAccountName ?? '', payoutAccountNumber: app.payoutAccountNumber ?? '', payoutIfsc: app.payoutIfsc ?? '',
  })
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [uploading, setUploading] = useState('')
  const set = (key: keyof typeof f) => (e: { target: { value: string } }) => setF((c) => ({ ...c, [key]: e.target.value }))

  async function save(): Promise<boolean> {
    setError(''); setBusy(true)
    try { onChange(await driverApply.save(token, Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v === '' ? undefined : v])))); return true }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not save'); return false } finally { setBusy(false) }
  }
  async function next() { if (await save()) setStep((s) => s + 1) }
  async function upload(type: string, file: File | undefined) {
    if (!file) return
    setError(''); setUploading(type)
    try { onChange(await driverApply.upload(token, type, await compressImage(file))) } catch (e) { setError(e instanceof Error ? e.message : 'Upload failed') } finally { setUploading('') }
  }
  async function submit() {
    setError(''); setBusy(true)
    try { onChange(await driverApply.submit(token)) } catch (e) { setError(e instanceof Error ? e.message : 'Could not submit') } finally { setBusy(false) }
  }

  return (
    <Stack spacing={2}>
      <Typography variant="h5" sx={{ fontWeight: 800 }}>Hi {app.fullName.split(' ')[0]}, complete your application</Typography>
      {app.status === 'NEEDS_CHANGES' && <Alert severity="warning">Changes requested: {app.reviewNote}</Alert>}
      <Stepper activeStep={step} alternativeLabel>{steps.map((label) => <Step key={label}><StepLabel>{label}</StepLabel></Step>)}</Stepper>
      {error && <Alert severity="error">{error}</Alert>}

      {step === 0 && (
        <Stack spacing={2}>
          <TextField label="City" value={f.city} onChange={set('city')} />
          <TextField label="Date of birth" type="date" value={f.dateOfBirth} onChange={set('dateOfBirth')} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField select label="Vehicle type" value={f.vehicleType} onChange={set('vehicleType')}>{vehicles.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}</TextField>
          <TextField label="Vehicle number" placeholder="UP 53 AB 1234" value={f.vehicleNumber} onChange={set('vehicleNumber')} />
          <TextField label="Vehicle model (optional)" value={f.vehicleModel} onChange={set('vehicleModel')} />
        </Stack>
      )}
      {step === 1 && (
        <Stack spacing={2}>
          <TextField label="Driving licence number" value={f.licenseNumber} onChange={set('licenseNumber')} />
          <TextField label="Licence expiry date" type="date" value={f.licenseExpiry} onChange={set('licenseExpiry')} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField select label="ID proof type" value={f.idProofType} onChange={set('idProofType')}>{idTypes.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}</TextField>
          <TextField label="ID proof number" value={f.idProofNumber} onChange={set('idProofNumber')} />
          <Typography variant="subtitle2" color="text.secondary">Where should we pay you? UPI or bank account</Typography>
          <TextField label="UPI ID" placeholder="name@bank" value={f.payoutUpi} onChange={set('payoutUpi')} />
          <TextField label="Account holder name" value={f.payoutAccountName} onChange={set('payoutAccountName')} />
          <TextField label="Bank account number" value={f.payoutAccountNumber} onChange={set('payoutAccountNumber')} />
          <TextField label="IFSC code" value={f.payoutIfsc} onChange={set('payoutIfsc')} />
        </Stack>
      )}
      {step === 2 && (
        <Stack spacing={1.5}>
          <Typography color="text.secondary">Upload clear photos or PDFs (JPG, PNG or PDF, up to 10 MB each).</Typography>
          {Object.entries(DOC_LABELS).map(([type, label]) => {
            const doc = app.documents.find((d) => d.type === type)
            return (
              <Stack key={type} direction="row" spacing={1.5} sx={{ alignItems: 'center', p: 1.5, border: 1, borderColor: 'divider', borderRadius: 2 }}>
                <Box sx={{ flex: 1, minWidth: 0 }}><Typography sx={{ fontWeight: 600 }}>{label}</Typography>{doc && <Typography variant="caption" color="text.secondary" noWrap>{doc.originalName}</Typography>}</Box>
                {doc && <Chip size="small" color="success" label="Uploaded" />}
                <Button component="label" size="small" variant="outlined" disabled={uploading === type}>{uploading === type ? 'Uploading…' : doc ? 'Replace' : 'Upload'}
                  <input hidden type="file" accept="image/jpeg,image/png,application/pdf" onChange={(e) => { void upload(type, e.target.files?.[0]); e.target.value = '' }} />
                </Button>
              </Stack>
            )
          })}
          {app.missing.length > 0 && <Alert severity="info">Still needed: {app.missing.join(', ')}</Alert>}
        </Stack>
      )}

      <Stack direction="row" spacing={1.5}>
        {step > 0 && <Button fullWidth variant="outlined" onClick={() => setStep((s) => s - 1)}>Back</Button>}
        {step < 2 ? <Button fullWidth variant="contained" size="large" disabled={busy} onClick={() => void next()}>{busy ? 'Saving…' : 'Save and continue'}</Button>
          : <Button fullWidth variant="contained" size="large" disabled={busy || app.missing.length > 0} onClick={() => void submit()}>{busy ? 'Submitting…' : 'Submit for verification'}</Button>}
      </Stack>
      <Button onClick={onSignOut} color="inherit">Save and sign out</Button>
    </Stack>
  )
}
