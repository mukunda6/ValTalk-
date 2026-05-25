import React, { useState, useEffect, useRef } from 'react'
import { useValtalkStore, Message } from '../store/valtalkStore'
import { Send, Eye, ShieldCheck, Clock, Users, Paperclip, Image as ImageIcon, FileText, Mic, Edit3, Trash2, CheckCircle2, Play, Square } from 'lucide-react'

export const ChatWindow: React.FC = () => {
  const {
    user,
    currentPartner,
    currentGroup,
    messages,
    groupMessages,
    typingStates,
    sendMessage,
    sendMediaMessage,
    sendGroupMessage,
    editMessage,
    deleteMessage,
    setTyping
  } = useValtalkStore()

  const [inputVal, setInputVal] = useState('')
  const [showAttachments, setShowAttachments] = useState(false)
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  
  const messagesEndRef = useRef<HTMLDivElement | null>(null)
  const typingTimeoutRef = useRef<any>(null)
  const isTypingLocal = useRef(false)

  // Voice note mock states
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages, groupMessages])

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInputVal(e.target.value)

    const chatId = currentPartner?.id || currentGroup?.id
    if (!chatId) return

    const isGroup = !!currentGroup

    if (!isTypingLocal.current) {
      isTypingLocal.current = true
      setTyping(chatId, isGroup, true)
    }

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)

    typingTimeoutRef.current = setTimeout(() => {
      isTypingLocal.current = false
      setTyping(chatId, isGroup, false)
    }, 2500)
  }

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!inputVal.trim()) return

    const chatId = currentPartner?.id || currentGroup?.id
    if (!chatId) return

    const isGroup = !!currentGroup

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
    isTypingLocal.current = false
    setTyping(chatId, isGroup, false)

    if (isGroup) {
      await sendGroupMessage(inputVal.trim())
    } else {
      await sendMessage(inputVal.trim())
    }

    setInputVal('')
  }

  // Edit Message trigger
  const handleEditSubmit = async (e: React.FormEvent, msgId: string) => {
    e.preventDefault()
    if (!editText.trim() || !currentPartner) return
    await editMessage(msgId, currentPartner.id, editText.trim())
    setEditingMsgId(null)
    setEditText('')
  }

  // Delete message trigger
  const handleDeleteClick = async (msgId: string) => {
    if (!currentPartner) return
    const conf = window.confirm("Are you sure you want to delete this message?")
    if (conf) {
      await deleteMessage(msgId, currentPartner.id)
    }
  }

  // Mock Attachments Mappings
  const handleSendMockImage = async () => {
    if (!currentPartner) return
    setShowAttachments(false)
    const mockImages = [
      'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800',
      'https://images.unsplash.com/photo-1634017839464-5c339ebe3cb4?w=800',
      'https://images.unsplash.com/photo-1604871000636-074fa5117945?w=800'
    ]
    const randomImg = mockImages[Math.floor(Math.random() * mockImages.length)]
    await sendMediaMessage('image', 'Sent an art card', randomImg, '1.2 MB')
  }

  const handleSendMockFile = async () => {
    if (!currentPartner) return
    setShowAttachments(false)
    await sendMediaMessage('file', 'Valkey_Technical_Whitepaper.pdf', 'https://valkey.io/whitepaper', '2.4 MB')
  }

  const handleSendMockVoice = async () => {
    if (!currentPartner) return
    setShowAttachments(false)
    await sendMediaMessage('voice', 'Voice Note recording (transcribed)', 'https://valkey.io/voice.mp3', '450 KB', 14.5)
  }

  const formatMessageTime = (timestamp: number) => {
    const date = new Date(timestamp * 1000)
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }

  const isUserTyping = currentPartner && typingStates[currentPartner.id]

  if (!currentPartner && !currentGroup) {
    return (
      <div className="flex-1 h-full flex flex-col items-center justify-center bg-slate-950/20 text-slate-500 font-sans px-6 text-center select-none relative">
        <div className="absolute top-1/2 left-1/2 radial-glow -translate-x-1/2 -translate-y-1/2 opacity-60"></div>
        <div className="w-24 h-24 rounded-3xl bg-slate-900/60 border border-white/5 flex items-center justify-center text-4xl mb-4 shadow-xl">
          🔥
        </div>
        <h2 className="text-lg font-bold text-slate-300">Welcome to ValTalk Messenger</h2>
        <p className="max-w-xs text-xs text-slate-500 mt-2 font-medium">
          Select an active user DM or join a community channel to showcase Valkey’s instant Streams and Pub/Sub event delivery!
        </p>
      </div>
    )
  }

  return (
    <div className="flex-1 h-full flex flex-col bg-slate-950/20 font-sans relative">
      
      {/* Thread Header */}
      <div className="h-16 px-6 border-b border-white/5 flex items-center justify-between bg-slate-900/40 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {currentPartner ? (
            <>
              <img src={currentPartner.profile_pic} alt={currentPartner.username} className="w-9 h-9 rounded-full border border-white/10 bg-slate-800 shrink-0" />
              <div className="min-w-0">
                <h3 className="font-bold text-xs text-white truncate">{currentPartner.username}</h3>
                {isUserTyping ? (
                  <span className="text-[10px] font-bold text-valkey-400 animate-pulse uppercase tracking-wider">typing...</span>
                ) : (
                  <span className="text-[10px] font-bold text-slate-500 capitalize tracking-wider">{currentPartner.status || 'offline'}</span>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-slate-800 to-slate-900 border border-white/10 flex items-center justify-center shrink-0 text-md shadow-sm">
                💬
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-xs text-white truncate">{currentGroup?.name}</h3>
                <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                  <Users className="w-3 h-3 text-slate-600" />
                  <span>{currentGroup?.members_count} members</span>
                </span>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-[10px] font-bold text-emerald-400 shadow-sm shrink-0 uppercase tracking-wider">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Valkey Stream Live</span>
        </div>
      </div>

      {/* Message Feed Display */}
      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
        
        {/* DM logs */}
        {currentPartner && messages.map((msg) => {
          const isMe = msg.sender_id === user?.id
          const hasAttachment = msg.type !== 'text' && !msg.deleted
          
          return (
            <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
              
              <div className="group relative flex items-center gap-2 max-w-[70%]">
                
                {/* Actions Menu overlay (only visible for sender's non-deleted messages on hover) */}
                {isMe && !msg.deleted && (
                  <div className="opacity-0 group-hover:opacity-100 flex gap-1.5 shrink-0 transition-opacity duration-200 order-first">
                    <button
                      onClick={() => { setEditingMsgId(msg.id); setEditText(msg.text); }}
                      className="p-1.5 rounded-lg bg-slate-900/80 border border-white/5 text-slate-400 hover:text-cyan-400 hover:scale-105 transition-all"
                      title="Edit Message"
                    >
                      <Edit3 className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => handleDeleteClick(msg.id)}
                      className="p-1.5 rounded-lg bg-slate-900/80 border border-white/5 text-slate-400 hover:text-rose-400 hover:scale-105 transition-all"
                      title="Delete Message"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                )}

                {/* Inline Editing box */}
                {editingMsgId === msg.id ? (
                  <form onSubmit={(e) => handleEditSubmit(e, msg.id)} className="flex items-center gap-1.5 bg-slate-900 border border-white/10 p-1.5 rounded-2xl">
                    <input
                      type="text"
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      className="px-2 py-1 text-xs bg-slate-950 rounded-xl outline-none border border-transparent focus:border-valkey-500 text-slate-200"
                    />
                    <button type="submit" className="px-2.5 py-1 text-[10px] font-bold bg-valkey-500 rounded-lg text-white hover-scale">Save</button>
                    <button type="button" onClick={() => setEditingMsgId(null)} className="px-2 py-1 text-[10px] font-bold text-slate-400 hover:text-white">Cancel</button>
                  </form>
                ) : (
                  /* Standard Message bubble body */
                  <div className={`rounded-2xl px-4 py-2.5 shadow-md border ${
                    isMe 
                      ? 'bg-gradient-to-r from-valkey-500 to-rose-600 border-valkey-500/10 text-white rounded-tr-none' 
                      : 'bg-slate-900/80 border-white/5 text-slate-100 rounded-tl-none'
                  } ${hasAttachment ? 'p-1 overflow-hidden' : ''}`}>
                    
                    {/* Render Image Attachments */}
                    {msg.type === 'image' && !msg.deleted && (
                      <div className="rounded-xl overflow-hidden mb-1.5 shadow-sm">
                        <img src={msg.media_url} alt="Shared painting" className="max-w-xs max-h-48 object-cover hover:scale-105 transition-transform duration-300 cursor-zoom-in" />
                      </div>
                    )}

                    {/* Render Document Attachments */}
                    {msg.type === 'file' && !msg.deleted && (
                      <a href={msg.media_url} target="_blank" rel="noreferrer" className="flex items-center gap-3 p-3.5 rounded-xl bg-black/20 border border-white/5 mb-1.5 hover:bg-black/30 transition-all block">
                        <FileText className="w-8 h-8 text-rose-400 shrink-0" />
                        <div className="min-w-0 text-left">
                          <span className="block text-xs font-bold truncate text-white">{msg.text}</span>
                          <span className="block text-[9px] text-slate-400 font-semibold mt-0.5">{msg.media_size} • PDF Attachment</span>
                        </div>
                      </a>
                    )}

                    {/* Render Voice Recording Player */}
                    {msg.type === 'voice' && !msg.deleted && (
                      <div className="flex items-center gap-3 p-3 rounded-xl bg-black/20 border border-white/5 mb-1.5 min-w-[200px]">
                        <button
                          onClick={() => setPlayingVoiceId(playingVoiceId === msg.id ? null : msg.id)}
                          className="w-8 h-8 rounded-full bg-valkey-500 hover:bg-valkey-600 flex items-center justify-center text-white shrink-0 hover-scale shadow-sm"
                        >
                          {playingVoiceId === msg.id ? <Square className="w-3.5 h-3.5 fill-white" /> : <Play className="w-3.5 h-3.5 fill-white ml-0.5" />}
                        </button>
                        <div className="flex-1">
                          <div className="h-1.5 bg-white/20 rounded-full overflow-hidden w-24 relative">
                            {playingVoiceId === msg.id && (
                              <div className="h-full bg-white animate-pulse" style={{ width: '60%' }} />
                            )}
                          </div>
                          <span className="block text-[8px] font-bold text-slate-400 mt-1 uppercase tracking-wider">🎙️ Audio Note ({msg.duration}s)</span>
                        </div>
                      </div>
                    )}

                    {/* Text content (if text type, or caption of rich media) */}
                    {(msg.type === 'text' || msg.deleted || msg.text) && (
                      <p className="text-xs leading-relaxed break-words">{msg.text}</p>
                    )}

                    <div className="flex items-center justify-end gap-1 mt-1 text-[8px] text-slate-300 opacity-60 font-medium">
                      {msg.edited && <span className="text-[7px] bg-white/10 px-1 rounded italic uppercase tracking-wider shrink-0 mr-1">edited</span>}
                      <span>{formatMessageTime(msg.timestamp)}</span>
                      {isMe && (
                        msg.status === 'seen' ? (
                          <span className="text-sky-300 font-bold shrink-0">✓✓</span>
                        ) : msg.status === 'delivered' ? (
                          <span className="text-slate-400 shrink-0">✓✓</span>
                        ) : (
                          <span className="text-slate-400 shrink-0">✓</span>
                        )
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )
        })}

        {/* Group logs */}
        {currentGroup && groupMessages.map((msg) => {
          const isMe = msg.sender_id === user?.id
          
          return (
            <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[70%] rounded-2xl px-4 py-2.5 shadow-md relative border ${
                isMe 
                  ? 'bg-gradient-to-r from-valkey-500 to-rose-600 border-valkey-500/10 text-white rounded-tr-none' 
                  : 'bg-slate-900/80 border-white/5 text-slate-100 rounded-tl-none'
              }`}>
                {!isMe && (
                  <span className="block text-[9px] font-bold text-valkey-400 uppercase tracking-wider mb-0.5">{msg.sender_name}</span>
                )}
                <p className="text-xs leading-relaxed break-words">{msg.text}</p>
                <div className="flex items-center justify-end gap-1 mt-1 text-[8px] text-slate-300 opacity-60 font-medium">
                  <span>{formatMessageTime(msg.timestamp)}</span>
                </div>
              </div>
            </div>
          )
        })}

        {/* Typing bubble placeholder */}
        {isUserTyping && (
          <div className="flex justify-start animate-fade-in">
            <div className="bg-slate-900/80 border border-white/5 rounded-2xl rounded-tl-none px-4 py-3 shadow-md flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-valkey-400 animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="w-1.5 h-1.5 rounded-full bg-valkey-400 animate-bounce" style={{ animationDelay: '150ms' }} />
              <span className="w-1.5 h-1.5 rounded-full bg-valkey-400 animate-bounce" style={{ animationDelay: '300ms' }} />
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input area Form */}
      <div className="p-4 border-t border-white/5 bg-slate-900/40 shrink-0 relative">
        
        {/* Mock Attachments selector Overlay */}
        {showAttachments && (
          <div className="absolute bottom-full mb-3 left-4 w-48 glass-panel border border-white/10 rounded-2xl shadow-2xl p-1.5 z-30 space-y-1">
            <button
              type="button"
              onClick={handleSendMockImage}
              className="w-full px-3 py-2 text-[10px] font-bold text-slate-300 hover:bg-slate-800/80 hover:text-white rounded-xl text-left flex items-center gap-2 hover-scale"
            >
              <ImageIcon className="w-4 h-4 text-rose-400" />
              <span>📷 Send Painting Image</span>
            </button>
            <button
              type="button"
              onClick={handleSendMockFile}
              className="w-full px-3 py-2 text-[10px] font-bold text-slate-300 hover:bg-slate-800/80 hover:text-white rounded-xl text-left flex items-center gap-2 hover-scale"
            >
              <FileText className="w-4 h-4 text-cyan-400" />
              <span>📁 Send PDF Document</span>
            </button>
            <button
              type="button"
              onClick={handleSendMockVoice}
              className="w-full px-3 py-2 text-[10px] font-bold text-slate-300 hover:bg-slate-800/80 hover:text-white rounded-xl text-left flex items-center gap-2 hover-scale"
            >
              <Mic className="w-4 h-4 text-violet-400" />
              <span>🎙️ Send Voice Audio</span>
            </button>
          </div>
        )}

        <form onSubmit={handleFormSubmit} className="flex gap-2 items-center">
          {/* Attachments Trigger Button (DMs only) */}
          {currentPartner && (
            <button
              type="button"
              onClick={() => setShowAttachments(!showAttachments)}
              className={`p-3 rounded-2xl border transition-all duration-300 ${
                showAttachments 
                  ? 'bg-valkey-500/20 border-valkey-500/30 text-valkey-400 hover:bg-valkey-500/30' 
                  : 'bg-slate-900 border-white/5 text-slate-400 hover:text-white'
              }`}
              title="Add Attachments"
            >
              <Paperclip className="w-4 h-4" />
            </button>
          )}

          <input
            type="text"
            placeholder={
              currentPartner 
                ? `Message ${currentPartner.username}... (Type @name in groups to mention)` 
                : "Message in group... (Type @name to trigger in-app alert lists)"
            }
            value={inputVal}
            onChange={handleInputChange}
            className="flex-1 px-4 py-3 rounded-2xl glass-input text-xs text-slate-200"
          />
          <button
            type="submit"
            disabled={!inputVal.trim()}
            className="px-5 py-3 rounded-2xl bg-gradient-to-r from-valkey-500 to-rose-600 hover:from-valkey-600 hover:to-rose-700 text-white font-bold hover-scale flex items-center justify-center shrink-0 disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  )
}
