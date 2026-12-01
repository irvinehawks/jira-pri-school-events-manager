import { type FormEvent, type ReactNode, useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  CalendarDays,
  Check,
  ChevronDown,
  CircleHelp,
  Clock3,
  LayoutDashboard,
  ListTodo,
  LogOut,
  MapPin,
  Menu,
  MoreHorizontal,
  Plus,
  Search,
  Settings,
  Users,
  X,
} from 'lucide-react'
import './App.css'

type Section = 'overview' | 'events' | 'tasks' | 'staff'
type FormType = 'event' | 'task' | 'staff'
type TaskStatus = 'pending' | 'in_progress' | 'completed'
type Priority = 'low' | 'medium' | 'high'
type AuthState = 'checking' | 'signed-in' | 'signed-out'

interface SchoolEvent {
  id: string
  title: string
  description: string | null
  event_date: string
  location: string | null
  category: string
  coordinator_id: string | null
}

interface SchoolTask {
  id: string
  title: string
  description: string | null
  status: TaskStatus
  priority: Priority
  due_date: string | null
  assigned_to: string | null
}

interface StaffMember {
  id: string
  full_name: string
  role: string
  email: string | null
  phone: string | null
}

interface RecordForm {
  type: FormType
  record: SchoolEvent | SchoolTask | StaffMember | null
}

class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

const sections: { id: Section; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'events', label: 'School events', icon: CalendarDays },
  { id: 'tasks', label: 'Staff tasks', icon: ListTodo },
  { id: 'staff', label: 'Staff directory', icon: Users },
]

const today = new Date()
const dateLabel = new Intl.DateTimeFormat('en', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
}).format(today)
const greeting = today.getHours() < 12 ? 'Good morning, team' : today.getHours() < 17 ? 'Good afternoon, team' : 'Good evening, team'

function displayDate(value: string | null) {
  if (!value) return 'No date'
  const date = new Date(`${value.slice(0, 10)}T12:00:00`)
  return new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
}

function readableStatus(value: string) {
  return value.replace('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}

async function request<T>(path: string, method = 'GET', body?: object): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!response.ok) {
    const result = await response.json().catch(() => null) as { error?: string } | null
    throw new ApiError(result?.error ?? `Request failed (${response.status})`, response.status)
  }
  if (response.status === 204) return undefined as T
  try {
    return await response.json() as T
  } catch {
    throw new ApiError('The API returned an invalid response. Run npm run dev:vercel for local API functions.', response.status)
  }
}

