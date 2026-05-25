import React, { useState } from 'react'
import { useValtalkStore, UserStoryFeed } from '../store/valtalkStore'
import { Plus, Image as ImageIcon, Sparkles, X, ChevronRight } from 'lucide-react'

export const StoryTray: React.FC = () => {
  const { user, storyFeed, createStory, setActiveStoryUser, viewStory } = useValtalkStore()
  
  const [showCreator, setShowCreator] = useState(false)
  const [caption, setCaption] = useState('')
  const [imageUrl, setImageUrl] = useState('')
  const [selectedGradient, setSelectedGradient] = useState('')

  // 6 Premium High-fidelity Gradient Cards for stories to keep uploads instant and beautiful
  const GRADIENT_PRESETS = [
    { name: '🔥 Valkey Ignite', value: 'linear-gradient(to right, #ff4a5a, #f43f5e, #be123c)' },
    { name: '🌌 Neon Synthwave', value: 'linear-gradient(to right, #8b5cf6, #ec4899, #f43f5e)' },
    { name: '🌊 Cosmic Cyan', value: 'linear-gradient(to right, #06b6d4, #3b82f6, #6366f1)' },
    { name: '🟢 Acid Aurora', value: 'linear-gradient(to right, #10b981, #06b6d4, #3b82f6)' },
    { name: '🍊 Sunset Glow', value: 'linear-gradient(to right, #f97316, #ef4444, #ec4899)' },
    { name: '🍇 Royal Velvet', value: 'linear-gradient(to right, #6366f1, #a855f7, #ec4899)' }
  ]

  const handleCreateStory = async (e: React.FormEvent) => {
    e.preventDefault()
    
    // Choose either selected gradient value or the custom input image url
    const storyMedia = selectedGradient || imageUrl || 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800'
    
    await createStory(storyMedia, caption.trim())
    setCaption('')
    setImageUrl('')
    setSelectedGradient('')
    setShowCreator(false)
  }

  const handleOpenUserStory = (feedItem: UserStoryFeed) => {
    // When a story is opened, trigger a view registration on the first story in the set
    if (feedItem.stories.length > 0) {
      const firstStory = feedItem.stories[0]
      viewStory(firstStory.id, feedItem.user_id)
    }
    setActiveStoryUser(feedItem)
  }

  return (
    <div className="py-3 px-6 border-b border-white/5 bg-slate-900/20 flex items-center gap-4 shrink-0 overflow-x-auto select-none relative z-10">
      
      {/* 1. Add Story Bubble */}
      <div className="flex flex-col items-center gap-1 cursor-pointer shrink-0">
        <button
          onClick={() => setShowCreator(true)}
          className="w-12 h-12 rounded-full border border-dashed border-slate-600 hover:border-valkey-400 bg-slate-900/60 flex items-center justify-center text-slate-400 hover:text-white hover-scale transition-all duration-300 relative"
        >
          <Plus className="w-5 h-5" />
        </button>
        <span className="text-[10px] text-slate-500 font-semibold tracking-wider">Your Story</span>
      </div>

      {/* Vertical separator line */}
      <div className="h-8 border-r border-white/5 shrink-0" />

      {/* 2. Active Stories bubbles */}
      {storyFeed.length === 0 ? (
        <div className="flex items-center text-[10px] text-slate-500 font-semibold uppercase tracking-wider py-2">
          <span>No temporary stories active. Be the first!</span>
        </div>
      ) : (
        <div className="flex items-center gap-4">
          {storyFeed.map((feedItem) => {
            const isMe = feedItem.user_id === user?.id
            return (
              <div
                key={feedItem.user_id}
                onClick={() => handleOpenUserStory(feedItem)}
                className="flex flex-col items-center gap-1 cursor-pointer shrink-0 hover-scale"
              >
                <div className="relative p-0.5 rounded-full story-ring-active bg-slate-950 flex items-center justify-center">
                  <img
                    src={feedItem.profile_pic}
                    alt={feedItem.username}
                    className="w-11 h-11 rounded-full border border-slate-950 bg-slate-800 shrink-0"
                  />
                  {isMe && (
                    <div className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-valkey-500 border border-slate-950 flex items-center justify-center shrink-0">
                      <Sparkles className="w-2.5 h-2.5 text-white" />
                    </div>
                  )}
                </div>
                <span className="text-[10px] font-semibold text-slate-400 max-w-[65px] truncate">
                  {isMe ? 'Me' : feedItem.username}
                </span>
              </div>
            )
          })}
        </div>
      )}

      {/* Add Story Modal Panel Overlay */}
      {showCreator && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 z-40">
          <form onSubmit={handleCreateStory} className="w-full max-w-md p-6 glass-panel rounded-3xl border border-white/10 space-y-5 shadow-2xl relative">
            <button
              type="button"
              onClick={() => setShowCreator(false)}
              className="absolute top-4 right-4 p-1.5 hover:bg-slate-800/80 rounded-xl text-slate-400 hover:text-white transition-all duration-200"
            >
              <X className="w-4 h-4" />
            </button>

            <h3 className="font-bold text-sm text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-valkey-400" /> Share a Temporary Story
            </h3>

            {/* Gradient Preset selection */}
            <div>
              <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-2.5">
                Choose Gradient Card
              </label>
              <div className="grid grid-cols-2 gap-2">
                {GRADIENT_PRESETS.map((grad) => (
                  <button
                    key={grad.name}
                    type="button"
                    onClick={() => { setSelectedGradient(grad.value); setImageUrl(''); }}
                    className={`h-12 rounded-xl flex items-center justify-center text-[10px] font-bold text-white transition-all border ${
                      selectedGradient === grad.value 
                        ? 'border-white ring-2 ring-valkey-500' 
                        : 'border-white/5 hover:scale-[1.02]'
                    }`}
                    style={{ background: grad.value }}
                  >
                    {grad.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Horizontal OR line */}
            <div className="flex items-center text-[9px] font-semibold text-slate-600 uppercase tracking-widest gap-2">
              <div className="flex-1 border-t border-white/5" />
              <span>OR</span>
              <div className="flex-1 border-t border-white/5" />
            </div>

            {/* Custom Image URL input */}
            <div>
              <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                <ImageIcon className="w-3.5 h-3.5" /> Custom Image URL
              </label>
              <input
                type="url"
                placeholder="https://unsplash.com/photos/..."
                value={imageUrl}
                onChange={(e) => { setImageUrl(e.target.value); setSelectedGradient(''); }}
                className="w-full p-2.5 text-xs rounded-xl glass-input text-slate-200"
              />
            </div>

            {/* Caption */}
            <div>
              <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                Caption
              </label>
              <input
                type="text"
                placeholder="What's on your mind? (24h TTL)"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                maxLength={60}
                className="w-full p-2.5 text-xs rounded-xl glass-input text-slate-200"
              />
            </div>

            {/* Submit button */}
            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-valkey-500 to-rose-600 hover:from-valkey-600 hover:to-rose-700 text-white font-semibold text-xs shadow-lg shadow-valkey-500/20 hover-scale flex items-center justify-center gap-2"
            >
              <span>Publish Story</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  )
}
