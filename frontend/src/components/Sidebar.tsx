import React, { useState, useEffect } from 'react'
import { useValtalkStore, ChatPartner, Group } from '../store/valtalkStore'
import { MessageSquare, Users, Compass, Plus, LogOut, Search, UserPlus, ShieldAlert, Bell, Trash2, DoorOpen } from 'lucide-react'

export const Sidebar: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'dm' | 'group' | 'explore'>('dm')
  const [showCreateGroup, setShowCreateGroup] = useState(false)
  const [newGroupName, setNewGroupName] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [showNotifications, setShowNotifications] = useState(false)
  const [showStatusDropdown, setShowStatusDropdown] = useState(false)
  
  const {
    user,
    partners,
    groups,
    exploreGroups,
    currentPartner,
    currentGroup,
    selectPartner,
    selectGroup,
    createGroup,
    joinGroup,
    leaveGroup,
    logout,
    searchUsers,
    searchGroups,
    searchResults,
    groupSearchResults,
    clearSearchResults,
    notifications,
    fetchNotifications,
    clearNotifications,
    fetchExploreGroups,
    fetchPartners
  } = useValtalkStore()

  useEffect(() => {
    if (activeTab === 'explore') {
      fetchExploreGroups()
    }
  }, [activeTab])

  // Dynamic user & group search
  useEffect(() => {
    const delayDebounce = setTimeout(() => {
      if (searchQuery.trim()) {
        if (activeTab === 'dm') {
          searchUsers(searchQuery)
        } else {
          searchGroups(searchQuery)
        }
      } else {
        clearSearchResults()
      }
    }, 300) // 300ms debounce

    return () => clearTimeout(delayDebounce)
  }, [searchQuery, activeTab])

  const handleStatusChange = async (newStatus: string) => {
    try {
      const response = await fetch('http://localhost:8000/api/presence/status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('valtalk_token')}`
        },
        body: JSON.stringify({ status: newStatus })
      })
      if (response.ok) {
        fetchPartners()
      }
    } catch (e) {
      console.error(e)
    }
  }

  const handleCreateGroupSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newGroupName.trim()) return
    await createGroup(newGroupName.trim())
    setNewGroupName('')
    setShowCreateGroup(false)
  }

  const formatTime = (timestamp: number | null) => {
    if (!timestamp) return ''
    const date = new Date(timestamp * 1000)
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }

  const getStatusColorClass = (status?: string) => {
    switch (status) {
      case 'online': return 'bg-emerald-500 ring-2 ring-emerald-500/20'
      case 'away': return 'bg-amber-500 ring-2 ring-amber-500/20'
      case 'busy': return 'bg-rose-500 ring-2 ring-rose-500/20'
      case 'idle': return 'bg-sky-400 ring-2 ring-sky-400/20 animate-pulse'
      default: return 'bg-slate-500 ring-2 ring-slate-500/20'
    }
  }

  return (
    <div className="w-80 h-full flex flex-col bg-slate-900/60 border-r border-white/5 relative z-20">
      
      {/* Header Search and Action Panel */}
      <div className="p-4 border-b border-white/5 space-y-3 shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xl">🔥</span>
            <span className="font-bold text-lg tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white to-valkey-400">ValTalk</span>
          </div>
          
          <div className="flex items-center gap-1">
            {/* Notifications Button */}
            <button
              onClick={() => { setShowNotifications(!showNotifications); fetchNotifications(); }}
              className="p-2 hover:bg-slate-800/60 rounded-xl text-slate-400 hover:text-white relative transition-all duration-200"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              {notifications.length > 0 && (
                <div className="absolute top-1 right-1 w-2 h-2 rounded-full bg-valkey-500 animate-ping" />
              )}
            </button>

            <button
              onClick={() => setShowCreateGroup(true)}
              className="p-2 hover:bg-slate-800/60 rounded-xl text-slate-400 hover:text-white transition-all duration-200"
              title="Create Channel"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search input */}
        <div className="relative">
          <Search className="absolute w-4 h-4 text-slate-500 left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={activeTab === 'dm' ? "Search users to DM..." : "Search channels..."}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 text-xs rounded-xl glass-input text-slate-200"
          />
        </div>
      </div>

      {/* Primary Tab Switcher */}
      <div className="flex px-4 py-2 border-b border-white/5 gap-1.5 shrink-0 text-xs font-semibold text-slate-400">
        <button
          onClick={() => { setActiveTab('dm'); selectGroup(null); setSearchQuery(''); }}
          className={`flex-1 py-2 flex items-center justify-center gap-1.5 rounded-xl transition-all duration-200 ${
            activeTab === 'dm' ? 'bg-slate-800/80 text-white border border-white/5 shadow-md' : 'hover:bg-slate-800/30'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>DMs</span>
        </button>
        <button
          onClick={() => { setActiveTab('group'); selectPartner(null); setSearchQuery(''); }}
          className={`flex-1 py-2 flex items-center justify-center gap-1.5 rounded-xl transition-all duration-200 ${
            activeTab === 'group' ? 'bg-slate-800/80 text-white border border-white/5 shadow-md' : 'hover:bg-slate-800/30'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Groups</span>
        </button>
        <button
          onClick={() => { setActiveTab('explore'); selectGroup(null); selectPartner(null); setSearchQuery(''); }}
          className={`flex-1 py-2 flex items-center justify-center gap-1.5 rounded-xl transition-all duration-200 ${
            activeTab === 'explore' ? 'bg-slate-800/80 text-white border border-white/5 shadow-md' : 'hover:bg-slate-800/30'
          }`}
        >
          <Compass className="w-3.5 h-3.5" />
          <span>Explore</span>
        </button>
      </div>

      {/* Directory Item Lists */}
      <div className="flex-1 overflow-y-auto px-2 py-3 space-y-1">
        
        {/* DM LIST */}
        {activeTab === 'dm' && (
          searchQuery.trim() ? (
            /* RENDER SEARCH RESULTS */
            searchResults.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-500 font-semibold">No users found.</div>
            ) : (
              searchResults.map(p => (
                <button
                  key={p.id}
                  onClick={() => {
                    selectPartner({
                      id: p.id,
                      username: p.username,
                      profile_pic: p.profile_pic,
                      last_message: null,
                      last_timestamp: null,
                      unread_count: 0
                    });
                    setSearchQuery('');
                  }}
                  className="w-full p-3 flex items-center gap-3 rounded-2xl hover:bg-slate-800/40 text-left transition-all border border-transparent"
                >
                  <img src={p.profile_pic} alt={p.username} className="w-10 h-10 rounded-full border border-white/5 bg-slate-800" />
                  <div>
                    <h4 className="font-semibold text-xs text-white">{p.username}</h4>
                    <span className="text-[9px] text-valkey-400 font-bold flex items-center gap-0.5">
                      <UserPlus className="w-3 h-3" /> Start chat
                    </span>
                  </div>
                </button>
              ))
            )
          ) : (
            /* RENDER NORMAL DM PARTNERS */
            partners.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-48 text-center px-4 text-slate-500">
                <MessageSquare className="w-8 h-8 mb-2 opacity-30" />
                <span className="text-xs font-medium">No active private chats.</span>
                <span className="text-[10px] mt-1 opacity-70">Search profiles using the box above to start!</span>
              </div>
            ) : (
              partners.map(p => (
                <button
                  key={p.id}
                  onClick={() => selectPartner(p)}
                  className={`w-full p-3 flex items-center gap-3 rounded-2xl transition-all duration-300 text-left ${
                    currentPartner?.id === p.id 
                      ? 'bg-gradient-to-r from-valkey-500/10 to-rose-500/5 border border-valkey-500/20 text-white' 
                      : 'hover:bg-slate-800/40 text-slate-300 border border-transparent'
                  }`}
                >
                  <div className="relative shrink-0">
                    <img src={p.profile_pic} alt={p.username} className="w-10 h-10 rounded-full border border-white/5 bg-slate-800" />
                    <div className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ${getStatusColorClass(p.status)}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-baseline mb-0.5">
                      <h4 className="font-semibold text-xs truncate">{p.username}</h4>
                      <span className="text-[9px] text-slate-500 font-medium">{formatTime(p.last_timestamp)}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate">{p.last_message || 'Start chatting...'}</p>
                  </div>
                  {p.unread_count > 0 && (
                    <div className="w-5 h-5 rounded-full bg-gradient-to-tr from-valkey-500 to-rose-600 flex items-center justify-center shrink-0">
                      <span className="text-[9px] font-bold text-white">{p.unread_count}</span>
                    </div>
                  )}
                </button>
              ))
            )
          )
        )}

        {/* GROUP LIST */}
        {activeTab === 'group' && (
          groups.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 text-center px-4 text-slate-500">
              <Users className="w-8 h-8 mb-2 opacity-30" />
              <span className="text-xs font-medium">You haven't joined any groups yet.</span>
              <span className="text-[10px] mt-1 opacity-70">Go to the "Explore" tab to join active channels!</span>
            </div>
          ) : (
            groups.map(g => (
              <div
                key={g.id}
                className={`w-full p-2.5 flex items-center justify-between rounded-2xl transition-all duration-300 ${
                  currentGroup?.id === g.id 
                    ? 'bg-gradient-to-r from-valkey-500/10 to-rose-500/5 border border-valkey-500/20 text-white' 
                    : 'hover:bg-slate-800/40 text-slate-300 border border-transparent'
                }`}
              >
                <button
                  onClick={() => selectGroup(g)}
                  className="flex items-center gap-3 text-left min-w-0 flex-1 animate-fadeIn"
                >
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-slate-800 to-slate-900 border border-white/5 flex items-center justify-center shrink-0 shadow-sm text-lg select-none">
                    💬
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-baseline mb-0.5">
                      <h4 className="font-semibold text-xs truncate text-white">{g.name}</h4>
                      <span className="text-[9px] text-slate-500 font-medium">{formatTime(g.last_timestamp)}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate">
                      {g.last_message || `${g.members_count} active members`}
                    </p>
                  </div>
                </button>
                
                {g.unread_count && g.unread_count > 0 ? (
                  <div className="w-5 h-5 rounded-full bg-gradient-to-tr from-valkey-500 to-rose-600 flex items-center justify-center shrink-0 mr-1 shadow-sm">
                    <span className="text-[9px] font-bold text-white">{g.unread_count}</span>
                  </div>
                ) : null}

                {/* Leave Group Action */}
                <button
                  onClick={() => leaveGroup(g.id)}
                  className="p-2 hover:bg-rose-950/20 rounded-xl text-slate-500 hover:text-rose-400 transition-colors shrink-0"
                  title="Leave Group"
                >
                  <DoorOpen className="w-4 h-4" />
                </button>
              </div>
            ))
          )
        )}

        {/* EXPLORE LIST */}
        {activeTab === 'explore' && (
          searchQuery.trim() ? (
            /* RENDER EXPLORE SEARCH RESULTS */
            groupSearchResults.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-500 font-semibold">No channels match query.</div>
            ) : (
              groupSearchResults.map(g => (
                <div
                  key={g.id}
                  className="w-full p-3 flex items-center justify-between rounded-2xl hover:bg-slate-800/40 text-slate-300 border border-transparent transition-all"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-slate-800 to-slate-900 border border-white/5 flex items-center justify-center shrink-0 text-lg">
                      🌍
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-semibold text-xs text-white truncate">{g.name}</h4>
                      <p className="text-[10px] text-slate-500 mt-0.5">{g.members_count} members</p>
                    </div>
                  </div>
                  <button
                    onClick={() => { joinGroup(g.id); setSearchQuery(''); }}
                    className="px-3 py-1.5 text-[10px] font-bold rounded-xl bg-valkey-500 hover:bg-valkey-600 text-white shadow-sm shadow-valkey-500/10 hover-scale"
                  >
                    Join
                  </button>
                </div>
              ))
            )
          ) : (
            /* RENDER STANDARD EXPLORE */
            exploreGroups.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-48 text-center px-4 text-slate-500">
                <Compass className="w-8 h-8 mb-2 opacity-30" />
                <span className="text-xs font-medium">All active channels joined!</span>
                <span className="text-[10px] mt-1 opacity-70">Feel free to spin up a new channel using the "+" icon.</span>
              </div>
            ) : (
              exploreGroups.map(g => (
                <div
                  key={g.id}
                  className="w-full p-3 flex items-center justify-between rounded-2xl hover:bg-slate-800/40 border border-transparent text-slate-300 transition-all duration-300"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-slate-800 to-slate-900 border border-white/5 flex items-center justify-center shrink-0 text-lg">
                      🌍
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-semibold text-xs text-white truncate">{g.name}</h4>
                      <p className="text-[10px] text-slate-500 mt-0.5">{g.members_count} members</p>
                    </div>
                  </div>
                  <button
                    onClick={() => joinGroup(g.id)}
                    className="px-3 py-1.5 text-[10px] font-bold rounded-xl bg-valkey-500 hover:bg-valkey-600 text-white shadow-sm shadow-valkey-500/10 hover-scale"
                  >
                    Join
                  </button>
                </div>
              ))
            )
          )
        )}
      </div>

      {/* Create Group Modal Overlay */}
      {showCreateGroup && (
        <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 z-30 transition-all duration-300">
          <form onSubmit={handleCreateGroupSubmit} className="w-full p-5 glass-panel rounded-2xl border border-white/10 space-y-4 shadow-2xl">
            <h3 className="font-bold text-sm text-white flex items-center gap-2">
              <span>💬</span> Create Community Channel
            </h3>
            <div>
              <label className="block text-[10px] font-semibold text-slate-400 uppercase mb-1.5">Channel Name</label>
              <input
                type="text"
                placeholder="e.g. Valkey Lounge"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                required
                className="w-full p-2.5 text-xs rounded-xl glass-input text-slate-200"
              />
            </div>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setShowCreateGroup(false)}
                className="px-3 py-1.5 text-xs font-semibold rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition-all duration-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-bold rounded-xl bg-valkey-500 hover:bg-valkey-600 text-white shadow-md hover-scale"
              >
                Create
              </button>
            </div>
          </form>
        </div>
      )}

      {/* System Mention Notifications Slide Panel */}
      {showNotifications && (
        <div className="absolute inset-0 bg-slate-950/95 backdrop-blur-lg flex flex-col p-4 z-30 transition-all duration-300">
          <div className="flex items-center justify-between border-b border-white/5 pb-3 mb-4">
            <span className="font-bold text-xs text-white flex items-center gap-1.5">
              <Bell className="w-4 h-4 text-valkey-400 animate-bounce" /> Unread Alerts
            </span>
            <button
              onClick={() => setShowNotifications(false)}
              className="px-2 py-1 text-[10px] font-bold text-slate-400 hover:text-white border border-white/5 hover:bg-slate-800/80 rounded-lg transition-all"
            >
              Close
            </button>
          </div>
          
          {/* Notification Alert Queue */}
          <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
            {notifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-48 text-center text-slate-500">
                <Bell className="w-8 h-8 opacity-25 mb-2" />
                <span className="text-xs font-semibold uppercase tracking-wider">Queue Cleared</span>
                <span className="text-[9px] mt-1 opacity-70">Mention alerts will stack here!</span>
              </div>
            ) : (
              notifications.map((alert) => (
                <div key={alert.id} className="p-3 rounded-2xl bg-slate-900/60 border border-white/5 text-xs space-y-1.5 shadow-sm">
                  <div className="flex justify-between items-baseline">
                    <span className="font-bold text-valkey-400 text-[10px] uppercase tracking-wider">@{alert.sender_name}</span>
                    <span className="text-[8px] text-slate-500 font-semibold">{new Date(alert.timestamp * 1000).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}</span>
                  </div>
                  <p className="text-slate-300 text-[11px] leading-relaxed break-words">{alert.text}</p>
                </div>
              ))
            )}
          </div>

          {notifications.length > 0 && (
            <button
              onClick={clearNotifications}
              className="w-full py-2.5 mt-3 rounded-xl bg-slate-800 hover:bg-rose-950/20 border border-white/5 hover:border-rose-500/20 text-slate-300 hover:text-rose-400 font-bold text-[10px] uppercase tracking-widest transition-all duration-300 flex items-center justify-center gap-1.5 hover-scale shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Notifications</span>
            </button>
          )}
        </div>
      )}

      {/* User profile footer section */}
      {user && (
        <div className="p-4 border-t border-white/5 shrink-0 bg-slate-950/40 relative">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <img src={user.profile_pic} alt={user.username} className="w-9 h-9 rounded-full border border-white/10 bg-slate-800 shrink-0" />
              <div className="min-w-0">
                <h4 className="font-bold text-xs text-white truncate">{user.username}</h4>
                
                {/* Status Switcher Trigger */}
                <div className="relative mt-0.5">
                  <button 
                    onClick={() => setShowStatusDropdown(!showStatusDropdown)}
                    className="flex items-center gap-1.5 text-[9px] font-bold text-slate-400 hover:text-valkey-400 transition-colors uppercase tracking-wider"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span>Change Status</span>
                  </button>

                  {/* Dropdown status switcher overlay */}
                  {showStatusDropdown && (
                    <div className="absolute left-0 bottom-full mb-2 w-28 glass-panel border border-white/10 rounded-xl overflow-hidden shadow-2xl py-1 z-30">
                      {['online', 'away', 'busy', 'idle', 'offline'].map((stat) => (
                        <button
                          key={stat}
                          onClick={() => { handleStatusChange(stat); setShowStatusDropdown(false); }}
                          className="w-full px-3 py-1.5 text-[10px] font-semibold text-slate-300 hover:bg-slate-800/80 hover:text-white capitalize text-left flex items-center gap-2"
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${
                            stat === 'online' ? 'bg-emerald-500' :
                            stat === 'away' ? 'bg-amber-500' :
                            stat === 'busy' ? 'bg-rose-500' :
                            stat === 'idle' ? 'bg-sky-400' : 'bg-slate-500'
                          }`} />
                          <span>{stat}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <button
              onClick={logout}
              className="p-2 hover:bg-rose-950/20 rounded-xl text-slate-500 hover:text-rose-400 transition-all duration-200"
              title="Log Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
