# Deveam API Documentation

## Base URL

```
http://localhost:5000/api
```

## Authentication

Most endpoints require a Bearer token in the Authorization header:

```
Authorization: Bearer <access_token>
```

---

## Auth Endpoints

### Register User

```http
POST /auth/register
```

**Body:**
```json
{
  "email": "user@example.com",
  "username": "gamer123",
  "password": "securePassword123",
  "displayName": "Pro Gamer"
}
```

**Response:** `201 Created`
```json
{
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "username": "gamer123",
    "displayName": "Pro Gamer"
  },
  "accessToken": "jwt_token",
  "refreshToken": "refresh_token"
}
```

### Login

```http
POST /auth/login
```

**Body:**
```json
{
  "email": "user@example.com",
  "password": "securePassword123"
}
```

**Response:** `200 OK`
```json
{
  "user": { ... },
  "accessToken": "jwt_token",
  "refreshToken": "refresh_token"
}
```

### Refresh Token

```http
POST /auth/refresh
```

**Body:**
```json
{
  "refreshToken": "refresh_token"
}
```

### Logout

```http
POST /auth/logout
```

Requires authentication.

---

## User Endpoints

### Get Current User

```http
GET /users/me
```

Requires authentication.

### Update Profile

```http
PATCH /users/me
```

**Body:**
```json
{
  "displayName": "New Name",
  "bio": "About me...",
  "country": "US"
}
```

### Get User by ID

```http
GET /users/:id
```

### Get User Library

```http
GET /users/me/library
```

### Get User Wishlist

```http
GET /users/me/wishlist
```

---

## Game Endpoints

### List Games

```http
GET /games
```

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| page | number | Page number (default: 1) |
| limit | number | Items per page (default: 20) |
| sort | string | Sort field (price, releaseDate, name) |
| order | string | Sort order (asc, desc) |
| genre | string | Filter by genre |
| search | string | Search query |
| minPrice | number | Minimum price |
| maxPrice | number | Maximum price |

**Response:**
```json
{
  "games": [...],
  "total": 100,
  "page": 1,
  "totalPages": 5
}
```

### Get Game Details

```http
GET /games/:id
```

**Response:**
```json
{
  "id": "uuid",
  "title": "Game Title",
  "description": "...",
  "price": 29.99,
  "discountPercent": 0,
  "developer": {
    "id": "uuid",
    "name": "Developer Name"
  },
  "genres": ["Action", "RPG"],
  "tags": ["Multiplayer", "Open World"],
  "screenshots": [...],
  "systemRequirements": {...},
  "releaseDate": "2024-01-15",
  "rating": 4.5,
  "reviewCount": 1250
}
```

### Get Featured Games

```http
GET /games/featured
```

### Get New Releases

```http
GET /games/new-releases
```

### Get Special Offers

```http
GET /games/specials
```

### Get Top Sellers

```http
GET /games/top-sellers
```

---

## Purchase Endpoints

### Purchase Game

```http
POST /purchases
```

Requires authentication.

**Body:**
```json
{
  "gameId": "uuid",
  "paymentMethod": "wallet"
}
```

**Response:** `201 Created`
```json
{
  "transaction": {
    "id": "uuid",
    "type": "purchase",
    "amount": 29.99,
    "status": "completed"
  },
  "libraryEntry": {
    "id": "uuid",
    "gameId": "uuid",
    "purchasedAt": "2024-01-15T10:30:00Z"
  }
}
```

### Request Refund

```http
POST /purchases/:transactionId/refund
```

**Body:**
```json
{
  "reason": "Game doesn't meet expectations"
}
```

---

## Review Endpoints

### List Game Reviews

```http
GET /games/:gameId/reviews
```

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| page | number | Page number |
| limit | number | Items per page |
| sort | string | Sort by (helpful, recent, rating) |

### Create Review

```http
POST /games/:gameId/reviews
```

Requires authentication. User must own the game.

**Body:**
```json
{
  "rating": 5,
  "title": "Great game!",
  "content": "Really enjoyed playing this...",
  "recommended": true
}
```

### Update Review

```http
PATCH /reviews/:id
```

### Delete Review

```http
DELETE /reviews/:id
```

### Mark Review Helpful

```http
POST /reviews/:id/helpful
```

---

## Friend Endpoints

### Get Friends List

```http
GET /friends
```

Requires authentication.

### Send Friend Request

```http
POST /friends/request
```

**Body:**
```json
{
  "userId": "uuid"
}
```

### Accept Friend Request

```http
POST /friends/accept/:requestId
```

