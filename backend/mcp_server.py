import os
from mcp.server.fastmcp import FastMCP, Context
import urllib.error
from mcp.server.fastmcp import FastMCP, Context
import uvicorn
import json
import urllib.request
import urllib.parse
from intent_engine import process_food_request


# ==========================================
# 1. CONFIGURATION
# ==========================================

API_BASE = "http://127.0.0.1:8000"

mcp = FastMCP(
    "Twiggy Genie",
    stateless_http=True,
    json_response=True
)


# ==========================================
# 2. GET USER BEARER TOKEN
# ==========================================

def get_access_token(ctx: Context) -> str:
    # First try the incoming MCP request header
    try:
        request = ctx.request_context.request
        if request is not None:
            authorization = request.headers.get("authorization", "")

            if authorization.lower().startswith("bearer "):
                token = authorization[7:].strip()
                if token:
                    return token
    except Exception:
        pass

    # Fallback to the token loaded when the MCP server starts
    access_token = os.getenv("TWIGGY_ACCESS_TOKEN", "").strip()

    if access_token:
        return access_token

    raise ValueError("Missing or invalid Bearer token")
# ==========================================
# 3. FASTAPI COMMUNICATION
# ==========================================

def api_request(
    method,
    path,
    params=None,
    payload=None,
    access_token=None
):

    url = API_BASE + path

    if params:
        query = urllib.parse.urlencode(params)
        url += "?" + query

    data = None

    if payload is not None:
        data = json.dumps(payload).encode("utf-8")

    headers = {
        "Content-Type": "application/json"
    }

    if access_token:
        headers["Authorization"] = f"Bearer {access_token}"

    request = urllib.request.Request(
        url,
        data=data,
        method=method,
        headers=headers
    )

    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            return json.loads(
                response.read().decode("utf-8")
            )

    except urllib.error.HTTPError as error:
        message = error.read().decode("utf-8")
        raise ValueError(
            f"Backend error {error.code}: {message}"
        )

    except urllib.error.URLError as error:
        raise RuntimeError(
            f"Backend connection failed: {error}"
        )

# ==========================================
# 4. NATURAL LANGUAGE FOOD SEARCH
# ==========================================

@mcp.tool()
def find_food(
    text: str,
    city: str,
    diet: str = "",
    allergens: list[str] = []
) -> dict:
    """
    Understand a natural-language food request.
    Filter dishes by city, diet, allergens, spice and budget.
    """

    profile = {
        "city": city,
        "diet": diet,
        "allergens": allergens
    }

    result = process_food_request(text, profile)

    return result

# ==========================================
# 4. HEALTH CHECK
# ==========================================

@mcp.tool()
def health_check() -> dict:
    """Check whether Twiggy Genie backend is available."""

    return api_request(
        "GET",
        "/health"
    )


# ==========================================
# 5. SEARCH RESTAURANTS
# ==========================================

@mcp.tool()
def search_restaurants(
    city: str = "",
    cuisine: str = "",
    query: str = ""
) -> dict:
    """Search restaurants by city, cuisine or name."""

    params = {}

    if city:
        params["city"] = city

    if cuisine:
        params["cuisine"] = cuisine

    if query:
        params["query"] = query

    return api_request(
        "GET",
        "/restaurants",
        params=params
    )


# ==========================================
# 6. GET RESTAURANT MENU
# ==========================================

@mcp.tool()
def get_menu(restaurant_id: str) -> dict:
    """Get all dishes available at a restaurant."""

    return api_request(
        "GET",
        f"/restaurants/{restaurant_id}/menu"
    )

# ==========================================
# 7. ADD ITEM TO CART
# ==========================================

@mcp.tool()
def add_to_cart(
    ctx: Context,
    dish_id: str,
    quantity: int = 1
) -> dict:
    """Add a dish to the authenticated user's cart."""

    token = get_access_token(ctx)

    return api_request(
        "POST",
        "/cart/items",
        payload={
            "user_id": "authenticated-user",
            "dish_id": dish_id,
            "quantity": quantity
        },
        access_token=token
    )

# ==========================================
# 8. VIEW CART
# ==========================================

@mcp.tool()
def view_cart(ctx: Context) -> dict:
    """View the authenticated user's shopping cart."""

    token = get_access_token(ctx)

    return api_request(
        "GET",
        "/cart",
        access_token=token
    )


# ==========================================
# 9. PREVIEW ORDER
# ==========================================

@mcp.tool()
def preview_order(ctx: Context) -> dict:
    """Preview cart and generate confirmation ID."""

    token = get_access_token(ctx)

    return api_request(
        "POST",
        "/orders/preview",
        payload={
            "user_id": "authenticated-user"
        },
        access_token=token
    )

# ==========================================
# 10. PLACE ORDER
# ==========================================

@mcp.tool()
def place_order(
    ctx: Context,
    confirmation_id: str,
    confirm_over_2000: bool = False
) -> dict:
    """Place an order using a valid confirmation ID."""

    token = get_access_token(ctx)

    return api_request(
        "POST",
        "/orders",
        payload={
            "user_id": "authenticated-user",
            "confirmation_id": confirmation_id,
            "confirm_over_2000": confirm_over_2000
        },
        access_token=token
    )

# ==========================================
# 11. TRACK ORDER
# ==========================================

@mcp.tool()
def track_order(
    order_id: str,
    ctx: Context
) -> dict:
    """Track an order belonging to the authenticated user."""

    token = get_access_token(ctx)

    return api_request(
        "GET",
        f"/orders/{order_id}",
        access_token=token
    )


# ==========================================
# 12. CANCEL ORDER
# ==========================================

@mcp.tool()
def cancel_order(
    order_id: str,
    ctx: Context
) -> dict:
    """Cancel an eligible order belonging to the authenticated user."""

    token = get_access_token(ctx)

    return api_request(
        "POST",
        f"/orders/{order_id}/cancel",
        access_token=token
    )


# ==========================================
# 13. STREAMABLE HTTP SERVER
# ==========================================

app = mcp.streamable_http_app()


if __name__ == "__main__":

    uvicorn.run(
        app,
        host="127.0.0.1",
        port=8001
    )