function App() {
  const [section, setSection] = useState<Section>('overview')
  const [events, setEvents] = useState<SchoolEvent[]>([])
  const [tasks, setTasks] = useState<SchoolTask[]>([])
  const [staff, setStaff] = useState<StaffMember[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState<RecordForm | null>(null)
  const [search, setSearch] = useState('')
  const [taskFilter, setTaskFilter] = useState('all')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [authState, setAuthState] = useState<AuthState>('checking')
  const [password, setPassword] = useState('')
  const [loginBusy, setLoginBusy] = useState(false)
  const [loginError, setLoginError] = useState('')

  const loadData = useCallback(async () => {
    try {
      const [nextEvents, nextTasks, nextStaff] = await Promise.all([
        request<SchoolEvent[]>('events'),
        request<SchoolTask[]>('tasks'),
        request<StaffMember[]>('staff'),
      ])
      setEvents(nextEvents)
      setTasks(nextTasks)
      setStaff(nextStaff)
      setError('')
    } catch (loadError) {
      if (loadError instanceof ApiError && loadError.status === 401) {
        setAuthState('signed-out')
      }
      setError(loadError instanceof Error ? loadError.message : 'Unable to load school data.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // The effect synchronizes the workspace with the remote school database.
    // oxlint-disable-next-line react/set-state-in-effect
    void (async () => {
      try {
        const session = await request<{ authenticated: boolean }>('auth')
        if (!session.authenticated) {
          setAuthState('signed-out')
          setLoading(false)
          return
        }
        setAuthState('signed-in')
        await loadData()
      } catch (sessionError) {
        setLoginError(sessionError instanceof Error ? sessionError.message : 'Unable to verify your sign-in.')
        setAuthState('signed-out')
        setLoading(false)
      }
    })()
  }, [loadData])

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoginBusy(true)
    setLoginError('')
    try {
      await request('auth', 'POST', { password })
      setPassword('')
      setAuthState('signed-in')
      await loadData()
    } catch (signInError) {
      setLoginError(signInError instanceof Error ? signInError.message : 'Unable to sign in.')
    } finally {
      setLoginBusy(false)
    }
  }

  async function signOut() {
    try {
      await request('auth', 'DELETE')
      setAuthState('signed-out')
      setEvents([])
      setTasks([])
      setStaff([])
      setError('')
    } catch (signOutError) {
      setError(signOutError instanceof Error ? signOutError.message : 'Unable to sign out.')
    }
  }

  const completedTasks = tasks.filter((task) => task.status === 'completed').length
  const openTasks = tasks.filter((task) => task.status !== 'completed')
  const upcomingEvents = [...events]
    .filter((event) => event.event_date >= today.toISOString().slice(0, 10))
    .sort((a, b) => a.event_date.localeCompare(b.event_date))
  const visibleEvents = events.filter((event) =>
    `${event.title} ${event.location ?? ''} ${event.category}`.toLowerCase().includes(search.toLowerCase()),
  )
  const visibleTasks = tasks.filter((task) => {
    const matchesText = `${task.title} ${task.description ?? ''} ${getStaffName(task.assigned_to, staff)}`
      .toLowerCase()
      .includes(search.toLowerCase())
    return matchesText && (taskFilter === 'all' || task.status === taskFilter)
  })
  const visibleStaff = staff.filter((member) =>
    `${member.full_name} ${member.role} ${member.email ?? ''}`.toLowerCase().includes(search.toLowerCase()),
  )

  async function saveRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!form) return
    const formData = new FormData(event.currentTarget)
    const payload = Object.fromEntries(formData.entries())
    const isEditing = Boolean(form.record)
    const type = form.type === 'event' ? 'events' : form.type === 'task' ? 'tasks' : 'staff'
    const record = form.record
    const id = record && 'id' in record ? record.id : null
    try {
      await request(type, isEditing ? 'PATCH' : 'POST', id ? { ...payload, id } : payload)
      setForm(null)
      setNotice(`${form.type === 'event' ? 'Event' : form.type === 'task' ? 'Task' : 'Staff member'} ${isEditing ? 'updated' : 'created'} successfully.`)
      await loadData()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save this record.')
    }
  }

  async function deleteRecord(type: FormType, id: string, label: string) {
    if (!window.confirm(`Delete ${label}? This cannot be undone.`)) return
    const endpoint = type === 'event' ? 'events' : type === 'task' ? 'tasks' : 'staff'
    try {
      await request(`${endpoint}?id=${encodeURIComponent(id)}`, 'DELETE')
      setNotice(`${label} deleted.`)
      await loadData()
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete this record.')
    }
  }

  function getStaffName(id: string | null, members = staff) {
    return members.find((member) => member.id === id)?.full_name ?? 'Unassigned'
  }

  function openForm(type: FormType, record: SchoolEvent | SchoolTask | StaffMember | null = null) {
    setForm({ type, record })
  }

  function navigate(next: Section) {
    setSection(next)
    setSearch('')
    setMobileNavOpen(false)
  }

  const pageTitle = section === 'overview'
    ? greeting
    : section === 'events'
      ? 'School events'
      : section === 'tasks'
        ? 'Staff tasks'
        : 'Staff directory'

  if (authState === 'checking') {
    return <AuthScreen><div className="auth-loading"><span className="auth-spinner" />Checking your school workspace…</div></AuthScreen>
  }
  if (authState === 'signed-out') {
    return <LoginScreen password={password} setPassword={setPassword} busy={loginBusy} error={loginError} onSubmit={signIn} />
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNavOpen ? 'sidebar-open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">J</div>
          <div>
            <strong>Jira Primary</strong>
            <span>School workspace</span>
          </div>
          <button className="icon-button mobile-close" onClick={() => setMobileNavOpen(false)} aria-label="Close menu">
            <X size={19} />
          </button>
        </div>
        <div className="school-chip">
          <div className="school-avatar">JP</div>
          <div className="school-meta">
            <strong>Jira Primary School</strong>
            <span>Matebeleland, Zimbabwe</span>
          </div>
          <ChevronDown size={16} className="muted-icon" />
        </div>
        <nav className="primary-nav" aria-label="Main navigation">
          <p className="nav-caption">WORKSPACE</p>
          {sections.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => navigate(id)}
              className={`nav-link ${section === id ? 'active' : ''}`}
            >
              <Icon size={18} strokeWidth={1.8} />
              <span>{label}</span>
              {id === 'tasks' && openTasks.length > 0 && <span className="nav-count">{openTasks.length}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="term-card">
            <div className="term-icon"><CalendarDays size={17} /></div>
            <div>
              <span>Current term</span>
              <strong>{today.getFullYear()} academic year</strong>
            </div>
            <MoreHorizontal size={17} className="muted-icon" />
          </div>
          <button className="nav-link" onClick={() => setNotice('Settings will be available soon.')}>
            <Settings size={18} strokeWidth={1.8} /><span>Settings</span>
          </button>
          <button className="nav-link" onClick={() => setNotice('Contact your school administrator for help.')}>
            <CircleHelp size={18} strokeWidth={1.8} /><span>Help & support</span>
          </button>
          <div className="profile-card">
            <div className="profile-avatar">AM</div>
            <div className="profile-meta"><strong>Admin Manager</strong><span>School administrator</span></div>
            <button className="icon-button sign-out-button" title="Sign out" aria-label="Sign out" onClick={() => void signOut()}><LogOut size={15} /></button>
          </div>
        </div>
      </aside>

      {mobileNavOpen && <button className="mobile-backdrop" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation" />}

      <main className="main-content">
        <header className="topbar">
          <button className="icon-button mobile-menu" onClick={() => setMobileNavOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
          <div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><strong>{section === 'overview' ? 'Overview' : sections.find((item) => item.id === section)?.label}</strong></div>
          <div className="topbar-actions">
            <span className="date-stamp">{dateLabel}</span>
            <button className="icon-button notification-button" aria-label="Notifications" onClick={() => setNotice('You’re all caught up.')}>
              <Bell size={19} /><i />
            </button>
            <div className="topbar-avatar">AM</div>
          </div>
        </header>

        <div className="page-wrap">
          {error && (
            <div className="alert alert-error" role="alert">
              <span><strong>Couldn’t load your school data.</strong> {error} Check your database connection and try again.</span>
              <button onClick={() => void loadData()} className="alert-action">Retry</button>
              <button onClick={() => setError('')} aria-label="Dismiss error" className="alert-close"><X size={16} /></button>
            </div>
          )}
          {notice && (
            <div className="alert alert-success" role="status">
              <Check size={17} /><span>{notice}</span>
              <button onClick={() => setNotice('')} aria-label="Dismiss notification" className="alert-close"><X size={16} /></button>
            </div>
          )}

          <div className="page-heading">
            <div>
              <div className="eyebrow">{section === 'overview' ? dateLabel.toUpperCase() : 'JIRA PRIMARY SCHOOL'}</div>
              <h1>{pageTitle}</h1>
              <p>{section === 'overview' ? 'Here’s what’s happening across your school today.' : pageDescription(section)}</p>
            </div>
            <div className="heading-actions">
              {section === 'overview' && (
                <button className="button button-outline" onClick={() => navigate('events')}><CalendarDays size={16} /> View calendar</button>
              )}
              {section !== 'overview' && (
                <button className="button button-primary" onClick={() => openForm(section === 'events' ? 'event' : section === 'tasks' ? 'task' : 'staff')}>
                  <Plus size={17} /> {section === 'events' ? 'Add event' : section === 'tasks' ? 'Create task' : 'Add staff'}
                </button>
              )}
            </div>
          </div>

          {section === 'overview' && (
            <Overview
              events={upcomingEvents}
              tasks={openTasks}
              staff={staff}
              completedTasks={completedTasks}
              loading={loading}
              onNavigate={navigate}
              onCreateEvent={() => openForm('event')}
              onCreateTask={() => openForm('task')}
              onEditEvent={(record) => openForm('event', record)}
              getStaffName={getStaffName}
            />
          )}
          {section === 'events' && (
            <EventsPage events={visibleEvents} loading={loading} search={search} setSearch={setSearch}
              onEdit={(record) => openForm('event', record)} onDelete={(id, title) => void deleteRecord('event', id, title)} />
          )}
          {section === 'tasks' && (
            <TasksPage tasks={visibleTasks} loading={loading} search={search} setSearch={setSearch}
              filter={taskFilter} setFilter={setTaskFilter} getStaffName={getStaffName}
              onEdit={(record) => openForm('task', record)} onDelete={(id, title) => void deleteRecord('task', id, title)}
              onStatusChange={async (task, status) => {
                try {
                  await request('tasks', 'PATCH', { id: task.id, status })
                  await loadData()
                  setNotice('Task status updated.')
                } catch (statusError) {
                  setError(statusError instanceof Error ? statusError.message : 'Unable to update task status.')
                }
              }} />
          )}
          {section === 'staff' && (
            <StaffPage staff={visibleStaff} tasks={tasks} loading={loading} search={search} setSearch={setSearch}
              onEdit={(record) => openForm('staff', record)} onDelete={(id, name) => void deleteRecord('staff', id, name)} />
          )}

          <footer className="page-footer">
            <span>Jira Primary School · Matebeleland Province, Zimbabwe</span>
            <span>Keeping our school running, together.</span>
          </footer>
        </div>
      </main>

      {form && (
        <RecordModal
          form={form}
          staff={staff}
          onClose={() => setForm(null)}
          onSubmit={(event) => void saveRecord(event)}
        />
      )}
    </div>
  )
}

function AuthScreen({ children }: { children: ReactNode }) {
  return (
    <main className="auth-screen">
      <div className="auth-brand"><div className="brand-mark">J</div><div><strong>Jira Primary</strong><span>School workspace</span></div></div>
      {children}
      <p className="auth-footer">Jira Primary School · Matebeleland Province, Zimbabwe</p>
    </main>
  )
}

function LoginScreen({ password, setPassword, busy, error, onSubmit }: {
  password: string
  setPassword: (value: string) => void
  busy: boolean
  error: string
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}) {
  return (
    <AuthScreen>
      <form className="login-card" onSubmit={onSubmit}>
        <div className="login-mark"><Users size={20} /></div>
        <span className="modal-eyebrow">WELCOME BACK</span>
        <h1>Your school, in sync.</h1>
        <p>Enter your school workspace password to continue.</p>
        <label className="form-field">Workspace password
          <input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" />
        </label>
        {error && <div className="login-error" role="alert">{error}</div>}
        <button className="button button-primary login-submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'} <ArrowUpRight size={15} /></button>
        <div className="login-help"><span /> Shared with your school team</div>
      </form>
    </AuthScreen>
  )
}

function pageDescription(section: Section) {
  if (section === 'events') return 'Plan, coordinate and keep track of important school dates.'
  if (section === 'tasks') return 'Assign responsibilities and follow work through to completion.'
  return 'The people who make Jira Primary School a great place to learn.'
}

function Overview({
  events, tasks, staff, completedTasks, loading, onNavigate, onCreateEvent, onCreateTask, onEditEvent, getStaffName,
}: {
  events: SchoolEvent[]
  tasks: SchoolTask[]
  staff: StaffMember[]
  completedTasks: number
  loading: boolean
  onNavigate: (section: Section) => void
  onCreateEvent: () => void
  onCreateTask: () => void
  onEditEvent: (event: SchoolEvent) => void
  getStaffName: (id: string | null, members?: StaffMember[]) => string
}) {
  const completionRate = tasks.length + completedTasks > 0
    ? Math.round((completedTasks / (tasks.length + completedTasks)) * 100)
    : 0
  const nextEvent = events[0]
  return (
    <>
      <section className="welcome-banner">
        <div className="welcome-copy">
          <span className="welcome-kicker"><span className="sun-dot" /> YOUR SCHOOL AT A GLANCE</span>
          <h2>Small steps make<br />a big school year.</h2>
          <p>Keep your team aligned and make every school day count.</p>
          <button className="button button-light" onClick={() => onNavigate('tasks')}>See team tasks <ArrowUpRight size={16} /></button>
        </div>
        <div className="banner-art" aria-hidden="true">
          <div className="art-sun" />
          <div className="art-hill art-hill-back" />
          <div className="art-hill art-hill-front" />
          <div className="art-school">
            <div className="school-roof" />
            <div className="school-building">
              <div className="school-window" /><div className="school-door" /><div className="school-window" />
            </div>
            <div className="school-base" />
          </div>
          <div className="art-tree tree-one"><i /><b /></div>
          <div className="art-tree tree-two"><i /><b /></div>
          <span className="art-star star-one">✦</span><span className="art-star star-two">✦</span>
        </div>
      </section>

      <section className="stats-grid" aria-label="School summary">
        <StatCard label="Upcoming events" value={loading ? '—' : events.length} detail="On the school calendar" icon={<CalendarDays size={18} />} tone="lavender" />
        <StatCard label="Open tasks" value={loading ? '—' : tasks.length} detail={tasks.filter((task) => task.priority === 'high').length ? `${tasks.filter((task) => task.priority === 'high').length} marked high priority` : 'Looking good'} icon={<ListTodo size={18} />} tone="peach" />
        <StatCard label="School staff" value={loading ? '—' : staff.length} detail="Working together" icon={<Users size={18} />} tone="mint" />
        <div className="stat-card completion-card">
          <div className="stat-top"><span>Tasks completed</span><span className="stat-icon tone-sky"><Check size={18} /></span></div>
          <div className="stat-number">{loading ? '—' : `${completionRate}%`}</div>
          <div className="progress-track"><div style={{ width: `${completionRate}%` }} /></div>
          <div className="stat-foot"><span>{completedTasks} completed this term</span><span className="trend"><ArrowUpRight size={14} /> On track</span></div>
        </div>
      </section>

      <div className="dashboard-grid">
        <section className="panel upcoming-panel">
          <div className="panel-heading">
            <div><h2>Coming up</h2><p>Events on your school calendar</p></div>
            <button className="text-button" onClick={() => onNavigate('events')}>All events <ArrowUpRight size={15} /></button>
          </div>
          {loading ? <LoadingRows /> : events.length === 0 ? <EmptyState title="No upcoming events" copy="Add a school event to get started." action="Add event" onAction={onCreateEvent} /> : (
            <div className="event-list">
              {events.slice(0, 4).map((event) => {
                const date = new Date(`${event.event_date.slice(0, 10)}T12:00:00`)
                return (
                  <button className="event-row" key={event.id} onClick={() => onEditEvent(event)}>
                    <span className="event-date"><strong>{new Intl.DateTimeFormat('en', { day: '2-digit' }).format(date)}</strong><small>{new Intl.DateTimeFormat('en', { month: 'short' }).format(date)}</small></span>
                    <span className="event-details"><strong>{event.title}</strong><small><Clock3 size={13} /> {event.category} <span className="inline-divider">·</span><MapPin size={13} /> {event.location || 'School grounds'}</small></span>
                    <ArrowUpRight size={16} className="row-arrow" />
                  </button>
                )
              })}
            </div>
          )}
          {nextEvent && <div className="panel-bottom-note"><span className="note-dot" /> Next event is on {displayDate(nextEvent.event_date)}</div>}
        </section>

        <section className="panel task-panel">
          <div className="panel-heading">
            <div><h2>Team tasks</h2><p>What needs attention</p></div>
            <button className="icon-button small-icon" onClick={onCreateTask} aria-label="Create task"><Plus size={18} /></button>
          </div>
          {loading ? <LoadingRows /> : tasks.length === 0 ? <EmptyState title="All caught up" copy="Create a task and assign it to a teammate." action="Create task" onAction={onCreateTask} /> : (
            <div className="task-list">
              {tasks.slice(0, 4).map((task) => (
                <div className="task-row" key={task.id}>
                  <span className={`task-check ${task.status === 'completed' ? 'is-checked' : ''}`}>{task.status === 'completed' && <Check size={12} />}</span>
                  <div className="task-row-info"><strong>{task.title}</strong><span>{getStaffName(task.assigned_to, staff)}</span></div>
                  <span className={`priority-dot priority-${task.priority}`} title={`${task.priority} priority`} />
                </div>
              ))}
            </div>
          )}
          <button className="panel-footer-link" onClick={() => onNavigate('tasks')}>Go to task board <ArrowUpRight size={15} /></button>
        </section>
      </div>

      <section className="team-strip">
        <div className="team-intro"><div className="team-icon"><Users size={18} /></div><div><h3>Your school team</h3><p>Great things happen when we work together.</p></div></div>
        <div className="avatar-stack">
          {staff.slice(0, 4).map((member, index) => <span className={`staff-avatar avatar-${index}`} key={member.id} title={member.full_name}>{initials(member.full_name)}</span>)}
          {staff.length > 4 && <span className="avatar-extra">+{staff.length - 4}</span>}
          {staff.length === 0 && <span className="staff-avatar avatar-empty"><Users size={16} /></span>}
        </div>
        <button className="text-button" onClick={() => onNavigate('staff')}>View directory <ArrowUpRight size={15} /></button>
      </section>
    </>
  )
}

function StatCard({ label, value, detail, icon, tone }: { label: string; value: string | number; detail: string; icon: ReactNode; tone: string }) {
  return (
    <div className="stat-card">
      <div className="stat-top"><span>{label}</span><span className={`stat-icon tone-${tone}`}>{icon}</span></div>
      <div className="stat-number">{value}</div>
      <div className="stat-foot"><span>{detail}</span><span className="stat-trend"><ArrowDownRight size={14} /></span></div>
    </div>
  )
}

function LoadingRows() {
  return <div className="loading-rows"><span /><span /><span /></div>
}

function EmptyState({ title, copy, action, onAction }: { title: string; copy: string; action: string; onAction: () => void }) {
  return <div className="empty-state"><div className="empty-icon"><CalendarDays size={19} /></div><strong>{title}</strong><p>{copy}</p><button className="text-button" onClick={onAction}>{action} <ArrowUpRight size={14} /></button></div>
}

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return <label className="search-box"><Search size={17} /><input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} /></label>
}

function EventsPage({ events, loading, search, setSearch, onEdit, onDelete }: {
  events: SchoolEvent[]
  loading: boolean
  search: string
  setSearch: (value: string) => void
  onEdit: (event: SchoolEvent) => void
  onDelete: (id: string, title: string) => void
}) {
  const byMonth = useMemo(() => {
    const groups = new Map<string, SchoolEvent[]>()
    for (const event of events) {
      const date = new Date(`${event.event_date.slice(0, 10)}T12:00:00`)
      const month = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(date)
      groups.set(month, [...(groups.get(month) ?? []), event])
    }
    return [...groups.entries()]
  }, [events])
  return (
    <section className="panel records-panel">
      <div className="records-toolbar">
        <div className="view-tabs"><span className="view-tab active"><CalendarDays size={15} /> List view</span></div>
        <SearchBox value={search} onChange={setSearch} placeholder="Search events..." />
      </div>
      {loading ? <LoadingRows /> : events.length === 0 ? <div className="large-empty"><CalendarDays size={25} /><h3>No events found</h3><p>Create your first school event to keep everyone in the loop.</p></div> : (
        <div className="event-groups">
          {byMonth.map(([month, monthEvents]) => (
            <div className="event-group" key={month}>
              <h3>{month}</h3>
              {monthEvents.map((event) => (
                <div className="record-row event-record" key={event.id}>
                  <span className="event-date"><strong>{new Intl.DateTimeFormat('en', { day: '2-digit' }).format(new Date(`${event.event_date.slice(0, 10)}T12:00:00`))}</strong><small>{new Intl.DateTimeFormat('en', { weekday: 'short' }).format(new Date(`${event.event_date.slice(0, 10)}T12:00:00`))}</small></span>
                  <div className="record-main"><strong>{event.title}</strong><span>{event.description || event.category}</span></div>
                  <span className="event-category">{event.category}</span>
                  <span className="record-location"><MapPin size={14} />{event.location || 'School grounds'}</span>
                  <span className="record-date">{displayDate(event.event_date)}</span>
                  <RecordActions onEdit={() => onEdit(event)} onDelete={() => onDelete(event.id, event.title)} />
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

function TasksPage({ tasks, loading, search, setSearch, filter, setFilter, getStaffName, onEdit, onDelete, onStatusChange }: {
  tasks: SchoolTask[]
  loading: boolean
  search: string
  setSearch: (value: string) => void
  filter: string
  setFilter: (value: string) => void
  getStaffName: (id: string | null) => string
  onEdit: (task: SchoolTask) => void
  onDelete: (id: string, title: string) => void
  onStatusChange: (task: SchoolTask, status: TaskStatus) => void
}) {
  return (
    <section className="panel records-panel">
      <div className="records-toolbar task-toolbar">
        <div className="filter-tabs" role="tablist" aria-label="Filter tasks">
          {[['all', 'All tasks'], ['pending', 'To do'], ['in_progress', 'In progress'], ['completed', 'Done']].map(([value, label]) => (
            <button key={value} className={`filter-tab ${filter === value ? 'active' : ''}`} onClick={() => setFilter(value)}>{label}</button>
          ))}
        </div>
        <SearchBox value={search} onChange={setSearch} placeholder="Search tasks..." />
      </div>
      {loading ? <LoadingRows /> : tasks.length === 0 ? <div className="large-empty"><ListTodo size={25} /><h3>No tasks found</h3><p>Try a different filter, or create a task for your team.</p></div> : (
        <div className="task-table-wrap">
          <table className="task-table">
            <thead><tr><th>Task</th><th>Assigned to</th><th>Due date</th><th>Priority</th><th>Status</th><th /></tr></thead>
            <tbody>{tasks.map((task) => (
              <tr key={task.id}>
                <td><div className="table-task-title"><span className={`task-check ${task.status === 'completed' ? 'is-checked' : ''}`}>{task.status === 'completed' && <Check size={12} />}</span><div><strong>{task.title}</strong><small>{task.description || 'No description'}</small></div></div></td>
                <td><span className="assignee"><span className="mini-avatar">{initials(getStaffName(task.assigned_to))}</span>{getStaffName(task.assigned_to)}</span></td>
                <td className="due-date">{displayDate(task.due_date)}</td>
                <td><span className={`priority-label priority-label-${task.priority}`}><i />{readableStatus(task.priority)}</span></td>
                <td>
                  <select className={`status-select status-${task.status}`} value={task.status} onChange={(event) => onStatusChange(task, event.target.value as TaskStatus)} aria-label={`Status for ${task.title}`}>
                    <option value="pending">To do</option><option value="in_progress">In progress</option><option value="completed">Done</option>
                  </select>
                </td>
                <td><RecordActions onEdit={() => onEdit(task)} onDelete={() => onDelete(task.id, task.title)} /></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <div className="table-footnote"><span><span className="footnote-dot" /> {tasks.length} task{tasks.length === 1 ? '' : 's'} shown</span><span>Assign tasks to keep everyone moving in the same direction.</span></div>
    </section>
  )
}

function StaffPage({ staff, tasks, loading, search, setSearch, onEdit, onDelete }: {
  staff: StaffMember[]
  tasks: SchoolTask[]
  loading: boolean
  search: string
  setSearch: (value: string) => void
  onEdit: (member: StaffMember) => void
  onDelete: (id: string, name: string) => void
}) {
  return (
    <section className="panel records-panel">
      <div className="records-toolbar">
        <div className="staff-summary"><span className="staff-count">{staff.length}</span><span>team members</span></div>
        <SearchBox value={search} onChange={setSearch} placeholder="Search staff..." />
      </div>
      {loading ? <LoadingRows /> : staff.length === 0 ? <div className="large-empty"><Users size={25} /><h3>Your directory is ready</h3><p>Add staff members so tasks can be assigned to the right people.</p></div> : (
        <div className="staff-grid">
          {staff.map((member, index) => {
            const assignedCount = tasks.filter((task) => task.assigned_to === member.id && task.status !== 'completed').length
            return (
              <article className="staff-card" key={member.id}>
                <div className="staff-card-top"><div className={`staff-card-avatar avatar-${index % 4}`}>{initials(member.full_name)}</div><RecordActions onEdit={() => onEdit(member)} onDelete={() => onDelete(member.id, member.full_name)} /></div>
                <h3>{member.full_name}</h3><span className="staff-role">{member.role}</span>
                <div className="staff-contact">{member.email && <a href={`mailto:${member.email}`}>{member.email}</a>}{member.phone && <a href={`tel:${member.phone}`}>{member.phone}</a>}</div>
                <div className="staff-card-foot"><span><ListTodo size={14} /> {assignedCount} open task{assignedCount === 1 ? '' : 's'}</span><span className="staff-active"><i /> Active</span></div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}

function RecordActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="record-actions">
      <button className="icon-button small-icon" aria-label="Record actions" onClick={() => setOpen(!open)}><MoreHorizontal size={18} /></button>
      {open && <div className="action-menu"><button onClick={() => { setOpen(false); onEdit() }}>Edit</button><button className="danger-action" onClick={() => { setOpen(false); onDelete() }}>Delete</button></div>}
    </div>
  )
}

function RecordModal({ form, staff, onClose, onSubmit }: {
  form: RecordForm
  staff: StaffMember[]
  onClose: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}) {
  const editing = Boolean(form.record)
  const record = form.record
  const title = form.type === 'event' ? 'school event' : form.type === 'task' ? 'task' : 'staff member'
  const inputValue = (key: string) => {
    if (!record || !(key in record)) return ''
    return String(record[key as keyof typeof record] ?? '')
  }
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <form className="record-modal" onSubmit={onSubmit}>
        <div className="modal-header"><div><span className="modal-eyebrow">{editing ? 'UPDATE RECORD' : 'NEW RECORD'}</span><h2>{editing ? 'Edit' : 'Create'} {title}</h2></div><button type="button" className="icon-button" onClick={onClose} aria-label="Close"><X size={20} /></button></div>
        {form.type === 'event' && (
          <>
            <FormField name="title" label="Event name" required defaultValue={inputValue('title')} placeholder="e.g. Parents’ open day" />
            <div className="form-grid"><FormField name="event_date" label="Date" required type="date" defaultValue={inputValue('event_date').slice(0, 10)} /><FormField name="category" label="Category" required as="select" defaultValue={inputValue('category') || 'School event'} options={['School event', 'Academic', 'Sports', 'Community', 'Meeting', 'Holiday']} /></div>
            <div className="form-grid"><FormField name="location" label="Location" defaultValue={inputValue('location')} placeholder="e.g. School grounds" /><FormField name="coordinator_id" label="Coordinator" as="select" defaultValue={inputValue('coordinator_id')} options={['', ...staff.map((member) => member.id)]} optionLabels={['Unassigned', ...staff.map((member) => member.full_name)]} /></div>
            <FormField name="description" label="Notes" as="textarea" defaultValue={inputValue('description')} placeholder="Add helpful details for the team..." />
          </>
        )}
        {form.type === 'task' && (
          <>
            <FormField name="title" label="Task name" required defaultValue={inputValue('title')} placeholder="e.g. Prepare term assembly" />
            <FormField name="description" label="Description" as="textarea" defaultValue={inputValue('description')} placeholder="What needs to be done?" />
            <div className="form-grid"><FormField name="assigned_to" label="Assign to" as="select" defaultValue={inputValue('assigned_to')} options={['', ...staff.map((member) => member.id)]} optionLabels={['Unassigned', ...staff.map((member) => member.full_name)]} /><FormField name="due_date" label="Due date" type="date" defaultValue={inputValue('due_date').slice(0, 10)} /></div>
            <div className="form-grid"><FormField name="priority" label="Priority" as="select" defaultValue={inputValue('priority') || 'medium'} options={['low', 'medium', 'high']} optionLabels={['Low', 'Medium', 'High']} /><FormField name="status" label="Status" as="select" defaultValue={inputValue('status') || 'pending'} options={['pending', 'in_progress', 'completed']} optionLabels={['To do', 'In progress', 'Done']} /></div>
          </>
        )}
        {form.type === 'staff' && (
          <>
            <FormField name="full_name" label="Full name" required defaultValue={inputValue('full_name')} placeholder="e.g. Thandiwe Ndlovu" />
            <FormField name="role" label="Role" required defaultValue={inputValue('role')} placeholder="e.g. Grade 5 teacher" />
            <div className="form-grid"><FormField name="email" label="Email address" type="email" defaultValue={inputValue('email')} placeholder="name@school.org" /><FormField name="phone" label="Phone number" type="tel" defaultValue={inputValue('phone')} placeholder="+263 ..." /></div>
          </>
        )}
        <div className="modal-footer"><button type="button" className="button button-outline" onClick={onClose}>Cancel</button><button className="button button-primary" type="submit">{editing ? 'Save changes' : `Create ${title}`}</button></div>
      </form>
    </div>
  )
}

function FormField({ name, label, required, type = 'text', defaultValue, placeholder, as = 'input', options = [], optionLabels = [] }: {
  name: string
  label: string
  required?: boolean
  type?: string
  defaultValue?: string
  placeholder?: string
  as?: 'input' | 'select' | 'textarea'
  options?: string[]
  optionLabels?: string[]
}) {
  return (
    <label className="form-field">{label}{required && <span className="required-mark"> *</span>}
      {as === 'select' ? <select name={name} defaultValue={defaultValue}>{options.map((option, index) => <option value={option} key={option || 'none'}>{optionLabels[index] ?? readableStatus(option)}</option>)}</select>
        : as === 'textarea' ? <textarea name={name} defaultValue={defaultValue} placeholder={placeholder} rows={3} />
          : <input name={name} type={type} required={required} defaultValue={defaultValue} placeholder={placeholder} />}
    </label>
  )
}

export default App
