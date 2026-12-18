import { useState } from 'react'
import { Box, Button, Card, CardActionArea, Chip, Dialog, DialogContent, DialogTitle, Pagination, Rating, Stack, Typography } from '@mui/material'
import { api } from '../../api'
import { goStatusLabels, money, type GoOrder } from '../../go'
import { formatDateTime } from '../../utils'
import ReceiptExtras from './ReceiptExtras'
import { splitAddress, vehicleInfo } from './vehicles'

type Props = { orders: GoOrder[]; token: string; onChange: () => void; onTrack: () => void; onRebook: (order: GoOrder) => void }
const filters = ['All', 'Delivered', 'Cancelled'] as const

export default function ActivityTab({ orders, token, onChange, onTrack, onRebook }: Props) {
  const [filter, setFilter] = useState<(typeof filters)[number]>('All')
  const [openId, setOpenId] = useState<number | null>(null)
  const [page, setPage] = useState(1)
  const shown = orders.filter((o) => filter === 'All' || (filter === 'Delivered' ? o.status === 'DELIVERED' : o.status === 'CANCELLED'))
  const pageSize = 10
  const pageCount = Math.max(1, Math.ceil(shown.length / pageSize))
  const visible = shown.slice((page - 1) * pageSize, page * pageSize)
  const open = orders.find((o) => o.id === openId)
  const isLive = (o: GoOrder) => o.status === 'REQUESTED' || o.status === 'ASSIGNED' || o.status === 'PICKED_UP'

  async function rate(order: GoOrder, value: number) {
    try { await api.raw('POST', `/go/orders/${order.id}/rating`, { rating: value }, token); onChange() } catch { /* shown again on next refresh */ }
  }

  return (
    <Box sx={{ p: 2.5 }}>
      <Typography variant="h5" sx={{ fontWeight: 800, mb: 1.5 }}>Your activity</Typography>
      <Stack direction="row" spacing={1} sx={{ mb: 2 }}>{filters.map((f) => <Chip key={f} label={f} clickable color={filter === f ? 'primary' : 'default'} onClick={() => { setFilter(f); setPage(1) }} />)}</Stack>
      {shown.length === 0 && <Typography color="text.secondary" sx={{ mt: 4, textAlign: 'center' }}>{orders.length === 0 ? 'No deliveries yet. Book your first one from Home.' : 'Nothing here.'}</Typography>}
      <Stack spacing={1.5}>
        {visible.map((o) => {
          const drop = splitAddress(o.dropAddress); const Icon = vehicleInfo[o.vehicleType]?.Icon
          return (
            <Card key={o.id} variant="outlined">
              <CardActionArea onClick={() => (isLive(o) ? onTrack() : setOpenId(o.id))} sx={{ p: 2 }}>
                <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                  {Icon && <Icon sx={{ fontSize: 34 }} color="action" />}
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography noWrap sx={{ fontWeight: 700 }}>To {drop.title}</Typography>
                    <Typography variant="body2" color="text.secondary">{formatDateTime(o.createdAt)} · {o.distanceKm} km</Typography>
                    <Stack direction="row" spacing={1} sx={{ mt: 0.5, alignItems: 'center' }}>
                      <Chip size="small" color={o.status === 'DELIVERED' ? 'success' : o.status === 'CANCELLED' ? 'default' : 'primary'} label={goStatusLabels[o.status]} />
                      {o.rating ? <Rating size="small" readOnly value={o.rating} /> : null}
                    </Stack>
                  </Box>
                  <Typography sx={{ fontWeight: 800 }}>{money(o.fare)}</Typography>
                </Stack>
              </CardActionArea>
            </Card>
          )
        })}
      </Stack>
      {pageCount > 1 && <Pagination count={pageCount} page={Math.min(page, pageCount)} onChange={(_, value) => setPage(value)} sx={{ display: 'flex', justifyContent: 'center', mt: 2 }} />}

      <Dialog open={!!open} onClose={() => setOpenId(null)} fullWidth maxWidth="xs">
        {open && (
          <>
            <DialogTitle>Order #{open.id} · {goStatusLabels[open.status]}</DialogTitle>
            <DialogContent>
              <Stack spacing={1.5}>
                <Box><Typography variant="caption" color="text.secondary">Pickup</Typography><Typography variant="body2">{open.pickupAddress}</Typography></Box>
                <Box><Typography variant="caption" color="text.secondary">Drop · {open.receiverName} · {open.receiverPhone}</Typography><Typography variant="body2">{open.dropAddress}</Typography></Box>
                <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: 'action.hover' }}>
                  <Stack direction="row" sx={{ justifyContent: 'space-between' }}><Typography>{vehicleInfo[open.vehicleType]?.label ?? open.vehicleType} · {open.distanceKm} km</Typography><Typography sx={{ fontWeight: 800 }}>{money(open.fare)}</Typography></Stack>
                  <Typography variant="caption" color="text.secondary">Paid in cash{open.itemDescription ? ` · ${open.itemDescription}` : ''}</Typography>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary">Timeline</Typography>
                  <Typography variant="body2">Booked {formatDateTime(open.createdAt)}</Typography>
                  {open.assignedAt && <Typography variant="body2">Driver assigned {formatDateTime(open.assignedAt)}</Typography>}
                  {open.pickedUpAt && <Typography variant="body2">Picked up {formatDateTime(open.pickedUpAt)}</Typography>}
                  {open.deliveredAt && <Typography variant="body2">Delivered {formatDateTime(open.deliveredAt)}</Typography>}
                  {open.cancelReason && <Typography variant="body2" color="text.secondary">Cancelled: {open.cancelReason}</Typography>}
                </Box>
                {open.driverName && <Typography variant="body2">Driver: <b>{open.driverName}</b>{open.driverPhone ? ` · ${open.driverPhone}` : ''}</Typography>}
                {open.status === 'DELIVERED' && (
                  <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                    <Typography variant="body2">{open.rating ? 'Your rating' : 'Rate the driver'}</Typography>
                    <Rating value={open.rating ?? null} readOnly={!!open.rating} onChange={(_, value) => value && void rate(open, value)} />
                  </Stack>
                )}
                <ReceiptExtras order={open} token={token} />
                <Button variant="contained" onClick={() => { setOpenId(null); onRebook(open) }}>Book this route again</Button>
              </Stack>
            </DialogContent>
          </>
        )}
      </Dialog>
    </Box>
  )
}
