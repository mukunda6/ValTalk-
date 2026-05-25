import redis.asyncio as aioredis
from app.config import settings
import logging

logger = logging.getLogger(__name__)

# Connection string
if settings.VALKEY_PASSWORD:
    valkey_url = f"redis://:{settings.VALKEY_PASSWORD}@{settings.VALKEY_HOST}:{settings.VALKEY_PORT}/0"
else:
    valkey_url = f"redis://{settings.VALKEY_HOST}:{settings.VALKEY_PORT}/0"

# Asynchronous connection pool
pool = aioredis.ConnectionPool.from_url(
    valkey_url,
    decode_responses=True,
    max_connections=20
)

def get_valkey_client() -> aioredis.Redis:
    """
    Returns a Redis (Valkey) client connected to the shared pool.
    """
    return aioredis.Redis(connection_pool=pool)

async def check_valkey_connection() -> bool:
    """
    Utility to check if Valkey is online and responding.
    """
    client = get_valkey_client()
    try:
        response = await client.ping()
        logger.info("Successfully connected to Valkey database!")
        return response
    except Exception as e:
        logger.error(f"Failed to connect to Valkey at {settings.VALKEY_HOST}:{settings.VALKEY_PORT}: {str(e)}")
        return False
    finally:
        await client.aclose()
