import secrets
import bcrypt
from fastapi import APIRouter, HTTPException, Depends, status, Header
from pydantic import BaseModel, Field
from typing import Optional, List
import time
from jose import jwt, JWTError
from app.config import settings
from app.database import get_valkey_client

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

# Pydantic Schemas
class UserRegister(BaseModel):
    username: str = Field(..., min_length=3, max_length=20)
    password: str = Field(..., min_length=6)
    profile_pic: Optional[str] = None

class UserLogin(BaseModel):
    username: str
    password: str

class UserResponse(BaseModel):
    id: str
    username: str
    profile_pic: str
    created_at: float

class LoginResponse(BaseModel):
    token: str
    user: UserResponse

# Helper functions
def hash_password(password: str) -> str:
    pwd_bytes = password.encode('utf-8')
    salt = bcrypt.gensalt()
    hashed = bcrypt.hashpw(pwd_bytes, salt)
    return hashed.decode('utf-8')

def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        plain_bytes = plain_password.encode('utf-8')
        hashed_bytes = hashed_password.encode('utf-8')
        return bcrypt.checkpw(plain_bytes, hashed_bytes)
    except Exception:
        return False

def create_jwt_token(user_id: str) -> str:
    """
    Generates a secure, cryptographically signed JWT session token.
    """
    expire = time.time() + (settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60)
    payload = {
        "sub": user_id,
        "exp": expire,
        "jti": secrets.token_hex(16)  # Unique session identifier
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)

async def get_current_user_id(authorization: Optional[str] = Header(None)) -> str:
    """
    Dependency to validate JWT auth token and verify stateful session index in Valkey.
    """
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid session token",
        )
    
    token = authorization.split(" ")[1]
    
    # 1. Verify JWT signature & expiration
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        user_id = payload.get("sub")
        if not user_id:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token claims")
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Signature verification failed")
        
    # 2. Cross-reference Valkey to ensure the session hasn't been logged out or revoked
    client = get_valkey_client()
    try:
        is_active = await client.get(f"session:{token}")
        if not is_active:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session has expired or is blacklisted",
            )
        return user_id
    finally:
        await client.aclose()

async def get_current_user(user_id: str = Depends(get_current_user_id)) -> UserResponse:
    """
    Dependency to fetch complete user info.
    """
    client = get_valkey_client()
    try:
        user_data = await client.hgetall(f"user:{user_id}")
        if not user_data:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found",
            )
        return UserResponse(
            id=user_data["id"],
            username=user_data["username"],
            profile_pic=user_data.get("profile_pic", ""),
            created_at=float(user_data["created_at"])
        )
    finally:
        await client.aclose()

@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def register(user_in: UserRegister):
    client = get_valkey_client()
    try:
        # Check if username exists in O(1) time
        exists = await client.hexists("users:by_username", user_in.username.lower())
        if exists:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Username is already taken"
            )
        
        # Get next auto-incrementing user ID from Valkey counter
        next_id = await client.incr("user:next_id")
        user_id = f"u{next_id}"
        
        # Set profile pic placeholder if not provided
        profile_pic = user_in.profile_pic or f"https://api.dicebear.com/7.x/pixel-art/svg?seed={user_in.username}"
        created_at = time.time()
        
        # Save user to Hash
        await client.hset(f"user:{user_id}", mapping={
            "id": user_id,
            "username": user_in.username,
            "password_hash": hash_password(user_in.password),
            "profile_pic": profile_pic,
            "created_at": str(created_at)
        })
        
        # Save mapping from username to user ID
        await client.hset("users:by_username", user_in.username.lower(), user_id)
        
        return UserResponse(
            id=user_id,
            username=user_in.username,
            profile_pic=profile_pic,
            created_at=created_at
        )
    finally:
        await client.aclose()

@router.post("/login", response_model=LoginResponse)
async def login(user_in: UserLogin):
    client = get_valkey_client()
    try:
        # Retrieve user ID by username mapping
        user_id = await client.hget("users:by_username", user_in.username.lower())
        if not user_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid username or password"
            )
        
        # Fetch user hash
        user_data = await client.hgetall(f"user:{user_id}")
        if not user_data or not verify_password(user_in.password, user_data["password_hash"]):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid username or password"
            )
        
        # Generate secure JWT session token
        token = create_jwt_token(user_id)
        expiry_seconds = 86400  # 24 Hours
        expiry_timestamp = time.time() + expiry_seconds
        
        # 1. Cache token session state inside Valkey String
        await client.setex(f"session:{token}", expiry_seconds, user_id)
        
        # 2. Add to active sessions Sorted Set for dashboard analytics tracking
        await client.zadd("analytics:active_sessions", {token: expiry_timestamp})
        
        user_res = UserResponse(
            id=user_id,
            username=user_data["username"],
            profile_pic=user_data.get("profile_pic", ""),
            created_at=float(user_data["created_at"])
        )
        
        return LoginResponse(token=token, user=user_res)
    finally:
        await client.aclose()

@router.post("/logout")
async def logout(authorization: Optional[str] = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=400, detail="Invalid token header")
    
    token = authorization.split(" ")[1]
    client = get_valkey_client()
    try:
        # Expire session instantly in caching map
        await client.delete(f"session:{token}")
        # Remove from telemetry sorted set
        await client.zrem("analytics:active_sessions", token)
        return {"message": "Successfully logged out"}
    finally:
        await client.aclose()

@router.get("/me", response_model=UserResponse)
async def get_me(user: UserResponse = Depends(get_current_user)):
    return user

@router.get("/search", response_model=List[UserResponse])
async def search_users(query: str, current_user_id: str = Depends(get_current_user_id)):
    """
    Enables user profile lookup. Queries mapping hash and filters matching results in O(N).
    """
    client = get_valkey_client()
    try:
        username_mappings = await client.hgetall("users:by_username")
        results = []
        q = query.lower().strip()
        
        for uname, uid in username_mappings.items():
            if uid == current_user_id:
                continue
            if q in uname:
                u_data = await client.hgetall(f"user:{uid}")
                if u_data:
                    results.append(UserResponse(
                        id=uid,
                        username=u_data["username"],
                        profile_pic=u_data.get("profile_pic", ""),
                        created_at=float(u_data["created_at"])
                    ))
        return results
    finally:
        await client.aclose()

@router.get("/users", response_model=list[UserResponse])
async def list_all_users(current_user_id: str = Depends(get_current_user_id)):
    """
    Returns a list of all registered users except current user.
    """
    client = get_valkey_client()
    try:
        username_mappings = await client.hgetall("users:by_username")
        users = []
        for uname, uid in username_mappings.items():
            if uid == current_user_id:
                continue
            u_data = await client.hgetall(f"user:{uid}")
            if u_data:
                users.append(UserResponse(
                    id=uid,
                    username=u_data["username"],
                    profile_pic=u_data.get("profile_pic", ""),
                    created_at=float(u_data["created_at"])
                ))
        return users
    finally:
        await client.aclose()
