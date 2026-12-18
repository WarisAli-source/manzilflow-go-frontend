import { useEffect, useState } from 'react'
import { Box, Button, Stack, Typography } from '@mui/material'
import { api } from '../../api'
import { money, type GoOrder } from '../../go'
import { useAsync } from '../../ui'

type Extras = { cancelFee: number; tip: number; hasProof: boolean; total: number }

/** Fare breakdown (fee, tip, total), the driver's proof-of-delivery photo, and a share button. */
export default function ReceiptExtras({ order, token }: { order: GoOrder; token: string }) {
  const finished = order.status === 'DELIVERED' || order.status === 'CANCELLED'
  const { data } = useAsync<Extras | null>(() => (finished ? api.raw<Extras>('GET', `/go/orders/${order.id}/extras`, undefined, token) : Promise.resolve(null)), [order.id, finished, token])
  const [proof, setProof] = useState<{ id: number; url: string } | null>(null)

  useEffect(() => {
    if (!data?.hasProof) return
    let url = ''
    let live = true
    api.blob(`/go/orders/${order.id}/proof`, token).then((blob) => {
      url = URL.createObjectURL(blob)
      if (live) setProof({ id: order.id, url })
    }).catch(() => undefined)
    return () => { live = false; if (url) URL.revokeObjectURL(url) }
  }, [data?.hasProof, order.id, token])

  function share() {
    const text = `ManzilFlow Go order #${order.id}: ${order.pickupAddress} → ${order.dropAddress}. ${order.driverName ? `Driver ${order.driverName}${order.vehicleNumber ? ` (${order.vehicleNumber})` : ''}.` : ''}`
    if (navigator.share) void navigator.share({ title: 'My delivery', text }).catch(() => undefined)
    else void navigator.clipboard?.writeText(text)
  }

  return (
    <Stack spacing={1.5}>
      {data && (
        <Box>
          <Typography variant="caption" color="text.secondary">Bill</Typography>
          <Stack direction="row" sx={{ justifyContent: 'space-between' }}><Typography variant="body2">Delivery fare</Typography><Typography variant="body2">{money(order.fare)}</Typography></Stack>
          {data.cancelFee > 0 && <Stack direction="row" sx={{ justifyContent: 'space-between' }}><Typography variant="body2">Cancellation fee</Typography><Typography variant="body2">{money(data.cancelFee)}</Typography></Stack>}
          {data.tip > 0 && <Stack direction="row" sx={{ justifyContent: 'space-between' }}><Typography variant="body2">Tip</Typography><Typography variant="body2">{money(data.tip)}</Typography></Stack>}
          <Stack direction="row" sx={{ justifyContent: 'space-between' }}><Typography variant="body2" sx={{ fontWeight: 800 }}>Total</Typography><Typography variant="body2" sx={{ fontWeight: 800 }}>{money(order.status === 'CANCELLED' ? data.cancelFee : data.total)}</Typography></Stack>
        </Box>
      )}
      {proof?.id === order.id && (
        <Box>
          <Typography variant="caption" color="text.secondary">Proof of delivery</Typography>
          <Box component="img" src={proof.url} alt="Proof of delivery" sx={{ width: '100%', maxHeight: 220, objectFit: 'cover', borderRadius: 2, display: 'block', mt: 0.5 }} />
        </Box>
      )}
      {order.status !== 'CANCELLED' && order.status !== 'REQUESTED' && <Button size="small" variant="outlined" onClick={share}>Share trip details</Button>}
    </Stack>
  )
}
