import type { createClient } from '@/lib/supabase/client'

type Supabase = ReturnType<typeof createClient>

const BUCKET = 'unit-photos'
const LONGEST_SIDE = 1600
/** The links stop working after this many seconds. */
const LINK_LASTS = 60 * 60

export interface ServicePhoto {
  id: string
  dispatch_id: string | null
  batch: string | null
  path: string
  created_at: string
}

export const PHOTO_COLUMNS = 'id, dispatch_id, batch, path, created_at'

/** What the photo is of: a job, or work marked on a unit's page. */
export type PhotoOf = { dispatchId: string } | { batch: string }

/** A smaller copy, so it sends on a weak signal. Drawing it again also drops the hidden location phones put in photos. */
async function shrink(file: File): Promise<Blob | null> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    // Not image.decode(): browsers pause that while the page is hidden, so switching apps would leave the photo stuck
    await new Promise((resolve, reject) => {
      image.onload = resolve
      image.onerror = reject
      image.src = url
    })
    const scale = Math.min(1, LONGEST_SIDE / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(image.naturalWidth * scale)
    canvas.height = Math.round(image.naturalHeight * scale)
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
    return await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.8))
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function savePhoto(supabase: Supabase, companyId: string, userId: string, file: File, of: PhotoOf): Promise<ServicePhoto | 'unreadable' | 'failed'> {
  const small = await shrink(file)
  if (!small) return 'unreadable'
  const path = `${companyId}/${crypto.randomUUID()}.jpg`
  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, small, { contentType: 'image/jpeg' })
  if (uploadError) return 'failed'
  const link = 'batch' in of ? { batch: of.batch } : { dispatch_id: of.dispatchId }
  const { data, error } = await supabase.from('service_photos').insert({ company_id: companyId, user_id: userId, path, ...link }).select(PHOTO_COLUMNS).single()
  if (error) {
    await supabase.storage.from(BUCKET).remove([path])
    return 'failed'
  }
  return data as ServicePhoto
}

export async function removePhotos(supabase: Supabase, photos: ServicePhoto[]) {
  if (photos.length === 0) return
  const { error } = await supabase.from('service_photos').delete().in('id', photos.map(p => p.id))
  if (!error) await supabase.storage.from(BUCKET).remove(photos.map(p => p.path))
}

/** Links to show the photos with, by path. */
export async function photoLinks(supabase: Supabase, photos: ServicePhoto[]): Promise<Record<string, string>> {
  if (photos.length === 0) return {}
  const { data } = await supabase.storage.from(BUCKET).createSignedUrls(photos.map(p => p.path), LINK_LASTS)
  return Object.fromEntries((data ?? []).flatMap(d => (d.path && d.signedUrl ? [[d.path, d.signedUrl]] : [])))
}
