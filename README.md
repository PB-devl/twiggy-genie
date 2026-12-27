# Twiggy Genie 

**Order food from any AI assistant using the Model Context Protocol (MCP).**

Twiggy Genie is an AI-powered food ordering project that allows an AI assistant to discover restaurants, explore menus, manage a cart, preview orders, place orders, track orders, and cancel orders through MCP tools.

##  Features

- Search restaurants.
- Browse restaurant menus.
- Search and select dishes.
- Add dishes to cart.
- View cart and calculate totals.
- Preview orders before confirmation.
- Place orders using confirmation IDs.
- Track order status.
- Cancel eligible orders.
- Bearer token authentication for user-specific cart and order operations.
- MCP integration using Streamable HTTP.

##  Tech Stack

- Python
- FastAPI
- Model Context Protocol (MCP)
- Uvicorn
- Pandas
- Pydantic
- JSON and CSV datasets

##  Project Structure

```text
Twiggy-Genie/
│
├── backend/
│   ├── main.py
│   ├── mcp_server.py
│   ├── data.py
│   └── requirements.txt
│
├── frontend/
│
├── dataset/
│   ├── restaurants.csv
│   ├── restaurants.json
│   ├── dishes.csv
│   ├── dishes.json
│   ├── intents.json
│   └── README.md
│
├── .gitignore
└── README.md
```

##  Dataset

The project includes:
- 120 restaurants
- 3,000 dishes
- 40 sample user intents

##  Installation and Setup

### 1. Clone the repository

```bash
git clone https://github.com/90909099/twiggy-genie.git
cd twiggy-genie
```

### 2. Install backend dependencies

```bash
cd backend
pip install -r requirements.txt
```

### 3. Start the FastAPI backend

```bash
uvicorn main:app --reload --port 8000
```

Backend URL: `http://127.0.0.1:8000`

API documentation: `http://127.0.0.1:8000/docs`

### 4. Start the MCP server

Open another terminal:

```bash
cd backend
python mcp_server.py
```

MCP server URL: `http://127.0.0.1:8001/mcp`

Connect using an MCP-compatible client with Streamable HTTP transport.

##  Authentication

The project provides a token-generation endpoint:

```http
POST /api/eval/token
```

Example request:

```json
{
  "name": "Demo User",
  "email": "demo@example.com"
}
```

Use the generated bearer token in the Authorization header for authenticated cart and order operations.

```http
Authorization: Bearer YOUR_ACCESS_TOKEN
```

##  Available MCP Tools

| Tool | Description |
|---|---|
| health_check | Check backend health |
| search_restaurants | Search restaurants |
| get_menu | Retrieve restaurant menu |
| add_to_cart | Add dishes to cart |
| view_cart | View current cart |
| preview_order | Generate order preview |
| place_order | Confirm and place order |
| track_order | Track an order |
| cancel_order | Cancel an eligible order |

##  Testing

The MCP tools have been tested using MCP Inspector.

The authenticated ordering workflow has been verified:

1. find_food
2. health_check
3. search_restaurants
4. get_menu
5. add_to_cart
6. view_cart
7. preview_order
8. place_order
9. track_order
10. cancel_order

##  GitHub Repository

https://github.com/90909099/twiggy-genie

##  Project Status

Backend APIs, MCP tools, bearer-token authentication, and the core ordering workflow have been implemented and tested.

Frontend integration, evaluation reporting, and deployment are further development tasks.

##  License

This project is developed for an AI engineering competition.
