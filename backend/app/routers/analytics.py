from fastapi import APIRouter, Depends
import time
from typing import Dict, Any, List
from app.routers.auth import get_current_user_id
from app.database import get_valkey_client

router = APIRouter(prefix="/api/analytics", tags=["Analytics"])

@router.get("/dashboard")
async def get_dashboard_metrics(current_user_id: str = Depends(get_current_user_id)):
    """
    Fetches real-time database-driven metrics demonstrating Valkey's capability
    as an analytics engine.
    """
    client = get_valkey_client()
    try:
        now = time.time()
        five_minutes_ago = now - 300.0
        ten_seconds_ago = now - 10.0
        
        # 1. Live Online Users (Active in last 5 minutes)
        # First prune users who haven't pinged in 5 minutes
        await client.zremrangebyscore("analytics:active_users", "-inf", five_minutes_ago)
        live_users_count = await client.zcard("analytics:active_users")
        
        # 2. Total Registered Users
        total_users = await client.hlen("users:by_username")
        
        # 3. Messages Per Second (Rolling 10 seconds window)
        await client.zremrangebyscore("analytics:message_events", "-inf", ten_seconds_ago)
        messages_last_10s = await client.zcard("analytics:message_events")
        messages_per_sec = round(messages_last_10s / 10.0, 2)
        
        # 4. Total Messages Counter
        total_messages_str = await client.get("analytics:total_messages")
        total_messages = int(total_messages_str) if total_messages_str else 0
        
        # 5. Active Groups Count
        active_groups_str = await client.get("analytics:active_groups")
        active_groups = int(active_groups_str) if active_groups_str else 0
        
        # 6. Active Stories Count
        active_stories = await client.zcard("stories:active_users")
        
        # 7. Total Story Views Counter
        story_views_str = await client.get("analytics:total_story_views")
        story_views = int(story_views_str) if story_views_str else 0
        
        # 8. Notifications Queued Telemetry
        total_notifs_str = await client.get("analytics:total_notifications")
        notifications_queued = int(total_notifs_str) if total_notifs_str else 0
        
        # 9. Active Stateful Session Count
        # First prune expired session tokens
        await client.zremrangebyscore("analytics:active_sessions", "-inf", now)
        active_sessions = await client.zcard("analytics:active_sessions")
        
        # 10. Offline Pending Backlog Counter (Pending messages in unread hashes)
        unread_backlog = 0
        # Scan unread hashes
        unread_keys = await client.keys("unread:*")
        for key in unread_keys:
            hash_data = await client.hgetall(key)
            unread_backlog += sum(int(v) for v in hash_data.values() if v.isdigit())
        
        # 11. Get Valkey Engine Memory Usage
        info_data = await client.info(section="memory")
        used_memory = info_data.get("used_memory_human", "N/A")
        peak_memory = info_data.get("used_memory_peak_human", "N/A")
        
        # 12. Top viewed stories (Fetch raw values from analytics:story_views hash)
        story_views_hash = await client.hgetall("analytics:story_views")
        top_stories = []
        if story_views_hash:
            # Sort story views descending
            sorted_views = sorted(story_views_hash.items(), key=lambda item: int(item[1]), reverse=True)[:5]
            for sid, views in sorted_views:
                top_stories.append({
                    "story_id": sid,
                    "views": int(views)
                })
        
        return {
            "metrics": {
                "live_online_users": live_users_count,
                "total_users": total_users,
                "messages_per_second": messages_per_sec,
                "total_messages": total_messages,
                "active_groups": active_groups,
                "active_stories": active_stories,
                "total_story_views": story_views,
                "notifications_queued": notifications_queued,
                "active_sessions": active_sessions,
                "unread_backlog": unread_backlog
            },
            "db_stats": {
                "used_memory": used_memory,
                "peak_memory": peak_memory,
                "engine": "Valkey 8.0"
            },
            "top_stories": top_stories
        }
    finally:
        await client.aclose()
