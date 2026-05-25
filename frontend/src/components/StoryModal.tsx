import React, { useState, useEffect } from 'react'
import { useValtalkStore } from '../store/valtalkStore'
import { X, Eye, ChevronLeft, ChevronRight, Clock } from 'lucide-react'

export const StoryModal: React.FC = () => {
  const { activeStoryUser, setActiveStoryUser, viewStory } = useValtalkStore()
  const [currentIndex, setCurrentIndex] = useState(0)
  const [progress, setProgress] = useState(0)

  // Story slide interval (5 seconds)
  const DURATION = 5000 

  useEffect(() => {
    if (!activeStoryUser) return
    // Reset index and progress when story user changes
    setCurrentIndex(0)
    setProgress(0)
  }, [activeStoryUser?.user_id])

  useEffect(() => {
    if (!activeStoryUser || activeStoryUser.stories.length === 0) return
    
    // Progress bar ticker
    const intervalTime = 50
    const increment = (intervalTime / DURATION) * 105
    
    const ticker = setInterval(() => {
      setProgress((prev) => prev + increment)
    }, intervalTime)

    return () => clearInterval(ticker)
  }, [currentIndex, activeStoryUser?.user_id, activeStoryUser?.stories.length])

  // Slide transition side effect when progress completes
  useEffect(() => {
    if (progress >= 100) {
      handleNextSlide()
    }
  }, [progress])

  if (!activeStoryUser || activeStoryUser.stories.length === 0) return null

  const activeStory = activeStoryUser.stories[currentIndex]

  const handleNextSlide = () => {
    setProgress(0)
    if (currentIndex < activeStoryUser.stories.length - 1) {
      const nextIndex = currentIndex + 1
      setCurrentIndex(nextIndex)
      
      // Register view for next story
      const nextStory = activeStoryUser.stories[nextIndex]
      viewStory(nextStory.id, activeStoryUser.user_id)
    } else {
      // End of story stack, close modal
      setActiveStoryUser(null)
    }
  }

  const handlePrevSlide = () => {
    setProgress(0)
    if (currentIndex > 0) {
      const prevIndex = currentIndex - 1
      setCurrentIndex(prevIndex)
      
      // Register view
      const prevStory = activeStoryUser.stories[prevIndex]
      viewStory(prevStory.id, activeStoryUser.user_id)
    }
  }

  // Helper to check if media is a gradient preset
  const isGradient = (url: string) => {
    return url.startsWith('linear-gradient')
  }

  return (
    <div className="fixed inset-0 bg-slate-950/95 backdrop-blur-xl flex items-center justify-center z-50 select-none font-sans">
      
      {/* Immersive View Box */}
      <div className="w-full max-w-md h-[80vh] flex flex-col justify-between relative glass-panel border border-white/10 rounded-3xl overflow-hidden shadow-2xl">
        
        {/* Progress Bars Indicator Segment */}
        <div className="absolute top-3 left-4 right-4 flex gap-1 z-30">
          {activeStoryUser.stories.map((_, idx) => (
            <div key={idx} className="flex-1 h-1 bg-white/20 rounded-full overflow-hidden">
              <div
                className="h-full bg-valkey-500 rounded-full transition-all ease-linear duration-[50ms]"
                style={{
                  width: 
                    idx < currentIndex ? '100%' : 
                    idx === currentIndex ? `${progress}%` : '0%'
                }}
              />
            </div>
          ))}
        </div>

        {/* Modal Header details */}
        <div className="absolute top-7 left-4 right-4 flex items-center justify-between z-30">
          <div className="flex items-center gap-2">
            <img
              src={activeStoryUser.profile_pic}
              alt={activeStoryUser.username}
              className="w-8 h-8 rounded-full border border-white/20 bg-slate-800"
            />
            <div>
              <span className="font-bold text-xs text-white">{activeStoryUser.username}</span>
              <span className="block text-[8px] text-slate-400 mt-0.5 flex items-center gap-0.5 font-semibold">
                <Clock className="w-2.5 h-2.5" />
                <span>24h TTL ACTIVE</span>
              </span>
            </div>
          </div>

          <button
            onClick={() => setActiveStoryUser(null)}
            className="p-1.5 hover:bg-black/40 rounded-full text-white/70 hover:text-white transition-all duration-200"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Story Content Area */}
        <div className="flex-1 w-full h-full relative flex items-center justify-center">
          
          {/* Navigation Click Hotspots */}
          <div className="absolute inset-y-0 left-0 w-1/4 z-20 cursor-pointer" onClick={handlePrevSlide} />
          <div className="absolute inset-y-0 right-0 w-1/4 z-20 cursor-pointer" onClick={handleNextSlide} />

          {/* Media Body */}
          {isGradient(activeStory.image_url) ? (
            <div 
              className="w-full h-full flex flex-col items-center justify-center text-center p-8 text-white relative"
              style={{ background: activeStory.image_url }}
            >
              {/* Vibrant abstract background cards overlay */}
              <div className="absolute inset-0 bg-black/10 backdrop-blur-[1px]" />
              <h2 className="text-xl font-bold tracking-wide relative z-10 leading-snug drop-shadow-md">
                {activeStory.caption || 'Hey there! ValTalk stories are powered by Valkey key expirations.'}
              </h2>
            </div>
          ) : (
            <div className="w-full h-full relative flex items-center bg-black/40">
              <img
                src={activeStory.image_url}
                alt="Story content"
                className="w-full h-full object-cover"
              />
              {activeStory.caption && (
                <div className="absolute bottom-16 inset-x-0 p-4 bg-gradient-to-t from-black/80 via-black/40 to-transparent text-center text-white z-10">
                  <p className="text-xs font-semibold drop-shadow-md">{activeStory.caption}</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* View Counts Footer overlay */}
        <div className="h-14 px-5 bg-black/40 border-t border-white/5 flex items-center justify-between shrink-0 relative z-30">
          <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-300">
            <Eye className="w-4 h-4 text-valkey-400" />
            <span>{activeStory.views_count} views</span>
          </div>

          <div className="flex gap-2">
            <button
              onClick={handlePrevSlide}
              disabled={currentIndex === 0}
              className="p-1 text-white hover:text-valkey-400 disabled:opacity-30 disabled:hover:text-white"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              onClick={handleNextSlide}
              className="p-1 text-white hover:text-valkey-400"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>

      </div>
    </div>
  )
}
