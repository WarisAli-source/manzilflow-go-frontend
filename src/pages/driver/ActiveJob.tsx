import { useState } from 'react'
import { Alert, Box, Button, Chip, Paper, Stack, TextField, Typography } from '@mui/material'
import { compressImage } from '../../imageCompress'
import GoMap from '../../components/LazyGoMap'
import { api } from '../../api'
import { goStatusLabels, goVehicleLabels, money, type GoOrder } from '../../go'
import { playSound } from '../../sound'
import GoChatPanel from '../../components/GoChatPanel'

type Props = { job: GoOrder; token: string; onChange: () => void; onDelivered?: (jobId: number) => void }

export default function ActiveJob({ job, token, onChange, onDelivered }: Props) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [proof, setProof] = useState('')

  async function act(path: string, body?: unknown, kind?: 'pickup' | 'delivered') {
    setError(''); setBusy(true)
    try {
      await api.raw('POST', path, body ?? {}, token)
      if (kind) playSound(kind)
      if (kind === 'delivered') onDelivered?.(job.id)
      onChange()
    } catch (e) { playSound('error'); setError(e instanceof Error ? e.message : 'Action failed') }
    setBusy(false)
  }

  const toPickup = job.status === 'ASSIGNED'
  const target = toPickup ? { lat: job.pickupLat, lng: job.pickupLng } : { lat: job.dropLat, lng: job.dropLng }
  const driver = job.driverLat != null && job.driverLng != null ? { lat: job.driverLat, lng: job.driverLng } : undefined

  return (
    <Box>
      <GoMap pickup={{ lat: job.pickupLat, lng: job.pickupLng }} drop={{ lat: job.dropLat, lng: job.dropLng }} stops={(job.stops ?? []).map((stop) => ({ lat: stop.latitude, lng: stop.longitude }))} driver={driver} height={260} />
      <Paper elevation={6} sx={{ mt: -3, position: 'relative', borderRadius: '24px 24px 0 0', p: 2.5 }}>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
          <Typography variant="h6" sx={{ fontWeight: 800 }}>{toPickup ? 'Head to pickup' : 'Deliver the parcel'}</Typography>
          <Chip size="small" color="primary" label={goStatusLabels[job.status]} />
        </Stack>
        {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
        <Typography variant="caption" color="text.secondary">PICKUP</Typography>
        <Typography sx={{ mb: 1, fontWeight: toPickup ? 700 : 400 }}>{job.pickupAddress}</Typography>
        {(job.stops ?? []).map((stop, index) => <Box key={index}><Typography variant="caption" color="text.secondary">STOP {index + 1}</Typography><Typography sx={{ mb: 1 }}>{stop.address}</Typography></Box>)}
        <Typography variant="caption" color="text.secondary">DROP</Typography>
        <Typography sx={{ mb: 1, fontWeight: toPickup ? 400 : 700 }}>{job.dropAddress}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          {goVehicleLabels[job.vehicleType] ?? job.vehicleType} · {job.distanceKm} km · collect {money(job.fare)} cash{job.itemDescription ? ` · ${job.itemDescription}` : ''}
        </Typography>
        <Stack direction="row" spacing={1} sx={{ mb: 1.5, flexWrap: 'wrap' }}>
          <Button size="small" variant="outlined" href={`tel:${job.customerPhone}`}>Call customer</Button>
          <Button size="small" variant="outlined" href={`tel:${job.receiverPhone}`}>Call {job.receiverName}</Button>
          <Button size="small" variant="outlined" href={`https://www.google.com/maps/dir/?api=1&destination=${target.lat},${target.lng}`} target="_blank" rel="noreferrer">Navigate</Button>
        </Stack>
        {toPickup && <Button fullWidth size="large" variant="contained" disabled={busy} onClick={() => void act(`/go/driver/jobs/${job.id}/pickup`, {}, 'pickup')}>Picked up the parcel</Button>}
        {job.status === 'PICKED_UP' && (
          <Button component="label" fullWidth variant="outlined" sx={{ mb: 1 }} disabled={busy}>
            {proof || 'Take proof-of-delivery photo (optional)'}
            <input hidden type="file" accept="image/*" capture="environment" onChange={(e) => {
              const file = e.target.files?.[0]
              if (!file) return
              setBusy(true); setError('')
              compressImage(file).then((small) => api.upload(`/go/driver/jobs/${job.id}/proof`, small, token)).then(() => setProof('Photo uploaded ✓')).catch((err) => setError(err instanceof Error ? err.message : 'Upload failed')).finally(() => setBusy(false))
            }} />
          </Button>
        )}
        <GoChatPanel orderId={job.id} token={token} role="driver" />
        {job.status === 'PICKED_UP' && (
          <Stack direction="row" spacing={1}>
            <TextField size="small" fullWidth label="Receiver's 6-digit code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
            <Button variant="contained" disabled={busy || code.length !== 6} onClick={() => void act(`/go/driver/jobs/${job.id}/deliver`, { code }, 'delivered')}>Deliver</Button>
          </Stack>
        )}
      </Paper>
    </Box>
  )
}
