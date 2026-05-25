from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
import time
from typing import List, Optional
from app.routers.auth import get_current_user_id
from app.database import get_valkey_client
from app.websockets.manager import manager

router = APIRouter(prefix="/api/chat", tags=["Direct Messaging"])

# Schemas
class MessageSend(BaseModel):
    recipient_id: str
    text: str
    type: Optional[str] = "text" # text, image, file, voice
    media_url: Optional[str] = None
    media_size: Optional[str] = None
    duration: Optional[float] = 0.0

class MessageResponse(BaseModel):
    id: str
    sender_id: str
    text: str
    timestamp: float
    status: str  # sent, delivered, seen
    type: str
    media_url: str
    media_size: str
    duration: float
    edited: bool
    deleted: bool

class ReadReceipt(BaseModel):
    sender_id: str
    last_message_id: str

class MessageEdit(BaseModel):
    message_id: str
    chat_id: str
    text: str

class MessageDelete(BaseModel):
    message_id: str
    chat_id: str

class ChatPartnerResponse(BaseModel):
    id: str
    username: str
    profile_pic: str
    last_message: Optional[str] = None
    last_timestamp: Optional[float] = None
    unread_count: int = 0
    status: Optional[str] = None

def get_dm_stream_key(user_a: str, user_b: str) -> str:
    sorted_users = sorted([user_a, user_b])
    return f"dm:{sorted_users[0]}:{sorted_users[1]}"

@router.post("/send", response_model=MessageResponse)
async def send_message(msg_in: MessageSend, current_user_id: str = Depends(get_current_user_id)):
    client = get_valkey_client()
    try:
        # 1. Operational Spam Rate Limiter check (max 20 messages per minute)
        rate_key = f"ratelimit:{current_user_id}"
        msg_count = await client.incr(rate_key)
        if msg_count == 1:
            await client.expire(rate_key, 60)
        if msg_count > 20:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Rate limit exceeded. Please wait a minute before sending more messages."
            )
            
        recipient_exists = await client.exists(f"user:{msg_in.recipient_id}")
        if not recipient_exists:
            raise HTTPException(status_code=404, detail="Recipient not found")
        
        now = time.time()
        stream_key = get_dm_stream_key(current_user_id, msg_in.recipient_id)
        
        # 2. Append reference pointers to Streams
        msg_stream_fields = {
            "sender_id": current_user_id,
            "timestamp": str(now)
        }
        message_id = await client.xadd(stream_key, msg_stream_fields)
        
        # 3. Create O(1) Content Hash mapping
        # Supports edits, deletions, and multi-media indicators
        msg_hash_fields = {
            "id": message_id,
            "sender_id": current_user_id,
            "chat_id": msg_in.recipient_id,
            "text": msg_in.text,
            "type": msg_in.type or "text",
            "media_url": msg_in.media_url or "",
            "media_size": msg_in.media_size or "",
            "duration": str(msg_in.duration or 0.0),
            "timestamp": str(now),
            "status": "sent",
            "edited": "0",
            "deleted": "0"
        }
        await client.hset(f"msg:{message_id}", mapping=msg_hash_fields)
        
        # 4. Update dynamic active chat sets
        await client.sadd(f"user:{current_user_id}:chats", msg_in.recipient_id)
        await client.sadd(f"user:{msg_in.recipient_id}:chats", current_user_id)
        
        # 5. Increment unread counter for recipient
        await client.hincrby(f"unread:{msg_in.recipient_id}", current_user_id, 1)
        
        # 6. Global Analytics logging
        await client.incr("analytics:total_messages")
        await client.zadd("analytics:message_events", {message_id: now})
        
        res = MessageResponse(
            id=message_id,
            sender_id=current_user_id,
            text=msg_in.text,
            timestamp=now,
            status="sent",
            type=msg_in.type or "text",
            media_url=msg_in.media_url or "",
            media_size=msg_in.media_size or "",
            duration=float(msg_in.duration or 0.0),
            edited=False,
            deleted=False
        )
        
        # 7. Publish WebSocket delivery pipelines
        event = {
            "type": "new_message",
            "data": {
                "chat_id": current_user_id,
                "message": res.model_dump()
            }
        }
        await manager.publish_event(f"pubsub:user:{msg_in.recipient_id}", event)
        
        sender_event = {
            "type": "new_message",
            "data": {
                "chat_id": msg_in.recipient_id,
                "message": res.model_dump()
            }
        }
        await manager.publish_event(f"pubsub:user:{current_user_id}", sender_event)
        
        return res
    finally:
        await client.aclose()

