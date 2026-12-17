import { useState, type FormEvent } from 'react'
import { Alert, Box, Button, Stack, Tab, Tabs, TextField, Typography } from '@mui/material'
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded'
import { api, ApiError } from '../api'
import type { AuthUser } from '../types'

type Props = { onAuthenticated: (user: AuthUser) => void; onCustomer: () => void; onApply: () => void }

const digits = (value: string) => value.replace(/\D/g, '').slice(0, 6)

/** Driver sign in: phone + OTP, or email + password followed by an emailed OTP. */
export default function DriverLogin({ onAuthenticated, onCustomer, onApply }: Props) {
  const [tab, setTab] = useState<'phone' | 'email'>('phone')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      if (tab === 'phone') {
        if (!codeSent) { await api.driverRequestCode(phone); setCodeSent(true) } else onAuthenticated(await api.driverVerify(phone, code))
      } else if (!codeSent) {
        await api.login({ email, password }); setCodeSent(true)
      } else {
        onAuthenticated(await api.verifyLogin({ email, code }))
      }
    } catch (caught) {
      setError(caught instanceof ApiError || caught instanceof Error ? caught.message : 'Sign in failed')
    } finally { setBusy(false) }
  }

  function switchTab(next: 'phone' | 'email') { setTab(next); setCodeSent(false); setCode(''); setError('') }

  return (
    <Box sx={{ maxWidth: 420, mx: 'auto', p: 3, pt: 8 }}>
      <Button startIcon={<ArrowBackRoundedIcon />} onClick={onCustomer} sx={{ mb: 2 }}>Customer app</Button>
      <Typography variant="h4" sx={{ fontWeight: 800 }}>Driver sign in</Typography>
      <Typography color="text.secondary" sx={{ mb: 2 }}>Sign in to see the Go jobs your dispatcher assigns to you.</Typography>
      <Tabs value={tab} onChange={(_, value) => switchTab(value)} sx={{ mb: 2 }}>
        <Tab value="phone" label="Phone" /><Tab value="email" label="Email" />
      </Tabs>
      <Stack component="form" spacing={2} onSubmit={submit}>
        {error && <Alert severity="error">{error}</Alert>}
        {tab === 'phone' ? (
          <TextField required label="Phone number" type="tel" autoComplete="tel" helperText="With country code, for example +919800000001" value={phone} disabled={codeSent} onChange={(e) => setPhone(e.target.value)} />
        ) : (
          <>
            <TextField required label="Email" type="email" autoComplete="username" value={email} disabled={codeSent} onChange={(e) => setEmail(e.target.value)} />
            <TextField required label="Password" type="password" autoComplete="current-password" value={password} disabled={codeSent} onChange={(e) => setPassword(e.target.value)} />
          </>
        )}
        {codeSent && <TextField required autoFocus label="6-digit OTP" autoComplete="one-time-code" slotProps={{ htmlInput: { inputMode: 'numeric', pattern: '\\d{6}' } }} value={code} onChange={(e) => setCode(digits(e.target.value))} />}
        <Button type="submit" variant="contained" size="large" disabled={busy}>{busy ? 'Please wait…' : codeSent ? 'Sign in' : 'Send OTP'}</Button>
      </Stack>
      <Typography sx={{ mt: 3, textAlign: 'center' }} color="text.secondary">New driver? <Button size="small" onClick={onApply}>Apply to drive</Button></Typography>
    </Box>
  )
}
