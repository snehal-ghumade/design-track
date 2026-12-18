import { useEffect, useState } from 'react'

const API = import.meta.env.VITE_API_URL || 'http://localhost:8080/api'

const initials = (name = '?') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0].toUpperCase())
    .join('')

export default function App() {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('udhar_user')
    return saved ? JSON.parse(saved) : null
  })
  const [authMode, setAuthMode] = useState('login')
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '' })
  const [authError, setAuthError] = useState('')

  const [tab, setTab] = useState('udhar') // udhar | groups | friends
  const [entries, setEntries] = useState([])
  const [form, setForm] = useState({ personName: '', phone: '', amount: '', note: '', dueDate: '' })

  const [groups, setGroups] = useState([])
  const [groupForm, setGroupForm] = useState({ name: '', membersCsv: '' })
  const [groupSummary, setGroupSummary] = useState(null)
  const [expForm, setExpForm] = useState({
    id: null,
    description: '',
    amount: '',
    paidBy: '',
    splitType: 'EQUAL',
    category: 'General',
    expenseDate: new Date().toISOString().slice(0, 10),
    recurring: 'NONE',
  })
  const [customShares, setCustomShares] = useState({})
  const [expSearch, setExpSearch] = useState('')
  const [simplifyOn, setSimplifyOn] = useState(true)

  const [friends, setFriends] = useState([])
  const [friendForm, setFriendForm] = useState({ friendName: '', friendEmail: '' })
  const [activeFriend, setActiveFriend] = useState(null)
  const [chatMessages, setChatMessages] = useState([])
  const [chatInput, setChatInput] = useState('')
  const [swStatus, setSwStatus] = useState({ configured: false, redirectUri: '' })
  const [showSwModal, setShowSwModal] = useState(false)
  const [swBanner, setSwBanner] = useState('')

  const loadEntries = async (userId) => {
    const res = await fetch(`${API}/ledger?userId=${userId}`)
    if (res.ok) setEntries(await res.json())
  }

  const loadGroups = async (userId) => {
    const res = await fetch(`${API}/groups?userId=${userId}`)
    if (res.ok) setGroups(await res.json())
  }

  const loadFriends = async (userId) => {
    const res = await fetch(`${API}/friends?userId=${userId}`)
    if (res.ok) setFriends(await res.json())
  }

  const loadGroupSummary = async (groupId) => {
    const res = await fetch(`${API}/groups/${groupId}/summary`)
    if (res.ok) {
      const data = await res.json()
      setGroupSummary(data)
      if (data.members.length > 0 && !expForm.paidBy) {
        setExpForm((f) => ({ ...f, paidBy: data.members[0] }))
      }
    }
  }

  const getActiveChannelKey = () => {
    if (tab === 'friends' && activeFriend && user) {
      const pair = [user.email.toLowerCase(), activeFriend.friendEmail.toLowerCase()].sort()
      return `direct:${pair[0]}|${pair[1]}`
    }
    if (tab === 'groups' && groupSummary) {
      return `group:${groupSummary.group.id}`
    }
    return null
  }

  const loadChat = async (channelKey) => {
    if (!channelKey) return
    const res = await fetch(`${API}/chat?channelKey=${encodeURIComponent(channelKey)}`)
    if (res.ok) setChatMessages(await res.json())
  }

  useEffect(() => {
    fetch(`${API}/splitwise/status`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setSwStatus(d))
      .catch(() => {})

    const params = new URLSearchParams(window.location.search)
    if (params.get('splitwise') === 'imported') {
      setSwBanner('Splitwise friends, groups, and expenses imported!')
      window.history.replaceState({}, '', '/')
    } else if (params.get('splitwise') === 'error') {
      setSwBanner('Splitwise login failed. Please try again.')
      window.history.replaceState({}, '', '/')
    }
  }, [])

  useEffect(() => {
    if (user) {
      loadEntries(user.id)
      loadGroups(user.id)
      loadFriends(user.id)
    }
  }, [user])

  const connectSplitwise = async () => {
    if (!swStatus.configured) {
      setShowSwModal(true)
      return
    }
    const res = await fetch(`${API}/splitwise/auth-url?userId=${user.id}`)
    if (res.ok) {
      const { url } = await res.json()
      window.location.href = url
    }
  }

  useEffect(() => {
    const channelKey = getActiveChannelKey()
    if (!channelKey) {
      setChatMessages([])
      return
    }
    loadChat(channelKey)
    const timer = setInterval(() => loadChat(channelKey), 3000)
    return () => clearInterval(timer)
  }, [tab, activeFriend, groupSummary?.group?.id])

  const handleAuth = async (e) => {
    e.preventDefault()
    setAuthError('')
    const res = await fetch(`${API}/auth/${authMode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(authForm),
    })
    const data = await res.json()
    if (!res.ok) {
      setAuthError(data.error || 'Authentication failed')
      return
    }
    localStorage.setItem('udhar_user', JSON.stringify(data))
    setUser(data)
  }

  const logout = () => {
    localStorage.removeItem('udhar_user')
    setUser(null)
    setEntries([])
    setGroups([])
    setFriends([])
    setGroupSummary(null)
    setActiveFriend(null)
  }

  const addEntry = async (e) => {
    e.preventDefault()
    const res = await fetch(`${API}/ledger`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...form,
        userId: user.id,
        amount: Number(form.amount || 0),
        paidAmount: 0,
      }),
    })
    if (res.ok) {
      setForm({ personName: '', phone: '', amount: '', note: '', dueDate: '' })
      loadEntries(user.id)
    }
  }

  const logRepayment = async (id, remaining) => {
    const raw = prompt(`Enter repayment amount (Remaining: ₹${remaining}):`, remaining)
    if (!raw || Number(raw) <= 0) return
    const res = await fetch(`${API}/ledger/${id}/repay`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: Number(raw) }),
    })
    if (res.ok) loadEntries(user.id)
  }

  const deleteEntry = async (id) => {
    await fetch(`${API}/ledger/${id}`, { method: 'DELETE' })
    loadEntries(user.id)
  }

  const handleSplitwiseCSV = (file) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = async (ev) => {
      const lines = ev.target.result.split(/\r?\n/).filter((l) => l.trim())
      if (lines.length < 2) return
      const imported = []
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim())
        if (cols.length < 4) continue
        const desc = cols[1] || 'Splitwise Import'
        const cost = Math.abs(parseFloat(cols[3]))
        if (!isNaN(cost) && cost > 0) {
          imported.push({
            userId: user.id,
            personName: cols[2] || 'Splitwise Contact',
            amount: cost,
            paidAmount: 0,
            note: `Splitwise: ${desc}`,
          })
        }
      }
      if (imported.length > 0) {
        await fetch(`${API}/ledger/import`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(imported),
        })
        loadEntries(user.id)
      }
    }
    reader.readAsText(file)
  }

  const createGroup = async (e) => {
    e.preventDefault()
    const res = await fetch(`${API}/groups`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...groupForm, userId: user.id }),
    })
    if (res.ok) {
      const created = await res.json()
      setGroupForm({ name: '', membersCsv: '' })
      loadGroups(user.id)
      loadGroupSummary(created.id)
    }
  }

  const addGroupExpense = async (e) => {
    e.preventDefault()
    const total = Number(expForm.amount || 0)
    if (!total || !groupSummary) return
    const members = groupSummary.members
    let shares = {}
    if (expForm.splitType === 'EQUAL') {
      const each = Number((total / members.length).toFixed(2))
      members.forEach((m) => (shares[m] = each))
    } else if (expForm.splitType === 'EXACT') {
      members.forEach((m) => (shares[m] = Number(customShares[m] || 0)))
    } else if (expForm.splitType === 'PERCENT') {
      members.forEach((m) => (shares[m] = Number(((total * Number(customShares[m] || 0)) / 100).toFixed(2))))
    } else if (expForm.splitType === 'SHARES') {
      const totalShares = members.reduce((s, m) => s + Number(customShares[m] || 0), 0) || 1
      members.forEach((m) => (shares[m] = Number(((total * Number(customShares[m] || 0)) / totalShares).toFixed(2))))
    }

    const url = expForm.id
      ? `${API}/groups/expenses/${expForm.id}`
      : `${API}/groups/${groupSummary.group.id}/expenses`
    const res = await fetch(url, {
      method: expForm.id ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        description: expForm.description,
        amount: total,
        paidBy: expForm.paidBy || members[0],
        splitType: expForm.splitType,
        category: expForm.category,
        expenseDate: expForm.expenseDate,
        recurring: expForm.recurring,
        sharesJson: JSON.stringify(shares),
        isSettlement: false,
      }),
    })
    if (res.ok) {
      setExpForm({
        id: null,
        description: '',
        amount: '',
        paidBy: members[0] || '',
        splitType: 'EQUAL',
        category: 'General',
        expenseDate: new Date().toISOString().slice(0, 10),
        recurring: 'NONE',
      })
      setCustomShares({})
      loadGroupSummary(groupSummary.group.id)
    }
  }

  const startEditExpense = (exp) => {
    setExpForm({
      id: exp.id,
      description: exp.description,
      amount: exp.amount,
      paidBy: exp.paidBy,
      splitType: exp.splitType === 'SETTLEMENT' ? 'EQUAL' : exp.splitType,
      category: exp.category || 'General',
      expenseDate: exp.expenseDate || new Date().toISOString().slice(0, 10),
      recurring: exp.recurring || 'NONE',
    })
    try {
      if (exp.sharesJson) setCustomShares(JSON.parse(exp.sharesJson))
    } catch {
      setCustomShares({})
    }
  }

  const addGroupMember = async () => {
    const name = prompt('Enter new member name:')
    if (!name || !name.trim() || !groupSummary) return
    const updatedCsv = `${groupSummary.group.membersCsv}, ${name.trim()}`
    const res = await fetch(`${API}/groups/${groupSummary.group.id}/members`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ membersCsv: updatedCsv }),
    })
    if (res.ok) loadGroupSummary(groupSummary.group.id)
  }

  const settleTransfer = async (transfer) => {
    const shares = { [transfer.to]: Number(transfer.amount) }
    await fetch(`${API}/groups/${groupSummary.group.id}/expenses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        description: `Settlement: ${transfer.from} → ${transfer.to}`,
        amount: Number(transfer.amount),
        paidBy: transfer.from,
        splitType: 'SETTLEMENT',
        sharesJson: JSON.stringify(shares),
        isSettlement: true,
      }),
    })
    loadGroupSummary(groupSummary.group.id)
  }

  const deleteGroupExpense = async (expenseId) => {
    await fetch(`${API}/groups/expenses/${expenseId}`, { method: 'DELETE' })
    loadGroupSummary(groupSummary.group.id)
  }

  const addFriend = async (e) => {
    e.preventDefault()
    const res = await fetch(`${API}/friends`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...friendForm, userId: user.id }),
    })
    if (res.ok) {
      const created = await res.json()
      setFriendForm({ friendName: '', friendEmail: '' })
      loadFriends(user.id)
      setActiveFriend(created)
    }
  }

  const sendMessage = async (e) => {
    e.preventDefault()
    const channelKey = getActiveChannelKey()
    if (!channelKey || !chatInput.trim()) return
    const res = await fetch(`${API}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        channelKey,
        senderName: user.name,
        senderEmail: user.email,
        content: chatInput.trim(),
      }),
    })
    if (res.ok) {
      setChatInput('')
      loadChat(channelKey)
    }
  }

  const exportGroupCSV = () => {
    if (!groupSummary) return
    const rows = [['Date', 'Description', 'Paid By', 'Amount', 'Type']]
    groupSummary.expenses.forEach((e) => {
      rows.push([e.createdAt, `"${e.description}"`, e.paidBy, e.amount, e.splitType])
    })
    const csv = rows.map((r) => r.join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${groupSummary.group.name.replace(/\s+/g, '_')}_expenses.csv`
    a.click()
  }

  const whatsappLink = (name, amount, note, phone) => {
    const msg = encodeURIComponent(
      `Hi ${name}, just a quick reminder about ₹${Number(amount).toLocaleString()} pending${note ? ` (${note})` : ''}. Thanks!`
    )
    const cleanPhone = (phone || '').replace(/\D/g, '')
    return cleanPhone ? `https://wa.me/${cleanPhone}?text=${msg}` : `https://wa.me/?text=${msg}`
  }

  const inputCls =
    'w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none transition'

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 p-4">
        <div className="w-full max-w-md bg-white/95 backdrop-blur p-8 rounded-3xl shadow-2xl border border-white/20 space-y-6">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center text-white font-bold text-lg shadow-lg shadow-indigo-500/30">
              U
            </div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">UdharBook</h1>
              <p className="text-xs text-slate-500">Smart Lending, Splitwise Groups &amp; Live Chat</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl text-sm">
            <button
              onClick={() => { setAuthMode('login'); setAuthError('') }}
              className={`py-2 rounded-lg font-medium transition ${
                authMode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Sign In
            </button>
            <button
              onClick={() => { setAuthMode('signup'); setAuthError('') }}
              className={`py-2 rounded-lg font-medium transition ${
                authMode === 'signup' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleAuth} className="space-y-3.5">
            {authMode === 'signup' && (
              <input
                required
                placeholder="Full Name"
                className={inputCls}
                value={authForm.name}
                onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
              />
            )}
            <input
              required
              type="email"
              placeholder="Email address"
              className={inputCls}
              value={authForm.email}
              onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
            />
            <input
              required
              type="password"
              placeholder="Password"
              className={inputCls}
              value={authForm.password}
              onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
            />
            {authError && (
              <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{authError}</p>
            )}
            <button className="w-full bg-gradient-to-r from-indigo-600 to-violet-600 text-white py-2.5 rounded-xl text-sm font-semibold shadow-md shadow-indigo-500/25 hover:opacity-95 transition">
              {authMode === 'login' ? 'Sign In to UdharBook' : 'Get Started Free'}
            </button>
          </form>
        </div>
      </div>
    )
  }

  const totalLent = entries.reduce((s, e) => s + Number(e.amount || 0), 0)
  const totalPaid = entries.reduce((s, e) => s + Number(e.paidAmount || 0), 0)
  const totalPending = Math.max(0, totalLent - totalPaid)

  const renderChatBox = (title) => (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
      <div className="px-5 py-3.5 border-b bg-slate-50/60 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          <h3 className="font-semibold text-sm text-slate-800">{title}</h3>
        </div>
        <span className="text-[11px] text-slate-400">Auto-syncs every 3s</span>
      </div>
      <div className="h-64 overflow-y-auto space-y-3 p-4 bg-slate-50/40">
        {chatMessages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-slate-400">
            No messages yet. Start the conversation!
          </div>
        ) : (
          chatMessages.map((m) => {
            const isMe = m.senderEmail?.toLowerCase() === user.email?.toLowerCase()
            return (
              <div key={m.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                <span className="text-[11px] text-slate-400 mb-1 px-1">{m.senderName}</span>
                <div
                  className={`px-3.5 py-2 rounded-2xl text-sm max-w-xs shadow-xs ${
                    isMe
                      ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white rounded-br-sm'
                      : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                  }`}
                >
                  {m.content}
                </div>
              </div>
            )
          })
        )}
      </div>
      <form onSubmit={sendMessage} className="p-3 border-t bg-white flex gap-2">
        <input
          placeholder="Type a message..."
          className={inputCls}
          value={chatInput}
          onChange={(e) => setChatInput(e.target.value)}
        />
        <button className="px-5 py-2 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 transition shadow-sm">
          Send
        </button>
      </form>
    </div>
  )

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Sticky Modern Navbar */}
      <nav className="sticky top-0 z-20 bg-white/80 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center text-white font-bold shadow-sm">
              U
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900 leading-none">UdharBook</h1>
              <p className="text-xs text-slate-500 mt-0.5">{user.name} • {user.email}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex bg-slate-100 p-1 rounded-xl">
              {[
                { id: 'udhar', label: '1-on-1 Udhar' },
                { id: 'groups', label: 'Groups (Splitwise)' },
                { id: 'friends', label: 'Friends & Chat' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`text-xs px-3.5 py-1.5 rounded-lg font-medium transition ${
                    tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <button
              onClick={connectSplitwise}
              className="text-xs px-3.5 py-2 rounded-xl bg-emerald-600 text-white font-semibold hover:bg-emerald-700 transition shadow-sm"
            >
              Connect Splitwise
            </button>
            <label className="cursor-pointer text-xs px-3.5 py-2 rounded-xl bg-indigo-50 text-indigo-700 font-semibold hover:bg-indigo-100 transition">
              + Import CSV
              <input type="file" accept=".csv" className="hidden" onChange={(e) => handleSplitwiseCSV(e.target.files[0])} />
            </label>
            <button
              onClick={logout}
              className="text-xs px-3 py-2 rounded-xl text-rose-600 font-medium hover:bg-rose-50 transition"
            >
              Logout
            </button>
          </div>
        </div>
      </nav>

      <main className="max-w-6xl mx-auto p-6 space-y-6">
        {swBanner && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-sm flex justify-between items-center">
            <span>{swBanner}</span>
            <button onClick={() => setSwBanner('')} className="text-xs font-semibold hover:underline">Dismiss</button>
          </div>
        )}

        {showSwModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border">
              <div className="flex justify-between items-center">
                <h3 className="font-bold text-lg">Connect Splitwise OAuth</h3>
                <button onClick={() => setShowSwModal(false)} className="text-slate-400 hover:text-slate-700 text-sm">✕</button>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                To import Splitwise by logging in directly, register a free app at{' '}
                <a href="https://secure.splitwise.com/apps" target="_blank" rel="noreferrer" className="text-indigo-600 underline">
                  secure.splitwise.com/apps
                </a>{' '}
                and set these environment variables on your backend:
              </p>
              <div className="bg-slate-900 text-slate-100 p-3 rounded-xl text-xs space-y-1 font-mono overflow-x-auto">
                <div>SPLITWISE_CLIENT_ID=&lt;your_consumer_key&gt;</div>
                <div>SPLITWISE_CLIENT_SECRET=&lt;your_consumer_secret&gt;</div>
                <div>SPLITWISE_REDIRECT_URI={swStatus.redirectUri || 'http://localhost:8080/api/splitwise/callback'}</div>
              </div>
              <p className="text-xs text-slate-500">
                Or use <strong>+ Import CSV</strong> in the top bar right now without any setup.
              </p>
              <button
                onClick={() => setShowSwModal(false)}
                className="w-full py-2 rounded-xl bg-slate-900 text-white text-sm font-medium"
              >
                Got it
              </button>
            </div>
          </div>
        )}
        {/* TAB 1: 1-ON-1 UDHAR */}
        {tab === 'udhar' && (
          <>
            <div className="grid sm:grid-cols-3 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
                <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Total Lent</span>
                <div className="text-2xl font-extrabold text-slate-900 mt-1">₹{totalLent.toLocaleString()}</div>
              </div>
              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
                <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Recovered</span>
                <div className="text-2xl font-extrabold text-emerald-600 mt-1">₹{totalPaid.toLocaleString()}</div>
              </div>
              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
                <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Pending</span>
                <div className="text-2xl font-extrabold text-amber-600 mt-1">₹{totalPending.toLocaleString()}</div>
              </div>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              <form onSubmit={addEntry} className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80 space-y-3.5 h-fit">
                <h2 className="font-bold text-base text-slate-900">Add New Udhar</h2>
                <input
                  required
                  placeholder="Person Name"
                  className={inputCls}
                  value={form.personName}
                  onChange={(e) => setForm({ ...form, personName: e.target.value })}
                />
                <input
                  placeholder="WhatsApp Phone (e.g. 919876543210)"
                  className={inputCls}
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
                <input
                  required
                  type="number"
                  placeholder="Amount (₹)"
                  className={inputCls}
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                />
                <input
                  placeholder="Note (e.g. Goa trip / Rent)"
                  className={inputCls}
                  value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                />
                <input
                  type="date"
                  className={inputCls}
                  value={form.dueDate}
                  onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                />
                <button className="w-full bg-slate-900 text-white py-2.5 rounded-xl text-sm font-semibold hover:bg-slate-800 transition shadow-sm">
                  Save Entry
                </button>
              </form>

              <div className="md:col-span-2 bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-bold text-base text-slate-900">Who Owes You</h2>
                  <span className="text-xs text-slate-400">{entries.length} entries</span>
                </div>
                {entries.length === 0 ? (
                  <div className="py-12 text-center text-sm text-slate-400">
                    No entries yet. Add one on the left or import a Splitwise CSV!
                  </div>
                ) : (
                  <div className="space-y-3">
                    {entries.map((entry) => {
                      const remaining = Math.max(0, Number(entry.amount) - Number(entry.paidAmount))
                      const settled = remaining === 0
                      return (
                        <div
                          key={entry.id}
                          className="p-4 border border-slate-200/80 rounded-2xl flex flex-wrap items-center justify-between gap-3 hover:border-slate-300 transition"
                        >
                          <div className="flex items-center gap-3.5">
                            <div className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-700 font-bold text-xs flex items-center justify-center">
                              {initials(entry.personName)}
                            </div>
                            <div>
                              <div className="font-semibold text-sm text-slate-900 flex items-center gap-2">
                                {entry.personName}
                                {settled && (
                                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-medium">
                                    Settled
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-slate-500">
                                {entry.note || 'Personal'} {entry.dueDate ? `• Due ${entry.dueDate}` : ''}
                              </div>
                              <div className="text-xs mt-1 text-slate-600">
                                Total ₹{Number(entry.amount).toLocaleString()} • Paid ₹{Number(entry.paidAmount).toLocaleString()} •{' '}
                                <strong className="text-amber-700">Remaining ₹{remaining.toLocaleString()}</strong>
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {!settled && (
                              <>
                                <button
                                  onClick={() => logRepayment(entry.id, remaining)}
                                  className="text-xs px-3 py-1.5 rounded-xl bg-slate-900 text-white font-medium hover:bg-slate-800 transition"
                                >
                                  + Repayment
                                </button>
                                <a
                                  href={whatsappLink(entry.personName, remaining, entry.note, entry.phone)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-xs px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-medium hover:bg-emerald-700 transition"
                                >
                                  WhatsApp
                                </a>
                              </>
                            )}
                            <button
                              onClick={() => deleteEntry(entry.id)}
                              className="text-xs px-2.5 py-1.5 rounded-xl text-rose-600 hover:bg-rose-50 transition"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {/* TAB 2: SPLITWISE GROUPS + GROUP CHAT */}
        {tab === 'groups' && (
          <div className="grid md:grid-cols-3 gap-6">
            <div className="space-y-4">
              <form onSubmit={createGroup} className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200/80 space-y-3">
                <h2 className="font-bold text-base">Create Group</h2>
                <input
                  required
                  placeholder="Group Name (e.g. Goa Trip)"
                  className={inputCls}
                  value={groupForm.name}
                  onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })}
                />
                <input
                  required
                  placeholder="Members (Snehal, Rahul, Priya)"
                  className={inputCls}
                  value={groupForm.membersCsv}
                  onChange={(e) => setGroupForm({ ...groupForm, membersCsv: e.target.value })}
                />
                <button className="w-full bg-slate-900 text-white py-2.5 rounded-xl text-sm font-semibold hover:bg-slate-800 transition">
                  Create Group
                </button>
              </form>

              <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200/80 space-y-2.5">
                <h3 className="font-semibold text-xs uppercase tracking-wider text-slate-400">Your Groups</h3>
                {groups.length === 0 ? (
                  <p className="text-xs text-slate-400">No groups yet.</p>
                ) : (
                  groups.map((g) => (
                    <button
                      key={g.id}
                      onClick={() => loadGroupSummary(g.id)}
                      className={`w-full text-left p-3 rounded-xl border text-sm transition ${
                        groupSummary?.group?.id === g.id
                          ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                          : 'bg-slate-50/50 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div className="font-semibold">{g.name}</div>
                      <div className="text-xs opacity-75 truncate">{g.membersCsv}</div>
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="md:col-span-2 space-y-6">
              {!groupSummary ? (
                <div className="bg-white p-12 rounded-2xl border border-slate-200/80 text-center text-sm text-slate-400">
                  Select or create a group to split expenses, simplify debts, and chat.
                </div>
              ) : (
                <>
                  <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-3">
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <div>
                        <h2 className="text-xl font-bold text-slate-900">{groupSummary.group.name}</h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Members: {groupSummary.members.join(', ')} • Total Spend: ₹
                          {groupSummary.expenses
                            .filter((e) => !e.isSettlement)
                            .reduce((s, e) => s + Number(e.amount || 0), 0)
                            .toLocaleString()}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={addGroupMember}
                          className="text-xs px-3 py-2 rounded-xl border border-slate-200 bg-white font-medium hover:bg-slate-50 transition"
                        >
                          + Member
                        </button>
                        <button
                          onClick={exportGroupCSV}
                          className="text-xs px-3.5 py-2 rounded-xl border border-slate-200 bg-white font-medium hover:bg-slate-50 transition"
                        >
                          Export CSV
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-2 border-t">
                      {Object.entries(groupSummary.netBalances || {}).map(([member, bal]) => {
                        const n = Number(bal)
                        return (
                          <span
                            key={member}
                            className={`text-xs px-2.5 py-1 rounded-lg font-medium ${
                              n > 0.01
                                ? 'bg-emerald-50 text-emerald-700'
                                : n < -0.01
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {member}: {n >= 0 ? `+₹${n.toLocaleString()}` : `-₹${Math.abs(n).toLocaleString()}`}
                          </span>
                        )
                      })}
                    </div>
                  </div>

                  <form onSubmit={addGroupExpense} className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-3">
                    <div className="flex justify-between items-center">
                      <h3 className="font-bold text-sm text-slate-900">
                        {expForm.id ? 'Edit Expense' : 'Add Group Expense'}
                      </h3>
                      {expForm.id && (
                        <button
                          type="button"
                          onClick={() => setExpForm({ ...expForm, id: null, description: '', amount: '' })}
                          className="text-xs text-slate-500 hover:underline"
                        >
                          Cancel Edit
                        </button>
                      )}
                    </div>
                    <div className="grid sm:grid-cols-3 gap-2.5">
                      <input
                        required
                        placeholder="Description (e.g. Dinner, Cab)"
                        className={inputCls}
                        value={expForm.description}
                        onChange={(e) => setExpForm({ ...expForm, description: e.target.value })}
                      />
                      <input
                        required
                        type="number"
                        placeholder="Amount (₹)"
                        className={inputCls}
                        value={expForm.amount}
                        onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })}
                      />
                      <select
                        className={inputCls}
                        value={expForm.category}
                        onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}
                      >
                        {['General', 'Food', 'Travel', 'Rent', 'Utilities', 'Entertainment'].map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                      <select
                        className={inputCls}
                        value={expForm.paidBy}
                        onChange={(e) => setExpForm({ ...expForm, paidBy: e.target.value })}
                      >
                        {groupSummary.members.map((m) => (
                          <option key={m} value={m}>Paid by {m}</option>
                        ))}
                      </select>
                      <select
                        className={inputCls}
                        value={expForm.splitType}
                        onChange={(e) => setExpForm({ ...expForm, splitType: e.target.value })}
                      >
                        <option value="EQUAL">Split Equally</option>
                        <option value="EXACT">Exact Amounts (₹)</option>
                        <option value="PERCENT">By Percentage (%)</option>
                        <option value="SHARES">By Shares (e.g. 2x, 1x)</option>
                      </select>
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          type="date"
                          className={inputCls}
                          value={expForm.expenseDate}
                          onChange={(e) => setExpForm({ ...expForm, expenseDate: e.target.value })}
                        />
                        <select
                          className={inputCls}
                          value={expForm.recurring}
                          onChange={(e) => setExpForm({ ...expForm, recurring: e.target.value })}
                        >
                          <option value="NONE">One-time</option>
                          <option value="WEEKLY">Weekly</option>
                          <option value="MONTHLY">Monthly</option>
                        </select>
                      </div>
                    </div>

                    {expForm.splitType !== 'EQUAL' && (
                      <div className="grid sm:grid-cols-3 gap-2 pt-2 border-t">
                        {groupSummary.members.map((m) => (
                          <input
                            key={m}
                            type="number"
                            placeholder={`${m} (${
                              expForm.splitType === 'PERCENT' ? '%' : expForm.splitType === 'SHARES' ? 'shares' : '₹'
                            })`}
                            className={inputCls}
                            value={customShares[m] || ''}
                            onChange={(e) => setCustomShares({ ...customShares, [m]: e.target.value })}
                          />
                        ))}
                      </div>
                    )}

                    <button className="w-full bg-indigo-600 text-white py-2.5 rounded-xl text-sm font-semibold hover:bg-indigo-700 transition">
                      {expForm.id ? 'Update Expense' : '+ Add Expense'}
                    </button>
                  </form>

                  <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-3">
                    <div className="flex justify-between items-center">
                      <h3 className="font-bold text-sm text-slate-900">
                        {simplifyOn ? 'Simplified Balances (Min Transfers)' : 'Member Net Balances'}
                      </h3>
                      <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={simplifyOn}
                          onChange={(e) => setSimplifyOn(e.target.checked)}
                        />
                        Simplify Debts
                      </label>
                    </div>
                    {groupSummary.simplifiedDebts.length === 0 ? (
                      <p className="text-sm text-emerald-600 font-medium">All settled up!</p>
                    ) : (
                      <div className="space-y-2">
                        {groupSummary.simplifiedDebts.map((t, idx) => (
                          <div key={idx} className="flex flex-wrap items-center justify-between gap-2 p-3.5 border border-slate-200/80 rounded-xl text-sm">
                            <span>
                              <strong>{t.from}</strong> owes <strong>{t.to}</strong>{' '}
                              <span className="font-bold text-amber-700">₹{Number(t.amount).toLocaleString()}</span>
                            </span>
                            <div className="flex gap-2">
                              <button
                                onClick={() => settleTransfer(t)}
                                className="text-xs px-3 py-1.5 rounded-xl bg-slate-900 text-white font-medium hover:bg-slate-800 transition"
                              >
                                Settle Up
                              </button>
                              <a
                                href={whatsappLink(t.from, t.amount, groupSummary.group.name)}
                                target="_blank"
                                rel="noreferrer"
                                className="text-xs px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-medium hover:bg-emerald-700 transition"
                              >
                                WhatsApp
                              </a>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {renderChatBox(`Group Chat — ${groupSummary.group.name}`)}

                  <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-3">
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <h3 className="font-bold text-sm text-slate-900">Recent Activity</h3>
                      <input
                        placeholder="Search expenses or category..."
                        className="border border-slate-200 rounded-lg px-3 py-1 text-xs"
                        value={expSearch}
                        onChange={(e) => setExpSearch(e.target.value)}
                      />
                    </div>
                    {groupSummary.expenses.length === 0 ? (
                      <p className="text-xs text-slate-400">No expenses yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {groupSummary.expenses
                          .filter(
                            (exp) =>
                              !expSearch ||
                              exp.description.toLowerCase().includes(expSearch.toLowerCase()) ||
                              (exp.category || '').toLowerCase().includes(expSearch.toLowerCase())
                          )
                          .map((exp) => (
                            <div key={exp.id} className="flex justify-between items-center p-3 border border-slate-200/80 rounded-xl text-sm">
                              <div>
                                <div className="font-medium text-slate-900 flex items-center gap-2">
                                  {exp.description}
                                  {exp.category && (
                                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                                      {exp.category}
                                    </span>
                                  )}
                                  {exp.recurring && exp.recurring !== 'NONE' && (
                                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                                      {exp.recurring}
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-slate-500">
                                  {exp.paidBy} paid ₹{Number(exp.amount).toLocaleString()} • {exp.splitType}{' '}
                                  {exp.expenseDate ? `• ${exp.expenseDate}` : ''}
                                </div>
                              </div>
                              <div className="flex gap-3">
                                {!exp.isSettlement && (
                                  <button
                                    onClick={() => startEditExpense(exp)}
                                    className="text-xs text-indigo-600 hover:underline"
                                  >
                                    Edit
                                  </button>
                                )}
                                <button
                                  onClick={() => deleteGroupExpense(exp.id)}
                                  className="text-xs text-rose-600 hover:underline"
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: FRIENDS & 1-ON-1 CHAT */}
        {tab === 'friends' && (
          <div className="grid md:grid-cols-3 gap-6">
            <div className="space-y-4">
              <form onSubmit={addFriend} className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200/80 space-y-3">
                <h2 className="font-bold text-base">Add Friend</h2>
                <input
                  required
                  placeholder="Friend Name"
                  className={inputCls}
                  value={friendForm.friendName}
                  onChange={(e) => setFriendForm({ ...friendForm, friendName: e.target.value })}
                />
                <input
                  required
                  type="email"
                  placeholder="Friend Email"
                  className={inputCls}
                  value={friendForm.friendEmail}
                  onChange={(e) => setFriendForm({ ...friendForm, friendEmail: e.target.value })}
                />
                <button className="w-full bg-slate-900 text-white py-2.5 rounded-xl text-sm font-semibold hover:bg-slate-800 transition">
                  + Add Friend
                </button>
              </form>

              <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200/80 space-y-2.5">
                <h3 className="font-semibold text-xs uppercase tracking-wider text-slate-400">Friends</h3>
                {friends.length === 0 ? (
                  <p className="text-xs text-slate-400">No friends added yet.</p>
                ) : (
                  friends.map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setActiveFriend(f)}
                      className={`w-full text-left p-3 rounded-xl border text-sm flex items-center gap-3 transition ${
                        activeFriend?.id === f.id
                          ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                          : 'bg-slate-50/50 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div
                        className={`h-8 w-8 rounded-lg text-xs font-bold flex items-center justify-center ${
                          activeFriend?.id === f.id ? 'bg-white/20 text-white' : 'bg-indigo-100 text-indigo-700'
                        }`}
                      >
                        {initials(f.friendName)}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{f.friendName}</div>
                        <div className="text-xs opacity-75 truncate">{f.friendEmail}</div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="md:col-span-2">
              {!activeFriend ? (
                <div className="bg-white p-12 rounded-2xl border border-slate-200/80 text-center text-sm text-slate-400">
                  Select or add a friend to start a 1-on-1 chat.
                </div>
              ) : (
                renderChatBox(`1-on-1 Chat with ${activeFriend.friendName}`)
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
