import asyncio
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Query, status
from fastapi.middleware.cors import CORSMiddleware
import logging
import time

from app.config import settings
from app.database import check_valkey_connection, get_valkey_client
from app.routers import auth, chat, groups, presence, stories, analytics
from app.websockets.manager import manager

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="ValTalk API",
    description="Valkey-powered Real-Time Communication Platform Backend",
    version="1.0.0"
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, specify the Vite host
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include API routers
app.include_router(auth.router)
app.include_router(chat.router)
app.include_router(groups.router)
app.include_router(presence.router)
app.include_router(stories.router)
app.include_router(analytics.router)

@app.on_event("startup")
async def on_startup():
    logger.info("Starting up ValTalk Backend...")
    # Check Valkey database connection
    is_connected = await check_valkey_connection()
    if not is_connected:
        logger.error("Valkey is NOT running! Please start the Docker container or check your config.")
        return

    # Seed initial global rooms if they don't exist yet
    client = get_valkey_client()
    try:
        next_group_id = await client.get("group:next_id")
        if not next_group_id:
            logger.info("First-time boot detected. Seeding default global channels...")
            default_rooms = [
                "🔥 Valkey Lounge",
                "🧠 Systems Design Research",
                "🚀 Hackathon Showcase"
            ]
            for room in default_rooms:
                gid_counter = await client.incr("group:next_id")
                group_id = f"g{gid_counter}"
                now = time.time()
                
                # Save group Hash
                await client.hset(f"group:{group_id}", mapping={
                    "id": group_id,
                    "name": room,
                    "created_by": "system",
                    "created_at": str(now)
                })
                
                # Seed system greetings inside the group stream
                msg_fields = {
                    "sender_id": "system",
                    "sender_name": "ValTalk Bot",
                    "text": f"Welcome to {room}! This group chat is powered by Valkey Streams and live Pub/Sub.",
                    "timestamp": str(now)
                }
                await client.xadd(f"group:{group_id}:messages", msg_fields)
                await client.incr("analytics:active_groups")
                
            logger.info("Successfully seeded default global channels!")
    except Exception as e:
        logger.error(f"Error seeding database: {str(e)}")
    finally:
        await client.aclose()

@app.get("/")
def read_root():
    return {
        "status": "healthy",
        "service": settings.APP_NAME,
        "engine": "FastAPI + Valkey"
    }

