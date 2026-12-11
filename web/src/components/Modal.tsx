import * as React from 'react'
import { toast } from 'sonner'
import { Icon } from './Icon'
import { LogoLoader } from './LogoLoader'
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogDescription } from './ui/dialog'
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from './ui/alert-dialog'

/** 大弹窗：导入、分类编辑 */
export function Modal({
  open, onOpenChange, title, description, footer, children, width = 720,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  footer?: React.ReactNode
  children: React.ReactNode
  width?: number
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent style={{ width, maxWidth: 'calc(100vw - 40px)' }}>
        <div className="modal-h">
          <div>
            <DialogTitle asChild><h2>{title}</h2></DialogTitle>
            {description ? <DialogDescription asChild><p>{description}</p></DialogDescription> : null}
          </div>
          <DialogCloseButton />
        </div>
        <div className="modal-b">{children}</div>
        {footer ? <div className="modal-f">{footer}</div> : null}
      </DialogContent>
    </Dialog>
  )
}

function DialogCloseButton() {
  return (

    <DialogClose asChild>
      <button className="icon-btn" aria-label="关闭"><Icon name="x" className="i s16" /></button>
    </DialogClose>
  )
}

/** 单输入框弹窗：新建 / 重命名分类 */
export function FormDialog({
  open, onOpenChange, title, label, defaultValue = '', confirmText = '确定', onSubmit,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  title: string
  label: string
  defaultValue?: string
  confirmText?: string
  onSubmit: (value: string) => void | Promise<void>
}) {
  const [value, setValue] = React.useState(defaultValue)
  const [submitting, setSubmitting] = React.useState(false)
  React.useEffect(() => { if (open) setValue(defaultValue) }, [open, defaultValue])
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!submitting) onOpenChange(next) }}>
      <DialogContent style={{ width: 380 }}>
        <form
          className="p-5"
          aria-busy={submitting}
          onSubmit={async (e) => {
            e.preventDefault()
            const v = value.trim()
            if (!v || submitting) return
            setSubmitting(true)
            try {
              await onSubmit(v)
              onOpenChange(false)
            } catch (err) {
              toast.error('操作失败：' + (err as Error).message)
            } finally {
              setSubmitting(false)
            }
          }}
        >
          <DialogTitle asChild><h2 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 600 }}>{title}</h2></DialogTitle>
          <label className="field-label" htmlFor="lumora-form-input">{label}</label>
          <input
            id="lumora-form-input"
            className="inline-input"
            value={value}
            autoFocus
            disabled={submitting}
            onChange={(e) => setValue(e.target.value)}
          />
          <div className="confirm-actions" style={{ marginTop: 16 }}>
            <button type="button" className="btn btn-sm" disabled={submitting} onClick={() => onOpenChange(false)}>取消</button>
            <button type="submit" className="btn btn-sm btn-primary" disabled={submitting || !value.trim()}>
              {submitting ? <><LogoLoader size={17} variant="shimmer" label="" />正在{confirmText}…</> : confirmText}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** 确认弹窗：删除图片 / 分类 / 清空回收站 */
export function ConfirmDialog({
  open, onOpenChange, title, description, confirmText = '确定', danger = true, onConfirm,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  title: string
  description?: string
  confirmText?: string
  danger?: boolean
  onConfirm: () => void | Promise<void>
}) {
  const [submitting, setSubmitting] = React.useState(false)
  const submit = async () => {
    if (submitting) return
    setSubmitting(true)
    try {
      await Promise.all([onConfirm(), new Promise<void>(resolve => setTimeout(resolve, 320))])
      onOpenChange(false)
    } catch (err) {
      toast.error('操作失败：' + (err as Error).message)
    } finally {
      setSubmitting(false)
    }
  }
  return (
    <AlertDialog open={open} onOpenChange={(next) => { if (!submitting) onOpenChange(next) }}>
      <AlertDialogContent aria-busy={submitting}>
        <AlertDialogTitle asChild><h2>{title}</h2></AlertDialogTitle>
        {description ? <AlertDialogDescription asChild><p>{description}</p></AlertDialogDescription> : null}
        <div className="confirm-actions">
          <AlertDialogCancel asChild><button className="btn btn-sm" disabled={submitting}>取消</button></AlertDialogCancel>
          <button type="button" className={'btn btn-sm ' + (danger ? 'btn-danger' : 'btn-primary')} disabled={submitting} onClick={() => void submit()}>
            {submitting ? <><LogoLoader size={17} variant="shimmer" label="" />正在{confirmText}…</> : confirmText}
          </button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}
