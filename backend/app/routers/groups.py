from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
import time
import re
import json
import secrets
from typing import List, Optional
from app.routers.auth import get_current_user_id
from app.database import get_valkey_client
from app.websockets.manager import manager

router = APIRouter(prefix="/api/groups", tags=["Group Chat"])

# Schemas
class GroupCreate(BaseModel):
    name: str

class GroupResponse(BaseModel):
    id: str
    name: str
    created_by: str
    created_at: float
    members_count: int
    unread_count: Optional[int] = 0
    last_message: Optional[str] = None
    last_timestamp: Optional[float] = None

class GroupMessageSend(BaseModel):
    text: str

class GroupMessageResponse(BaseModel):
    id: str
    group_id: str
    sender_id: str
    sender_name: str
    text: str
    timestamp: float

class NotificationAlert(BaseModel):
    id: str
    type: str  # mention, alert
    sender_name: str
    text: str
    chat_id: str  # group_id
    timestamp: float

@router.post("/create", response_model=GroupResponse)
async def create_group(group_in: GroupCreate, current_user_id: str = Depends(get_current_user_id)):
    client = get_valkey_client()
    try:
        now = time.time()
        
        # 1. Get next auto-incrementing group ID
        next_id = await client.incr("group:next_id")
        group_id = f"g{next_id}"
        
        # 2. Save group details in a Hash
        await client.hset(f"group:{group_id}", mapping={
            "id": group_id,
            "name": group_in.name,
            "created_by": current_user_id,
            "created_at": str(now)
        })
        
        # 3. Add creator to group members Set
        await client.sadd(f"group:{group_id}:members", current_user_id)
        
        # 4. Add group ID to user's joined groups Set
        await client.sadd(f"user:{current_user_id}:groups", group_id)
        
        # Increment active groups analytics count
        await client.incr("analytics:active_groups")
        
        return GroupResponse(
            id=group_id,
            name=group_in.name,
            created_by=current_user_id,
            created_at=now,
            members_count=1
        )
    finally:
        await client.aclose()

@router.post("/{group_id}/join", response_model=GroupResponse)
async def join_group(group_id: str, current_user_id: str = Depends(get_current_user_id)):
    client = get_valkey_client()
    try:
        group_exists = await client.exists(f"group:{group_id}")
        if not group_exists:
            raise HTTPException(status_code=404, detail="Group not found")
        
        await client.sadd(f"group:{group_id}:members", current_user_id)
        await client.sadd(f"user:{current_user_id}:groups", group_id)
        
        group_data = await client.hgetall(f"group:{group_id}")
        members_count = await client.scard(f"group:{group_id}:members")
        
        user_profile = await client.hgetall(f"user:{current_user_id}")
        event = {
            "type": "group_join",
            "data": {
                "group_id": group_id,
                "user_id": current_user_id,
                "username": user_profile.get("username", "Someone"),
                "timestamp": time.time()
            }
        }
        # Publish to other group members
        members = await client.smembers(f"group:{group_id}:members")
        for member_id in members:
            await manager.publish_event(f"pubsub:user:{member_id}", event)
        
        return GroupResponse(
            id=group_id,
            name=group_data["name"],
            created_by=group_data["created_by"],
            created_at=float(group_data["created_at"]),
            members_count=members_count
        )
    finally:
        await client.aclose()

@router.post("/{group_id}/leave")
async def leave_group(group_id: str, current_user_id: str = Depends(get_current_user_id)):
    """
    SREMs group membership, clearing user links dynamically.
    """
    client = get_valkey_client()
    try:
        group_exists = await client.exists(f"group:{group_id}")
        if not group_exists:
            raise HTTPException(status_code=404, detail="Group not found")
            
        # 1. Remove user from group Set
        await client.srem(f"group:{group_id}:members", current_user_id)
        
        # 2. Remove group from user Set
        await client.srem(f"user:{current_user_id}:groups", group_id)
        
        user_profile = await client.hgetall(f"user:{current_user_id}")
        event = {
            "type": "group_leave",
            "data": {
                "group_id": group_id,
                "user_id": current_user_id,
                "username": user_profile.get("username", "Someone"),
                "timestamp": time.time()
            }
        }
        # Publish exit event to other group members
        members = await client.smembers(f"group:{group_id}:members")
        for member_id in members:
            await manager.publish_event(f"pubsub:user:{member_id}", event)
        # Also publish to leaving user's channel so their UI gets notified
        await manager.publish_event(f"pubsub:user:{current_user_id}", event)
        return {"status": "ok", "message": "Successfully left the group"}
    finally:
        await client.aclose()

