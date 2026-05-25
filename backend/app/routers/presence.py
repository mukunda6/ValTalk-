from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
import time
from typing import Dict
from app.routers.auth import get_current_user_id
from app.database import get_valkey_client
from app.websockets.manager import manager

router = APIRouter(prefix="/api/presence", tags=["Presence"])

class StatusUpdate(BaseModel):
    status: str  # online, away, busy, offline, idle

class TypingUpdate(BaseModel):
    chat_id: str  # recipient userid or groupid
    is_group: bool
    is_typing: bool

@router.post("/ping")
async def ping_heartbeat(current_user_id: str = Depends(get_current_user_id)):
    """
    Heartbeat endpoint. Keeps the user's online state alive in Valkey.
    Sets a short TTL key to automatically mark offline if client disconnects.
    """
    client = get_valkey_client()
    try:
        now = time.time()
        
        # 1. Update general presence metadata in a Hash
        await client.hset(f"presence:{current_user_id}", mapping={
            "status": "online",
            "last_seen": str(now)
        })
        
        # 2. Set an online marker key with a 15-second TTL
        await client.setex(f"online:{current_user_id}", 15, "1")
        
        # 3. Publish presence change globally
        event = {
            "type": "presence_change",
            "data": {
                "user_id": current_user_id,
                "status": "online",
                "last_seen": now
            }
        }
        await manager.publish_event("pubsub:global", event)
        
        # 4. Add current_user_id to analytics active users sorted set
        # Score is current timestamp, so we can track active users
        await client.zadd("analytics:active_users", {current_user_id: now})
        
        return {"status": "ok", "timestamp": now}
    finally:
        await client.aclose()

@router.post("/status")
async def update_status(status_in: StatusUpdate, current_user_id: str = Depends(get_current_user_id)):
    """
    Explicitly changes custom presence status (e.g. Away, Busy, Offline, Idle).
    """
    client = get_valkey_client()
    try:
        now = time.time()
        status_val = status_in.status.lower()
        if status_val not in ["online", "away", "busy", "offline", "idle"]:
            raise HTTPException(status_code=400, detail="Invalid status type")
        
        await client.hset(f"presence:{current_user_id}", mapping={
            "status": status_val,
            "last_seen": str(now)
        })
        
        if status_val == "offline":
            await client.delete(f"online:{current_user_id}")
        else:
            await client.setex(f"online:{current_user_id}", 15, "1")
            
        event = {
            "type": "presence_change",
            "data": {
                "user_id": current_user_id,
                "status": status_val,
                "last_seen": now
            }
        }
        await manager.publish_event("pubsub:global", event)
        return {"status": "success", "new_status": status_val}
    finally:
        await client.aclose()

@router.post("/typing")
async def update_typing(typing_in: TypingUpdate, current_user_id: str = Depends(get_current_user_id)):
    """
    Publishes a typing indicator event to a specific DM or Group Pub/Sub channel.
    """
    now = time.time()
    event = {
        "type": "typing_indicator",
        "data": {
            "chat_id": typing_in.chat_id,
            "user_id": current_user_id,
            "is_typing": typing_in.is_typing,
            "timestamp": now
        }
    }
    
    client = get_valkey_client()
    try:
        # Save temporary typing state in Valkey with a short TTL (3 seconds)
        typing_key = f"typing:{typing_in.chat_id}:{current_user_id}"
        if typing_in.is_typing:
            await client.setex(typing_key, 3, "1")
        else:
            await client.delete(typing_key)
            
        # Publish event to direct recipient or to group channel
        if typing_in.is_group:
            members = await client.smembers(f"group:{typing_in.chat_id}:members")
            for member_id in members:
                if member_id != current_user_id:
                    await manager.publish_event(f"pubsub:user:{member_id}", event)
        else:
            await manager.publish_event(f"pubsub:user:{typing_in.chat_id}", event)
            
        return {"status": "ok"}
    finally:
        await client.aclose()

@router.get("/statuses")
async def get_all_statuses():
    """
    Returns the presence status of all users, computed based on presence hash and online TTL key.
    """
    client = get_valkey_client()
    try:
        # Get list of all registered user IDs
        username_mappings = await client.hgetall("users:by_username")
        statuses = {}
        
        for username, user_id in username_mappings.items():
            presence = await client.hgetall(f"presence:{user_id}")
            is_online = await client.exists(f"online:{user_id}")
            
            if presence:
                status_val = presence.get("status", "offline")
                # If presence says online but online key is missing, user has timed out (offline)
                if status_val in ["online", "away", "busy", "idle"] and not is_online:
                    status_val = "offline"
                
                statuses[user_id] = {
                    "status": status_val,
                    "last_seen": float(presence.get("last_seen", 0))
                }
            else:
                statuses[user_id] = {
                    "status": "offline",
                    "last_seen": 0.0
                }
        return statuses
    finally:
        await client.aclose()
