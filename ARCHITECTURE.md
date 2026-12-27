# Twiggy Genie – System Architecture

## 1. Overview

Twiggy Genie is an AI-powered food ordering system that uses the Model Context Protocol (MCP) to allow AI assistants to interact with restaurant and food-ordering services.

The system consists of:
- FastAPI backend
- MCP server
- Restaurant and dish datasets
- Bearer token authentication
- Cart and order management APIs

## 2. High-Level Architecture

```mermaid
flowchart TD
    A[AI Assistant / MCP Client] --> B[MCP Server]
    B --> C[Bearer Token Authentication]
    C --> D[FastAPI Backend]
    D --> E[Restaurant Dataset]
    D --> F[Dish Dataset]
    D --> G[Cart Management]
    D --> H[Order Management]
    D --> I[Evaluation Token API]
```

## 3. Technology Stack

| Component | Technology |
|---|---|
| Backend API | FastAPI |
| MCP Integration | Python MCP SDK |
| Server | Uvicorn |
| Data Processing | Pandas |
| Data Storage | CSV and JSON datasets |
| Authentication | Bearer Token |
| MCP Transport | Streamable HTTP |

## 4. System Components

### A. FastAPI Backend

The backend handles the main application logic.

Responsibilities:
- Load restaurant and dish datasets.
- Search restaurants and dishes.
- Retrieve restaurant menus.
- Manage shopping carts.
- Generate order previews.
- Place and track orders.
- Cancel eligible orders.
- Generate evaluation access tokens.

Backend runs on:

`http://127.0.0.1:8000`

API documentation:

`http://127.0.0.1:8000/docs`

### B. MCP Server

The MCP server exposes backend functionality as tools that AI assistants can call.

It uses the Python MCP SDK and Streamable HTTP transport.

MCP server endpoint:

`http://127.0.0.1:8001/mcp`

### C. Dataset

The project uses restaurant and dish datasets.

| Dataset | Records |
|---|---:|
| Restaurants | 120 |
| Dishes | 3,000 |
| Sample Intents | 40 |

The datasets are available in CSV and JSON formats.

## 5. MCP Tools

The server exposes the following tools:

1. `health_check` – Checks backend availability.
2. `search_restaurants` – Searches restaurants.
3. `get_menu` – Retrieves a restaurant's menu.
4. `add_to_cart` – Adds dishes to the authenticated user's cart.
5. `view_cart` – Retrieves the user's cart.
6. `preview_order` – Generates an order preview and confirmation ID.
7. `place_order` – Places an order after confirmation.
8. `track_order` – Retrieves order details.
9. `cancel_order` – Cancels an eligible order.

## 6. Authentication Flow

Twiggy Genie uses bearer token authentication to identify users for cart and order operations.

Authentication process:

1. The client requests an access token from `/api/eval/token`.
2. The backend generates a unique access token and user ID.
3. The MCP client sends the token in the HTTP Authorization header.
4. The MCP server extracts the bearer token from the incoming request.
5. The MCP server forwards the token to the FastAPI backend.
6. The backend validates the token and identifies the authenticated user.
7. Cart and order operations are performed for that user.

Example header:

```http
Authorization: Bearer YOUR_ACCESS_TOKEN
```

Restaurant search and menu retrieval do not require user authentication in the current implementation.

**Implementation note:** Evaluation tokens are currently stored in memory. Restarting the backend clears these tokens.

## 7. Order Lifecycle

The ordering process follows these steps:

```mermaid
flowchart TD
    A[Search Restaurants] --> B[Get Menu]
    B --> C[Add Dishes to Cart]
    C --> D[View Cart]
    D --> E[Preview Order]
    E --> F{Confirmation Valid?}
    F -->|No| E
    F -->|Yes| G[Place Order]
    G --> H[Track Order]
    H --> I[Cancel Eligible Order]
```

### Order Safety Rules

- An empty cart cannot be ordered.
- A cart containing dishes from multiple restaurants is rejected.
- Order preview generates a time-limited confirmation ID.
- The confirmation ID expires after five minutes.
- Orders above ₹2,000 require additional confirmation.
- Order placement requires a valid confirmation ID.

## 8. Testing

The MCP server has been tested using MCP Inspector.

Verified operations include:

- Backend health check.
- Restaurant search.
- Menu retrieval.
- Authenticated cart operations.
- Order preview.
- Successful order placement.
- Order tracking.
- Order cancellation.

The authenticated order lifecycle was successfully tested.

## 9. Current Limitations

- Cart and order data are stored in memory.
- Evaluation tokens are stored in memory.
- Data is not persistent across backend restarts.
- Frontend integration and deployment are separate development tasks.

## 10. Future Improvements

- Integrate a natural-language AI ordering interface.
- Add persistent database storage.
- Add production-grade token expiry and storage.
- Expand evaluation to at least 25 test intents.
- Generate evaluation metrics and performance reports.
- Deploy the backend and MCP server.

## 11. Repository

GitHub: https://github.com/90909099/twiggy-genie

---

**Project:** Twiggy Genie  
**Category:** AI Engineering / MCP-based Food Ordering  
**Backend:** Python + FastAPI  
**Protocol:** Model Context Protocol (MCP)