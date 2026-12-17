import { useCallback, useEffect, useState } from 'react'
import { Box, Typography } from '@mui/material'
import { api } from '../../api'
import { money, type GoEarnings } from '../../go'
import { formatDateTime } from '../../utils'

export default function EarningsTab({ token }: { token: string }) {
  const [data, setData] = useState<GoEarnings | null>(null)
  const load = useCallback(() => { api.raw<GoEarnings>('GET', '/go/driver/earnings', undefined, token).then(setData).catch(() => undefined) }, [token])
  useEffect(() => { const t = window.setTimeout(load, 0); return () => window.clearTimeout(t) }, [load])
  if (!data) return <Typography color="text.secondary">Loading earnings…</Typography>
  const stats: [string, string][] = [['Today', money(data.today)], ['This week', money(data.week)], ['This month', money(data.month)], ['All time', money(data.total)], ['Commission', money(data.commission)], ['Your net', money(data.net)], ['Commission due', money(data.due)], ['Trips', String(data.trips)], ['Your rating', data.averageRating ? `★ ${data.averageRating.toFixed(1)} (${data.ratings})` : 'No ratings yet']]
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(); date.setDate(date.getDate() - (6 - i))
    const key = date.toDateString()
    const total = data.recent.filter((o) => new Date(o.deliveredAt ?? o.createdAt).toDateString() === key).reduce((sum, o) => sum + Number(o.fare), 0)
    return { label: date.toLocaleDateString('en-IN', { weekday: 'short' }).slice(0, 2), total }
  })
  const maxDay = Math.max(1, ...days.map((d) => d.total))
  return (
    <Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 1.5, mb: 3 }}>
        {stats.map(([name, value]) => <Box key={name} sx={{ p: 2, borderRadius: 2, bgcolor: 'action.hover' }}><Typography variant="h6" sx={{ fontWeight: 800 }}>{value}</Typography><Typography variant="caption" color="text.secondary">{name}</Typography></Box>)}
      </Box>
      <Typography variant="h6" sx={{ mb: 1 }}>Last 7 days</Typography>
      <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 1, height: 110, mb: 3 }}>
        {days.map((d) => (
          <Box key={d.label} sx={{ flex: 1, textAlign: 'center' }}>
            <Box sx={{ height: Math.max(4, (d.total / maxDay) * 80), bgcolor: 'primary.main', borderRadius: 1, mb: 0.5 }} />
            <Typography variant="caption" color="text.secondary">{d.label}</Typography>
          </Box>
        ))}
      </Box>
      <Typography variant="caption" color="text.secondary">Fares are collected in cash from customers. The platform commission is paid back to ManzilFlow; your balance due is commission minus what you have already paid.</Typography>
      {data.settlements.length > 0 && <><Typography variant="h6" sx={{ mt: 2, mb: 1 }}>Commission payments</Typography>{data.settlements.map((x) => <Typography key={x.id} variant="body2">{formatDateTime(x.createdAt)} · {money(x.amount)}{x.reference ? ` · ${x.reference}` : ''}</Typography>)}</>}
    </Box>
  )
}
