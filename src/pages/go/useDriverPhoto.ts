import { useEffect, useState } from 'react'
import { api } from '../../api'

/** Loads the driver's photo for an order as an object URL (the endpoint needs the customer's token). */
export function useDriverPhoto(orderId: number, token: string, enabled: boolean) {
  const [photo, setPhoto] = useState<{ id: number; url: string } | null>(null)
  useEffect(() => {
    if (!enabled) return
    let url = ''
    let live = true
    api.blob(`/go/orders/${orderId}/driver-photo`, token).then((blob) => {
      url = URL.createObjectURL(blob)
      if (live) setPhoto({ id: orderId, url })
    }).catch(() => undefined)
    return () => { live = false; if (url) URL.revokeObjectURL(url) }
  }, [orderId, token, enabled])
  return photo?.id === orderId ? photo.url : undefined
}