@router.get("/history/{partner_id}", response_model=List[MessageResponse])
async def get_chat_history(partner_id: str, current_user_id: str = Depends(get_current_user_id)):
    client = get_valkey_client()
    try:
        stream_key = get_dm_stream_key(current_user_id, partner_id)
        
        # Read referencing IDs from Stream
        raw_messages = await client.xrange(stream_key, count=100)
        
        messages = []
        for msg_id, fields in raw_messages:
            # Look up complete contents from O(1) Hashes
            msg_data = await client.hgetall(f"msg:{msg_id}")
            if msg_data:
                messages.append(MessageResponse(
                    id=msg_id,
                    sender_id=msg_data["sender_id"],
                    text=msg_data["text"],
                    timestamp=float(msg_data["timestamp"]),
                    status=msg_data.get("status", "sent"),
                    type=msg_data.get("type", "text"),
                    media_url=msg_data.get("media_url", ""),
                    media_size=msg_data.get("media_size", ""),
                    duration=float(msg_data.get("duration", 0.0)),
                    edited=msg_data.get("edited", "0") == "1",
                    deleted=msg_data.get("deleted", "0") == "1"
                ))
            else:
                # Fallback to stream references if hash is purged
                messages.append(MessageResponse(
                    id=msg_id,
                    sender_id=fields["sender_id"],
                    text="Message deleted (expired)",
                    timestamp=float(fields.get("timestamp", time.time())),
                    status="sent",
                    type="text",
                    media_url="",
                    media_size="",
                    duration=0.0,
                    edited=False,
                    deleted=True
                ))
        # Update last read message ID for this partner
        if messages:
            await client.hset(f"last_read_id:{current_user_id}", partner_id, messages[-1].id)
            
        return messages
    finally:
        await client.aclose()

@router.post("/edit", response_model=MessageResponse)
async def edit_message(edit_in: MessageEdit, current_user_id: str = Depends(get_current_user_id)):
    """
    Mutates a message's text payload inside its paired Hash.
    """
    client = get_valkey_client()
    try:
        msg_key = f"msg:{edit_in.message_id}"
        msg_data = await client.hgetall(msg_key)
        if not msg_data:
            raise HTTPException(status_code=404, detail="Message not found")
            
        if msg_data["sender_id"] != current_user_id:
            raise HTTPException(status_code=403, detail="You cannot edit someone else's message")
            
        if msg_data.get("deleted", "0") == "1":
            raise HTTPException(status_code=400, detail="Cannot edit a deleted message")
            
        # 1. Update text in Hash
        await client.hset(msg_key, mapping={
            "text": edit_in.text,
            "edited": "1"
        })
        
        # Re-fetch updated fields
        updated_data = await client.hgetall(msg_key)
        
        res = MessageResponse(
            id=edit_in.message_id,
            sender_id=updated_data["sender_id"],
            text=updated_data["text"],
            timestamp=float(updated_data["timestamp"]),
            status=updated_data.get("status", "sent"),
            type=updated_data.get("type", "text"),
            media_url=updated_data.get("media_url", ""),
            media_size=updated_data.get("media_size", ""),
            duration=float(updated_data.get("duration", 0.0)),
            edited=True,
            deleted=False
        )
        
        # 2. Dispatch live edits to channels
        event = {
            "type": "message_edit",
            "data": {
                "chat_id": current_user_id,
                "message": res.model_dump()
            }
        }
        await manager.publish_event(f"pubsub:user:{edit_in.chat_id}", event)
        
        sender_event = {
            "type": "message_edit",
            "data": {
                "chat_id": edit_in.chat_id,
                "message": res.model_dump()
            }
        }
        await manager.publish_event(f"pubsub:user:{current_user_id}", sender_event)
        
        return res
    finally:
        await client.aclose()

