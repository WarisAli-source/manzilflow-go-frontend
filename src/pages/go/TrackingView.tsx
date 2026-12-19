import { distanceKm, NEAR_DROP_KM } from '../../geo'
import { formatDateTime } from '../../utils'
import { useState } from 'react'
import { Alert, Avatar, Box, Button, Chip, IconButton, LinearProgress, Paper, Stack, Typography } from '@mui/material'
import CallRoundedIcon from '@mui/icons-material/CallRounded'
import { api } from '../../api'
import { ConfirmDialog } from '../../ui'
import GoMap from '../../components/LazyGoMap'
import { goStatusLabels, money, type GoOrder } from '../../go'
import { etaMinutes, initials, vehicleInfo } from './vehicles'
import { useDriverPhoto } from './useDriverPhoto'
import { playSound } from '../../sound'
import GoChatPanel from '../../components/GoChatPanel'

const steps = ['Booked', 'Driver assigned', 'Picked up', 'Delivered']

type Props = { orders: GoOrder[]; token: string; onChange: () => void; onBookAnother: () => void }

export default function TrackingView({ orders, token, onChange, onBookAnother }: Props) {
  const [selected, setSelected] = useState<number | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState('')
  const order = orders.find((o) => o.id === selected) ?? orders[0]
  const photo = useDriverPhoto(order?.id ?? 0, token, !!order?.driverName)
  if (!order) return null

  const index = order.status === 'REQUESTED' ? 0 : order.status === 'ASSIGNED' ? 1 : 2
  const driverPin = order.driverLat != null && order.driverLng != null ? { lat: order.driverLat, lng: order.driverLng } : null
  const kmToDrop = order.status === 'PICKED_UP' && order.driverLat != null && order.driverLng != null ? distanceKm(order.driverLat, order.driverLng, order.dropLat, order.dropLng) : null
  const headline = kmToDrop !== null && kmToDrop <= NEAR_DROP_KM ? `Arriving soon · ${kmToDrop.toFixed(1)} km away` : order.status === 'REQUESTED' && order.scheduledFor ? `Scheduled for ${formatDateTime(order.scheduledFor)}` : order.status === 'REQUESTED' ? 'Finding a driver near you…' : order.status === 'ASSIGNED' ? `${order.driverName ?? 'Your driver'} is on the way to pickup` : 'Your parcel is on the way'
  const sub = order.status === 'REQUESTED' ? 'This usually takes a few minutes. You can leave this screen open, it updates by itself.' : order.status === 'ASSIGNED' ? 'Keep your parcel ready. Share the delivery code only at handover.' : `Heading to the drop point · about ${etaMinutes(order.vehicleType, order.distanceKm)} min trip`
  const canCancel = order.status === 'REQUESTED' || order.status === 'ASSIGNED'
  const Icon = vehicleInfo[order.vehicleType]?.Icon

  async function cancel() {
    setError('')
    try { await api.raw('POST', `/go/orders/${order!.id}/cancel`, {}, token); setConfirm(false); onChange() } catch (e) { playSound('error'); setConfirm(false); setError(e instanceof Error ? e.message : 'Could not cancel') }
  }

  return (
    <Box>
      <Box sx={{ position: 'relative', isolation: 'isolate' }}>
        <GoMap pickup={{ lat: order.pickupLat, lng: order.pickupLng }} drop={{ lat: order.dropLat, lng: order.dropLng }} stops={(order.stops ?? []).map((stop) => ({ lat: stop.latitude, lng: stop.longitude }))} driver={driverPin} height="42dvh" />
      </Box>
      <Paper elevation={6} sx={{ position: 'relative', zIndex: 1100, mt: -3, borderRadius: '24px 24px 0 0', p: 2.5, pb: 3 }}>
        {orders.length > 1 && (
          <Stack direction="row" spacing={1} sx={{ mb: 1.5 }}>
            {orders.map((o) => <Chip key={o.id} label={`Order #${o.id}`} clickable color={o.id === order.id ? 'primary' : 'default'} onClick={() => setSelected(o.id)} />)}
          </Stack>
        )}
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
          {order.status === 'REQUESTED' && (
            <Box sx={{ position: 'relative', width: 22, height: 22, flexShrink: 0, '&::before': { content: '""', position: 'absolute', inset: 0, borderRadius: '50%', bgcolor: 'primary.main', animation: 'goPulse 1.4s ease-out infinite' }, '@keyframes goPulse': { '0%': { transform: 'scale(1)', opacity: 0.7 }, '100%': { transform: 'scale(2.8)', opacity: 0 } } }}>
              <Box sx={{ position: 'absolute', inset: 5, borderRadius: '50%', bgcolor: 'primary.main' }} />
            </Box>
          )}
          <Box><Typography variant="h6" sx={{ fontWeight: 800 }}>{headline}</Typography><Typography variant="body2" color="text.secondary">{sub}</Typography></Box>
        </Stack>
        {order.status === 'REQUESTED' && <LinearProgress sx={{ mt: 2, borderRadius: 1 }} />}

        <Stack direction="row" spacing={0.75} sx={{ mt: 2.5 }}>
          {steps.map((label, i) => (
            <Box key={label} sx={{ flex: 1 }}>
              <Box sx={{ height: 5, borderRadius: 3, bgcolor: i <= index ? 'primary.main' : 'divider' }} />
              <Typography variant="caption" color={i <= index ? 'text.primary' : 'text.secondary'} sx={{ fontWeight: i === index ? 700 : 400 }}>{label}</Typography>
            </Box>
          ))}
        </Stack>

        {order.driverName && (
          <Stack direction="row" spacing={1.5} sx={{ mt: 2.5, p: 1.5, borderRadius: 2, bgcolor: 'action.hover', alignItems: 'center' }}>
            <Avatar src={photo} sx={{ bgcolor: 'primary.main', width: 48, height: 48 }}>{initials(order.driverName)}</Avatar>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography sx={{ fontWeight: 700 }}>{order.driverName}</Typography>
              <Typography variant="body2" color="text.secondary">{order.driverRating ? `★ ${order.driverRating.toFixed(1)} (${order.driverRatingCount}) · ` : 'New driver · '}{vehicleInfo[order.vehicleType]?.label ?? order.vehicleType}{order.vehicleNumber ? ` · ${order.vehicleNumber}` : ''}{driverPin ? ' · live on map' : ''}</Typography>
            </Box>
            {order.driverPhone && <IconButton component="a" href={`tel:${order.driverPhone}`} color="primary" aria-label="Call driver" sx={{ bgcolor: 'background.paper' }}><CallRoundedIcon /></IconButton>}
          </Stack>
        )}

        {order.driverName && order.status !== 'DELIVERED' && order.status !== 'CANCELLED' && <GoChatPanel orderId={order.id} token={token} role="customer" />}

        {order.deliveryCode && (
          <Box sx={{ mt: 2, p: 2, borderRadius: 2, border: 1, borderColor: 'divider', textAlign: 'center' }}>
            <Typography variant="caption" color="text.secondary">Delivery code · tell the driver only at handover</Typography>
            <Stack direction="row" spacing={1} sx={{ justifyContent: 'center', mt: 1 }}>
              {order.deliveryCode.split('').map((digit, i) => <Box key={i} sx={{ width: 40, height: 50, display: 'grid', placeItems: 'center', borderRadius: 1.5, bgcolor: 'action.hover', fontSize: 26, fontWeight: 800 }}>{digit}</Box>)}
            </Stack>
          </Box>
        )}

        <Box sx={{ mt: 2.5 }}>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
            <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: '#1b8a3a', mt: 0.8, flexShrink: 0 }} />
            <Box><Typography variant="caption" color="text.secondary">Pickup</Typography><Typography variant="body2">{order.pickupAddress}</Typography></Box>
          </Stack>
          {(order.stops ?? []).map((stop, index) => <Box key={index}><Box sx={{ ml: '4px', borderLeft: 2, borderColor: 'divider', height: 14 }} /><Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}><Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: '#ed8b00', mt: 0.8, flexShrink: 0 }} /><Box><Typography variant="caption" color="text.secondary">Stop {index + 1}</Typography><Typography variant="body2">{stop.address}</Typography></Box></Stack></Box>)}
          <Box sx={{ ml: '4px', borderLeft: 2, borderColor: 'divider', height: 14 }} />
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
            <Box sx={{ width: 10, height: 10, bgcolor: '#d32f2f', mt: 0.8, flexShrink: 0 }} />
            <Box><Typography variant="caption" color="text.secondary">Drop · {order.receiverName} · {order.receiverPhone}</Typography><Typography variant="body2">{order.dropAddress}</Typography></Box>
          </Stack>
        </Box>

        <Stack direction="row" sx={{ mt: 2.5, p: 1.5, borderRadius: 2, bgcolor: 'action.hover', alignItems: 'center', justifyContent: 'space-between' }}>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
            {Icon && <Icon color="action" />}
            <Box><Typography sx={{ fontWeight: 600 }}>{vehicleInfo[order.vehicleType]?.label ?? order.vehicleType} · {order.distanceKm} km</Typography><Typography variant="caption" color="text.secondary">{order.itemDescription ? `${order.itemDescription} · ` : ''}Cash to driver · {goStatusLabels[order.status]}</Typography></Box>
          </Stack>
          <Typography sx={{ fontWeight: 800, fontSize: 20 }}>{money(order.fare)}</Typography>
        </Stack>

        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
        <Stack direction="row" spacing={1.5} sx={{ mt: 2.5 }}>
          <Button fullWidth variant="outlined" onClick={onBookAnother}>Book another</Button>
          {canCancel && <Button fullWidth color="error" variant="outlined" onClick={() => setConfirm(true)}>Cancel order</Button>}
        </Stack>
      </Paper>

      <ConfirmDialog open={confirm} title="Cancel this delivery?" danger confirmLabel="Cancel order" cancelLabel="Keep order"
        message={`${order.status === 'ASSIGNED' ? 'A driver is already on the way, so a ₹20 cancellation fee applies. ' : ''}You can book again at any time.`}
        onConfirm={() => void cancel()} onClose={() => setConfirm(false)} />
    </Box>
  )
}
