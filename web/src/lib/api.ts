import type { Boot, Category, ImageDetail, ImageRow } from './types'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init)
  if (!res.ok) {
    let message = String(res.status)
    try {
      const body = await res.json()
      message = body.error || message
    } catch {}
    throw new Error(message)
  }
  if (res.status === 204) return null as T
  return res.json() as Promise<T>
}

const json = (body: unknown, method = 'POST'): RequestInit => ({
  method,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
})

export const api = {
  boot: () => request<Boot>('/api/bootstrap'),
  images: (params: Record<string, string | number | undefined>) => {
    const qs = new URLSearchParams()
    Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== '') qs.set(k, String(v)) })
    return request<{ items: ImageRow[]; nextCursor: string | null }>('/api/images?' + qs)
  },
  image: (id: number) => request<ImageDetail>('/api/images/' + id),
  patchImage: (id: number, body: { favorite?: boolean }) => request<ImageDetail>('/api/images/' + id, json(body, 'PATCH')),
  imageCategories: (id: number, body: { add?: number[]; remove?: number[] }) =>
    request<ImageDetail>('/api/images/' + id + '/categories', json(body, 'PATCH')),
  addTag: (id: number, name: string) => request<ImageDetail>('/api/images/' + id + '/tags', json({ name })),
  removeTag: (id: number, tagId: number) =>
    request<ImageDetail>('/api/images/' + id + '/tags/' + tagId, { method: 'DELETE' }),
  bulk: (body: { ids: number[]; action: string; categoryId?: number }) => request<{ changed: number }>('/api/bulk', json(body)),
  emptyTrash: () => request<{ removed: number }>('/api/trash/empty', json({})),
  categories: () => request<Category[]>('/api/categories'),
  createCategory: (name: string) => request<Category>('/api/categories', json({ name })),
  renameCategory: (id: number, name: string) => request<Category[]>('/api/categories/' + id, json({ name }, 'PATCH')),
  deleteCategory: (id: number) => request<{ ok: boolean }>('/api/categories/' + id, { method: 'DELETE' }),
  importPath: (path: string, categoryId: number | null) =>
    request<{ added: number; duplicate: number; failed: number; total: number; error?: string }>('/api/import/path', json({ path, categoryId })),
  upload: async (file: File, categoryId: string) => {
    const res = await fetch('/api/import/upload?filename=' + encodeURIComponent(file.name) + (categoryId ? '&category=' + categoryId : ''), {
      method: 'POST',
      body: file,
    })
    return res.json() as Promise<{ status: 'added' | 'duplicate' | 'failed'; id?: number; reason?: string }>
  },
}

// 换库/重传后同一 id 可能指向不同图片，URL 带版本号可让旧缓存立即失效
const MEDIA_V = 2
export const thumbUrl = (id: number) => `/api/images/${id}/file?size=thumb&v=${MEDIA_V}`
export const previewUrl = (id: number) => `/api/images/${id}/file?size=preview&v=${MEDIA_V}`
export const originalUrl = (id: number) => `/api/images/${id}/file?size=original&v=${MEDIA_V}`