@router.post("/{group_id}/send", response_model=GroupMessageResponse)
async def send_group_message(group_id: str, msg_in: GroupMessageSend, current_user_id: str = Depends(get_current_user_id)):
    client = get_valkey_client()
    try:
        is_member = await client.sismember(f"group:{group_id}:members", current_user_id)
        if not is_member:
            raise HTTPException(status_code=403, detail="You are not a member of this group")
        
        user_profile = await client.hgetall(f"user:{current_user_id}")
        sender_name = user_profile.get("username", "Unknown")
        now = time.time()
        
        group_data = await client.hgetall(f"group:{group_id}")
        group_name = group_data.get("name", "Group Chat")
        
        # 1. Log message to Stream
        msg_fields = {
            "sender_id": current_user_id,
            "sender_name": sender_name,
            "text": msg_in.text,
            "timestamp": str(now)
        }
        message_id = await client.xadd(f"group:{group_id}:messages", msg_fields)
        
        # 2. Increment global metrics
        await client.incr("analytics:total_messages")
        await client.zadd("analytics:message_events", {message_id: now})
        
        res = GroupMessageResponse(
            id=message_id,
            group_id=group_id,
            sender_id=current_user_id,
            sender_name=sender_name,
            text=msg_in.text,
            timestamp=now
        )
        
        # 3. Publish to group members' Pub/Sub channels
        members = await client.smembers(f"group:{group_id}:members")
        for member_id in members:
            await manager.publish_event(f"pubsub:user:{member_id}", event)
        
        # 4. User Mentions parser: Search for '@username'
        mentioned_usernames = re.findall(r"@(\w+)", msg_in.text)
        for uname in mentioned_usernames:
            # Lookup userid in O(1)
            mentioned_uid = await client.hget("users:by_username", uname.lower())
            if mentioned_uid and mentioned_uid != current_user_id:
                # Compile notification payload
                notif_id = f"n{secrets.token_hex(8)}" if 'secrets' in globals() else f"n{int(time.time() * 1000)}"
                alert = {
                    "id": notif_id,
                    "type": "mention",
                    "sender_name": sender_name,
                    "text": f"Mentioned you in #{group_name}: \"{msg_in.text}\"",
                    "chat_id": group_id,
                    "timestamp": now
                }
                
                # Push JSON alert to user's notifications queue List using LPUSH
                await client.lpush(f"notifications:{mentioned_uid}", json.dumps(alert))
                # Expire list after 7 days
                await client.expire(f"notifications:{mentioned_uid}", 604800)
                # Increment notifications queued dashboard telemetry
                await client.incr("analytics:total_notifications")
                
                # Publish real-time WS overlay notification event
                notif_event = {
                    "type": "new_mention",
                    "data": alert
                }
                await manager.publish_event(f"pubsub:user:{mentioned_uid}", notif_event)
        
        return res
    finally:
        await client.aclose()

@router.get("/{group_id}/history", response_model=List[GroupMessageResponse])
async def get_group_history(group_id: str, current_user_id: str = Depends(get_current_user_id)):
    client = get_valkey_client()
    try:
        is_member = await client.sismember(f"group:{group_id}:members", current_user_id)
        if not is_member:
            raise HTTPException(status_code=403, detail="You are not a member of this group")
            
        raw_messages = await client.xrange(f"group:{group_id}:messages", count=100)
        
        messages = []
        for msg_id, fields in raw_messages:
            messages.append(GroupMessageResponse(
                id=msg_id,
                group_id=group_id,
                sender_id=fields["sender_id"],
                sender_name=fields["sender_name"],
                text=fields["text"],
                timestamp=float(fields["timestamp"])
            ))
            
        # Update last read message ID for this group chat!
        if messages:
            await client.hset(f"last_read_id:{current_user_id}", group_id, messages[-1].id)
            
        return messages
    finally:
        await client.aclose()

