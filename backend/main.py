from backend.data import restaurants, dishes
from fastapi import FastAPI, HTTPException, Query, Header, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
import secrets
from datetime import datetime, timedelta, timezone


# ==========================================
# 1. APPLICATION SETUP
# ==========================================

app = FastAPI(
    title="Twiggy Genie API",
    description="AI-powered food ordering backend",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ==========================================
# 2. IN-MEMORY STORAGE
# ==========================================

carts = {}
eval_tokens = {}
confirmation_tokens = {}
orders = {}


# ==========================================
# 3. REQUEST MODELS
# ==========================================

class CartItemRequest(BaseModel):
    user_id: str = "demo-user"
    dish_id: str
    quantity: int = Field(default=1, ge=1, le=50)


class CartQuantityRequest(BaseModel):
    quantity: int = Field(ge=0, le=50)


class PreviewOrderRequest(BaseModel):
    user_id: str = "demo-user"


class PlaceOrderRequest(BaseModel):
    user_id: str = "demo-user"
    confirmation_id: str
    confirm_over_2000: bool = False


# ==========================================
# 4. AUTHENTICATION
# ==========================================

def get_authenticated_user(
    authorization: str = Header(None)
):
    if not authorization:
        raise HTTPException(
            status_code=401,
            detail="Authorization header is missing"
        )

    if not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=401,
            detail="Invalid authorization format"
        )

    access_token = authorization.replace(
        "Bearer ", "", 1
    ).strip()

    token_data = eval_tokens.get(access_token)

    if not token_data:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired access token"
        )

    return token_data["user_id"]


# ==========================================
# 5. CART HELPER
# ==========================================

def build_cart(user_id: str):

    user_cart = carts.get(user_id, {})
    items = []
    subtotal = 0

    for dish_id, quantity in user_cart.items():

        dish = next(
            (d for d in dishes if d["id"] == dish_id),
            None
        )

        if dish:
            line_total = dish["price"] * quantity
            subtotal += line_total

            items.append({
                "dish_id": dish_id,
                "name": dish["name"],
                "price": dish["price"],
                "quantity": quantity,
                "line_total": line_total,
                "restaurant_id": dish["restaurant_id"]
            })

    return {
        "user_id": user_id,
        "items": items,
        "item_count": sum(user_cart.values()),
        "subtotal": subtotal
    }


def get_cart_snapshot(user_id: str):
    return dict(carts.get(user_id, {}))


# ==========================================
# 6. HOME AND HEALTH
# ==========================================

@app.get("/")
def home():
    return {
        "message": "Welcome to Twiggy Genie API!",
        "status": "running"
    }


@app.get("/health")
def health():
    return {
        "status": "healthy",
        "restaurants": len(restaurants),
        "dishes": len(dishes)
    }


# ==========================================
# 7. RESTAURANT SEARCH
# ==========================================

@app.get("/restaurants")
def search_restaurants(
    city: str | None = None,
    cuisine: str | None = None,
    query: str | None = None
):
    results = restaurants

    if city:
        results = [
            r for r in results
            if r["city"].lower() == city.lower()
        ]

    if cuisine:
        results = [
            r for r in results
            if cuisine.lower() in r["cuisine"].lower()
        ]

    if query:
        results = [
            r for r in results
            if query.lower() in (
                r["name"] + " " + r["description"]
            ).lower()
        ]

    return {
        "count": len(results),
        "restaurants": results
    }


# ==========================================
# 8. RESTAURANT MENU
# ==========================================

@app.get("/restaurants/{restaurant_id}/menu")
def get_menu(restaurant_id: str):

    restaurant = next(
        (r for r in restaurants if r["id"] == restaurant_id),
        None
    )

    if not restaurant:
        raise HTTPException(
            status_code=404,
            detail="Restaurant not found"
        )

    menu = [
        dish for dish in dishes
        if dish["restaurant_id"] == restaurant_id
    ]

    return {
        "restaurant": restaurant,
        "count": len(menu),
        "menu": menu
    }


# ==========================================
# 9. DISH SEARCH
# ==========================================

