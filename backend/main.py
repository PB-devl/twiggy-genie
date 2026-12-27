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
    description="AI-powered food ordering backend over MCP",
    version="1.4.0"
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
# 3. DATA LOOKUP HELPERS
# ==========================================

restaurant_lookup = {
    restaurant["id"]: restaurant
    for restaurant in restaurants
}


def get_dish(dish_id: str):
    return next(
        (dish for dish in dishes if dish["id"] == dish_id),
        None
    )


def get_restaurant(restaurant_id: str):
    return restaurant_lookup.get(restaurant_id)


def enrich_dish(dish: dict):
    restaurant = get_restaurant(dish["restaurant_id"]) or {}

    return {
        **dish,
        "restaurant_name": restaurant.get("name", "Unknown Restaurant"),
        "city": restaurant.get("city", "Unknown City"),
        "cuisine": restaurant.get("cuisine", "Unknown"),
        "restaurant_is_open": restaurant.get("is_open", False)
    }


def is_restaurant_open(restaurant: dict) -> bool:
    status = restaurant.get("is_open", True)

    if isinstance(status, bool):
        return status

    if isinstance(status, str):
        return status.strip().lower() in (
            "true", "yes", "open", "1"
        )

    return bool(status)


def get_cart_restaurant_ids(user_id: str):
    restaurant_ids = set()

    for dish_id in carts.get(user_id, {}):
        dish = get_dish(dish_id)

        if dish:
            restaurant_ids.add(dish["restaurant_id"])

    return restaurant_ids


def validate_cart_restaurants(user_id: str):
    restaurant_ids = get_cart_restaurant_ids(user_id)

    if not restaurant_ids:
        raise HTTPException(
            status_code=400,
            detail="No valid restaurant found in your cart"
        )

    selected_restaurants = []

    for restaurant_id in sorted(restaurant_ids):

        restaurant = get_restaurant(restaurant_id)

        if not restaurant:
            raise HTTPException(
                status_code=404,
                detail=f"Restaurant {restaurant_id} not found"
            )

        if not is_restaurant_open(restaurant):
            raise HTTPException(
                status_code=400,
                detail=f"{restaurant.get('name', 'Restaurant')} is currently closed"
            )

        selected_restaurants.append(restaurant)

    return selected_restaurants


# ==========================================
# 4. DIET NORMALIZATION
# ==========================================

def normalize_veg_type(value: str | None):

    if not value:
        return None

    normalized = (
        value.strip()
        .lower()
        .replace("-", "")
        .replace("_", "")
        .replace(" ", "")
    )

    if normalized in ("veg", "vegetarian"):
        return "veg"

    if normalized in ("nonveg", "nonvegetarian"):
        return "nonveg"

    if normalized in ("any", "all"):
        return None

    raise HTTPException(
        status_code=400,
        detail="Invalid veg_type. Use veg, nonveg, or any."
    )


# ==========================================
# 5. REQUEST MODELS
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
# 6. AUTHENTICATION
# ==========================================

def get_authenticated_user(
    authorization: str = Header(None)
):

    if not authorization:
        raise HTTPException(
            status_code=401,
            detail="Authorization header is missing"
        )

    scheme, separator, access_token = authorization.partition(" ")

    if (
        not separator
        or scheme.lower() != "bearer"
        or not access_token.strip()
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid authorization format"
        )

    token_data = eval_tokens.get(access_token.strip())

    if not token_data:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired access token. Generate a new token."
        )

    return token_data["user_id"]


# ==========================================
# 7. CART HELPER
# ==========================================

