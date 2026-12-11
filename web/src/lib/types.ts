export type Category = { id: number; name: string; sort: number; n: number; covers: number[] }

export type ImageCategory = { id: number; name: string }

export type ImageRow = {
  id: number
  filename: string
  ext: string
  mime: string
  bytes: number
  width: number | null
  height: number | null
  taken_at: string | null
  camera: string | null
  lens: string | null
  imported_at: string
  favorite: boolean | number
  status: string
  source_path: string | null
  categories: ImageCategory[]
}

export type ImageDetail = ImageRow & { tags: { id: number; name: string }[] }

export type Stats = { total: number; bytes: number; recent: number; favorites: number; untagged: number; trashed: number }

export type StorageMode = { database: 'remote' | 'local'; storage: 'remote' | 'local' }

export type StorageInfo = { usedBytes: number; quotaBytes: number; source: string }

export type Boot = {
  stats: Stats
  categories: Category[]
  years: { y: string; n: number }[]
  mode: StorageMode
  storage: StorageInfo
}

export type View = 'all' | 'recent' | 'untagged' | 'favorites' | 'trash'

export type Route =
  | { kind: 'list'; view: View; categoryId: number | null }
  | { kind: 'categories' }
