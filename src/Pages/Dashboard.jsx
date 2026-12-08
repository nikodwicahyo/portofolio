import { useEffect, useRef, useState } from 'react'
import { Routes, Route, Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { getSupabase } from '../supabase'
import Projects from './dashboard/Projects'
import Certificates from './dashboard/Certificates'
import Comments from './dashboard/Comments'
import Experiences from './dashboard/Experiences'
import TechStack from './dashboard/TechStack'
import CVDocuments from './dashboard/CVDocuments'
import { FolderGit2, Award, MessageSquare, LogOut, LayoutDashboard, Menu, Briefcase, Boxes, FileText, Sun, Moon, Home, X } from 'lucide-react'
import useTheme from '../hooks/useTheme'

const NAV_ITEMS = [
  { to: '/dashboard/projects', label: 'Projects', icon: FolderGit2 },
  { to: '/dashboard/experiences', label: 'Experiences', icon: Briefcase },
  { to: '/dashboard/certificates', label: 'Certificates', icon: Award },
  { to: '/dashboard/cv', label: 'CV', icon: FileText },
  { to: '/dashboard/tech-stacks', label: 'Tech Stacks', icon: Boxes },
  { to: '/dashboard/comments', label: 'Comments', icon: MessageSquare },
]

export default function Dashboard() {
  const location = useLocation()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const menuButtonRef = useRef(null)

  // Escape closes the mobile drawer and returns focus to its trigger (R-32).
  useEffect(() => {
    if (!sidebarOpen) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setSidebarOpen(false)
        menuButtonRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sidebarOpen])
  const { theme, toggleTheme } = useTheme()

  const handleLogout = async () => {
    try {
      const sb = getSupabase();
      if (sb) await sb.auth.signOut();
    } catch {
      // best-effort: still clear local state below
    } finally {
      // Don't leave admin data cached for the next user on a shared machine.
      try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (k && (k.startsWith('dashboard_') || k === 'projects_v2')) localStorage.removeItem(k);
        }
      } catch { /* best-effort */ }
      navigate('/login');
    }
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full p-5 gap-5">
      {/* Logo */}
      <div className="flex items-center gap-3 px-1 shrink-0">
        <div className="relative w-9 h-9 bg-soft rounded-xl border border-edge flex items-center justify-center">
          <LayoutDashboard className="w-4 h-4 text-primary" />
        </div>
        <div>
          <p className="text-sm font-semibold text-primary">Dashboard</p>
          <p className="text-xs text-muted">Admin Panel</p>
        </div>
        <button
          type="button"
          onClick={() => { setSidebarOpen(false); menuButtonRef.current?.focus() }}
          aria-label="Close navigation menu"
          className="ml-auto flex h-11 w-11 items-center justify-center rounded-lg text-secondary hover:text-primary hover:bg-soft transition-colors lg:hidden"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {/* Nav */}
      <nav className="flex flex-col gap-1 flex-1 min-h-0 overflow-y-auto">
        <p className="text-xs text-muted uppercase tracking-widest px-3 mb-2 shrink-0">Menu</p>
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
          const currentPath = location.pathname.replace(/\/$/, '')
          const active = currentPath === to || currentPath.startsWith(to + '/')
          return (
            <Link
              key={to}
              to={to}
              aria-current={active ? 'page' : undefined}
              onClick={() => setSidebarOpen(false)}
              className={`flex items-center gap-3 min-h-11 px-3 py-2.5 rounded-xl transition-all duration-200 text-sm font-medium shrink-0 ${
                active
                  ? 'bg-soft-strong border border-edge-strong text-primary'
                  : 'text-secondary hover:text-primary hover:bg-soft border border-transparent'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-primary' : ''}`} />
              {label}
              {active && <span className="ml-auto w-1.5 h-1.5 rounded-full bg-primary" />}
            </Link>
          )
        })}
      </nav>

      {/* Bottom Actions */}
      <div className="shrink-0 flex flex-row sm:flex-col gap-2 sm:gap-1 pt-2 border-t border-edge justify-center sm:justify-start">
        {/* Theme Toggle */}
        <button
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          className="flex items-center justify-center sm:justify-start min-h-11 gap-3 px-3 py-2.5 rounded-xl text-secondary hover:text-primary hover:bg-soft border border-transparent transition-all duration-200 text-sm"
        >
          {theme === "dark" ? <Sun className="w-4 h-4 shrink-0" /> : <Moon className="w-4 h-4 shrink-0" />}
          <span className="hidden sm:inline">{theme === "dark" ? "Light Mode" : "Dark Mode"}</span>
        </button>

        {/* Back to Home */}
        <Link
          to="/"
          onClick={() => setSidebarOpen(false)}
          aria-label="Back to Home"
          className="flex items-center justify-center sm:justify-start min-h-11 gap-3 px-3 py-2.5 rounded-xl text-secondary hover:text-primary hover:bg-soft border border-transparent transition-all duration-200 text-sm"
        >
          <Home className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">Back to Home</span>
        </Link>

        {/* Logout */}
        <button
          onClick={handleLogout}
          aria-label="Sign Out"
          className="flex items-center justify-center sm:justify-start min-h-11 gap-3 px-3 py-2.5 rounded-xl text-muted hover:text-red-400 hover:bg-red-500/5 border border-transparent hover:border-red-500/15 transition-all duration-200 text-sm"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">Sign Out</span>
        </button>
      </div>
    </div>
  )

  return (
    // Kunci: TIDAK pakai overflow-hidden di sini supaya scrollbar main bisa diklik
    <div className="flex text-primary" style={{ height: '100dvh' }}>
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-black/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar - desktop: sticky, tinggi 100dvh */}
      <aside
        className="hidden lg:flex w-60 shrink-0 flex-col border-r border-edge bg-sidebar"
        style={{ height: '100dvh', position: 'sticky', top: 0 }}
      >
        <SidebarContent />
      </aside>

      {/* Sidebar - mobile drawer */}
      <aside
        id="dashboard-sidebar-mobile"
        className={`fixed inset-y-0 left-0 z-30 w-60 flex flex-col border-r border-edge bg-sidebar transition-transform duration-300 lg:hidden ${
          sidebarOpen ? 'translate-x-0 visible' : '-translate-x-full invisible'
        }`}
      >
        <SidebarContent />
      </aside>

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Mobile topbar */}
        <div className="lg:hidden flex items-center gap-3 px-4 py-3 border-b border-edge bg-sidebar shrink-0">
          <button
            ref={menuButtonRef}
            onClick={() => setSidebarOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={sidebarOpen}
            aria-controls="dashboard-sidebar-mobile"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-edge text-secondary hover:text-primary transition-colors"
          >
            <Menu className="w-4 h-4" aria-hidden="true" />
          </button>
          <span className="text-sm font-medium text-primary">Dashboard</span>
        </div>

        {/* Hanya main yang overflow-y-auto — scrollbar bisa diklik normal */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <Routes>
            <Route index element={<Navigate to="/dashboard/projects" replace />} />
            <Route path="projects" element={<Projects />} />
            <Route path="experiences" element={<Experiences />} />
            <Route path="certificates" element={<Certificates />} />
            <Route path="cv" element={<CVDocuments />} />
            <Route path="tech-stacks" element={<TechStack />} />
            <Route path="comments" element={<Comments />} />
          </Routes>
        </main>
      </div>
    </div>
  )
}