def build_cart(user_id: str):

    user_cart = carts.get(user_id, {})

    items = []
    subtotal = 0
    valid_item_count = 0

    for dish_id, quantity in user_cart.items():

        dish = get_dish(dish_id)

        if not dish:
            continue

        quantity = int(quantity)

        if quantity <= 0:
            continue

        line_total = dish["price"] * quantity
        subtotal += line_total
        valid_item_count += quantity

        enriched = enrich_dish(dish)

        items.append({
            "dish_id": dish_id,
            "name": dish["name"],
            "price": dish["price"],
            "quantity": quantity,
            "line_total": line_total,
            "restaurant_id": dish["restaurant_id"],
            "restaurant_name": enriched["restaurant_name"],
            "city": enriched["city"]
        })

    return {
        "user_id": user_id,
        "items": items,
        "item_count": valid_item_count,
        "subtotal": subtotal
    }


def get_cart_snapshot(user_id: str):
    return dict(carts.get(user_id, {}))


# ==========================================
# 8. HOME AND HEALTH
# ==========================================

@app.get("/")
def home():

    return {
        "message": "Welcome to Twiggy Genie API!",
        "status": "running",
        "version": "1.4.0"
    }


@app.get("/health")
def health():

    return {
        "status": "healthy",
        "restaurants": len(restaurants),
        "dishes": len(dishes)
    }


# ==========================================
# 9. RESTAURANT SEARCH
# ==========================================

@app.get("/restaurants")
def search_restaurants(
    city: str | None = None,
    cuisine: str | None = None,
    query: str | None = None
):

    results = restaurants

    if city:
        city_text = city.strip().casefold()

        results = [
            r for r in results
            if city_text == r.get("city", "").casefold()
        ]

    if cuisine:
        cuisine_text = cuisine.strip().casefold()

        results = [
            r for r in results
            if cuisine_text in r.get("cuisine", "").casefold()
        ]

    if query:
        search_text = query.strip().casefold()

        results = [
            r for r in results
            if search_text in (
                r.get("name", "") + " " +
                r.get("description", "") + " " +
                r.get("cuisine", "") + " " +
                r.get("city", "")
            ).casefold()
        ]

    return {
        "count": len(results),
        "restaurants": results
    }


# ==========================================
# 10. RESTAURANT MENU
# ==========================================

@app.get("/restaurants/{restaurant_id}/menu")
def get_menu(restaurant_id: str):

    restaurant = get_restaurant(restaurant_id)

    if not restaurant:
        raise HTTPException(
            status_code=404,
            detail="Restaurant not found"
        )

    menu = [
        enrich_dish(dish)
        for dish in dishes
        if dish["restaurant_id"] == restaurant_id
    ]

    return {
        "restaurant": restaurant,
        "count": len(menu),
        "menu": menu
    }


# ==========================================
# 11. DISH SEARCH
# ==========================================

@app.get("/dishes/search")
def search_dishes(
    query: str = Query(..., min_length=1),
    veg_type: str | None = None,
    max_price: int | None = Query(default=None, ge=0)
):

    search_text = query.strip().casefold()

    if not search_text:
        raise HTTPException(
            status_code=400,
            detail="Please enter a dish name."
        )

    normalized_diet = normalize_veg_type(veg_type)

    results = [
        dish for dish in dishes
        if search_text in dish.get("name", "").strip().casefold()
    ]

    if normalized_diet:
        results = [
            dish for dish in results
            if dish.get("veg_type", "").strip().lower()
            .replace("-", "")
            .replace("_", "")
            .replace(" ", "") == normalized_diet
        ]

    if max_price is not None:
        results = [
            dish for dish in results
            if dish["price"] <= max_price
        ]

    enriched_results = [
        enrich_dish(dish)
        for dish in results
    ]

    return {
        "count": len(enriched_results),
        "query": query.strip(),
        "veg_type": normalized_diet or "any",
        "dishes": enriched_results
    }


# ==========================================
# 12. ADD TO CART
# ==========================================