@app.get("/dishes/search")
def search_dishes(
    query: str = Query(..., min_length=1),
    veg_type: str | None = None,
    max_price: int | None = None
):
    results = [
        dish for dish in dishes
        if query.lower() in dish["name"].lower()
    ]

    if veg_type:
        results = [
            d for d in results
            if d["veg_type"].lower() == veg_type.lower()
        ]

    if max_price is not None:
        results = [
            d for d in results
            if d["price"] <= max_price
        ]

    return {
        "count": len(results),
        "dishes": results
    }


# ==========================================
# 10. ADD TO CART
# ==========================================

@app.post("/cart/items")
def add_to_cart(
    request: CartItemRequest,
    user_id: str = Depends(get_authenticated_user)
):

    dish = next(
        (d for d in dishes if d["id"] == request.dish_id),
        None
    )

    if not dish:
        raise HTTPException(
            status_code=404,
            detail="Dish not found"
        )

    user_cart = carts.setdefault(user_id, {})

    new_quantity = (
        user_cart.get(request.dish_id, 0) + request.quantity
    )

    if new_quantity > 50:
        raise HTTPException(
            status_code=400,
            detail="Maximum quantity per dish is 50"
        )

    user_cart[request.dish_id] = new_quantity

    return {
        "message": "Dish added to cart successfully",
        "cart": build_cart(user_id)
    }


# ==========================================
# 11. VIEW CART
# ==========================================

@app.get("/cart")
def view_cart(
    user_id: str = Depends(get_authenticated_user)
):
    return build_cart(user_id)


# ==========================================
# 12. UPDATE CART QUANTITY
# ==========================================

@app.put("/cart/items/{dish_id}")
def update_cart_quantity(
    dish_id: str,
    request: CartQuantityRequest,
    user_id: str = Depends(get_authenticated_user)
):

    user_cart = carts.get(user_id, {})

    if dish_id not in user_cart:
        raise HTTPException(
            status_code=404,
            detail="Dish not found in cart"
        )

    if request.quantity == 0:
        del user_cart[dish_id]

        return {
            "message": "Dish removed from cart",
            "cart": build_cart(user_id)
        }

    user_cart[dish_id] = request.quantity

    return {
        "message": "Cart quantity updated successfully",
        "cart": build_cart(user_id)
    }


# ==========================================
# 13. REMOVE ITEM FROM CART
# ==========================================

@app.delete("/cart/items/{dish_id}")
def remove_from_cart(
    dish_id: str,
    user_id: str = Depends(get_authenticated_user)
):

    user_cart = carts.get(user_id, {})

    if dish_id not in user_cart:
        raise HTTPException(
            status_code=404,
            detail="Dish not found in cart"
        )

    del user_cart[dish_id]

    return {
        "message": "Dish removed from cart",
        "cart": build_cart(user_id)
    }


# ==========================================
# 14. CLEAR CART
# ==========================================

@app.delete("/cart")
def clear_cart(
    user_id: str = Depends(get_authenticated_user)
):

    carts[user_id] = {}

    return {
        "message": "Cart cleared successfully",
        "cart": build_cart(user_id)
    }


# ==========================================
# 15. ORDER PREVIEW
# ==========================================

@app.post("/orders/preview")
def preview_order(
    request: PreviewOrderRequest,
    user_id: str = Depends(get_authenticated_user)
):

    cart = build_cart(user_id)

    if not cart["items"]:
        raise HTTPException(
            status_code=400,
            detail="Your cart is empty"
        )

    restaurant_ids = {
        item["restaurant_id"] for item in cart["items"]
    }

    if len(restaurant_ids) > 1:
        raise HTTPException(
            status_code=400,
            detail="Please order from one restaurant at a time"
        )

    restaurant_id = next(iter(restaurant_ids))

    restaurant = next(
        (r for r in restaurants if r["id"] == restaurant_id),
        None
    )

    if not restaurant:
        raise HTTPException(
            status_code=404,
            detail="Restaurant not found"
        )

    if not restaurant["is_open"]:
        raise HTTPException(
            status_code=400,
            detail="Restaurant is currently closed"
        )

    total = cart["subtotal"]

    confirmation_id = secrets.token_urlsafe(24)

    expires_at = (
        datetime.now(timezone.utc) + timedelta(minutes=5)
    )

    confirmation_tokens[confirmation_id] = {
        "user_id": user_id,
        "cart_snapshot": get_cart_snapshot(user_id),
        "total": total,
        "expires_at": expires_at,
        "used": False
    }

    return {
        "message": "Order preview generated",
        "confirmation_id": confirmation_id,
        "expires_at": expires_at.isoformat(),
        "restaurant": restaurant["name"],
        "items": cart["items"],
        "subtotal": total,
        "total": total,
        "requires_extra_confirmation": total > 2000,
        "confirmation_message": (
            "Your order exceeds Rs. 2000. Please ask the user "
            "for an additional explicit confirmation."
            if total > 2000
            else "Please confirm your order before placing it."
        )
    }


