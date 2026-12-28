import type { createClient } from '@/lib/supabase/client'

type Supabase = ReturnType<typeof createClient>

const BUCKET = 'company-logos'
const LONGEST_SIDE = 800

/** A small PNG copy, because invoices can only draw PNG and JPG. */
async function toPng(file: File): Promise<Blob | null> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    await new Promise((resolve, reject) => {
      image.onload = resolve
      image.onerror = reject
      image.src = url
    })
    const longest = Math.max(image.naturalWidth, image.naturalHeight)
    if (longest === 0) return null
    const scale = Math.min(1, LONGEST_SIDE / longest)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
    return await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Uses this logo, or none. False when it did not save. */
export async function setLogo(supabase: Supabase, companyId: string, url: string | null): Promise<boolean> {
  const { data, error } = await supabase.from('companies').update({ logo_url: url }).eq('id', companyId).select('id')
  return !error && data.length > 0
}

/** Saves a picture as the business logo. */
export async function uploadLogo(supabase: Supabase, companyId: string, file: File): Promise<{ url: string } | 'unreadable' | 'failed'> {
  const png = await toPng(file)
  if (!png) return 'unreadable'
  // A new name each time, so an old copy is never shown and Undo can bring the old one back
  const path = `${companyId}/logo-${Date.now()}.png`
  const { error } = await supabase.storage.from(BUCKET).upload(path, png, { contentType: 'image/png' })
  if (error) return 'failed'
  const url = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
  return (await setLogo(supabase, companyId, url)) ? { url } : 'failed'
}
