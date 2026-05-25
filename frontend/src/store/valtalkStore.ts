import { create } from 'zustand'

const API_BASE = 'http://localhost:8000/api'
const WS_BASE = 'ws://localhost:8000/ws'

export interface User {
  id: string
  username: string
  profile_pic: string
  created_at: number
}

export interface Message {
  id: string
  sender_id: string
  text: string
  timestamp: number
  status: 'sent' | 'delivered' | 'seen'
  type: 'text' | 'image' | 'file' | 'voice'
  media_url: string
  media_size: string
  duration: number
  edited: boolean
  deleted: boolean
}

export interface Group {
  id: string
  name: string
  created_by: string
  created_at: number
  members_count: number
  unread_count?: number
  last_message?: string | null
  last_timestamp?: number | null
}

export interface GroupMessage {
  id: string
  group_id: string
  sender_id: string
  sender_name: string
  text: string
  timestamp: number
}

export interface Story {
  id: string
  user_id: string
  image_url: string
  caption: string
  created_at: number
  views_count: number
}

export interface UserStoryFeed {
  user_id: string
  username: string
  profile_pic: string
  stories: Story[]
}

export interface ChatPartner {
  id: string
  username: string
  profile_pic: string
  last_message: string | null
  last_timestamp: number | null
  unread_count: number
  status?: string
}

export interface NotificationAlert {
  id: string
  type: string
  sender_name: string
  text: string
  chat_id: string
  timestamp: number
}

export interface AnalyticsData {
  metrics: {
    live_online_users: number
    total_users: number
    messages_per_second: number
    total_messages: number
    active_groups: number
    active_stories: number
    total_story_views: number
    notifications_queued: number
    active_sessions: number
  }
  db_stats: {
    used_memory: string
    peak_memory: string
    engine: string
  }
  top_stories: Array<{ story_id: string; views: number }>
}

interface ValtalkState {
  // Auth state
  token: string | null
  user: User | null
  userStatuses: Record<string, { status: string; last_seen: number }>
  isAuthenticated: boolean
  authLoading: boolean
  authError: string | null
  searchResults: User[]
  
  // Chat state
  partners: ChatPartner[]
  currentPartner: ChatPartner | null
  messages: Message[]
  typingStates: Record<string, boolean>
  
  // Group state
  groups: Group[]
  exploreGroups: Group[]
  currentGroup: Group | null
  groupMessages: GroupMessage[]
  groupSearchResults: Group[]
  
  // Stories state
  storyFeed: UserStoryFeed[]
  activeStoryUser: UserStoryFeed | null
  
  // Notifications state
  notifications: NotificationAlert[]
  activeMentionPrompt: NotificationAlert | null
  
  // Analytics State
  analytics: AnalyticsData | null
  
  // WS state
  ws: WebSocket | null
  
  // Auth actions
  login: (username: string, password: string) => Promise<boolean>
  register: (username: string, password: string, profilePic?: string) => Promise<boolean>
  logout: () => Promise<void>
  loadUserFromStorage: () => Promise<void>
  searchUsers: (query: string) => Promise<void>
  clearSearchResults: () => void
  
  // Chat actions
  fetchPartners: () => Promise<void>
  fetchHistory: (partnerId: string) => Promise<void>
  sendMessage: (text: string) => Promise<void>
  sendMediaMessage: (type: 'image' | 'file' | 'voice', text: string, url: string, size?: string, duration?: number) => Promise<void>
  editMessage: (messageId: string, partnerId: string, text: string) => Promise<void>
  deleteMessage: (messageId: string, partnerId: string) => Promise<void>
  markAsRead: (partnerId: string, lastMsgId: string) => Promise<void>
  setTyping: (chatId: string, isGroup: boolean, isTyping: boolean) => Promise<void>
  selectPartner: (partner: ChatPartner | null) => void
  
  // Group actions
  fetchGroups: () => Promise<void>
  fetchExploreGroups: () => Promise<void>
  searchGroups: (query: string) => Promise<void>
  createGroup: (name: string) => Promise<void>
  joinGroup: (groupId: string) => Promise<void>
  leaveGroup: (groupId: string) => Promise<void>
  sendGroupMessage: (text: string) => Promise<void>
  fetchGroupHistory: (groupId: string) => Promise<void>
  selectGroup: (group: Group | null) => void
  
