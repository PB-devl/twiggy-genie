
from mcp.server.fastmcp import FastMCP
import uvicorn
import json
import urllib.request
import urllib.parse
import urllib.error

# Existing FastAPI backend
API_BASE = "http://127.0.0.1:8000"

# Create MCP server
mcp = FastMCP(
    "Twiggy Genie",
    stateless_http=True,
    json_response=True
)

# Helper to communicate with FastAPI
def api_request(method, path, params=None, payload=None):

    url = API_BASE + path

    if params:
        query = urllib.parse.urlencode(params)
        url += "?" + query

    data = None

    if payload is not None:
        data = json.dumps(payload).encode("utf-8")

    request = urllib.request.Request(
        url,
        data=data,
        method=method,
        headers={"Content-Type": "application/json"}
    )

    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            return json.loads(response.read().decode("utf-8"))

    except urllib.error.HTTPError as error:
        message = error.read().decode("utf-8")
        raise ValueError(f"Backend error {error.code}: {message}")

    except urllib.error.URLError as error:
        raise RuntimeError(f"Backend connection failed: {error}")

# 1. Health check
@mcp.tool()
def health_check() -> str:
    """Check whether Twiggy Genie backend is available."""

    result = api_request("GET", "/health")
    return json.dumps(result)

# 2. Search restaurants

@mcp.tool()
def search_restaurants(
    city: str = "",
    cuisine: str = "",
    query: str = ""
) -> dict:
    """Search restaurants by city, cuisine or restaurant name."""

    params = {}

    if city:
        params["city"] = city

    if cuisine:
        params["cuisine"] = cuisine

    if query:
        params["query"] = query

    result = api_request(
        "GET",
        "/restaurants",
        params=params
    )

    return result
# 3. Get restaurant menu
@mcp.tool()
def get_menu(restaurant_id: str) -> dict:
    """Get all dishes available at a restaurant."""

    return api_request(
        "GET",
        f"/restaurants/{restaurant_id}/menu"
    )

# 4. Add item to cart
@mcp.tool()
def add_to_cart(
    user_id: str,
    dish_id: str,
    quantity: int = 1
) -> dict:
    """Add a dish to the user's shopping cart."""

    return api_request(
        "POST",
        "/cart/items",
        payload={
            "user_id": user_id,
            "dish_id": dish_id,
            "quantity": quantity
        }
    )

# 5. View cart
@mcp.tool()
def view_cart(user_id: str) -> dict:
    """View all items in the user's cart."""

    return api_request(
        "GET",
        "/cart",
        params={"user_id": user_id}
    )

# 6. Preview order
@mcp.tool()
def preview_order(user_id: str) -> dict:
    """Preview the cart and generate an order confirmation ID."""

    return api_request(
        "POST",
        "/orders/preview",
        payload={"user_id": user_id}
    )

# 7. Place order
@mcp.tool()
def place_order(
    user_id: str,
    confirmation_id: str,
    confirm_over_2000: bool = False
) -> dict:
    """Place an order using a valid confirmation ID."""

    return api_request(
        "POST",
        "/orders",
        payload={
            "user_id": user_id,
            "confirmation_id": confirmation_id,
            "confirm_over_2000": confirm_over_2000
        }
    )

# 8. Track order
@mcp.tool()
def track_order(
    order_id: str,
    user_id: str
) -> dict:
    """Get the current status of an order."""

    return api_request(
        "GET",
        f"/orders/{order_id}",
        params={"user_id": user_id}
    )

# 9. Cancel order
@mcp.tool()
def cancel_order(
    order_id: str,
    user_id: str
) -> dict:
    """Cancel an eligible confirmed order."""

    return api_request(
        "POST",
        f"/orders/{order_id}/cancel",
        params={"user_id": user_id}
    )

# Streamable HTTP endpoint
app = mcp.streamable_http_app()

if __name__ == "__main__":
    uvicorn.run(
        app,
        host="127.0.0.1",
        port=8001
    )