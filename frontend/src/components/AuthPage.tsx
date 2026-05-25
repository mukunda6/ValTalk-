import React, { useState, useEffect } from 'react'
import { useValtalkStore } from '../store/valtalkStore'
import { KeyRound, User as UserIcon, ShieldAlert, Sparkles, UserPlus, LogIn } from 'lucide-react'

export const AuthPage: React.FC = () => {
  const [isLogin, setIsLogin] = useState(true)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [avatarSeed, setAvatarSeed] = useState('')
  const { login, register, authLoading, authError } = useValtalkStore()

  useEffect(() => {
    if (username.length >= 3) {
      setAvatarSeed(`https://api.dicebear.com/7.x/pixel-art/svg?seed=${username.trim().toLowerCase()}`)
    } else {
      setAvatarSeed('https://api.dicebear.com/7.x/pixel-art/svg?seed=valtalk')
    }
  }, [username])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!username.trim() || !password) return

    if (isLogin) {
      await login(username.trim(), password)
    } else {
      await register(username.trim(), password, avatarSeed)
    }
  }

  return (
    <div className="relative flex items-center justify-center min-h-screen overflow-hidden bg-dark-950 font-sans">
      {/* Premium Ambient Background Glows */}
      <div className="absolute top-1/4 left-1/4 radial-glow -translate-x-1/2 -translate-y-1/2"></div>
      <div className="absolute bottom-1/4 right-1/4 radial-glow translate-x-1/2 translate-y-1/2" style={{ background: 'radial-gradient(circle, rgba(244, 63, 94, 0.06) 0%, rgba(244, 63, 94, 0) 70%)' }}></div>

      <div className="w-full max-w-md px-6 py-8 mx-4 rounded-3xl glass-panel shadow-glass border border-white/10 z-10">
        
        {/* Brand Banner */}
        <div className="flex flex-col items-center mb-8 text-center">
          <div className="relative flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-tr from-valkey-500 to-rose-600 shadow-lg shadow-valkey-500/30 animate-pulse mb-3">
            <span className="text-3xl">🔥</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white via-slate-100 to-valkey-400">
            ValTalk
          </h1>
          <p className="mt-1 text-sm text-slate-400 font-medium">
            Real-Time Engine powered by Valkey
          </p>
        </div>

        {/* Error Dialog */}
        {authError && (
          <div className="flex items-center gap-3 p-4 mb-6 text-sm text-rose-200 border border-rose-500/20 bg-rose-500/10 rounded-2xl">
            <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0" />
            <span>{authError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Avatar Preview during Registration */}
          {!isLogin && (
            <div className="flex flex-col items-center justify-center p-3 mb-2 space-y-2 rounded-2xl bg-slate-900/40 border border-white/5">
              <span className="text-xs font-semibold tracking-wider text-slate-400 uppercase">Generated Avatar</span>
              <img
                src={avatarSeed}
                alt="Dicebear seeded avatar"
                className="w-20 h-20 border-2 rounded-full border-valkey-500/30 bg-slate-800 shadow-md transition-all duration-300 transform hover:rotate-12"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Username</label>
            <div className="relative">
              <UserIcon className="absolute w-5 h-5 -translate-y-1/2 left-4 top-1/2 text-slate-500" />
              <input
                type="text"
                placeholder="Enter username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                className="w-full pl-12 pr-4 py-3 rounded-2xl glass-input text-slate-200"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Password</label>
            <div className="relative">
              <KeyRound className="absolute w-5 h-5 -translate-y-1/2 left-4 top-1/2 text-slate-500" />
              <input
                type="password"
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full pl-12 pr-4 py-3 rounded-2xl glass-input text-slate-200"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={authLoading}
            className="w-full py-3.5 mt-2 rounded-2xl bg-gradient-to-r from-valkey-500 to-rose-600 hover:from-valkey-600 hover:to-rose-700 text-white font-semibold text-sm hover-scale shadow-lg shadow-valkey-500/20 flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {authLoading ? (
              <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
            ) : isLogin ? (
              <>
                <LogIn className="w-4 h-4" />
                <span>Log In</span>
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4" />
                <span>Create Account</span>
              </>
            )}
          </button>
        </form>

        {/* Toggle Form state link */}
        <div className="mt-6 text-center">
          <button
            onClick={() => setIsLogin(!isLogin)}
            className="text-xs font-medium text-slate-400 hover:text-valkey-400 transition-colors duration-200"
          >
            {isLogin ? (
              <span className="flex items-center gap-1.5 justify-center">
                New to ValTalk? <span className="font-semibold text-valkey-500 hover:underline flex items-center gap-0.5">Register account <Sparkles className="w-3.5 h-3.5" /></span>
              </span>
            ) : (
              <span className="flex items-center gap-1.5 justify-center">
                Already registered? <span className="font-semibold text-valkey-500 hover:underline">Log in now</span>
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
