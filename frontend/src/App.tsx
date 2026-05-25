import React, { useEffect, useState } from 'react'
import { useValtalkStore } from './store/valtalkStore'
import { AuthPage } from './components/AuthPage'
import { Sidebar } from './components/Sidebar'
import { ChatWindow } from './components/ChatWindow'
import { StoryTray } from './components/StoryTray'
import { StoryModal } from './components/StoryModal'
import { AnalyticsDashboard } from './components/AnalyticsDashboard'
import { BarChart3, Bell, X } from 'lucide-react'

const App: React.FC = () => {
  const { isAuthenticated, loadUserFromStorage, activeMentionPrompt, dismissMentionPrompt } = useValtalkStore()
  const [showAnalytics, setShowAnalytics] = useState(false)

  useEffect(() => {
    loadUserFromStorage()
  }, [])

  if (!isAuthenticated) {
    return <AuthPage />
  }

  return (
    <div className="relative flex w-screen h-screen overflow-hidden bg-dark-950 font-sans select-none">
      {/* Background Radial Glow highlights */}
      <div className="absolute top-1/4 left-1/4 radial-glow -translate-x-1/2 -translate-y-1/2 opacity-70"></div>
      
      {/* Floating User Mention Notification Alert Banner */}
      {activeMentionPrompt && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 w-full max-w-sm px-4 py-3.5 rounded-2xl glass-panel border border-valkey-500/30 bg-valkey-500/10 text-white z-50 shadow-2xl flex items-start justify-between gap-3 animate-slide-in">
          <div className="flex items-start gap-2.5 min-w-0">
            <Bell className="w-5 h-5 text-valkey-400 shrink-0 mt-0.5 animate-bounce" />
            <div className="min-w-0 text-left">
              <h4 className="font-bold text-xs uppercase tracking-wider text-valkey-400">Mention Alert!</h4>
              <span className="block text-[10px] font-semibold text-slate-300 mt-1 truncate">@{activeMentionPrompt.sender_name}:</span>
              <p className="text-[11px] text-slate-200 mt-0.5 leading-relaxed break-words">{activeMentionPrompt.text}</p>
            </div>
          </div>
          <button
            onClick={dismissMentionPrompt}
            className="p-1 hover:bg-white/10 rounded-lg text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Left side list Navigation panel */}
      <Sidebar />

      {/* Main chat center console */}
      <div className="flex-1 h-full flex flex-col min-w-0">
        
        {/* Header bar hosting the floating diagnostics button */}
        <div className="h-14 px-6 border-b border-white/5 bg-slate-900/40 flex items-center justify-between shrink-0 select-none">
          <div className="flex items-center gap-2">
            <span className="text-sm font-extrabold text-white tracking-wide uppercase">ValTalk Console</span>
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping shrink-0" />
          </div>

          <div className="flex items-center gap-3">
            {/* Systems monitor float button */}
            <button
              onClick={() => setShowAnalytics(!showAnalytics)}
              className="px-4 py-1.5 rounded-xl border border-valkey-500/20 bg-valkey-500/10 hover:bg-valkey-500/20 text-valkey-400 font-bold text-[10px] tracking-wider uppercase transition-all duration-300 flex items-center gap-1.5 shadow-sm hover-scale"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Inspect Valkey</span>
            </button>
          </div>
        </div>

        {/* Stories bar tray */}
        <StoryTray />

        {/* Conversation window log pane */}
        <div className="flex-1 min-h-0 bg-gradient-to-b from-slate-900/10 to-slate-950/40 relative">
          <ChatWindow />
        </div>
      </div>

      {/* Ephemeral story modal slides viewer overlay */}
      <StoryModal />

      {/* Admin live systems statistics diagnostics sliding drawer */}
      {showAnalytics && (
        <AnalyticsDashboard onClose={() => setShowAnalytics(false)} />
      )}
    </div>
  )
}

export default App
