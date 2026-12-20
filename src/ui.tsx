import { useEffect, useMemo, useState, ReactNode } from 'react'
import { sb } from './supabase'

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [onClose])
  return <div className="ov" onMouseDown={e => e.target === e.currentTarget && onClose()}><div className="modal"><h2>{title}</h2>{children}</div></div>
}

export type Field = { k: string; label: string; type?: 'text' | 'number' | 'date' | 'datetime' | 'select' | 'textarea' | 'ref' | 'email' | 'tel'; options?: [string, string][]; ref?: 'clients' | 'profiles' | 'processes' | 'contracts'; full?: boolean; required?: boolean }
export type Col = { k: string; label: string; render?: (r: any) => ReactNode }

const refCache: Record<string, Promise<[string, string][]>> = {}
export function loadRef(t: string, fresh = false): Promise<[string, string][]> {
  if (!refCache[t] || fresh) {
    const lbl = t === 'processes' ? 'number' : t === 'contracts' ? 'title' : 'name'
    let q = sb.from(t).select(`id,${lbl}`).order(lbl).limit(1000)
    if (t === 'profiles') q = q.eq('active', true)
    refCache[t] = Promise.resolve(q).then(({ data }) => (data || []).map((r: any) => [r.id, r[lbl] || '(sem nome)'] as [string, string]))
  }
  return refCache[t]
}

export function useRefs(fields: Field[]) {
  const [refs, setRefs] = useState<Record<string, [string, string][]>>({})
  useEffect(() => { fields.filter(f => f.type === 'ref').forEach(f => loadRef(f.ref!, true).then(o => setRefs(r => ({ ...r, [f.ref!]: o })))) }, [])
  return refs
}

export function Form({ fields, value, onSave, onCancel, onDelete }: { fields: Field[]; value: any; onSave: (v: any) => Promise<string | null>; onCancel: () => void; onDelete?: () => Promise<string | null> }) {
  const [v, setV] = useState<any>(() => {
    const o: any = { ...value }
    fields.forEach(f => { if (typeof o[f.k] === 'boolean') o[f.k] = String(o[f.k]); if (f.type === 'datetime' && o[f.k]) { const d = new Date(o[f.k]); o[f.k] = new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16) } })
    return o
  })
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false)
  const refs = useRefs(fields)
  const set = (k: string, x: any) => setV((o: any) => ({ ...o, [k]: x }))
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(null)
    for (const f of fields) if (f.required && (v[f.k] == null || v[f.k] === '')) return setErr(`Preencha: ${f.label}`)
    const out: any = {}
    fields.forEach(f => {
      let x = v[f.k]; if (x === '' || x === undefined) x = null
      if (x != null && f.type === 'number') x = Number(String(x).replace(',', '.'))
      if (x != null && f.type === 'datetime') x = new Date(x).toISOString()
      out[f.k] = x
    })
    setBusy(true); const e2 = await onSave(out); setBusy(false); if (e2) setErr(e2)
  }
  return <form onSubmit={submit}>
    <div className="form">{fields.map(f => <div className={'fld' + (f.full || f.type === 'textarea' ? ' full' : '')} key={f.k}>
      <label>{f.label}{f.required && ' *'}</label>
      {f.type === 'textarea' ? <textarea className="inp" value={v[f.k] ?? ''} onChange={e => set(f.k, e.target.value)} />
        : f.type === 'select' || f.type === 'ref' ? <select className="inp" value={v[f.k] ?? ''} onChange={e => set(f.k, e.target.value)}>
          <option value="">—</option>{(f.type === 'ref' ? refs[f.ref!] || [] : f.options!).map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select>
          : <input className="inp" type={f.type === 'datetime' ? 'datetime-local' : f.type === 'number' ? 'text' : f.type || 'text'} inputMode={f.type === 'number' ? 'decimal' : undefined} value={v[f.k] ?? ''} onChange={e => set(f.k, e.target.value)} />}
    </div>)}</div>
    {err && <div className="err" style={{ marginTop: 12 }}>{err}</div>}
    <div className="row" style={{ marginTop: 18 }}>
      {onDelete && <button type="button" className="btn r" disabled={busy} onClick={async () => { if (!confirm('Excluir este registro?')) return; setBusy(true); const e = await onDelete(); setBusy(false); if (e) setErr(e) }}>Excluir</button>}
      <span className="sp" /><button type="button" className="btn o" onClick={onCancel}>Cancelar</button><button className="btn g" disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button>
    </div>
  </form>
}

export function Crud({ table, select = '*', order = 'created_at', asc = false, cols, fields, title, defaults = {}, filter, extra, onRows, searchKeys = ['name'] }:
  { table: string; select?: string; order?: string; asc?: boolean; cols: Col[]; fields: Field[]; title: string; defaults?: any; filter?: (q: any) => any; extra?: (r: any, reload: () => void) => ReactNode; onRows?: (r: any[]) => void; searchKeys?: string[] }) {
  const [rows, setRows] = useState<any[] | null>(null); const [err, setErr] = useState<string | null>(null)
  const [edit, setEdit] = useState<any>(null); const [q, setQ] = useState('')
  async function load() {
    let qq = sb.from(table).select(select).order(order, { ascending: asc }).limit(1000)
    if (filter) qq = filter(qq)
    const { data, error } = await qq
    if (error) setErr(error.message); else { setRows(data); onRows?.(data) }
  }
  useEffect(() => { load() }, [table])
  const shown = useMemo(() => !q ? rows : rows?.filter(r => searchKeys.some(k => String(r[k] ?? '').toLowerCase().includes(q.toLowerCase()))), [rows, q])
  const clean = (r: any) => { const o: any = {}; fields.forEach(f => o[f.k] = r[f.k]); return o }
  async function save(v: any) {
    const { error } = edit.id ? await sb.from(table).update(v).eq('id', edit.id) : await sb.from(table).insert(v)
    if (error) return error.message
    setEdit(null); load(); return null
  }
  async function del() { const { error } = await sb.from(table).delete().eq('id', edit.id); if (error) return error.message; setEdit(null); load(); return null }
  return <div className="card">
    <div className="row" style={{ marginBottom: 12 }}>
      <input className="search" placeholder="Buscar…" value={q} onChange={e => setQ(e.target.value)} /><span className="sp" />
      {fields.length > 0 && <button className="btn g" onClick={() => setEdit({ ...defaults })}>+ Novo</button>}
    </div>
    {err && <div className="err">{err}</div>}
    {!rows ? <div className="empty">Carregando…</div> : !shown!.length ? <div className="empty">{fields.length ? 'Nenhum registro ainda. Clique em “+ Novo” para cadastrar.' : 'Nenhum registro ainda.'}</div> :
      <div className="tbl"><table><thead><tr>{cols.map(c => <th key={c.k}>{c.label}</th>)}{extra && <th />}</tr></thead>
        <tbody>{shown!.map(r => <tr key={r.id} className={fields.length ? 'click' : ''} onClick={() => fields.length && setEdit(r)}>{cols.map(c => <td key={c.k}>{c.render ? c.render(r) : r[c.k] ?? '—'}</td>)}
          {extra && <td onClick={e => e.stopPropagation()}>{extra(r, load)}</td>}</tr>)}</tbody></table></div>}
    {edit && <Modal title={(edit.id ? 'Editar ' : 'Novo ') + title} onClose={() => setEdit(null)}>
      <Form fields={fields} value={edit.id ? clean(edit) : edit} onSave={save} onCancel={() => setEdit(null)} onDelete={edit.id ? del : undefined} /></Modal>}
  </div>
}