@router.post("/delete", response_model=MessageResponse)
async def delete_message(delete_in: MessageDelete, current_user_id: str = Depends(get_current_user_id)):
    """
    Flags a message as deleted in Hash state and replaces text.
    """
    client = get_valkey_client()
    try:
        msg_key = f"msg:{delete_in.message_id}"
        msg_data = await client.hgetall(msg_key)
        if not msg_data:
            raise HTTPException(status_code=404, detail="Message not found")
            
        if msg_data["sender_id"] != current_user_id:
            raise HTTPException(status_code=403, detail="You cannot delete someone else's message")
            
        # 1. Flag deleted in Hash and override text
        await client.hset(msg_key, mapping={
            "text": "This message was deleted.",
            "deleted": "1"
        })
        
        updated_data = await client.hgetall(msg_key)
        
        res = MessageResponse(
            id=delete_in.message_id,
            sender_id=updated_data["sender_id"],
            text=updated_data["text"],
            timestamp=float(updated_data["timestamp"]),
            status=updated_data.get("status", "sent"),
            type=updated_data.get("type", "text"),
            media_url="",
            media_size="",
            duration=0.0,
            edited=False,
            deleted=True
        )
        
        # 2. Dispatch deletes
        event = {
            "type": "message_delete",
            "data": {
                "chat_id": current_user_id,
                "message_id": delete_in.message_id
            }
        }
        await manager.publish_event(f"pubsub:user:{delete_in.chat_id}", event)
        
        sender_event = {
            "type": "message_delete",
            "data": {
                "chat_id": delete_in.chat_id,
                "message_id": delete_in.message_id
            }
        }
        await manager.publish_event(f"pubsub:user:{current_user_id}", sender_event)
        
        return res
    finally:
        await client.aclose()

@router.post("/read")
async def mark_as_read(receipt: ReadReceipt, current_user_id: str = Depends(get_current_user_id)):
    client = get_valkey_client()
    try:
        # Reset unread counter in Hash
        await client.hset(f"unread:{current_user_id}", receipt.sender_id, 0)
        
        # Mark target hash status as seen
        await client.hset(f"msg:{receipt.last_message_id}", "status", "seen")
        
        # Update last read message ID for this partner
        await client.hset(f"last_read_id:{current_user_id}", receipt.sender_id, receipt.last_message_id)
        
        event = {
            "type": "read_receipt",
            "data": {
                "chat_id": current_user_id,
                "reader_id": current_user_id,
                "last_message_id": receipt.last_message_id
            }
        }
        await manager.publish_event(f"pubsub:user:{receipt.sender_id}", event)
        return {"status": "ok"}
    finally:
        await client.aclose()

@router.get("/partners", response_model=List[ChatPartnerResponse])
async def list_chat_partners(current_user_id: str = Depends(get_current_user_id)):
    client = get_valkey_client()
    try:
        partner_ids = await client.smembers(f"user:{current_user_id}:chats")
        partners = []
        
        for pid in partner_ids:
            p_profile = await client.hgetall(f"user:{pid}")
            if not p_profile:
                continue
            
            stream_key = get_dm_stream_key(current_user_id, pid)
            last_msg_raw = await client.xrevrange(stream_key, count=1)
            
            last_text = None
            last_time = None
            
            if last_msg_raw:
                msg_id, _ = last_msg_raw[0]
                msg_hash = await client.hgetall(f"msg:{msg_id}")
                if msg_hash:
                    last_text = msg_hash["text"]
                    last_time = float(msg_hash["timestamp"])
                
            unread_count_str = await client.hget(f"unread:{current_user_id}", pid)
            unread_count = int(unread_count_str) if unread_count_str else 0
            
            partners.append(ChatPartnerResponse(
                id=pid,
                username=p_profile["username"],
                profile_pic=p_profile.get("profile_pic", ""),
                last_message=last_text,
                last_timestamp=last_time,
                unread_count=unread_count
            ))
            
        partners.sort(key=lambda x: x.last_timestamp or 0, reverse=True)
        return partners
    finally:
        await client.aclose()
