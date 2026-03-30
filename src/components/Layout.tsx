import { NavLink, Outlet } from 'react-router-dom'

const navItems = [
  ['/', 'Home'],
  ['/dashboard', 'Dashboard'],
  ['/chapters', 'Capitoli'],
  ['/settings', 'Ollama'],
]

export function Layout() {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div>
          <p className="eyebrow">IT Skill</p>
          <h1>Assessment locale</h1>
          <p className="muted">Quiz brevi per capitolo, salvataggio locale ed export finale.</p>
        </div>
        <nav className="nav-list">
          {navItems.map(([to, label]) => (
            <NavLink key={to} to={to} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <main className="content-area">
        <Outlet />
      </main>
    </div>
  )
}
