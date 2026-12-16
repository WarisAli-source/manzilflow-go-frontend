import { useState } from 'react'
import { Alert, Box, Button, Stack, TextField, Typography } from '@mui/material'
import { api } from '../../api'
import type { GoProfile } from '../../go'

type Props = { token: string; profile: GoProfile; onSaved: (profile: GoProfile) => void; onCancel?: () => void }

/** Used for first-time setup (no cancel) and for editing from the Account tab. */
export default function ProfileForm({ token, profile, onSaved, onCancel }: Props) {
  const [fullName, setFullName] = useState(profile.fullName ?? '')
  const [email, setEmail] = useState(profile.email ?? '')
  const [emergencyName, setEmergencyName] = useState(profile.emergencyName ?? '')
  const [emergencyPhone, setEmergencyPhone] = useState(profile.emergencyPhone ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function save() {
    setError('')
    if (!fullName.trim()) { setError('Please enter your name.'); return }
    setBusy(true)
    try {
      onSaved(await api.raw<GoProfile>('PUT', '/go/me', { fullName, email: email || undefined, emergencyName: emergencyName || undefined, emergencyPhone: emergencyPhone || undefined }, token))
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save') } finally { setBusy(false) }
  }

  return (
    <Box sx={{ p: 2.5 }}>
      <Typography variant="h5" sx={{ fontWeight: 800 }}>{onCancel ? 'Edit profile' : 'Welcome to ManzilFlow Go'}</Typography>
      {!onCancel && <Typography color="text.secondary" sx={{ mb: 2 }}>Tell us a little about you so drivers know who they are delivering for.</Typography>}
      <Stack spacing={2} sx={{ mt: onCancel ? 2 : 0 }}>
        <TextField label="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
        <TextField label="Email (for receipts and sign-in codes)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Typography variant="subtitle2" color="text.secondary">Emergency contact (optional)</Typography>
        <TextField label="Contact name" value={emergencyName} onChange={(e) => setEmergencyName(e.target.value)} />
        <TextField label="Contact phone" type="tel" value={emergencyPhone} onChange={(e) => setEmergencyPhone(e.target.value)} />
        {error && <Alert severity="error">{error}</Alert>}
        <Stack direction="row" spacing={1.5}>
          {onCancel && <Button fullWidth variant="outlined" onClick={onCancel}>Cancel</Button>}
          <Button fullWidth variant="contained" size="large" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : onCancel ? 'Save' : 'Continue'}</Button>
        </Stack>
      </Stack>
    </Box>
  )
}