@router.get("/list", response_model=List[GroupResponse])
async def list_user_groups(current_user_id: str = Depends(get_current_user_id)):
    client = get_valkey_client()
    try:
        group_ids = await client.smembers(f"user:{current_user_id}:groups")
        groups = []
        for gid in group_ids:
            g_data = await client.hgetall(f"group:{gid}")
            if g_data:
                m_count = await client.scard(f"group:{gid}:members")
                
                # Fetch last read message ID
                last_read = await client.hget(f"last_read_id:{current_user_id}", gid)
                
                # Fetch stream messages to compute unread and find last message
                stream_messages = await client.xrange(f"group:{gid}:messages", count=100)
                
                unread_count = 0
                last_text = None
                last_timestamp = None
                
                if stream_messages:
                    last_msg_id, last_fields = stream_messages[-1]
                    last_text = last_fields.get("text", "")
                    last_timestamp = float(last_fields.get("timestamp", time.time()))
                    
                    if last_read:
                        # Count messages where message_id > last_read
                        for msg_id, _ in stream_messages:
                            if msg_id > last_read:
                                unread_count += 1
                    else:
                        unread_count = len(stream_messages)
                
                groups.append(GroupResponse(
                    id=gid,
                    name=g_data["name"],
                    created_by=g_data["created_by"],
                    created_at=float(g_data["created_at"]),
                    members_count=m_count,
                    unread_count=unread_count,
                    last_message=last_text,
                    last_timestamp=last_timestamp
                ))
        return groups
    finally:
        await client.aclose()

@router.get("/search", response_model=List[GroupResponse])
async def search_explore_groups(query: str, current_user_id: str = Depends(get_current_user_id)):
    """
    Enables exploring non-joined channels via search.
    """
    client = get_valkey_client()
    try:
        total_groups_str = await client.get("group:next_id")
        total_groups = int(total_groups_str) if total_groups_str else 0
        
        results = []
        q = query.lower().strip()
        
        for i in range(1, total_groups + 1):
            gid = f"g{i}"
            is_member = await client.sismember(f"group:{gid}:members", current_user_id)
            if not is_member:
                g_data = await client.hgetall(f"group:{gid}")
                if g_data and q in g_data["name"].lower():
                    m_count = await client.scard(f"group:{gid}:members")
                    results.append(GroupResponse(
                        id=gid,
                        name=g_data["name"],
                        created_by=g_data["created_by"],
                        created_at=float(g_data["created_at"]),
                        members_count=m_count
                    ))
        return results
    finally:
        await client.aclose()

@router.get("/explore", response_model=List[GroupResponse])
async def explore_all_groups(current_user_id: str = Depends(get_current_user_id)):
    client = get_valkey_client()
    try:
        total_groups_str = await client.get("group:next_id")
        total_groups = int(total_groups_str) if total_groups_str else 0
        
        explore_groups = []
        for i in range(1, total_groups + 1):
            gid = f"g{i}"
            is_member = await client.sismember(f"group:{gid}:members", current_user_id)
            if not is_member:
                g_data = await client.hgetall(f"group:{gid}")
                if g_data:
                    m_count = await client.scard(f"group:{gid}:members")
                    explore_groups.append(GroupResponse(
                        id=gid,
                        name=g_data["name"],
                        created_by=g_data["created_by"],
                        created_at=float(g_data["created_at"]),
                        members_count=m_count
                    ))
        return explore_groups
    finally:
        await client.aclose()

@router.get("/notifications", response_model=List[NotificationAlert])
async def get_user_notifications(current_user_id: str = Depends(get_current_user_id)):
    """
    Fetches the unread notifications list.
    """
    client = get_valkey_client()
    try:
        # Fetch notification list items from Valkey
        raw_list = await client.lrange(f"notifications:{current_user_id}", 0, -1)
        alerts = []
        for item in raw_list:
            data = json.loads(item)
            alerts.append(NotificationAlert(
                id=data["id"],
                type=data["type"],
                sender_name=data["sender_name"],
                text=data["text"],
                chat_id=data["chat_id"],
                timestamp=float(data["timestamp"])
            ))
        return alerts
    finally:
        await client.aclose()

@router.post("/notifications/clear")
async def clear_user_notifications(current_user_id: str = Depends(get_current_user_id)):
    """
    Clears the notification alert list.
    """
    client = get_valkey_client()
    try:
        await client.delete(f"notifications:{current_user_id}")
        return {"status": "ok"}
    finally:
        await client.aclose()
