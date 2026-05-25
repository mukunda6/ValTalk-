import asyncio
import json
from fastapi import WebSocket, WebSocketDisconnect
from typing import Dict, Set
import logging
from app.database import get_valkey_client

logger = logging.getLogger(__name__)

class ConnectionManager:
    def __init__(self):
        # Maps user_id -> Set of active WebSocket connections on this server instance
        self.active_connections: Dict[str, Set[WebSocket]] = {}

    async def connect(self, websocket: WebSocket, user_id: str):
        await websocket.accept()
        if user_id not in self.active_connections:
            self.active_connections[user_id] = set()
        self.active_connections[user_id].add(websocket)
        logger.info(f"User {user_id} connected to WebSocket on this instance. Total connections: {len(self.active_connections[user_id])}")

    def disconnect(self, websocket: WebSocket, user_id: str):
        if user_id in self.active_connections:
            self.active_connections[user_id].discard(websocket)
            if not self.active_connections[user_id]:
                del self.active_connections[user_id]
        logger.info(f"User {user_id} disconnected from WebSocket. Active users remaining on this instance: {len(self.active_connections)}")

    async def send_personal_message(self, message: dict, user_id: str):
        """
        Sends a message to all active WebSockets of a user on THIS server instance.
        """
        if user_id in self.active_connections:
            connections = self.active_connections[user_id]
            disconnected = set()
            for connection in connections:
                try:
                    await connection.send_json(message)
                except Exception as e:
                    logger.error(f"Error sending message to {user_id}: {str(e)}")
                    disconnected.add(connection)
            
            # Clean up stale connections
            for conn in disconnected:
                self.active_connections[user_id].discard(conn)
            if user_id in self.active_connections and not self.active_connections[user_id]:
                del self.active_connections[user_id]

    async def publish_event(self, channel: str, event_data: dict):
        """
        Publishes an event to Valkey Pub/Sub so that any backend server instance can forward it.
        """
        client = get_valkey_client()
        try:
            await client.publish(channel, json.dumps(event_data))
        except Exception as e:
            logger.error(f"Failed to publish to channel {channel}: {str(e)}")
        finally:
            await client.aclose()

    async def subscribe_listener(self, user_id: str, websocket: WebSocket):
        """
        Runs a background subscriber loop for a single connection.
        Listens to their private channel: `pubsub:user:{user_id}` and `pubsub:global`.
        """
        client = get_valkey_client()
        pubsub = client.pubsub()
        
        # Subscribe to user-specific channel and global channel
        await pubsub.subscribe(f"pubsub:user:{user_id}", "pubsub:global")
        logger.info(f"Subscribed user {user_id} to Valkey channels: pubsub:user:{user_id}, pubsub:global")
        
        try:
            while True:
                # Read messages with a small timeout to keep async loop responsive
                message = await pubsub.get_message(ignore_subscribe_messages=True, timeout=1.0)
                if message:
                    try:
                        data = json.loads(message["data"])
                        await websocket.send_json(data)
                    except WebSocketDisconnect:
                        break
                    except Exception as e:
                        logger.error(f"Error forwarding pub/sub message to websocket for user {user_id}: {str(e)}")
                
                # Yield control to the event loop
                await asyncio.sleep(0.01)
        except asyncio.CancelledError:
            pass
        finally:
            await pubsub.unsubscribe()
            await pubsub.close()
            await client.aclose()
            logger.info(f"Unsubscribed user {user_id} from Valkey channels and closed connection")

manager = ConnectionManager()
