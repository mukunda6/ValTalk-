import React, { useEffect, useState } from 'react'
import { useValtalkStore } from '../store/valtalkStore'
import { X, Activity, Server, Database, Users, MessageCircle, BarChart3, Bell, KeySquare, Inbox } from 'lucide-react'

interface AnalyticsDashboardProps {
  onClose: () => void
}

export const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({ onClose }) => {
  const { analytics, fetchAnalytics } = useValtalkStore()
  const [autoRefresh, setAutoRefresh] = useState(true)

  useEffect(() => {
    fetchAnalytics()
    if (!autoRefresh) return

    const poll = setInterval(() => {
      fetchAnalytics()
    }, 2000)

    return () => clearInterval(poll)
  }, [autoRefresh])

  if (!analytics) {
    return (
      <div className="fixed inset-y-0 right-0 w-96 bg-slate-950/95 backdrop-blur-xl border-l border-white/10 p-6 flex flex-col justify-center items-center z-40 select-none text-slate-400">
        <div className="w-8 h-8 border-2 border-valkey-500 border-t-transparent rounded-full animate-spin mb-4" />
        <span className="text-xs font-bold uppercase tracking-wider">Gathering Valkey Statistics...</span>
      </div>
    )
  }

  const { metrics, db_stats } = analytics

  return (
    <div className="fixed inset-y-0 right-0 w-96 bg-slate-950/90 backdrop-blur-xl border-l border-white/10 p-5 flex flex-col z-40 shadow-2xl font-sans text-slate-100 overflow-y-auto">
      
      {/* Drawer Header */}
      <div className="flex items-center justify-between pb-4 border-b border-white/5 mb-5 shrink-0">
        <div className="flex items-center gap-2">
          <Activity className="w-5 h-5 text-valkey-400 animate-pulse" />
          <div>
            <h2 className="font-bold text-sm text-white">Valkey Systems Dashboard</h2>
            <span className="block text-[8px] font-bold text-slate-500 uppercase tracking-widest mt-0.5">Live Metrics Engine</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`p-1.5 rounded-xl border text-[9px] font-bold uppercase tracking-wider transition-all duration-200 ${
              autoRefresh 
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' 
                : 'bg-slate-800 border-white/5 text-slate-400'
            }`}
            title="Toggle Auto Refresh"
          >
            {autoRefresh ? 'LIVE' : 'PAUSED'}
          </button>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-slate-800 rounded-xl text-slate-400 hover:text-white transition-all duration-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Grid: 3x2 Metrics Telemetry Cards */}
      <div className="grid grid-cols-2 gap-3 shrink-0">
        
        {/* Live Users Card */}
        <div className="p-3.5 rounded-2xl bg-slate-900/60 border border-white/5 flex flex-col justify-between h-24 shadow-sm">
          <div className="flex justify-between items-start text-cyan-400">
            <Users className="w-4 h-4" />
            <span className="text-[8px] font-bold uppercase tracking-wider text-slate-500">Live Online</span>
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold text-white tracking-tight">{metrics.live_online_users}</span>
            <span className="text-[9px] font-medium text-slate-400 block mt-0.5">active in last 5m</span>
          </div>
        </div>

        {/* Message Velocity Card */}
        <div className="p-3.5 rounded-2xl bg-slate-900/60 border border-white/5 flex flex-col justify-between h-24 shadow-sm">
          <div className="flex justify-between items-start text-valkey-400">
            <Activity className="w-4 h-4" />
            <span className="text-[8px] font-bold uppercase tracking-wider text-slate-500">Velocity</span>
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold text-white tracking-tight">{metrics.messages_per_second}</span>
            <span className="text-[9px] font-medium text-slate-400 block mt-0.5">messages / sec</span>
          </div>
        </div>

        {/* NEW! Offline Backlog Card */}
        <div className="p-3.5 rounded-2xl bg-slate-900/60 border border-white/5 flex flex-col justify-between h-24 shadow-sm hover:border-violet-500/20 transition-colors">
          <div className="flex justify-between items-start text-violet-400">
            <Inbox className="w-4 h-4 animate-pulse" />
            <span className="text-[8px] font-bold uppercase tracking-wider text-slate-500">Offline Backlog</span>
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold text-white tracking-tight">{metrics.unread_backlog}</span>
            <span className="text-[9px] font-medium text-slate-400 block mt-0.5">undelivered msgs</span>
          </div>
        </div>

        {/* Active Sessions Counter Card */}
        <div className="p-3.5 rounded-2xl bg-slate-900/60 border border-white/5 flex flex-col justify-between h-24 shadow-sm">
          <div className="flex justify-between items-start text-sky-400">
            <KeySquare className="w-4 h-4" />
            <span className="text-[8px] font-bold uppercase tracking-wider text-slate-500">Active Sessions</span>
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold text-white tracking-tight">{metrics.active_sessions}</span>
            <span className="text-[9px] font-medium text-slate-400 block mt-0.5">stateful tokens ZSET</span>
          </div>
        </div>

        {/* Notifications Queued Card */}
        <div className="p-3.5 rounded-2xl bg-slate-900/60 border border-white/5 flex flex-col justify-between h-24 shadow-sm">
          <div className="flex justify-between items-start text-amber-400">
            <Bell className="w-4 h-4" />
            <span className="text-[8px] font-bold uppercase tracking-wider text-slate-500">Alerts Queued</span>
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold text-white tracking-tight">{metrics.notifications_queued}</span>
            <span className="text-[9px] font-medium text-slate-400 block mt-0.5">mention alerts LIST</span>
          </div>
        </div>

        {/* Total Registered Profiles */}
        <div className="p-3.5 rounded-2xl bg-slate-900/60 border border-white/5 flex flex-col justify-between h-24 shadow-sm">
          <div className="flex justify-between items-start text-emerald-400">
            <Database className="w-4 h-4" />
            <span className="text-[8px] font-bold uppercase tracking-wider text-slate-500">Registered</span>
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold text-white tracking-tight">{metrics.total_users}</span>
            <span className="text-[9px] font-medium text-slate-400 block mt-0.5">registered profiles</span>
          </div>
        </div>

      </div>

      {/* Global platforms message summary */}
      <div className="mt-3 p-3 rounded-xl bg-slate-900/30 border border-white/5 text-slate-400 text-xs font-semibold flex justify-between items-center">
        <span className="flex items-center gap-1.5 text-slate-300">
          <MessageCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>Total Messages Handled</span>
        </span>
        <span className="text-white font-extrabold text-sm">{metrics.total_messages}</span>
      </div>

      {/* Valkey Engine Memory utilization status panel */}
      <div className="mt-6 p-4 rounded-2xl bg-gradient-to-br from-slate-900/80 to-slate-950/40 border border-white/5 space-y-4 shrink-0 shadow-lg">
        <div className="flex items-center justify-between text-xs font-bold text-white border-b border-white/5 pb-2">
          <span className="flex items-center gap-1.5">
            <Server className="w-4 h-4 text-rose-400" />
            <span>Valkey Diagnostics</span>
          </span>
          <span className="px-2 py-0.5 text-[8px] font-extrabold rounded-md bg-valkey-500/20 text-valkey-400 border border-valkey-500/10 tracking-widest uppercase">
            {db_stats.engine}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-4 text-xs">
          <div>
            <span className="text-[9px] font-semibold text-slate-400 uppercase tracking-wider block">Allocated RAM</span>
            <span className="text-sm font-extrabold text-white block mt-0.5">{db_stats.used_memory}</span>
          </div>
          <div>
            <span className="text-[9px] font-semibold text-slate-400 uppercase tracking-wider block">Peak Utilized RAM</span>
            <span className="text-sm font-extrabold text-white block mt-0.5">{db_stats.peak_memory}</span>
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[9px] font-bold text-slate-500 uppercase tracking-wider">
            <span>Memory Pressure</span>
            <span className="text-slate-400 font-semibold">Optimal</span>
          </div>
          <div className="w-full h-2.5 bg-slate-950 rounded-full border border-white/5 overflow-hidden">
            <div className="h-full bg-gradient-to-r from-emerald-500 via-amber-500 to-rose-500 rounded-full" style={{ width: '12%' }} />
          </div>
        </div>
      </div>

      {/* Auxiliary platform metrics */}
      <div className="mt-6 space-y-4 flex-1">
        <h3 className="font-bold text-xs text-white uppercase tracking-wider flex items-center gap-1.5 pb-2 border-b border-white/5">
          <BarChart3 className="w-4 h-4 text-cyan-400" /> Key-Value Schema Counts
        </h3>

        <div className="space-y-3.5 text-xs">
          {/* Active groups set card */}
          <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/30 border border-white/5">
            <div className="flex items-center gap-2">
              <span className="text-base select-none">💬</span>
              <div>
                <span className="font-bold text-slate-200">Active Groups</span>
                <span className="text-[8px] font-semibold text-slate-500 block uppercase tracking-wider mt-0.5">Valkey Set Schema</span>
              </div>
            </div>
            <span className="font-extrabold text-white text-sm">{metrics.active_groups}</span>
          </div>

          {/* Expiring stories set card */}
          <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/30 border border-white/5">
            <div className="flex items-center gap-2">
              <span className="text-base select-none">✨</span>
              <div>
                <span className="font-bold text-slate-200">Active Stories</span>
                <span className="text-[8px] font-semibold text-slate-500 block uppercase tracking-wider mt-0.5">Valkey Sorted Set (TTL)</span>
              </div>
            </div>
            <span className="font-extrabold text-white text-sm">{metrics.active_stories}</span>
          </div>

          {/* Ephemeral story views card */}
          <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/30 border border-white/5">
            <div className="flex items-center gap-2">
              <span className="text-base select-none">👁️</span>
              <div>
                <span className="font-bold text-slate-200">Story Views</span>
                <span className="text-[8px] font-semibold text-slate-500 block uppercase tracking-wider mt-0.5">Valkey Counters (INCR)</span>
              </div>
            </div>
            <span className="font-extrabold text-white text-sm">{metrics.total_story_views}</span>
          </div>
        </div>
      </div>

      {/* Footer diagnostic notice */}
      <div className="mt-8 pt-4 border-t border-white/5 text-[9px] font-semibold text-slate-500 text-center uppercase tracking-widest shrink-0">
        <span>Valkey Datastore is operational</span>
      </div>

    </div>
  )
}
