import { dismissToast, useToast } from '../lib/toast'

export function ToastHost() {
  const t = useToast()
  if (!t) return null
  return (
    <div className="toast" role="status" key={t.id}>
      <span>{t.text}</span>
      {t.action && (
        <button onClick={() => { t.action!.run(); dismissToast() }}>{t.action.label}</button>
      )}
    </div>
  )
}