@app.post("/cart/items")
def add_to_cart(
    request: CartItemRequest,
    user_id: str = Depends(get_authenticated_user)
):

    dish = get_dish(request.dish_id)

    if not dish:
        raise HTTPException(
            status_code=404,
            detail="Dish not found"
        )

    user_cart = carts.setdefault(user_id, {})

    new_quantity = (
        user_cart.get(request.dish_id, 0)
        + request.quantity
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
# 13. VIEW CART
# ==========================================

@app.get("/cart")
def view_cart(
    user_id: str = Depends(get_authenticated_user)
):

    return build_cart(user_id)


# ==========================================
# 14. UPDATE CART QUANTITY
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
# 15. REMOVE ITEM FROM CART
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
# 16. CLEAR CART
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
# 17. ORDER PREVIEW - MULTIPLE RESTAURANTS
# ==========================================

@app.post("/orders/preview")
def preview_order(
    request: PreviewOrderRequest,
    user_id: str = Depends(get_authenticated_user)
):

    cart = build_cart(user_id)

    print("\n========== ORDER PREVIEW DEBUG ==========")
    print("USER:", user_id)
    print("CART ITEMS:", cart["items"])
    print("CART TOTAL:", cart["subtotal"])

    if not cart["items"]:
        raise HTTPException(
            status_code=400,
            detail="Your cart is empty. Please add dishes before checkout."
        )

    # Validate every restaurant in the cart.
    selected_restaurants = validate_cart_restaurants(user_id)

    restaurant_names = [
        restaurant["name"]
        for restaurant in selected_restaurants
    ]

    total = cart["subtotal"]

    confirmation_id = secrets.token_urlsafe(24)

    expires_at = (
        datetime.now(timezone.utc)
        + timedelta(minutes=5)
    )

    confirmation_tokens[confirmation_id] = {
        "user_id": user_id,
        "cart_snapshot": get_cart_snapshot(user_id),
        "total": total,
        "restaurant_ids": list(get_cart_restaurant_ids(user_id)),
        "expires_at": expires_at,
        "used": False
    }

    restaurant_display = (
        restaurant_names[0]
        if len(restaurant_names) == 1
        else f"{len(restaurant_names)} restaurants"
    )

    print("RESTAURANTS:", restaurant_names)
    print("PREVIEW SUCCESS:", confirmation_id)
    print("=========================================\n")

    return {
        "message": "Order preview generated",
        "confirmation_id": confirmation_id,
        "expires_at": expires_at.isoformat(),

        # Keep this field for existing frontend compatibility.
        "restaurant": restaurant_display,

        # New multiple-restaurant information.
        "restaurants": restaurant_names,

        "city": (
            selected_restaurants[0].get("city", "")
            if len(selected_restaurants) == 1
            else "Multiple locations"
        ),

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
# 18. PLACE ORDER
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
            detail="Invalid confirmation ID. Please preview your order again."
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

    current_cart = get_cart_snapshot(user_id)

    if token["cart_snapshot"] != current_cart:
        raise HTTPException(
            status_code=400,
            detail="Cart changed. Please preview your order again."
        )

    if not current_cart:
        raise HTTPException(
            status_code=400,
            detail="Your cart is empty"
        )

    if token["total"] > 2000 and not request.confirm_over_2000:
        raise HTTPException(
            status_code=400,
            detail="Additional confirmation required for orders above Rs. 2000"
        )

    # Recheck restaurant availability before placing the order.
    selected_restaurants = validate_cart_restaurants(user_id)

    current_cart_details = build_cart(user_id)

    if not current_cart_details["items"]:
        raise HTTPException(
            status_code=400,
            detail="No valid dishes found in your cart"
        )

    token["used"] = True

    order_id = "TG-" + secrets.token_hex(4).upper()

    order = {
        "order_id": order_id,
        "user_id": user_id,
        "items": current_cart_details["items"],
        "restaurants": [
            restaurant["name"]
            for restaurant in selected_restaurants
        ],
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
# 19. TRACK ORDER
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
# 20. CANCEL ORDER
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
# 21. EVALUATION TOKEN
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
        "profile": profile,
        "created_at": datetime.now(timezone.utc).isoformat()
    }

    return {
        "access_token": access_token,
        "token": access_token,
        "token_type": "bearer",
        "user_id": user_id
    }
