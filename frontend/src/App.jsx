import { useEffect, useState } from 'react'

const API = import.meta.env.VITE_API_URL || 'http://localhost:8080/api'

export default function App() {
  const [projects, setProjects] = useState([])
  const [selectedToken, setSelectedToken] = useState('')
  const [sharedData, setSharedData] = useState(null)
  const [form, setForm] = useState({ title: '', clientName: '', location: '', totalBudget: '' })

  const loadProjects = async () => {
    const res = await fetch(`${API}/projects?designerId=1`)
    if (res.ok) setProjects(await res.json())
  }

  const loadShared = async (token) => {
    const res = await fetch(`${API}/share/${token}`)
    if (res.ok) setSharedData(await res.json())
  }

  useEffect(() => {
    loadProjects()
  }, [])

  const createProject = async (e) => {
    e.preventDefault()
    const res = await fetch(`${API}/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, designerId: 1, totalBudget: Number(form.totalBudget || 0) }),
    })
    if (res.ok) {
      setForm({ title: '', clientName: '', location: '', totalBudget: '' })
      loadProjects()
    }
  }

  const decideItem = async (itemId, status) => {
    const clientComment = status === 'CHANGES_REQUESTED' ? prompt('What changes would you like?') : ''
    const res = await fetch(`${API}/items/${itemId}/decision`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, clientComment }),
    })
    if (res.ok && selectedToken) loadShared(selectedToken)
  }

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-8">
      <header className="flex items-center justify-between border-b pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">DesignTrack</h1>
          <p className="text-sm text-slate-500">Client Approvals &amp; Milestones for Interior Designers</p>
        </div>
        {sharedData && (
          <button
            onClick={() => { setSharedData(null); setSelectedToken('') }}
            className="text-sm px-3 py-1.5 rounded bg-slate-200 hover:bg-slate-300"
          >
            Back to Studio
          </button>
        )}
      </header>

      {!sharedData ? (
        <div className="grid md:grid-cols-2 gap-6">
          <form onSubmit={createProject} className="bg-white p-5 rounded-xl shadow-sm border space-y-3">
            <h2 className="font-semibold text-lg">New Project</h2>
            <input
              required
              placeholder="Project Title (e.g. 3BHK Wakad - Sharma)"
              className="w-full border rounded-lg px-3 py-2 text-sm"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
            <input
              required
              placeholder="Client Name"
              className="w-full border rounded-lg px-3 py-2 text-sm"
              value={form.clientName}
              onChange={(e) => setForm({ ...form, clientName: e.target.value })}
            />
            <input
              placeholder="Location (e.g. Baner, Pune)"
              className="w-full border rounded-lg px-3 py-2 text-sm"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
            />
            <input
              type="number"
              placeholder="Total Budget (₹)"
              className="w-full border rounded-lg px-3 py-2 text-sm"
              value={form.totalBudget}
              onChange={(e) => setForm({ ...form, totalBudget: e.target.value })}
            />
            <button className="w-full bg-slate-900 text-white py-2 rounded-lg text-sm font-medium hover:bg-slate-800">
              Create Project
            </button>
          </form>

          <div className="bg-white p-5 rounded-xl shadow-sm border space-y-3">
            <h2 className="font-semibold text-lg">Active Projects</h2>
            {projects.length === 0 ? (
              <p className="text-sm text-slate-400">No projects yet.</p>
            ) : (
              <ul className="space-y-2">
                {projects.map((p) => (
                  <li key={p.id} className="p-3 border rounded-lg flex items-center justify-between">
                    <div>
                      <div className="font-medium text-sm">{p.title}</div>
                      <div className="text-xs text-slate-500">{p.clientName} • {p.location || 'Pune'}</div>
                    </div>
                    <button
                      onClick={() => { setSelectedToken(p.shareToken); loadShared(p.shareToken) }}
                      className="text-xs px-2.5 py-1.5 rounded bg-indigo-50 text-indigo-700 font-medium hover:bg-indigo-100"
                    >
                      Open Client View
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="bg-white p-5 rounded-xl border shadow-sm">
            <h2 className="text-xl font-bold">{sharedData.project.title}</h2>
            <p className="text-sm text-slate-500">
              Client: {sharedData.project.clientName} • Share Token: <code>{sharedData.project.shareToken}</code>
            </p>
          </div>

          {sharedData.rooms.map(({ room, items }) => (
            <div key={room.id} className="space-y-3">
              <h3 className="font-semibold text-lg">{room.name}</h3>
              <div className="grid sm:grid-cols-2 gap-4">
                {items.map((item) => (
                  <div key={item.id} className="bg-white p-4 rounded-xl border shadow-sm space-y-2">
                    <div className="flex justify-between items-start">
                      <div className="font-medium">{item.title}</div>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100">{item.status}</span>
                    </div>
                    {item.description && <p className="text-sm text-slate-600">{item.description}</p>}
                    <div className="text-sm font-semibold">₹{item.estimatedCost}</div>
                    {item.clientComment && (
                      <p className="text-xs text-amber-700 bg-amber-50 p-2 rounded">Note: {item.clientComment}</p>
                    )}
                    <div className="flex gap-2 pt-2">
                      <button
                        onClick={() => decideItem(item.id, 'APPROVED')}
                        className="flex-1 bg-emerald-600 text-white text-xs py-1.5 rounded-lg hover:bg-emerald-700"
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => decideItem(item.id, 'CHANGES_REQUESTED')}
                        className="flex-1 bg-amber-500 text-white text-xs py-1.5 rounded-lg hover:bg-amber-600"
                      >
                        Request Change
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