@app.websocket("/ws/{user_id}")
async def websocket_endpoint(websocket: WebSocket, user_id: str, token: str = Query(None)):
    """
    Main WebSocket Gateway.
    Establishes persistent WS link and ties it to a private Valkey Pub/Sub stream listener.
    """
    # 1. Basic Token Check (Verify active Valkey session)
    client = get_valkey_client()
    try:
        if not token:
            logger.warning(f"WebSocket rejected for {user_id}: missing token")
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return
            
        session_uid = await client.get(f"session:{token}")
        if not session_uid or session_uid != user_id:
            logger.warning(f"WebSocket rejected for {user_id}: invalid/expired session token")
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return
    except Exception as e:
        logger.error(f"Error checking socket session: {str(e)}")
        await websocket.close(code=status.WS_1011_INTERNAL_ERROR)
        return
    finally:
        await client.aclose()

    # 2. Register WebSocket connection locally
    await manager.connect(websocket, user_id)
    
    # 3. Spawn background Valkey Pub/Sub listener task
    # This subscribes to `pubsub:user:{user_id}` and `pubsub:global`
    pubsub_task = asyncio.create_task(manager.subscribe_listener(user_id, websocket))
    
    # Set user online state in Valkey
    client = get_valkey_client()
    try:
        now = time.time()
        await client.hset(f"presence:{user_id}", mapping={"status": "online", "last_seen": str(now)})
        await client.setex(f"online:{user_id}", 15, "1")
        await client.zadd("analytics:active_users", {user_id: now})
        
        # Broadcast presence change
        await manager.publish_event("pubsub:global", {
            "type": "presence_change",
            "data": {
                "user_id": user_id,
                "status": "online",
                "last_seen": now
            }
        })
    except Exception as e:
        logger.error(f"Error setting websocket connect presence: {str(e)}")
    finally:
        await client.aclose()

    # 3.5. Sync Offline Message Backlog (DMs and Groups)
    client = get_valkey_client()
    try:
        # 1. Direct Messages Backlog
        from app.routers.chat import get_dm_stream_key
        partner_ids = await client.smembers(f"user:{user_id}:chats")
        for pid in partner_ids:
            last_read = await client.hget(f"last_read_id:{user_id}", pid)
            stream_key = get_dm_stream_key(user_id, pid)
            start_id = f"({last_read}" if last_read else "-"
            
            unread_raw = await client.xrange(stream_key, min=start_id, max="+", count=100)
            for msg_id, fields in unread_raw:
                msg_data = await client.hgetall(f"msg:{msg_id}")
                if msg_data:
                    payload = {
                        "type": "new_message",
                        "data": {
                            "chat_id": pid,
                            "message": {
                                "id": msg_id,
                                "sender_id": msg_data["sender_id"],
                                "text": msg_data["text"],
                                "timestamp": float(msg_data["timestamp"]),
                                "status": msg_data.get("status", "sent"),
                                "type": msg_data.get("type", "text"),
                                "media_url": msg_data.get("media_url", ""),
                                "media_size": msg_data.get("media_size", ""),
                                "duration": float(msg_data.get("duration", 0.0)),
                                "edited": msg_data.get("edited", "0") == "1",
                                "deleted": msg_data.get("deleted", "0") == "1"
                            }
                        }
                    }
                    await websocket.send_json(payload)
                    
        # 2. Group Messages Backlog
        group_ids = await client.smembers(f"user:{user_id}:groups")
        for gid in group_ids:
            last_read = await client.hget(f"last_read_id:{user_id}", gid)
            start_id = f"({last_read}" if last_read else "-"
            
            unread_raw = await client.xrange(f"group:{gid}:messages", min=start_id, max="+", count=100)
            for msg_id, fields in unread_raw:
                payload = {
                    "type": "new_group_message",
                    "data": {
                        "group_id": gid,
                        "message": {
                            "id": msg_id,
                            "group_id": gid,
                            "sender_id": fields["sender_id"],
                            "sender_name": fields["sender_name"],
                            "text": fields["text"],
                            "timestamp": float(fields["timestamp"])
                        }
                    }
                }
                await websocket.send_json(payload)
    except Exception as e:
        logger.error(f"Error syncing offline messages backlog: {str(e)}")
    finally:
        await client.aclose()

    # 4. Main client-to-server read loop
    try:
        while True:
            # Wait for any incoming messages from the client
            # (In this architecture, client uses HTTP REST for commands/sends to stay stateless,
            # but can send keep-alive pings over WebSocket if needed).
            data = await websocket.receive_text()
            # Handle client-side WS actions if necessary (e.g. heartbeat pongs)
            logger.debug(f"Received WS payload from {user_id}: {data}")
            
    except WebSocketDisconnect:
        logger.info(f"WebSocket disconnected naturally for {user_id}")
    except Exception as e:
        logger.error(f"WebSocket execution error for {user_id}: {str(e)}")
    finally:
        # 5. Clean up connection & Pub/Sub task
        manager.disconnect(websocket, user_id)
        pubsub_task.cancel()
        try:
            await pubsub_task
        except asyncio.CancelledError:
            pass
            
        # Update user presence status to offline in Valkey
        client = get_valkey_client()
        try:
            now = time.time()
            await client.hset(f"presence:{user_id}", mapping={"status": "offline", "last_seen": str(now)})
            await client.delete(f"online:{user_id}")
            
            # Broadcast offline presence status change
            await manager.publish_event("pubsub:global", {
                "type": "presence_change",
                "data": {
                    "user_id": user_id,
                    "status": "offline",
                    "last_seen": now
                }
            })
        except Exception as e:
            logger.error(f"Error setting websocket disconnect presence: {str(e)}")
        finally:
            await client.aclose()
