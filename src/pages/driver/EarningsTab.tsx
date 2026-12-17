import { useCallback, useEffect, useState } from 'react'
import { Box, Card, CardContent, Rating, Stack, Typography } from '@mui/material'
import { api } from '../../api'
import { money, type GoEarnings } from '../../go'
import { formatDateTime } from '../../utils'

export default function EarningsTab({ token }: { token: string }) {
  const [data, setData] = useState<GoEarnings | null>(null)
  const load = useCallback(() => { api.raw<GoEarnings>('GET', '/go/driver/earnings', undefined, token).then(setData).catch(() => undefined) }, [token])
  useEffect(() => { const t = window.setTimeout(load, 0); return () => window.clearTimeout(t) }, [load])
  if (!data) return <Typography color="text.secondary">Loading earnings…</Typography>
  const stats: [string, string][] = [['Today', money(data.today)], ['This week', money(data.week)], ['This month', money(data.month)], ['All time', money(data.total)], ['Commission', money(data.commission)], ['Your net', money(data.net)], ['Commission due', money(data.due)], ['Trips', String(data.trips)], ['Your rating', data.averageRating ? `★ ${data.averageRating.toFixed(1)} (${data.ratings})` : 'No ratings yet']]
  return (
    <Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 1.5, mb: 3 }}>
        {stats.map(([name, value]) => <Box key={name} sx={{ p: 2, borderRadius: 2, bgcolor: 'action.hover' }}><Typography variant="h6" sx={{ fontWeight: 800 }}>{value}</Typography><Typography variant="caption" color="text.secondary">{name}</Typography></Box>)}
      </Box>
      <Typography variant="caption" color="text.secondary">Fares are collected in cash from customers. The platform commission is paid back to ManzilFlow; your balance due is commission minus what you have already paid.</Typography>
      {data.settlements.length > 0 && <><Typography variant="h6" sx={{ mt: 2, mb: 1 }}>Commission payments</Typography>{data.settlements.map((x) => <Typography key={x.id} variant="body2">{formatDateTime(x.createdAt)} · {money(x.amount)}{x.reference ? ` · ${x.reference}` : ''}</Typography>)}</>}
      <Typography variant="h6" sx={{ mt: 2, mb: 1 }}>Recent deliveries</Typography>
      {data.recent.length === 0 && <Typography color="text.secondary">No deliveries yet.</Typography>}
      {data.recent.map((o) => (
        <Card key={o.id} variant="outlined" sx={{ mb: 1.5 }}><CardContent>
          <Stack direction="row" sx={{ justifyContent: 'space-between' }}><Typography sx={{ fontWeight: 700 }}>#{o.id} · {money(o.fare)}</Typography><Typography variant="body2" color="text.secondary">{formatDateTime(o.deliveredAt ?? o.createdAt)}</Typography></Stack>
          <Typography variant="body2" color="text.secondary" noWrap>{o.pickupAddress.split(',')[0]} → {o.dropAddress.split(',')[0]}</Typography>
          <Stack direction="row" spacing={2} sx={{ mt: 1, alignItems: 'center', flexWrap: 'wrap' }}>
            <Typography variant="body2">Customer rated you: {o.rating ? `${o.rating}★` : '–'}</Typography>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Typography variant="body2">Rate customer</Typography>
              <Rating size="small" value={o.customerRating ?? null} readOnly={!!o.customerRating} onChange={(_, v) => { if (v) void api.raw('POST', `/go/driver/jobs/${o.id}/rate-customer`, { rating: v }, token).then(load).catch(() => undefined) }} />
            </Stack>
          </Stack>
        </CardContent></Card>
      ))}
    </Box>
  )
}
