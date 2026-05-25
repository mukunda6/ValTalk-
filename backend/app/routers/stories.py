from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
import time
from typing import List, Dict, Optional
from app.routers.auth import get_current_user_id, UserResponse
from app.database import get_valkey_client
from app.websockets.manager import manager

router = APIRouter(prefix="/api/stories", tags=["Stories"])

# Schemas
class StoryCreate(BaseModel):
    image_url: str  # URL or beautiful gradient ID
    caption: Optional[str] = None

class StoryItem(BaseModel):
    id: str
    user_id: str
    image_url: str
    caption: str
    created_at: float
    views_count: int

class UserStoryFeed(BaseModel):
    user_id: str
    username: str
    profile_pic: str
    stories: List[StoryItem]

@router.post("/create", response_model=StoryItem)
async def create_story(story_in: StoryCreate, current_user_id: str = Depends(get_current_user_id)):
    client = get_valkey_client()
    try:
        now = time.time()
        expiry_seconds = 86400  # 24 Hours
        expiry_timestamp = now + expiry_seconds
        
        # 1. Get next auto-incrementing story ID
        next_id = await client.incr("story:next_id")
        story_id = f"s{next_id}"
        
        # Fetch creator profile
        user_profile = await client.hgetall(f"user:{current_user_id}")
        username = user_profile.get("username", "Unknown")
        
        story_key = f"story:{current_user_id}:{story_id}"
        
        # 2. Save story fields in Hash
        await client.hset(story_key, mapping={
            "id": story_id,
            "user_id": current_user_id,
            "username": username,
            "image_url": story_in.image_url,
            "caption": story_in.caption or "",
            "created_at": str(now)
        })
        
        # 3. Set a 24-hour TTL on the Hash key itself so Valkey expires it automatically
        await client.expire(story_key, expiry_seconds)
        
        # 4. Add story_id to user's stories Sorted Set. Score = expiration timestamp
        await client.zadd(f"stories:{current_user_id}", {story_id: expiry_timestamp})
        
        # 5. Add user to active stories Sorted Set. Score = expiration timestamp
        await client.zadd("stories:active_users", {current_user_id: expiry_timestamp})
        
        # Assemble response
        res = StoryItem(
            id=story_id,
            user_id=current_user_id,
            image_url=story_in.image_url,
            caption=story_in.caption or "",
            created_at=now,
            views_count=0
        )
        
        # 6. Publish global notification to show story bubble instantly
        event = {
            "type": "new_story",
            "data": {
                "user_id": current_user_id,
                "username": username,
                "profile_pic": user_profile.get("profile_pic", "")
            }
        }
        await manager.publish_event("pubsub:global", event)
        
        return res
    finally:
        await client.aclose()

@router.get("/feed", response_model=List[UserStoryFeed])
async def get_stories_feed(current_user_id: str = Depends(get_current_user_id)):
    """
    Retrieves active stories for all users, including the current user's stories first.
    Performs real-time TTL pruning using Sorted Set scores.
    """
    client = get_valkey_client()
    try:
        now = time.time()
        
        # 1. Prune expired users in the active stories set (where score < current time)
        await client.zremrangebyscore("stories:active_users", "-inf", now)
        
        # 2. Get all users with active stories
        active_user_ids = await client.zrange("stories:active_users", 0, -1)
        
        feed = []
        
        # Prioritize showing the current user's stories at the front if they exist
        if current_user_id in active_user_ids:
            # Move current user to front of list
            active_user_ids.remove(current_user_id)
            active_user_ids.insert(0, current_user_id)
            
        for uid in active_user_ids:
            # Fetch user profile
            u_profile = await client.hgetall(f"user:{uid}")
            if not u_profile:
                continue
                
            # 3. Prune expired stories for this specific user
            await client.zremrangebyscore(f"stories:{uid}", "-inf", now)
            
            # 4. Fetch remaining active story IDs
            active_story_ids = await client.zrange(f"stories:{uid}", 0, -1)
            
            user_stories = []
            for sid in active_story_ids:
                # 5. Fetch story details from Hash
                s_data = await client.hgetall(f"story:{uid}:{sid}")
                if not s_data:
                    # Key might have expired in Valkey already, clean from sorted set
                    await client.zrem(f"stories:{uid}", sid)
                    continue
                
                # Fetch view counts from viewers Set
                views_count = await client.scard(f"story:{sid}:viewers")
                
                user_stories.append(StoryItem(
                    id=sid,
                    user_id=uid,
                    image_url=s_data["image_url"],
                    caption=s_data.get("caption", ""),
                    created_at=float(s_data["created_at"]),
                    views_count=views_count
                ))
            
            if user_stories:
                feed.append(UserStoryFeed(
                    user_id=uid,
                    username=u_profile["username"],
                    profile_pic=u_profile.get("profile_pic", ""),
                    stories=user_stories
                ))
                
        return feed
    finally:
        await client.aclose()

@router.post("/{story_id}/view")
async def view_story(story_id: str, author_id: str, current_user_id: str = Depends(get_current_user_id)):
    """
    Registers a view on an active story. Saves the viewer to a Set to prevent double counting
    and increments the global dashboard view counter.
    """
    client = get_valkey_client()
    try:
        # Verify story still exists in Valkey
        story_exists = await client.exists(f"story:{author_id}:{story_id}")
        if not story_exists:
            raise HTTPException(status_code=404, detail="Story has expired or does not exist")
            
        # 1. Add viewer to Set (Returns 1 if new viewer, 0 if already viewed)
        is_new_viewer = await client.sadd(f"story:{story_id}:viewers", current_user_id)
        
        # Set a 24h expiration on the viewers set so it gets cleaned up alongside the story
        await client.expire(f"story:{story_id}:viewers", 86400)
        
        if is_new_viewer:
            # 2. Increment global story views in analytics Hash
            await client.hincrby("analytics:story_views", story_id, 1)
            # Increment total story views counter
            await client.incr("analytics:total_story_views")
            
        views_count = await client.scard(f"story:{story_id}:viewers")
        return {"status": "ok", "views_count": views_count}
    finally:
        await client.aclose()
