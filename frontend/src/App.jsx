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

  // Splitwise navigation: dashboard | activity | all | group | friend
  const [nav, setNav] = useState('dashboard')
  const [entries, setEntries] = useState([])
  const [groups, setGroups] = useState([])
  const [friends, setFriends] = useState([])

  const [groupSummary, setGroupSummary] = useState(null)
  const [activeFriend, setActiveFriend] = useState(null)
  const [chatMessages, setChatMessages] = useState([])
  const [chatInput, setChatInput] = useState('')
  const [importBanner, setImportBanner] = useState('')
  const [expSearch, setExpSearch] = useState('')

  // Modals
  const [showExpenseModal, setShowExpenseModal] = useState(false)
  const [showGroupModal, setShowGroupModal] = useState(false)
  const [showFriendModal, setShowFriendModal] = useState(false)
  const [showUdharModal, setShowUdharModal] = useState(false)

  const [udharForm, setUdharForm] = useState({ personName: '', phone: '', amount: '', note: '', dueDate: '' })
  const [groupForm, setGroupForm] = useState({ name: '', membersCsv: '' })
  const [friendForm, setFriendForm] = useState({ friendName: '', friendEmail: '' })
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
    if (nav === 'friend' && activeFriend && user) {
      const pair = [user.email.toLowerCase(), activeFriend.friendEmail.toLowerCase()].sort()
      return `direct:${pair[0]}|${pair[1]}`
    }
    if (nav === 'group' && groupSummary) {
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
    if (user) {
      loadEntries(user.id)
      loadGroups(user.id)
      loadFriends(user.id)
    }
  }, [user])

  useEffect(() => {
    const channelKey = getActiveChannelKey()
    if (!channelKey) {
      setChatMessages([])
      return
    }
    loadChat(channelKey)
    const timer = setInterval(() => loadChat(channelKey), 3000)
    return () => clearInterval(timer)
  }, [nav, activeFriend, groupSummary?.group?.id])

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

  const addUdhar = async (e) => {
    e.preventDefault()
    const res = await fetch(`${API}/ledger`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...udharForm,
        userId: user.id,
        amount: Number(udharForm.amount || 0),
        paidAmount: 0,
      }),
    })
    if (res.ok) {
      setUdharForm({ personName: '', phone: '', amount: '', note: '', dueDate: '' })
      setShowUdharModal(false)
      loadEntries(user.id)
    }
  }

  const logRepayment = async (id, remaining) => {
    const raw = prompt(`Settle amount (Remaining: ₹${remaining}):`, remaining)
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
      const headers = lines[0].split(',').map((h) => h.replace(/^"|"$/g, '').trim())

      if (headers.length >= 6 && headers[0].toLowerCase() === 'date' && headers[3].toLowerCase() === 'cost') {
        const members = headers.slice(5).filter(Boolean)
        const groupName = file.name.replace(/\.csv$/i, '').replace(/[_-]+/g, ' ') || 'Splitwise Import'
        const gRes = await fetch(`${API}/groups`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: user.id, name: groupName, membersCsv: members.join(', ') }),
        })
        if (!gRes.ok) return
        const createdGroup = await gRes.json()

        let count = 0
        for (let i = 1; i < lines.length; i++) {
          const cols = lines[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim())
          if (cols.length < 5) continue
          const cost = Math.abs(parseFloat(cols[3]))
          if (isNaN(cost) || cost <= 0) continue

          let paidBy = members[0] || user.name
          const shares = {}
          members.forEach((m, idx) => {
            const val = parseFloat(cols[5 + idx] || '0') || 0
            if (val > 0) {
              paidBy = m
              shares[m] = Number((cost - val).toFixed(2))
            } else if (val < 0) {
              shares[m] = Number(Math.abs(val).toFixed(2))
            } else {
              shares[m] = 0
            }
          })

          await fetch(`${API}/groups/${createdGroup.id}/expenses`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              description: cols[1] || 'Expense',
              category: cols[2] || 'General',
              expenseDate: cols[0] || '',
              amount: cost,
              paidBy,
              splitType: 'EXACT',
              sharesJson: JSON.stringify(shares),
              isSettlement: false,
            }),
          })
          count++
        }
        await loadGroups(user.id)
        await loadGroupSummary(createdGroup.id)
        setNav('group')
        setImportBanner(`Imported ${count} expenses into group "${groupName}"!`)
        return
      }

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
        setImportBanner(`Imported ${imported.length} entries!`)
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
      setShowGroupModal(false)
      loadGroups(user.id)
      await loadGroupSummary(created.id)
      setNav('group')
    }
  }

  const saveGroupExpense = async (e) => {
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
      setShowExpenseModal(false)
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
    setShowExpenseModal(true)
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
      setShowFriendModal(false)
      loadFriends(user.id)
      setActiveFriend(created)
      setNav('friend')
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
    const rows = [['Date', 'Description', 'Category', 'Paid By', 'Amount', 'Type']]
    groupSummary.expenses.forEach((e) => {
      rows.push([e.expenseDate || e.createdAt, `"${e.description}"`, e.category || 'General', e.paidBy, e.amount, e.splitType])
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

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f6f6f6] p-4">
        <div className="w-full max-w-md bg-white p-8 rounded-lg shadow-md border border-slate-200 space-y-5">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded bg-[#1cc29f] flex items-center justify-center text-white font-extrabold text-xl">
              U
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-800">UdharBook</h1>
              <p className="text-xs text-slate-500">Split expenses with friends &amp; groups</p>
            </div>
          </div>

          <div className="flex border-b text-sm">
            <button
              onClick={() => { setAuthMode('login'); setAuthError('') }}
              className={`flex-1 py-2 font-semibold border-b-2 ${
                authMode === 'login' ? 'border-[#1cc29f] text-[#1cc29f]' : 'border-transparent text-slate-500'
              }`}
            >
              Log in
            </button>
            <button
              onClick={() => { setAuthMode('signup'); setAuthError('') }}
              className={`flex-1 py-2 font-semibold border-b-2 ${
                authMode === 'signup' ? 'border-[#1cc29f] text-[#1cc29f]' : 'border-transparent text-slate-500'
              }`}
            >
              Sign up
            </button>
          </div>

          <form onSubmit={handleAuth} className="space-y-3">
            {authMode === 'signup' && (
              <input
                required
                placeholder="Hi there! My name is..."
                className="w-full border border-slate-300 rounded px-3 py-2 text-sm focus:border-[#1cc29f] outline-none"
                value={authForm.name}
                onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
              />
            )}
            <input
              required
              type="email"
              placeholder="Email address"
              className="w-full border border-slate-300 rounded px-3 py-2 text-sm focus:border-[#1cc29f] outline-none"
              value={authForm.email}
              onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
            />
            <input
              required
              type="password"
              placeholder="Password"
              className="w-full border border-slate-300 rounded px-3 py-2 text-sm focus:border-[#1cc29f] outline-none"
              value={authForm.password}
              onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
            />
            {authError && <p className="text-xs text-rose-600">{authError}</p>}
            <button className="w-full bg-[#ff652f] hover:bg-[#e55522] text-white py-2.5 rounded font-semibold text-sm shadow-sm transition">
              {authMode === 'login' ? 'Log in' : 'Sign me up!'}
            </button>
          </form>
        </div>
      </div>
    )
  }

  const totalLent = entries.reduce((s, e) => s + Number(e.amount || 0), 0)
  const totalPaid = entries.reduce((s, e) => s + Number(e.paidAmount || 0), 0)
  const totalOwedToYou = Math.max(0, totalLent - totalPaid)

  const openAddExpense = () => {
    if (nav === 'group' && groupSummary) {
      setExpForm({
        id: null,
        description: '',
        amount: '',
        paidBy: groupSummary.members[0] || user.name,
        splitType: 'EQUAL',
        category: 'General',
        expenseDate: new Date().toISOString().slice(0, 10),
        recurring: 'NONE',
      })
      setShowExpenseModal(true)
    } else {
      setShowUdharModal(true)
    }
  }

  const headerTitle =
    nav === 'dashboard'
      ? 'Dashboard'
      : nav === 'activity'
      ? 'Recent activity'
      : nav === 'all'
      ? 'All expenses'
      : nav === 'group' && groupSummary
      ? groupSummary.group.name
      : nav === 'friend' && activeFriend
      ? activeFriend.friendName
      : 'Dashboard'

  return (
    <div className="min-h-screen bg-[#f6f6f6] text-slate-800">
      {/* CLASSIC SPLITWISE TEAL TOPBAR */}
      <header className="bg-[#1cc29f] text-white shadow-sm">
        <div className="max-w-6xl mx-auto px-4 h-12 flex items-center justify-between">
          <div className="flex items-center gap-2.5 cursor-pointer" onClick={() => setNav('dashboard')}>
            <div className="h-7 w-7 rounded bg-white text-[#1cc29f] font-black text-base flex items-center justify-center">
              U
            </div>
            <span className="font-bold tracking-tight text-lg">UdharBook</span>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <label className="cursor-pointer bg-white/15 hover:bg-white/25 px-3 py-1.5 rounded font-medium transition">
              + Import Splitwise CSV
              <input type="file" accept=".csv" className="hidden" onChange={(e) => handleSplitwiseCSV(e.target.files[0])} />
            </label>
            <div className="flex items-center gap-1.5">
              <div className="h-6 w-6 rounded-full bg-white/25 flex items-center justify-center font-bold text-[11px]">
                {initials(user.name)}
              </div>
              <span className="hidden sm:inline font-medium">{user.name}</span>
            </div>
            <button onClick={logout} className="hover:underline opacity-90">
              Log out
            </button>
          </div>
        </div>
      </header>

      {importBanner && (
        <div className="max-w-6xl mx-auto px-4 pt-3">
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-2 rounded text-xs flex justify-between items-center">
            <span>{importBanner}</span>
            <button onClick={() => setImportBanner('')} className="font-semibold hover:underline">Dismiss</button>
          </div>
        </div>
      )}

      {/* 3-COLUMN SPLITWISE SHELL */}
      <div className="max-w-6xl mx-auto px-4 py-4 grid grid-cols-1 md:grid-cols-12 gap-4">
        {/* LEFT SIDEBAR (2 cols) */}
        <aside className="md:col-span-3 lg:col-span-2 space-y-5 text-sm">
          <nav className="space-y-0.5">
            {[
              { id: 'dashboard', label: 'Dashboard' },
              { id: 'activity', label: 'Recent activity' },
              { id: 'all', label: 'All expenses' },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setNav(item.id)}
                className={`w-full text-left px-2.5 py-1.5 rounded-r border-l-4 transition text-xs font-medium ${
                  nav === item.id
                    ? 'border-[#1cc29f] text-[#1cc29f] bg-white font-semibold'
                    : 'border-transparent text-slate-600 hover:bg-slate-200/50'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* GROUPS LIST */}
          <div>
            <div className="flex items-center justify-between px-2 py-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider bg-slate-200/60 rounded">
              <span>Groups</span>
              <button onClick={() => setShowGroupModal(true)} className="text-slate-500 hover:text-slate-800">
                + add
              </button>
            </div>
            <div className="mt-1 space-y-0.5">
              {groups.length === 0 ? (
                <p className="px-2 py-1 text-xs text-slate-400">No groups yet</p>
              ) : (
                groups.map((g) => (
                  <button
                    key={g.id}
                    onClick={() => {
                      loadGroupSummary(g.id)
                      setNav('group')
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-r border-l-4 text-xs truncate transition ${
                      nav === 'group' && groupSummary?.group?.id === g.id
                        ? 'border-[#1cc29f] text-[#1cc29f] bg-white font-semibold'
                        : 'border-transparent text-slate-600 hover:bg-slate-200/50'
                    }`}
                  >
                    {g.name}
                  </button>
                ))
              )}
            </div>
          </div>

          {/* FRIENDS LIST */}
          <div>
            <div className="flex items-center justify-between px-2 py-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider bg-slate-200/60 rounded">
              <span>Friends</span>
              <button onClick={() => setShowFriendModal(true)} className="text-slate-500 hover:text-slate-800">
                + add
              </button>
            </div>
            <div className="mt-1 space-y-0.5">
              {friends.length === 0 ? (
                <p className="px-2 py-1 text-xs text-slate-400">No friends yet</p>
              ) : (
                friends.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => {
                      setActiveFriend(f)
                      setNav('friend')
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-r border-l-4 text-xs truncate transition ${
                      nav === 'friend' && activeFriend?.id === f.id
                        ? 'border-[#1cc29f] text-[#1cc29f] bg-white font-semibold'
                        : 'border-transparent text-slate-600 hover:bg-slate-200/50'
                    }`}
                  >
                    {f.friendName}
                  </button>
                ))
              )}
            </div>
          </div>
        </aside>

        {/* CENTER MAIN PANEL (7 cols) */}
        <main className="md:col-span-9 lg:col-span-7 bg-white border border-slate-200 rounded shadow-xs min-h-[540px]">
          {/* CENTER TOP ACTION BAR */}
          <div className="px-5 py-3.5 border-b border-slate-200 bg-[#eeeeee]/60 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-bold text-slate-800">{headerTitle}</h2>
            <div className="flex gap-2">
              <button
                onClick={openAddExpense}
                className="px-3.5 py-1.5 rounded bg-[#ff652f] hover:bg-[#e55522] text-white text-xs font-semibold shadow-xs transition"
              >
                Add an expense
              </button>
              <button
                onClick={() => {
                  if (nav === 'group' && groupSummary?.simplifiedDebts?.length > 0) {
                    settleTransfer(groupSummary.simplifiedDebts[0])
                  } else {
                    setNav('all')
                  }
                }}
                className="px-3.5 py-1.5 rounded bg-[#1cc29f] hover:bg-[#17a98a] text-white text-xs font-semibold shadow-xs transition"
              >
                Settle up
              </button>
            </div>
          </div>

          {/* VIEW: DASHBOARD */}
          {nav === 'dashboard' && (
            <div>
              <div className="grid grid-cols-3 border-b border-slate-200 text-center py-3 bg-slate-50/50">
                <div className="border-r border-slate-200">
                  <div className="text-[11px] text-slate-500">total balance</div>
                  <div className="text-sm font-bold text-[#1cc29f]">+₹{totalOwedToYou.toLocaleString()}</div>
                </div>
                <div className="border-r border-slate-200">
                  <div className="text-[11px] text-slate-500">you owe</div>
                  <div className="text-sm font-bold text-[#ff652f]">₹0</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">you are owed</div>
                  <div className="text-sm font-bold text-[#1cc29f]">₹{totalOwedToYou.toLocaleString()}</div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
                <div className="p-4 space-y-3">
                  <div className="text-xs font-bold text-slate-400 uppercase">You owe</div>
                  <p className="text-xs text-slate-400 py-4">You do not owe anything</p>
                </div>
                <div className="p-4 space-y-3">
                  <div className="text-xs font-bold text-slate-400 uppercase">You are owed</div>
                  {entries.filter((e) => Number(e.amount) - Number(e.paidAmount) > 0).length === 0 ? (
                    <p className="text-xs text-slate-400 py-4">You are not owed anything</p>
                  ) : (
                    <div className="space-y-2.5">
                      {entries
                        .filter((e) => Number(e.amount) - Number(e.paidAmount) > 0)
                        .map((e) => {
                          const rem = Number(e.amount) - Number(e.paidAmount)
                          return (
                            <div key={e.id} className="flex items-center justify-between text-xs">
                              <div className="flex items-center gap-2">
                                <div className="h-7 w-7 rounded-full bg-emerald-100 text-[#1cc29f] font-bold flex items-center justify-center">
                                  {initials(e.personName)}
                                </div>
                                <div>
                                  <div className="font-semibold text-slate-700">{e.personName}</div>
                                  <div className="text-[11px] text-[#1cc29f]">owes you ₹{rem.toLocaleString()}</div>
                                </div>
                              </div>
                              <button
                                onClick={() => logRepayment(e.id, rem)}
                                className="text-[11px] px-2 py-1 rounded border border-slate-200 hover:bg-slate-50"
                              >
                                Settle
                              </button>
                            </div>
                          )
                        })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* VIEW: ALL EXPENSES / RECENT ACTIVITY */}
          {(nav === 'all' || nav === 'activity') && (
            <div className="divide-y divide-slate-200">
              {entries.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-400">
                  No expenses yet. Click <strong>Add an expense</strong> to get started.
                </div>
              ) : (
                entries.map((entry) => {
                  const rem = Math.max(0, Number(entry.amount) - Number(entry.paidAmount))
                  return (
                    <div key={entry.id} className="px-5 py-3 flex items-center justify-between hover:bg-slate-50 text-sm">
                      <div className="flex items-center gap-3">
                        <div className="w-10 text-center text-[10px] text-slate-400 uppercase leading-tight">
                          {entry.dueDate ? entry.dueDate.slice(5) : 'TODAY'}
                        </div>
                        <div className="h-8 w-8 rounded bg-slate-100 text-slate-500 font-bold text-xs flex items-center justify-center">
                          ₹
                        </div>
                        <div>
                          <div className="font-semibold text-slate-800">{entry.note || entry.personName}</div>
                          <div className="text-xs text-slate-400">
                            {entry.personName} • Total ₹{Number(entry.amount).toLocaleString()}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <div className="text-[11px] text-slate-400">{rem === 0 ? 'settled' : 'you lent'}</div>
                          <div className={`text-xs font-bold ${rem === 0 ? 'text-slate-400' : 'text-[#1cc29f]'}`}>
                            ₹{rem.toLocaleString()}
                          </div>
                        </div>
                        {rem > 0 && (
                          <a
                            href={whatsappLink(entry.personName, rem, entry.note, entry.phone)}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[11px] px-2 py-1 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          >
                            WhatsApp
                          </a>
                        )}
                        <button onClick={() => deleteEntry(entry.id)} className="text-xs text-rose-500 hover:underline">
                          ×
                        </button>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          )}

          {/* VIEW: GROUP DETAIL */}
          {nav === 'group' && groupSummary && (
            <div>
              <div className="px-5 py-2.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-500">
                  Members: <strong>{groupSummary.members.join(', ')}</strong>
                </span>
                <div className="flex items-center gap-2">
                  <input
                    placeholder="Filter expenses..."
                    className="border border-slate-300 rounded px-2 py-1 text-xs"
                    value={expSearch}
                    onChange={(e) => setExpSearch(e.target.value)}
                  />
                  <button onClick={addGroupMember} className="px-2 py-1 border rounded bg-white hover:bg-slate-100">
                    + Member
                  </button>
                  <button onClick={exportGroupCSV} className="px-2 py-1 border rounded bg-white hover:bg-slate-100">
                    Export CSV
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-200">
                {groupSummary.expenses.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-400">
                    No expenses in this group yet. Click <strong>Add an expense</strong>!
                  </div>
                ) : (
                  groupSummary.expenses
                    .filter(
                      (exp) =>
                        !expSearch ||
                        exp.description.toLowerCase().includes(expSearch.toLowerCase()) ||
                        (exp.category || '').toLowerCase().includes(expSearch.toLowerCase())
                    )
                    .map((exp) => (
                      <div key={exp.id} className="px-5 py-3 flex items-center justify-between hover:bg-slate-50 text-sm">
                        <div className="flex items-center gap-3">
                          <div className="w-12 text-center text-[10px] text-slate-400 uppercase leading-tight">
                            {exp.expenseDate ? exp.expenseDate.slice(5) : 'NEW'}
                          </div>
                          <div className="h-8 w-8 rounded bg-slate-100 text-slate-600 font-bold text-[11px] flex items-center justify-center">
                            {(exp.category || 'G')[0]}
                          </div>
                          <div>
                            <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                              {exp.description}
                              {exp.recurring && exp.recurring !== 'NONE' && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                                  {exp.recurring}
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-400">
                              {exp.paidBy} paid ₹{Number(exp.amount).toLocaleString()} • {exp.splitType}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <span className="text-xs font-bold text-[#1cc29f]">₹{Number(exp.amount).toLocaleString()}</span>
                          {!exp.isSettlement && (
                            <button onClick={() => startEditExpense(exp)} className="text-xs text-slate-500 hover:underline">
                              Edit
                            </button>
                          )}
                          <button onClick={() => deleteGroupExpense(exp.id)} className="text-xs text-rose-500 hover:underline">
                            ×
                          </button>
                        </div>
                      </div>
                    ))
                )}
              </div>
            </div>
          )}

          {/* VIEW: FRIEND 1-ON-1 */}
          {nav === 'friend' && activeFriend && (
            <div className="p-5 space-y-4">
              <div className="text-xs text-slate-500">
                Email: <strong>{activeFriend.friendEmail}</strong>
              </div>
              <div className="border rounded p-3 bg-slate-50 h-64 overflow-y-auto space-y-2">
                {chatMessages.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center pt-20">No messages yet. Say hi to {activeFriend.friendName}!</p>
                ) : (
                  chatMessages.map((m) => {
                    const isMe = m.senderEmail?.toLowerCase() === user.email?.toLowerCase()
                    return (
                      <div key={m.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                        <span className="text-[10px] text-slate-400">{m.senderName}</span>
                        <div
                          className={`px-3 py-1.5 rounded-lg text-xs max-w-xs ${
                            isMe ? 'bg-[#1cc29f] text-white' : 'bg-white border text-slate-800'
                          }`}
                        >
                          {m.content}
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
              <form onSubmit={sendMessage} className="flex gap-2">
                <input
                  placeholder={`Message ${activeFriend.friendName}...`}
                  className="flex-1 border border-slate-300 rounded px-3 py-1.5 text-sm outline-none focus:border-[#1cc29f]"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                />
                <button className="px-4 py-1.5 bg-[#1cc29f] text-white rounded text-xs font-semibold">Send</button>
              </form>
            </div>
          )}
        </main>

        {/* RIGHT SIDEBAR (3 cols) */}
        <aside className="md:col-span-12 lg:col-span-3 space-y-4">
          {nav === 'group' && groupSummary ? (
            <>
              <div className="bg-white border border-slate-200 rounded p-4 space-y-3">
                <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Group Balances</div>
                {Object.entries(groupSummary.netBalances || {}).map(([member, bal]) => {
                  const n = Number(bal)
                  return (
                    <div key={member} className="flex justify-between items-center text-xs">
                      <span className="font-medium text-slate-700">{member}</span>
                      <span className={n >= 0 ? 'text-[#1cc29f] font-bold' : 'text-[#ff652f] font-bold'}>
                        {n >= 0 ? `gets back ₹${n.toLocaleString()}` : `owes ₹${Math.abs(n).toLocaleString()}`}
                      </span>
                    </div>
                  )
                })}
                {groupSummary.simplifiedDebts.length > 0 && (
                  <div className="pt-2 border-t space-y-2">
                    <div className="text-[11px] font-bold text-slate-400 uppercase">Suggested Settlements</div>
                    {groupSummary.simplifiedDebts.map((t, idx) => (
                      <div key={idx} className="text-xs flex justify-between items-center gap-1">
                        <span>
                          <strong>{t.from}</strong> → <strong>{t.to}</strong> ₹{Number(t.amount).toLocaleString()}
                        </span>
                        <button
                          onClick={() => settleTransfer(t)}
                          className="text-[10px] px-2 py-0.5 rounded bg-[#1cc29f] text-white font-semibold"
                        >
                          Settle
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* GROUP CHAT */}
              <div className="bg-white border border-slate-200 rounded p-4 space-y-2">
                <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Group Chat</div>
                <div className="h-44 overflow-y-auto space-y-2 bg-slate-50 p-2 rounded border text-xs">
                  {chatMessages.length === 0 ? (
                    <p className="text-slate-400 text-center pt-14">No messages yet</p>
                  ) : (
                    chatMessages.map((m) => (
                      <div key={m.id}>
                        <strong className="text-slate-700">{m.senderName}: </strong>
                        <span className="text-slate-600">{m.content}</span>
                      </div>
                    ))
                  )}
                </div>
                <form onSubmit={sendMessage} className="flex gap-1.5">
                  <input
                    placeholder="Message group..."
                    className="flex-1 border border-slate-300 rounded px-2 py-1 text-xs outline-none focus:border-[#1cc29f]"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                  />
                  <button className="px-2.5 py-1 bg-[#1cc29f] text-white rounded text-xs font-semibold">Send</button>
                </form>
              </div>
            </>
          ) : (
            <div className="bg-white border border-slate-200 rounded p-4 space-y-2 text-xs text-slate-500">
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Your Summary</div>
              <p>
                Total owed to you: <strong className="text-[#1cc29f]">₹{totalOwedToYou.toLocaleString()}</strong>
              </p>
              <p>Groups: <strong>{groups.length}</strong></p>
              <p>Friends: <strong>{friends.length}</strong></p>
            </div>
          )}
        </aside>
      </div>

      {/* MODAL: ADD / EDIT GROUP EXPENSE */}
      {showExpenseModal && groupSummary && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md overflow-hidden">
            <div className="bg-[#1cc29f] text-white px-4 py-3 flex justify-between items-center font-bold text-sm">
              <span>{expForm.id ? 'Edit expense' : 'Add an expense'}</span>
              <button onClick={() => setShowExpenseModal(false)}>✕</button>
            </div>
            <form onSubmit={saveGroupExpense} className="p-4 space-y-3 text-sm">
              <input
                required
                placeholder="Enter a description"
                className="w-full border-b border-slate-300 py-1.5 outline-none focus:border-[#1cc29f]"
                value={expForm.description}
                onChange={(e) => setExpForm({ ...expForm, description: e.target.value })}
              />
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold text-slate-500">₹</span>
                <input
                  required
                  type="number"
                  placeholder="0.00"
                  className="w-full border-b border-slate-300 py-1.5 text-lg font-bold outline-none focus:border-[#1cc29f]"
                  value={expForm.amount}
                  onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <select
                  className="border rounded px-2 py-1.5"
                  value={expForm.paidBy}
                  onChange={(e) => setExpForm({ ...expForm, paidBy: e.target.value })}
                >
                  {groupSummary.members.map((m) => (
                    <option key={m} value={m}>Paid by {m}</option>
                  ))}
                </select>
                <select
                  className="border rounded px-2 py-1.5"
                  value={expForm.splitType}
                  onChange={(e) => setExpForm({ ...expForm, splitType: e.target.value })}
                >
                  <option value="EQUAL">Split equally</option>
                  <option value="EXACT">Exact amounts</option>
                  <option value="PERCENT">By percentage</option>
                  <option value="SHARES">By shares</option>
                </select>
                <select
                  className="border rounded px-2 py-1.5"
                  value={expForm.category}
                  onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}
                >
                  {['General', 'Food', 'Travel', 'Rent', 'Utilities', 'Entertainment'].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <input
                  type="date"
                  className="border rounded px-2 py-1.5"
                  value={expForm.expenseDate}
                  onChange={(e) => setExpForm({ ...expForm, expenseDate: e.target.value })}
                />
              </div>

              {expForm.splitType !== 'EQUAL' && (
                <div className="grid grid-cols-2 gap-2 pt-2 border-t text-xs">
                  {groupSummary.members.map((m) => (
                    <input
                      key={m}
                      type="number"
                      placeholder={`${m} (${expForm.splitType === 'PERCENT' ? '%' : expForm.splitType === 'SHARES' ? 'shares' : '₹'})`}
                      className="border rounded px-2 py-1"
                      value={customShares[m] || ''}
                      onChange={(e) => setCustomShares({ ...customShares, [m]: e.target.value })}
                    />
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowExpenseModal(false)} className="px-4 py-1.5 rounded border text-xs">
                  Cancel
                </button>
                <button className="px-4 py-1.5 rounded bg-[#1cc29f] text-white text-xs font-semibold">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD 1-ON-1 EXPENSE */}
      {showUdharModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md overflow-hidden">
            <div className="bg-[#1cc29f] text-white px-4 py-3 flex justify-between items-center font-bold text-sm">
              <span>Add an expense</span>
              <button onClick={() => setShowUdharModal(false)}>✕</button>
            </div>
            <form onSubmit={addUdhar} className="p-4 space-y-3 text-sm">
              <input
                required
                placeholder="With you and: (Name)"
                className="w-full border rounded px-3 py-2 text-xs"
                value={udharForm.personName}
                onChange={(e) => setUdharForm({ ...udharForm, personName: e.target.value })}
              />
              <input
                required
                placeholder="Description"
                className="w-full border rounded px-3 py-2 text-xs"
                value={udharForm.note}
                onChange={(e) => setUdharForm({ ...udharForm, note: e.target.value })}
              />
              <input
                required
                type="number"
                placeholder="Amount (₹)"
                className="w-full border rounded px-3 py-2 text-xs"
                value={udharForm.amount}
                onChange={(e) => setUdharForm({ ...udharForm, amount: e.target.value })}
              />
              <input
                placeholder="WhatsApp Phone (optional, e.g. 919876543210)"
                className="w-full border rounded px-3 py-2 text-xs"
                value={udharForm.phone}
                onChange={(e) => setUdharForm({ ...udharForm, phone: e.target.value })}
              />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowUdharModal(false)} className="px-4 py-1.5 rounded border text-xs">
                  Cancel
                </button>
                <button className="px-4 py-1.5 rounded bg-[#1cc29f] text-white text-xs font-semibold">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREATE GROUP */}
      {showGroupModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md overflow-hidden">
            <div className="bg-[#1cc29f] text-white px-4 py-3 flex justify-between items-center font-bold text-sm">
              <span>Start a new group</span>
              <button onClick={() => setShowGroupModal(false)}>✕</button>
            </div>
            <form onSubmit={createGroup} className="p-4 space-y-3 text-sm">
              <input
                required
                placeholder="Group name (e.g. Goa Trip)"
                className="w-full border rounded px-3 py-2 text-xs"
                value={groupForm.name}
                onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })}
              />
              <input
                required
                placeholder="Members (comma-separated, e.g. Snehal, Rahul, Priya)"
                className="w-full border rounded px-3 py-2 text-xs"
                value={groupForm.membersCsv}
                onChange={(e) => setGroupForm({ ...groupForm, membersCsv: e.target.value })}
              />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowGroupModal(false)} className="px-4 py-1.5 rounded border text-xs">
                  Cancel
                </button>
                <button className="px-4 py-1.5 rounded bg-[#ff652f] text-white text-xs font-semibold">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD FRIEND */}
      {showFriendModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md overflow-hidden">
            <div className="bg-[#1cc29f] text-white px-4 py-3 flex justify-between items-center font-bold text-sm">
              <span>Invite a friend</span>
              <button onClick={() => setShowFriendModal(false)}>✕</button>
            </div>
            <form onSubmit={addFriend} className="p-4 space-y-3 text-sm">
              <input
                required
                placeholder="Friend's Name"
                className="w-full border rounded px-3 py-2 text-xs"
                value={friendForm.friendName}
                onChange={(e) => setFriendForm({ ...friendForm, friendName: e.target.value })}
              />
              <input
                required
                type="email"
                placeholder="Friend's Email"
                className="w-full border rounded px-3 py-2 text-xs"
                value={friendForm.friendEmail}
                onChange={(e) => setFriendForm({ ...friendForm, friendEmail: e.target.value })}
              />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowFriendModal(false)} className="px-4 py-1.5 rounded border text-xs">
                  Cancel
                </button>
                <button className="px-4 py-1.5 rounded bg-[#1cc29f] text-white text-xs font-semibold">Add Friend</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
