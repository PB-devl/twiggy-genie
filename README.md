:::writing{variant="document" id="73182"}
# 🍽️ Twiggy Genie
### AI-Powered Food Ordering Through Model Context Protocol (MCP)

**Order food from any AI assistant using MCP.**

Twiggy Genie is an AI-powered food ordering platform that connects food discovery and ordering workflows with AI assistants through the Model Context Protocol (MCP).

Users can search for dishes, explore restaurants, add items to their cart, preview orders, place orders, track orders, and cancel eligible orders through a web application or an MCP-compatible AI assistant.

**Developed for the Twiggy Genie MCP Competition — Round 2.**

---

##  Developer

- **Developer:** Palak Bajpai
- **GitHub:** [PB-devl](https://github.com/PB-devl)
- **Repository:** [Twiggy Genie](https://github.com/PB-devl/twiggy-genie)
- **Project:** Twiggy Genie — Food Ordering over MCP
- **Year:** 2026

---

##  Features

### 1. AI-Powered Food Discovery
- Understand natural-language food requests.
- Identify food-related user intents.
- Search dishes by name and keywords.
- Filter vegetarian and non-vegetarian dishes.
- Discover restaurants and their menus.
- Display dish prices and relevant details.

### 2. Smart Food Ordering
- Add dishes to a shopping cart.
- View cart items and quantities.
- Calculate cart totals.
- Preview orders before confirmation.
- Place orders after confirmation.
- Track orders using order IDs.
- Cancel eligible orders.

### 3. MCP Integration
- Connect with MCP-compatible AI assistants.
- Expose food discovery and ordering functionality as MCP tools.
- Support authenticated cart and order operations.
- Communicate with the FastAPI backend through REST APIs.

### 4. Web Application
- Responsive React-based interface.
- Restaurant and food discovery.
- Search and filtering.
- Interactive shopping cart.
- Checkout and order confirmation.
- Order tracking and cancellation.

---

##  Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React, JavaScript, CSS |
| Build Tool | Vite |
| Backend | Python, FastAPI |
| MCP Integration | Python, FastMCP |
| Data Processing | Pandas |
| API Communication | REST API |
| Authentication | Bearer Token |
| Dataset | CSV and JSON |
| API Documentation | Swagger / OpenAPI |
| Version Control | Git and GitHub |

---

## 🏗️ Project Architecture

```text
                  USER
                    |
          +---------+---------+
          |                   |
      WEB APP            AI ASSISTANT
          |                   |
       React                MCP
          |                   |
          |             MCP SERVER
          |                   |
          +---------+---------+
                    |
               FASTAPI
                 BACKEND
                    |
          +---------+---------+
          |                   |
       DATASET           ORDER SYSTEM
          |                   |
      Restaurants          Cart
      Dishes                Preview
      Intents               Orders
                            Tracking
                            Cancellation
```

---

##  Project Structure

```text
twiggy-genie/
│
├── backend/
│   ├── main.py
│   ├── mcp_server.py
│   ├── data.py
│   ├── intent_engine.py
│   ├── evaluate.py
│   └── requirements.txt
│
├── frontend/
│   ├── public/
│   ├── src/
│   ├── package.json
│   └── vite.config.js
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

---

##  Dataset Overview

Twiggy Genie uses a structured food dataset.

| Dataset | Records |
|---|---:|
| Restaurants | 120 |
| Dishes | 3,000 |
| Food Intents | 40 |

The dataset contains restaurant details, dish names, categories, prices, dietary preferences, spice levels, preparation times, and food-related intent examples.

---

##  MCP Tools

The MCP server exposes the following tools:

| Tool | Functionality |
|---|---|
| `health_check` | Checks backend and dataset health |
| `find_food` | Processes natural-language food requests |
| `search_restaurants` | Searches restaurants |
| `get_menu` | Retrieves a restaurant menu |
| `add_to_cart` | Adds dishes to the authenticated cart |
| `view_cart` | Displays cart items and totals |
| `preview_order` | Previews an order before placement |
| `place_order` | Places a confirmed order |
| `track_order` | Tracks an existing order |
| `cancel_order` | Cancels an eligible order |

---

##  Installation and Local Setup

### Prerequisites

Install the following:

- Python 3.10+
- Node.js and npm
- Git
- Visual Studio Code

### 1. Clone the repository

```bash
git clone https://github.com/PB-devl/twiggy-genie.git
cd twiggy-genie
```

### 2. Backend Setup

Create a virtual environment:

```powershell
python -m venv backend/venv
```

Activate it:

```powershell
.\backend\venv\Scripts\Activate.ps1
```

Install dependencies:

```powershell
pip install -r backend/requirements.txt
```

Start the backend:

```powershell
$env:PYTHONPATH = (Get-Location).Path
python -m uvicorn backend.main:app --reload --port 8000
```

Backend:

`http://127.0.0.1:8000`

Swagger API documentation:

`http://127.0.0.1:8000/docs`

Health endpoint:

`http://127.0.0.1:8000/health`

### 3. Frontend Setup

Open another terminal:

```powershell
cd frontend
npm install
npm run dev
```

Frontend:

`http://localhost:5173`

Build for production:

```powershell
npm run build
```

### 4. MCP Server Setup

From the project root, create a separate MCP virtual environment:

```powershell
python -m venv mcp_venv
```

Activate it:

```powershell
.\mcp_venv\Scripts\Activate.ps1
```

Install MCP dependencies:

```powershell
pip install "mcp==1.30.0" uvicorn
```

Generate an access token using the running backend:

```powershell
$body = @{
    name = "Twiggy Demo"
    email = "demo@twiggy.local"
} | ConvertTo-Json

$tokenResponse = Invoke-RestMethod `
    -Uri "http://127.0.0.1:8000/api/eval/token" `
    -Method POST `
    -ContentType "application/json" `
    -Body $body

$env:TWIGGY_ACCESS_TOKEN = $tokenResponse.access_token
```

Set the Python project path:

```powershell
$env:PYTHONPATH = (Get-Location).Path
```

Start the MCP server:

```powershell
.\mcp_venv\Scripts\python.exe backend\mcp_server.py
```

Local MCP endpoint:

`http://127.0.0.1:8001/mcp`

Keep the backend and MCP server running while testing.

---

##  Authentication and Security

Twiggy Genie uses Bearer Token authentication for protected cart and order APIs.

The backend provides an authentication endpoint:

```http
POST /api/eval/token
```

The MCP server uses the authenticated token when making protected requests to the backend.

Security practices:

- Access tokens must not be committed to GitHub.
- Local environment files must remain excluded from version control.
- Protected cart and order operations require authentication.
- Never publish private credentials in project documentation.

---

##  Testing and Evaluation

Run the backend evaluation script from the project root:

```powershell
.\backend\venv\Scripts\python.exe backend\evaluate.py
```

The evaluation script checks backend API functionality, authentication, restaurant and menu access, cart operations, and order workflows.

Dataset validation covers restaurant, dish, and intent records.

---

##  Deployment

Planned deployment architecture:

| Component | Platform |
|---|---|
| Frontend | Vercel |
| Backend | Render |
| MCP Server | Public MCP-compatible hosting |

**Live URLs:** To be added after successful deployment and verification.

---

##  Competition Objective

The goal of Twiggy Genie is to demonstrate how users can order food directly through AI assistants using the Model Context Protocol.

Instead of manually navigating different pages, users can communicate their food preferences through natural language and use an AI assistant to discover dishes, manage their cart, and complete an order workflow.

Twiggy Genie combines:

- AI-assisted food discovery
- MCP-based tool integration
- REST API communication
- Authenticated ordering workflows
- A functional web application

---

##  Future Enhancements

- Integration with more MCP-compatible AI assistants.
- Live restaurant availability.
- Real-time order status updates.
- Payment gateway integration.
- Personalized food recommendations.
- Production-ready cloud deployment.

---

##  Copyright

**© 2026 Palak Bajpai (PB-devl). All Rights Reserved.**

Twiggy Genie was developed for the Twiggy Genie MCP Competition.

:::writing{variant="standard" id="72519"}
##  Live Demo

- **Frontend:** https://twiggy-genie-frontend-olive.vercel.app/
- **Backend API:** https://twiggy-genie-backend-xg7w.onrender.com
- **Backend Health:** https://twiggy-genie-backend-xg7w.onrender.com/health

> Note: The frontend and backend are deployed. The MCP server is currently available for local development and testing.
:::