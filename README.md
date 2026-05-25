# 🔥 ValTalk — Valkey-Consolidated Real-Time Communication Platform

ValTalk is a real-time communication platform inspired by WhatsApp and Discord, designed to explore how **Valkey 8.0** can consolidate **70–85% of core backend responsibilities** (sessions, presence, unread backlog queue, notifications, and temporary states) under a single database layer. 

Rather than claiming higher speed than Redis, the project focuses on **simplifying architecture**, demonstrating **50–80% fewer infrastructure layers** and dramatically reduced operational complexity using Streams, TTLs, Pub/Sub, Hashes, Sets, and Counters.

---

## 🏗️ Architectural Simplification Matrix

Normally, building a production-grade chat system requires a complex mesh of 4–5 systems (e.g., PostgreSQL for relations, Redis for caching/sessions, RabbitMQ/Kafka for message queue backlogs, and separate Socket presence clusters). ValTalk consolidates this entire mesh into **Valkey**:

| Responsibility | Standard Stack | ValTalk Valkey Implementation | Valkey Data Structure |
| :--- | :--- | :--- | :--- |
| **Sessions & Login** | OAuth + JWT Cache / Redis | JWT token verification backed by stateless Hash session lookup | `session:{token}` (Hash + TTL) |
| **Active Session Index** | SQL Database / ZSET | Active stateless sessions tracking with automatic pruning | `analytics:active_sessions` (Sorted Set) |
| **Presence Heartbeats** | Specialized Socket Presence Service | TTL-driven online markers + background global broadcast | `online:{userid}` & `presence:{userid}` (TTL + Hash) |
| **Typing Indicators** | Cache layers / WebSockets | Short-lived expiring keys with client push routing | `typing:{chatid}:{userid}` (3s TTL) |
| **Offline Messaging & History** | Message Queues + Primary SQL DB | Time-based message stream references paired with O(1) details hash | `dm:{user_a}:{user_b}` & `msg:{msg_id}` (Streams + Hashes) |
| **Real-time Notifications** | RabbitMQ / Kafka / Socket Clusters | Group member routing to personal Pub/Sub user overlays | `pubsub:user:{userid}` & `notifications:{userid}` (Pub/Sub + List) |
| **Unread counts** | DB table counters + Caching | Atomic increments and resets on chat read receipt actions | `unread:{userid}` (Hash) |
| **Group memberships** | SQL/NoSQL Join Tables | Dynamic room sets and member list association | `group:{groupid}:members` (Sets) |
| **Read Receipts** | DB state tables | Stateful message hashing updates | `msg:{msg_id}` status field (Hash) |

---

## ⚙️ Key-Value & Schema Architecture

Below is the design of ValTalk's key schema, demonstrating Valkey’s capability to act as a multi-model datastore:

1. **User Profile Hash (`user:{userid}`):**
   - Stores user credentials, hashed passwords (bcrypt), profile pictures, and registration metadata.
2. **DM Message Reference Stream (`dm:{user_a}:{user_b}`):**
   - An append-only stream logging `sender_id` and `timestamp`.
3. **DM Message Content Hash (`msg:{msg_id}`):**
   - Pairs with the stream to provide O(1) message retrieval, edits, and deletions (tombstones).
4. **Group Chat Stream (`group:{group_id}:messages`):**
   - Append-only stream capturing group conversations.
5. **Group Members Set (`group:{group_id}:members`):**
   - An O(1) set containing user IDs for fast membership checks and real-time Pub/Sub distribution.
6. **Presence Status Hash (`presence:{user_id}`):**
   - Stores custom status fields (`online`, `away`, `busy`, `offline`, `idle`) alongside `last_seen` timestamps.
7. **Offline Backlog Sync Hash (`last_read_id:{user_id}`):**
   - Maps `chat_id` (either partner user ID or group ID) to the last read message ID. Evaluated upon WebSocket reconnection to catch up offline users using `XRANGE`.
8. **Spam Rate Limiter Counter (`ratelimit:{user_id}`):**
   - Protects the chat API from spam (max 20 messages/min) using an automatically expiring counter (60s TTL).

---

## 🚀 Step-by-Step Startup Guide

Follow these steps to run the entire ValTalk system locally:

### Step 1: Start the Valkey Datastore (Docker)
1. Ensure Docker is running on your machine.
2. Open a terminal in the root directory and run:
   ```bash
   docker-compose up -d
   ```
3. Verify that the Valkey container is active on port `6379`:
   ```bash
   docker ps
   ```

### Step 2: Set Up and Run the Python FastAPI Backend
1. Open a new terminal and navigate to the backend directory:
   ```bash
   cd backend
   ```
2. Create and activate a Python virtual environment:
   ```bash
   # Create virtual environment
   python -m venv venv

   # Activate on Windows (CMD/PowerShell)
   .\venv\Scripts\activate

   # Activate on macOS/Linux
   source venv/bin/activate
   ```
3. Install the dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Start the Uvicorn hot-reloaded development server:
   ```bash
   uvicorn app.main:app --reload --port 8000
   ```
   *The backend will automatically check the Valkey connection and seed initial global rooms (`🔥 Valkey Lounge`, `🧠 Systems Design Research`, and `🚀 Hackathon Showcase`).*

### Step 3: Set Up and Run the React Frontend
1. Open another terminal and navigate to the frontend directory:
   ```bash
   cd frontend
   ```
2. Install the Node packages:
   ```bash
   npm install
   ```
3. Boot the Vite development server:
   ```bash
   npm run dev
   ```
4. Open your web browser and navigate to `http://localhost:5173`.

---

## 🧪 Advanced Features Verification Checklist

Open two browser tabs side-by-side (e.g., `Alice` and `Bob`) to test the platform:

1. **Offline Backlog Synchronization:**
   - Log Alice in. Log Bob offline (or close his browser tab).
   - Have Alice send multiple DMs to Bob, and also type inside a group chat they share.
   - Log Bob back in. Observe that Bob's client instantly catches up, receiving all messages, updating unread badges, and triggering popups over the socket.
2. **Real-time Group Pub/Sub Alerts:**
   - Put both Alice and Bob in the same group chat.
   - Have Alice send a message, type, or join/leave the group.
   - Verify Bob's screen updates instantly (typing bubbles, message lists, group unread badges) via the members-scoped Pub/Sub user overlay.
3. **Pipelined Edits & Deletes (Tombstones):**
   - Hover over a message sent by Alice in a DM.
   - Click the pencil icon to edit, or the trash icon to delete. Verify Bob's screen updates in real-time without reloading the chat history.
4. **Platform Mentions & Alerts Queue:**
   - Have Alice type a message containing `@username` (e.g., `@bob check this out`).
   - Bob will immediately receive a red alert notification sliding down on his screen, and his Bell notification icon badge count will increment.
5. **Sliding Spam Rate Limiter:**
   - Attempt to send more than 20 messages within 60 seconds.
   - Valkey's sliding counter will trip, blocking the request with a popup alert and resetting automatically after a minute.
6. **Valkey Telemetry Dashboard:**
   - Click the **Inspect Valkey** button on the bottom left.
   - View live server allocations, rolling messages/sec velocity charts (tracked via ZSETs), unread backlog sizes, and active session tokens.