# ==========================================
# 16. PLACE ORDER
# ==========================================

@app.post("/orders")
def place_order(
    request: PlaceOrderRequest,
    user_id: str = Depends(get_authenticated_user)
):

    token = confirmation_tokens.get(request.confirmation_id)

    if not token:
        raise HTTPException(
            status_code=400,
            detail="Invalid confirmation ID"
        )

    if token["used"]:
        raise HTTPException(
            status_code=400,
            detail="Confirmation ID has already been used"
        )

    if datetime.now(timezone.utc) > token["expires_at"]:
        raise HTTPException(
            status_code=400,
            detail="Confirmation ID has expired. Preview your order again."
        )

    if token["user_id"] != user_id:
        raise HTTPException(
            status_code=403,
            detail="This confirmation ID belongs to another user"
        )

    if token["cart_snapshot"] != get_cart_snapshot(user_id):
        raise HTTPException(
            status_code=400,
            detail="Cart changed. Please preview your order again."
        )

    if token["total"] > 2000 and not request.confirm_over_2000:
        raise HTTPException(
            status_code=400,
            detail="Additional confirmation required for orders above Rs. 2000"
        )

    token["used"] = True

    order_id = "TG-" + secrets.token_hex(4).upper()

    order = {
        "order_id": order_id,
        "user_id": user_id,
        "items": build_cart(user_id)["items"],
        "total": token["total"],
        "status": "confirmed",
        "created_at": datetime.now(timezone.utc).isoformat()
    }

    orders[order_id] = order

    carts[user_id] = {}

    return {
        "message": "Order placed successfully!",
        "order": order
    }


# ==========================================
# 17. TRACK ORDER
# ==========================================

@app.get("/orders/{order_id}")
def track_order(
    order_id: str,
    user_id: str = Depends(get_authenticated_user)
):

    order = orders.get(order_id)

    if not order or order["user_id"] != user_id:
        raise HTTPException(
            status_code=404,
            detail="Order not found"
        )

    return {
        "message": "Order details retrieved successfully",
        "order": order
    }


# ==========================================
# 18. CANCEL ORDER
# ==========================================

@app.post("/orders/{order_id}/cancel")
def cancel_order(
    order_id: str,
    user_id: str = Depends(get_authenticated_user)
):

    order = orders.get(order_id)

    if not order or order["user_id"] != user_id:
        raise HTTPException(
            status_code=404,
            detail="Order not found"
        )

    if order["status"] != "confirmed":
        raise HTTPException(
            status_code=400,
            detail="This order can no longer be cancelled"
        )

    order["status"] = "cancelled"

    return {
        "message": "Order cancelled successfully",
        "order_id": order_id,
        "status": order["status"]
    }


# ==========================================
# 19. EVALUATION TOKEN
# ==========================================

@app.post("/api/eval/token")
def create_eval_token(profile: dict):

    if not profile:
        raise HTTPException(
            status_code=400,
            detail="Profile information is required"
        )

    access_token = secrets.token_urlsafe(32)
    user_id = "user_" + secrets.token_hex(8)

    eval_tokens[access_token] = {
        "user_id": user_id,
        "profile": profile
    }

    return {
        "access_token": access_token,
        "token": access_token,
        "token_type": "bearer",
        "user_id": user_id
    }