  // Story actions
  fetchStoriesFeed: () => Promise<void>
  createStory: (imageUrl: string, caption?: string) => Promise<void>
  viewStory: (storyId: string, authorId: string) => Promise<void>
  setActiveStoryUser: (userStory: UserStoryFeed | null) => void
  
  // Notifications actions
  fetchNotifications: () => Promise<void>
  clearNotifications: () => Promise<void>
  dismissMentionPrompt: () => void
  
  // Analytics actions
  fetchAnalytics: () => Promise<void>
  
  // WS Connection
  connectWebSocket: () => void
  disconnectWebSocket: () => void
}

export const useValtalkStore = create<ValtalkState>((set, get) => {
  let pingInterval: any = null

  const getHeaders = () => {
    const token = get().token
    return {
      'Content-Type': 'application/json',
      'Authorization': token ? `Bearer ${token}` : ''
    }
  }

  const startPresencePing = () => {
    if (pingInterval) clearInterval(pingInterval)
    
    fetch(`${API_BASE}/presence/ping`, {
      method: 'POST',
      headers: getHeaders()
    }).catch(err => console.error("Presence ping error", err))

    pingInterval = setInterval(() => {
      if (!get().isAuthenticated) {
        clearInterval(pingInterval)
        return
      }
      fetch(`${API_BASE}/presence/ping`, {
        method: 'POST',
        headers: getHeaders()
      }).catch(err => console.error("Presence ping error", err))
    }, 10000)
  }

  return {
    token: null,
    user: null,
    userStatuses: {},
    isAuthenticated: false,
    authLoading: false,
    authError: null,
    searchResults: [],
    
    partners: [],
    currentPartner: null,
    messages: [],
    typingStates: {},
    
    groups: [],
    exploreGroups: [],
    currentGroup: null,
    groupMessages: [],
    groupSearchResults: [],
    
    storyFeed: [],
    activeStoryUser: null,
    
    notifications: [],
    activeMentionPrompt: null,
    
    analytics: null,
    ws: null,

    // --- Authentication Actions ---
    loadUserFromStorage: async () => {
      const storedToken = localStorage.getItem('valtalk_token')
      const storedUser = localStorage.getItem('valtalk_user')
      if (storedToken && storedUser) {
        set({ token: storedToken, user: JSON.parse(storedUser), isAuthenticated: true })
        get().connectWebSocket()
        startPresencePing()
        get().fetchPartners()
        get().fetchGroups()
        get().fetchStoriesFeed()
        get().fetchNotifications()
      }
    },

    login: async (username, password) => {
      set({ authLoading: true, authError: null })
      try {
        const response = await fetch(`${API_BASE}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password })
        })
        if (!response.ok) {
          const errData = await response.json()
          throw new Error(errData.detail || 'Login failed')
        }
        const data = await response.json()
        localStorage.setItem('valtalk_token', data.token)
        localStorage.setItem('valtalk_user', JSON.stringify(data.user))
        
        set({
          token: data.token,
          user: data.user,
          isAuthenticated: true,
          authLoading: false
        })
        
        get().connectWebSocket()
        startPresencePing()
        get().fetchPartners()
        get().fetchGroups()
        get().fetchStoriesFeed()
        get().fetchNotifications()
        return true
      } catch (err: any) {
        set({ authLoading: false, authError: err.message || 'Server error' })
        return false
      }
    },

    register: async (username, password, profilePic) => {
      set({ authLoading: true, authError: null })
      try {
        const response = await fetch(`${API_BASE}/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password, profile_pic: profilePic })
        })
        if (!response.ok) {
          const errData = await response.json()
          throw new Error(errData.detail || 'Registration failed')
        }
        set({ authLoading: false })
        return await get().login(username, password)
      } catch (err: any) {
        set({ authLoading: false, authError: err.message || 'Server error' })
        return false
      }
    },

    logout: async () => {
      try {
        await fetch(`${API_BASE}/auth/logout`, {
          method: 'POST',
          headers: getHeaders()
        })
      } catch (e) {
        console.error("Logout request failed", e)
      }
      
      if (pingInterval) clearInterval(pingInterval)
      localStorage.removeItem('valtalk_token')
      localStorage.removeItem('valtalk_user')
      
      get().disconnectWebSocket()
      
      set({
        token: null,
        user: null,
        isAuthenticated: false,
        partners: [],
        currentPartner: null,
        messages: [],
        groups: [],
        currentGroup: null,
        groupMessages: [],
        storyFeed: [],
        activeStoryUser: null,
        notifications: [],
        activeMentionPrompt: null
      })
    },

    searchUsers: async (query) => {
      if (!query.trim()) {
        set({ searchResults: [] })
        return
      }
      try {
        const response = await fetch(`${API_BASE}/auth/search?query=${encodeURIComponent(query)}`, {
          headers: getHeaders()
        })
        const data = await response.json()
        set({ searchResults: data })
      } catch (err) {
        console.error("User search failed", err)
      }
    },

    clearSearchResults: () => {
      set({ searchResults: [] })
    },

    // --- Direct Messaging Actions ---
    fetchPartners: async () => {
      try {
        const response = await fetch(`${API_BASE}/chat/partners`, { headers: getHeaders() })
        const partnersData = await response.json()
        
        const statusRes = await fetch(`${API_BASE}/presence/statuses`, { headers: getHeaders() })
        const statuses = await statusRes.json()
        
        const mappedPartners = partnersData.map((p: any) => ({
          ...p,
          status: statuses[p.id]?.status || 'offline'
        }))
        
        set({ partners: mappedPartners, userStatuses: statuses })
      } catch (err) {
        console.error("Failed to fetch chat partners", err)
      }
    },

    fetchHistory: async (partnerId) => {
      try {
        const response = await fetch(`${API_BASE}/chat/history/${partnerId}`, { headers: getHeaders() })
        const history = await response.json()
        set({ messages: history })
        
        set(state => ({
          partners: state.partners.map(p => p.id === partnerId ? { ...p, unread_count: 0 } : p)
        }))
        
        if (history.length > 0) {
          const lastMsg = history[history.length - 1]
          await get().markAsRead(partnerId, lastMsg.id)
        }
      } catch (err) {
        console.error("Failed to fetch chat history", err)
      }
    },

    sendMessage: async (text) => {
      const partner = get().currentPartner
      if (!partner) return
      
      try {
        const response = await fetch(`${API_BASE}/chat/send`, {
          method: 'POST',
          headers: getHeaders(),
          body: JSON.stringify({ recipient_id: partner.id, text, type: "text" })
        })
        
        if (response.status === 429) {
          alert("Rate limit exceeded! You can only send 20 messages per minute.")
          return
        }
        
        const newMsg = await response.json()
        set(state => {
          const exists = state.messages.some(m => m.id === newMsg.id)
          const newMessages = exists ? state.messages : [...state.messages, newMsg]
          return {
            messages: newMessages,
            partners: state.partners.map(p => p.id === partner.id ? {
              ...p,
              last_message: text,
              last_timestamp: newMsg.timestamp
            } : p)
          }
        })
      } catch (err) {
        console.error("Failed to send message", err)
      }
    },

    sendMediaMessage: async (type, text, url, size, duration) => {
      const partner = get().currentPartner
      if (!partner) return
      
      try {
        const response = await fetch(`${API_BASE}/chat/send`, {
          method: 'POST',
          headers: getHeaders(),
          body: JSON.stringify({
            recipient_id: partner.id,
            text,
            type,
            media_url: url,
            media_size: size || "",
            duration: duration || 0.0
          })
        })
        
        if (response.status === 429) {
          alert("Rate limit exceeded! Please wait a minute.")
          return
        }
        
        const newMsg = await response.json()
        set(state => {
          const exists = state.messages.some(m => m.id === newMsg.id)
          const newMessages = exists ? state.messages : [...state.messages, newMsg]
          return {
            messages: newMessages,
            partners: state.partners.map(p => p.id === partner.id ? {
              ...p,
              last_message: `[${type.toUpperCase()}] ${text}`,
              last_timestamp: newMsg.timestamp
            } : p)
          }
        })
      } catch (err) {
        console.error("Failed to send media message", err)
      }
    },

    editMessage: async (messageId, partnerId, text) => {
      try {
        const response = await fetch(`${API_BASE}/chat/edit`, {
          method: 'POST',
          headers: getHeaders(),
          body: JSON.stringify({ message_id: messageId, chat_id: partnerId, text })
        })
        const updatedMsg = await response.json()
        
        // Update locally
        set(state => ({
          messages: state.messages.map(m => m.id === messageId ? updatedMsg : m)
        }))
      } catch (err) {
        console.error("Failed to edit message", err)
      }
    },

    deleteMessage: async (messageId, partnerId) => {
      try {
        const response = await fetch(`${API_BASE}/chat/delete`, {
          method: 'POST',
          headers: getHeaders(),
          body: JSON.stringify({ message_id: messageId, chat_id: partnerId })
        })
        const deletedMsg = await response.json()
        
        // Flag locally
        set(state => ({
          messages: state.messages.map(m => m.id === messageId ? deletedMsg : m)
        }))
      } catch (err) {
        console.error("Failed to delete message", err)
      }
    },

    markAsRead: async (partnerId, lastMsgId) => {
      try {
        await fetch(`${API_BASE}/chat/read`, {
          method: 'POST',
          headers: getHeaders(),
          body: JSON.stringify({ sender_id: partnerId, last_message_id: lastMsgId })
        })
      } catch (err) {
        console.error("Failed to send read receipt", err)
      }
    },

    setTyping: async (chatId, isGroup, isTyping) => {
      try {
        await fetch(`${API_BASE}/presence/typing`, {
          method: 'POST',
          headers: getHeaders(),
          body: JSON.stringify({ chat_id: chatId, is_group: isGroup, is_typing: isTyping })
        })
      } catch (err) {
        console.error("Failed to update typing status", err)
      }
    },

    selectPartner: (partner) => {
      set({ currentPartner: partner, currentGroup: null, groupMessages: [] })
      if (partner) {
        get().fetchHistory(partner.id)
      } else {
        set({ messages: [] })
      }
    },

    // --- Group Chat Actions ---
    fetchGroups: async () => {
      try {
        const response = await fetch(`${API_BASE}/groups/list`, { headers: getHeaders() })
        const groupsData = await response.json()
        set({ groups: groupsData })
      } catch (err) {
        console.error("Failed to fetch groups", err)
      }
    },

    fetchExploreGroups: async () => {
      try {
        const response = await fetch(`${API_BASE}/groups/explore`, { headers: getHeaders() })
        const exploreData = await response.json()
        set({ exploreGroups: exploreData })
      } catch (err) {
        console.error("Failed to fetch explore groups", err)
      }
    },

    searchGroups: async (query) => {
      if (!query.trim()) {
        set({ groupSearchResults: [] })
        return
      }
      try {
        const response = await fetch(`${API_BASE}/groups/search?query=${encodeURIComponent(query)}`, {
          headers: getHeaders()
        })
        const data = await response.json()
        set({ groupSearchResults: data })
      } catch (err) {
        console.error("Group search failed", err)
      }
    },

    createGroup: async (name) => {
      try {
        const response = await fetch(`${API_BASE}/groups/create`, {
          method: 'POST',
          headers: getHeaders(),
          body: JSON.stringify({ name })
        })
        if (response.ok) {
          get().fetchGroups()
        }
      } catch (err) {
        console.error("Failed to create group", err)
      }
    },

    joinGroup: async (groupId) => {
      try {
        const response = await fetch(`${API_BASE}/groups/${groupId}/join`, {
          method: 'POST',
          headers: getHeaders()
        })
        if (response.ok) {
          get().fetchGroups()
          get().fetchExploreGroups()
        }
      } catch (err) {
        console.error("Failed to join group", err)
      }
    },

    leaveGroup: async (groupId) => {
      try {
        const response = await fetch(`${API_BASE}/groups/${groupId}/leave`, {
          method: 'POST',
          headers: getHeaders()
        })
        if (response.ok) {
          get().selectGroup(null)
          get().fetchGroups()
          get().fetchExploreGroups()
        }
      } catch (err) {
        console.error("Failed to leave group", err)
      }
    },

    fetchGroupHistory: async (groupId) => {
      try {
        const response = await fetch(`${API_BASE}/groups/${groupId}/history`, { headers: getHeaders() })
        const history = await response.json()
        set({ groupMessages: history })
      } catch (err) {
        console.error("Failed to fetch group history", err)
      }
    },

    sendGroupMessage: async (text) => {
      const group = get().currentGroup
      if (!group) return
      
      try {
        const response = await fetch(`${API_BASE}/groups/${group.id}/send`, {
          method: 'POST',
          headers: getHeaders(),
          body: JSON.stringify({ text })
        })
        
        if (response.status === 429) {
          alert("Rate limit exceeded! Maximum 20 messages per minute.")
          return
        }
        
        const newMsg = await response.json()
        set(state => {
          const exists = state.groupMessages.some(m => m.id === newMsg.id)
          const newGroupMessages = exists ? state.groupMessages : [...state.groupMessages, newMsg]
          return {
            groupMessages: newGroupMessages
          }
        })
      } catch (err) {
        console.error("Failed to send group message", err)
      }
    },

    selectGroup: (group) => {
      set({ currentGroup: group, currentPartner: null, messages: [] })
      if (group) {
        set(state => ({
          groups: state.groups.map(g => g.id === group.id ? { ...g, unread_count: 0 } : g)
        }))
        get().fetchGroupHistory(group.id)
      } else {
        set({ groupMessages: [] })
      }
    },

    // --- Stories Actions ---
    fetchStoriesFeed: async () => {
      try {
        const response = await fetch(`${API_BASE}/stories/feed`, { headers: getHeaders() })
        const storiesFeed = await response.json()
        set({ storyFeed: storiesFeed })
        
        const activeUser = get().activeStoryUser
        if (activeUser) {
          const updatedUser = storiesFeed.find((u: any) => u.user_id === activeUser.user_id)
          set({ activeStoryUser: updatedUser || null })
        }
      } catch (err) {
        console.error("Failed to fetch story feed", err)
      }
    },

    createStory: async (imageUrl, caption) => {
      try {
        const response = await fetch(`${API_BASE}/stories/create`, {
          method: 'POST',
          headers: getHeaders(),
          body: JSON.stringify({ image_url: imageUrl, caption })
        })
        if (response.ok) {
          get().fetchStoriesFeed()
        }
      } catch (err) {
        console.error("Failed to create story", err)
      }
    },

    viewStory: async (storyId, authorId) => {
      try {
        const response = await fetch(`${API_BASE}/stories/${storyId}/view?author_id=${authorId}`, {
          method: 'POST',
          headers: getHeaders()
        })
        if (response.ok) {
          get().fetchStoriesFeed()
        }
      } catch (err) {
        console.error("Failed to view story", err)
      }
    },

    setActiveStoryUser: (userStory) => {
      set({ activeStoryUser: userStory })
    },

    // --- Notifications Actions ---
    fetchNotifications: async () => {
      try {
        const response = await fetch(`${API_BASE}/groups/notifications`, { headers: getHeaders() })
        const data = await response.json()
        set({ notifications: data })
      } catch (err) {
        console.error("Failed to fetch notifications", err)
      }
    },

    clearNotifications: async () => {
      try {
        const response = await fetch(`${API_BASE}/groups/notifications/clear`, {
          method: 'POST',
          headers: getHeaders()
        })
        if (response.ok) {
          set({ notifications: [] })
        }
      } catch (err) {
        console.error("Failed to clear notifications", err)
      }
    },

    dismissMentionPrompt: () => {
      set({ activeMentionPrompt: null })
    },

    // --- Analytics Actions ---
    fetchAnalytics: async () => {
      try {
        const response = await fetch(`${API_BASE}/analytics/dashboard`, { headers: getHeaders() })
        const data = await response.json()
        set({ analytics: data })
      } catch (err) {
        console.error("Failed to fetch analytics", err)
      }
    },

    // --- WebSocket Pipeline Configuration ---
    connectWebSocket: () => {
      const { ws, token, user } = get()
      if (ws || !token || !user) return

      const socket = new WebSocket(`${WS_BASE}/${user.id}?token=${token}`)
      
      socket.onopen = () => {
        console.log("WebSocket linked to ValTalk messaging broker.")
      }

      socket.onmessage = (event) => {
        const payload = JSON.parse(event.data)
        const currentPartner = get().currentPartner
        const currentGroup = get().currentGroup
        
        switch (payload.type) {
          case 'new_message': {
            const { chat_id, message } = payload.data
            
            if (currentPartner && currentPartner.id === chat_id) {
              set(state => {
                const exists = state.messages.some(m => m.id === message.id)
                if (exists) return {}
                return { messages: [...state.messages, message] }
              })
              get().markAsRead(chat_id, message.id)
            } else {
              set(state => ({
                partners: state.partners.map(p => p.id === chat_id ? {
                  ...p,
                  unread_count: p.unread_count + 1,
                  last_message: message.text,
                  last_timestamp: message.timestamp
                } : p)
              }))
            }
            get().fetchPartners()
            break
          }

          case 'message_edit': {
            const { chat_id, message } = payload.data
            if (currentPartner && currentPartner.id === chat_id) {
              set(state => ({
                messages: state.messages.map(m => m.id === message.id ? message : m)
              }))
            }
            get().fetchPartners()
            break
          }

          case 'message_delete': {
            const { chat_id, message_id } = payload.data
            if (currentPartner && currentPartner.id === chat_id) {
              set(state => ({
                messages: state.messages.map(m => m.id === message_id ? {
                  ...m,
                  text: "This message was deleted.",
                  media_url: "",
                  media_size: "",
                  duration: 0.0,
                  deleted: true
                } : m)
              }))
            }
            get().fetchPartners()
            break
          }
          
          case 'new_group_message': {
            const { group_id, message } = payload.data
            if (currentGroup && currentGroup.id === group_id) {
              set(state => {
                const exists = state.groupMessages.some(m => m.id === message.id)
                if (exists) return {}
                return { 
                  groupMessages: [...state.groupMessages, message],
                  groups: state.groups.map(g => g.id === group_id ? {
                    ...g,
                    last_message: message.text,
                    last_timestamp: message.timestamp
                  } : g)
                }
              })
            } else {
              set(state => ({
                groups: state.groups.map(g => g.id === group_id ? {
                  ...g,
                  unread_count: (g.unread_count || 0) + 1,
                  last_message: message.text,
                  last_timestamp: message.timestamp
                } : g)
              }))
            }
            break
          }

          case 'new_mention': {
            const notification = payload.data
            set({ activeMentionPrompt: notification })
            get().fetchNotifications()
            break
          }
          
          case 'presence_change': {
            const { user_id, status, last_seen } = payload.data
            set(state => ({
              partners: state.partners.map(p => p.id === user_id ? { ...p, status } : p),
              userStatuses: {
                ...state.userStatuses,
                [user_id]: { status, last_seen }
              }
            }))
            break
          }
          
          case 'typing_indicator': {
            const { chat_id, user_id, is_typing } = payload.data
            if (currentPartner && currentPartner.id === user_id && chat_id === get().user?.id) {
              set(state => ({
                typingStates: { ...state.typingStates, [user_id]: is_typing }
              }))
            }
            break
          }

          case 'read_receipt': {
            const { chat_id, last_message_id } = payload.data
            if (currentPartner && currentPartner.id === chat_id) {
              set(state => ({
                messages: state.messages.map(m => m.id <= last_message_id ? { ...m, status: 'seen' } : m)
              }))
            }
            break
          }

          case 'new_story': {
            get().fetchStoriesFeed()
            break
          }
          
          case 'group_join':
          case 'group_leave': {
            get().fetchGroups()
            break
          }
        }
      }

      socket.onclose = () => {
        console.log("WebSocket broken. Reconnecting...")
        set({ ws: null })
        setTimeout(() => {
          if (get().isAuthenticated) {
            get().connectWebSocket()
          }
        }, 3000)
      }

      set({ ws: socket })
    },

    disconnectWebSocket: () => {
      const { ws } = get()
      if (ws) {
        ws.close()
        set({ ws: null })
      }
    }
  }
})