### Reject Friend Request

```http
POST /friends/reject/:requestId
```

### Remove Friend

```http
DELETE /friends/:userId
```

### Block User

```http
POST /friends/block/:userId
```

---

## Chat Endpoints

### Get Conversations

```http
GET /chat/conversations
```

### Get Messages

```http
GET /chat/conversations/:conversationId/messages
```

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| before | string | Message ID for pagination |
| limit | number | Number of messages |

### Send Message

```http
POST /chat/messages
```

**Body:**
```json
{
  "conversationId": "uuid",
  "content": "Hello!"
}
```

---

## Wallet Endpoints

### Get Balance

```http
GET /wallet/balance
```

**Response:**
```json
{
  "balance": 50.00,
  "currency": "USD"
}
```

### Add Funds

```http
POST /wallet/add-funds
```

**Body:**
```json
{
  "amount": 50.00,
  "paymentMethod": "credit_card",
  "paymentDetails": {...}
}
```

### Transaction History

```http
GET /wallet/transactions
```

---

## Developer Endpoints

All developer endpoints require authentication and developer role.

### Register as Developer

```http
POST /developer/register
```

**Body:**
```json
{
  "studioName": "My Game Studio",
  "website": "https://example.com",
  "taxInfo": {...}
}
```

### Upload Game

```http
POST /developer/games
Content-Type: multipart/form-data
```

**Body:**
| Field | Type | Description |
|-------|------|-------------|
| title | string | Game title |
| description | string | Full description |
| shortDescription | string | Brief description |
| price | number | Price in USD |
| genres | string[] | Genre list |
| tags | string[] | Tag list |
| thumbnail | file | Main image |
| screenshots | file[] | Screenshot images |
| gameFile | file | Game executable/archive |
| systemRequirements | json | System requirements |

### Update Game

```http
PATCH /developer/games/:id
```

### Get Sales Analytics

```http
GET /developer/analytics
```

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| period | string | 7d, 30d, 90d, 1y |
| gameId | string | Filter by game |

### Request Payout

```http
POST /developer/payouts
```

**Body:**
```json
{
  "amount": 1000.00,
  "method": "bank_transfer",
  "details": {...}
}
```

---

## Admin Endpoints

All admin endpoints require authentication and admin role.

### Pending Games

```http
GET /admin/games/pending
```

### Approve Game

```http
POST /admin/games/:id/approve
```

**Body:**
```json
{
  "notes": "Approved after review"
}
```

### Reject Game

```http
POST /admin/games/:id/reject
```

**Body:**
```json
{
  "reason": "Violates content policy"
}
```

### Get Users

```http
GET /admin/users
```

### Ban User

```http
POST /admin/users/:id/ban
```

**Body:**
```json
{
  "reason": "Violation of terms",
  "duration": 7
}
```

### Get Reports

```http
GET /admin/reports
```

### Resolve Report

```http
POST /admin/reports/:id/resolve
```

---

## WebSocket Events

Connect to `ws://localhost:5000` with authentication.

### Client Events

| Event | Payload | Description |
|-------|---------|-------------|
| join | { room: string } | Join a room |
| leave | { room: string } | Leave a room |
| message | { conversationId, content } | Send chat message |
| typing | { conversationId } | User is typing |

### Server Events

| Event | Payload | Description |
|-------|---------|-------------|
| message | Message object | New chat message |
| friend_online | { userId } | Friend came online |
| friend_offline | { userId } | Friend went offline |
| notification | Notification object | System notification |
| download_progress | { gameId, progress } | Download progress update |

---

## Error Responses

All errors follow this format:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable message",
    "details": {}
  }
}
```

### Error Codes

| Code | HTTP Status | Description |
|------|-------------|-------------|
| UNAUTHORIZED | 401 | Missing or invalid authentication |
| FORBIDDEN | 403 | Insufficient permissions |
| NOT_FOUND | 404 | Resource not found |
| VALIDATION_ERROR | 400 | Invalid input data |
| CONFLICT | 409 | Resource already exists |
| RATE_LIMITED | 429 | Too many requests |
| SERVER_ERROR | 500 | Internal server error |

---

## Rate Limits

| Endpoint Type | Limit |
|---------------|-------|
| Authentication | 5 requests/minute |
| API General | 100 requests/minute |
| File Upload | 10 requests/hour |
| Search | 30 requests/minute |

---

## Pagination

Paginated endpoints return:

```json
{
  "data": [...],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "totalPages": 5,
    "hasNext": true,
    "hasPrev": false
  }
}
```
