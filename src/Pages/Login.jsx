import { useState } from 'react'
import { getSupabase } from "../supabase";
import { useNavigate, Link } from 'react-router-dom'
import { Mail, Lock, LogIn, ShieldCheck, Eye, EyeOff, ArrowLeft } from 'lucide-react'
import Swal from 'sweetalert2'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const navigate = useNavigate()

  const handleLogin = async (e) => {
    e.preventDefault()
    setLoading(true)
    const sb = getSupabase();
    if (!sb) {
      Swal.fire({ icon: 'error', title: 'Login Failed', text: 'Service unavailable. Please try again later.', confirmButtonColor: 'var(--invert)', background: 'var(--elevated)', color: 'var(--primary)' });
      setLoading(false);
      return
    }
    const { data, error } = await sb.auth.signInWithPassword({ email, password })
    if (error) {
      // Generic message: avoids user-enumeration via provider error strings.
      Swal.fire({ icon: 'error', title: 'Login Failed', text: 'Invalid email or password.', confirmButtonColor: 'var(--invert)', background: 'var(--elevated)', color: 'var(--primary)' });
      setLoading(false);
      return
    }

    const { data: profile } = await sb
      .from('profiles').select('role').eq('id', data.user.id).single()

    if (profile?.role !== 'admin') {
      await sb.auth.signOut()
      Swal.fire({ icon: 'error', title: 'Access Denied', text: 'You do not have admin access.', confirmButtonColor: 'var(--invert)', background: 'var(--elevated)', color: 'var(--primary)' });
      setLoading(false)
      return
    }
    navigate('/dashboard')
  }

  return (
    <div className="min-h-dvh flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="relative group">
          <div className="relative bg-surface border border-edge rounded-2xl p-8 space-y-7">

            {/* Header */}
            <div className="text-center space-y-3">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-soft border border-edge">
                <ShieldCheck className="w-3.5 h-3.5 text-secondary" aria-hidden="true" />
                <span className="text-primary text-xs font-medium">Admin Portal</span>
              </div>
              <h1 className="text-3xl font-bold text-primary">Welcome Back</h1>
              <p className="text-secondary text-sm">Sign in to manage your portfolio</p>
            </div>

            {/* Form */}
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="login-email" className="text-xs text-secondary uppercase tracking-wider">Email</label>
                <div className="login-field flex items-center bg-soft border border-edge rounded-xl overflow-hidden focus-within:border-edge-strong focus-within:ring-2 focus-within:ring-[var(--focus)] transition-colors">
                  <Mail className="w-4 h-4 text-muted ml-4 shrink-0" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="username"
                    placeholder="admin@example.com"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    required
                    className="w-full bg-transparent px-3 py-3 text-primary placeholder-muted text-sm outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="login-password" className="text-xs text-secondary uppercase tracking-wider">Password</label>
                <div className="login-field flex items-center bg-soft border border-edge rounded-xl overflow-hidden focus-within:border-edge-strong focus-within:ring-2 focus-within:ring-[var(--focus)] transition-colors">
                  <Lock className="w-4 h-4 text-muted ml-4 shrink-0" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    required
                    className="w-full bg-transparent px-3 py-3 text-primary placeholder-muted text-sm outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(prev => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    className="mr-1 flex h-11 w-11 shrink-0 items-center justify-center text-muted hover:text-primary transition-colors"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <button type="submit" disabled={loading} className="relative group/btn w-full mt-1 disabled:cursor-not-allowed disabled:opacity-60">
                <div className="relative h-11 bg-invert text-invert-text rounded-xl flex items-center justify-center gap-2 overflow-hidden hover:bg-invert-hover transition-colors">
                  {loading ? (
                    <>
                      <div className="w-5 h-5 border-2 border-black/20 border-t-black rounded-full animate-spin" aria-hidden="true" />
                      <span className="sr-only">Signing in</span>
                    </>
                  ) : (
                    <>
                      <span className="relative text-sm font-medium">Sign In</span>
                      <LogIn className="relative w-4 h-4 group-hover/btn:translate-x-1 transition-transform duration-300" />
                    </>
                  )}
                </div>
              </button>
            </form>
            <Link
              to="/"
              className="flex min-h-11 items-center justify-center gap-2 text-xs text-muted hover:text-primary transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}