import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Icon } from '../components/Thumb'
import { db, type Todo as TodoItem } from '../lib/db'
import { back, go } from '../lib/router'
import { toast } from '../lib/toast'

export function Todo({ partId }: { partId?: string }) {
  const todos = useLiveQuery(() => db.todos.orderBy('createdAt').reverse().toArray(), [])
  const parts = useLiveQuery(async () => new Map((await db.parts.toArray()).map((p) => [p.id, p])), [])
  const linked = partId ? parts?.get(partId) : undefined
  const [text, setText] = useState('')
  const [showDone, setShowDone] = useState(false)

  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    const t = text.trim()
    if (!t) return
    await db.todos.add({ text: t, done: false, createdAt: Date.now(), ...(partId ? { partId } : {}) })
    setText('')
    if (partId) go('/todo', true)
  }
  const toggle = (t: TodoItem) => db.todos.update(t.id!, { done: !t.done, doneAt: t.done ? undefined : Date.now() })
  const remove = async (t: TodoItem) => {
    await db.todos.delete(t.id!)
    toast('To-do deleted', { label: 'Undo', run: () => db.todos.add(t) }, 6000)
  }
  const clearDone = async () => {
    const done = todos?.filter((t) => t.done) ?? []
    await db.todos.bulkDelete(done.map((t) => t.id!))
    toast(`Cleared ${done.length}`, { label: 'Undo', run: () => db.todos.bulkAdd(done) }, 6000)
  }

  const open = todos?.filter((t) => !t.done) ?? []
  const done = todos?.filter((t) => t.done) ?? []

  const Item = ({ t }: { t: TodoItem }) => {
    const p = t.partId ? parts?.get(t.partId) : undefined
    return (
      <li className={`todo ${t.done ? 'done' : ''}`}>
        <button className="checkbox big" onClick={() => toggle(t)} aria-label={t.done ? 'Mark not done' : 'Mark done'}>{t.done && <Icon name="check" size={18} />}</button>
        <div className="todo-main">
          <span>{t.text}</span>
          {p && <button className="todo-part" onClick={() => go(`/part/${p.id}`)}><Icon name="box" size={14} /> {p.partNumber || p.description}</button>}
        </div>
        <button className="icon-btn small" onClick={() => remove(t)} aria-label="Delete"><Icon name="trash" size={18} /></button>
      </li>
    )
  }

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => back('/more')} aria-label="Back"><Icon name="back" /></button>
        <h1>To-do</h1>
      </header>

      <form className="todo-add" onSubmit={add}>
        {linked && <div className="todo-for">For part <strong>{linked.partNumber || linked.description}</strong></div>}
        <div className="todo-add-row">
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={linked ? 'e.g. Order 2 more' : 'Add a to-do…'} autoFocus={!!partId} enterKeyHint="done" />
          <button className="confirm" type="submit" aria-label="Add"><Icon name="plus" size={24} /></button>
        </div>
      </form>

      <ul className="list">{open.map((t) => <Item key={t.id} t={t} />)}</ul>
      {todos && open.length === 0 && <div className="empty small-empty"><p>All done.</p></div>}

      {done.length > 0 && (
        <>
          <div className="select-bar">
            <button className="link" onClick={() => setShowDone((v) => !v)}>{showDone ? 'Hide' : 'Show'} done ({done.length})</button>
            <button className="link" onClick={clearDone}>Clear done</button>
          </div>
          {showDone && <ul className="list">{done.map((t) => <Item key={t.id} t={t} />)}</ul>}
        </>
      )}
    </div>
  )
}
