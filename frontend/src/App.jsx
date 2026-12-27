import { useState, useEffect } from "react";
import "./App.css";

const API = "http://127.0.0.1:8000";

function getDishEmoji(name = "") {
  const dish = name.toLowerCase();

  if (dish.includes("dosa")) return "🥞";
  if (dish.includes("pizza")) return "🍕";
  if (dish.includes("burger")) return "🍔";
  if (dish.includes("biryani")) return "🍛";
  if (dish.includes("cake")) return "🎂";
  if (dish.includes("idli")) return "⚪";
  if (dish.includes("sandwich")) return "🥪";
  if (dish.includes("noodles")) return "🍜";
  if (dish.includes("pasta")) return "🍝";
  if (dish.includes("ice cream")) return "🍨";
  if (dish.includes("paneer")) return "🧀";
  if (dish.includes("chicken")) return "🍗";

  return "🍽️";
}

function App() {
  const [query, setQuery] = useState("");
  const [diet, setDiet] = useState("veg");

  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [accessToken, setAccessToken] = useState("");
  const [tokenLoading, setTokenLoading] = useState(true);

  const [cart, setCart] = useState([]);
  const [cartMessage, setCartMessage] = useState("");
  const [updatingDish, setUpdatingDish] = useState("");

  const [orderPreview, setOrderPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const [orderResult, setOrderResult] = useState(null);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [confirmHighValue, setConfirmHighValue] = useState(false);

  const [trackedOrder, setTrackedOrder] = useState(null);
  const [trackingOrder, setTrackingOrder] = useState(false);
  const [cancellingOrder, setCancellingOrder] = useState(false);

  // ==========================================
  // 1. GENERATE TOKEN
  // ==========================================

  useEffect(() => {
    const createToken = async () => {
      try {
        const response = await fetch(`${API}/api/eval/token`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: "Twiggy User",
            email: "twiggy@example.com",
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.detail || "Token generation failed");
        }

        const token = data.access_token || data.token;

        if (!token) {
          throw new Error("Access token not received");
        }

        setAccessToken(token);
      } catch (err) {
        setError(err.message);
      } finally {
        setTokenLoading(false);
      }
    };

    createToken();
  }, []);

  // ==========================================
  // 2. AUTH HEADERS
  // ==========================================

  const authHeaders = () => ({
    Authorization: `Bearer ${accessToken}`,
  });

  // ==========================================
  // 3. SEARCH FOOD
  // ==========================================

  const searchFood = async () => {
    if (!query.trim()) {
      setError("Please enter a dish name.");
      return;
    }

    setLoading(true);
    setError("");
    setResults([]);

    setOrderResult(null);
    setTrackedOrder(null);
    setOrderPreview(null);

    try {
      const params = new URLSearchParams({
        query: query.trim(),
      });

      if (diet === "veg" || diet === "nonveg") {
        params.append(
          "veg_type",
          diet === "nonveg" ? "non-veg" : "veg"
        );
      }

      const response = await fetch(
        `${API}/dishes/search?${params.toString()}`
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Search failed");
      }

      setResults((data.dishes || []).slice(0, 12));

      if (!data.dishes?.length) {
        setError("No dishes found. Try another search.");
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // 4. FETCH CART
  // ==========================================

  const fetchCart = async () => {
    if (!accessToken) return;

    try {
      const response = await fetch(`${API}/cart`, {
        headers: authHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to load cart");
      }

      setCart(data.items || []);
      setCartMessage("");
    } catch (err) {
      setCartMessage(err.message);
    }
  };

  // ==========================================
  // 5. ADD TO CART
  // ==========================================

  const addToCart = async (dish) => {
    if (!accessToken) return;

    setUpdatingDish(dish.id);
    setError("");
    setCartMessage("");

    try {
      const response = await fetch(`${API}/cart/items`, {
        method: "POST",
        headers: {
          ...authHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          dish_id: dish.id,
          quantity: 1,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to add dish");
      }

      setCart(data.cart.items || []);
      setCartMessage(`${dish.name} added to cart! 🛒`);
      setOrderPreview(null);
    } catch (err) {
      setCartMessage(err.message);
    } finally {
      setUpdatingDish("");
    }
  };

  // ==========================================
  // 6. UPDATE QUANTITY
  // ==========================================

  const updateQuantity = async (dishId, newQuantity) => {
    if (!accessToken || updatingDish) return;

    if (newQuantity < 0 || newQuantity > 50) return;

    setUpdatingDish(dishId);
    setCartMessage("");
    setOrderPreview(null);

    try {
      const response = await fetch(
        `${API}/cart/items/${encodeURIComponent(dishId)}`,
        {
          method: "PUT",
          headers: {
            ...authHeaders(),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            quantity: newQuantity,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Quantity update failed");
      }

      setCart(data.cart.items || []);
      setCartMessage(
        newQuantity === 0
          ? "Item removed from cart."
          : "Cart quantity updated successfully."
      );
    } catch (err) {
      setCartMessage(err.message);
    } finally {
      setUpdatingDish("");
    }
  };

  // ==========================================
  // 7. REMOVE ITEM
  // ==========================================

  const removeItem = async (dishId) => {
    if (!accessToken || updatingDish) return;

    setUpdatingDish(dishId);
    setCartMessage("");
    setOrderPreview(null);

    try {
      const response = await fetch(
        `${API}/cart/items/${encodeURIComponent(dishId)}`,
        {
          method: "DELETE",
          headers: authHeaders(),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to remove item");
      }

      setCart(data.cart.items || []);
      setCartMessage("Item removed successfully.");
    } catch (err) {
      setCartMessage(err.message);
    } finally {
      setUpdatingDish("");
    }
  };

  // ==========================================
  // 8. CART TOTAL
  // ==========================================

  const cartTotal = cart.reduce(
    (total, item) =>
      total + Number(item.line_total ?? (
        Number(item.price) * Number(item.quantity)
      )),
    0
  );

  const cartItemCount = cart.reduce(
    (total, item) => total + Number(item.quantity),
    0
  );

  // ==========================================
  // 9. PREVIEW ORDER
  // ==========================================

  const previewOrder = async () => {
    if (!accessToken || cart.length === 0) {
      setError("Please add a dish to your cart first.");
      return;
    }

    setPreviewLoading(true);
    setError("");
    setOrderPreview(null);

    try {
      const response = await fetch(`${API}/orders/preview`, {
        method: "POST",
        headers: {
          ...authHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Order preview failed");
      }

      setOrderPreview(data);
      setConfirmHighValue(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setPreviewLoading(false);
    }
  };

  // ==========================================
  // 10. PLACE ORDER
  // ==========================================

  const placeOrder = async () => {
    if (!orderPreview?.confirmation_id) {
      setError("Please preview your order first.");
      return;
    }

    if (orderPreview.total > 2000 && !confirmHighValue) {
      setError("Please confirm the order amount above ₹2,000.");
      return;
    }

    setPlacingOrder(true);
    setError("");

    try {
      const response = await fetch(`${API}/orders`, {
        method: "POST",
        headers: {
          ...authHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          confirmation_id: orderPreview.confirmation_id,
          confirm_over_2000: confirmHighValue,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to place order");
      }

      setOrderResult(data.order);
      setOrderPreview(null);
      setTrackedOrder(null);
      setConfirmHighValue(false);
      setCart([]);
      setCartMessage("Order placed successfully! 🎉");
    } catch (err) {
      setError(err.message);
    } finally {
      setPlacingOrder(false);
    }
  };

  // ==========================================
  // 11. TRACK ORDER
  // ==========================================

  const trackOrder = async () => {
    if (!orderResult?.order_id) return;

    setTrackingOrder(true);
    setError("");
    setTrackedOrder(null);

    try {
      const response = await fetch(
        `${API}/orders/${orderResult.order_id}`,
        {
          headers: authHeaders(),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Order tracking failed");
      }

      setTrackedOrder(data.order);
    } catch (err) {
      setError(err.message);
    } finally {
      setTrackingOrder(false);
    }
  };

  // ==========================================
  // 12. CANCEL ORDER
  // ==========================================

  const cancelOrder = async () => {
    if (!orderResult?.order_id) return;

    const confirmed = window.confirm(
      "Are you sure you want to cancel this order?"
    );

    if (!confirmed) return;

    setCancellingOrder(true);
    setError("");

    try {
      const response = await fetch(
        `${API}/orders/${orderResult.order_id}/cancel`,
        {
          method: "POST",
          headers: authHeaders(),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Cancellation failed");
      }

      setOrderResult((previous) => ({
        ...previous,
        status: data.status,
      }));

      setTrackedOrder(null);
      setCartMessage("Order cancelled successfully. ❌");
    } catch (err) {
      setError(err.message);
    } finally {
      setCancellingOrder(false);
    }
  };

  // ==========================================
  // 13. FRONTEND UI
  // ==========================================

  return (
    <div className="app">

      {/* NAVBAR */}
      <nav className="navbar">
        <h2>🍽️ Twiggy Genie</h2>
        <span>AI Food Ordering Assistant</span>
      </nav>

      {/* HERO */}
      <main className="hero">

        <div className="hero-content">

          <span className="tag">
            YOUR AI FOOD COMPANION
          </span>

          <h1>
            Craving something
            <br />
            <span>delicious?</span>
          </h1>

          <p>
            Tell Twiggy Genie what you want.
            Discover food and order through AI.
          </p>

          <div className="search-box">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") searchFood();
              }}
              placeholder="Try: dosa, pizza, burger..."
            />
          </div>

          <div className="preferences">

            <label>
              Food preference
              <select
                value={diet}
                onChange={(e) => setDiet(e.target.value)}
              >
                <option value="veg">Vegetarian</option>
                <option value="nonveg">Non-Vegetarian</option>
                <option value="">Any</option>
              </select>
            </label>

          </div>

          <button
            className="search-button"
            onClick={searchFood}
            disabled={loading}
          >
            {loading ? "Searching..." : "Find My Food →"}
          </button>

        </div>

        <div className="food-art">
          <div className="food-circle">🍕</div>
          <div className="food-small">🍔</div>
          <div className="food-small second">🥗</div>
          <h3>Good food. Smart choices.</h3>
          <p>Powered by Twiggy Genie AI</p>
        </div>

      </main>

      {/* MESSAGES */}
      {tokenLoading && (
        <p>Preparing your account...</p>
      )}

      {error && (
        <p className="error-message">{error}</p>
      )}

      {cartMessage && (
        <p className="cart-message">{cartMessage}</p>
      )}

      {/* SHOPPING CART */}
      <section className="results-section">

        <h2>Your Shopping Cart 🛒</h2>

        <button
          className="search-button"
          onClick={fetchCart}
          disabled={!accessToken}
        >
          View Cart 🛒
        </button>

        {cart.length === 0 ? (
          <p>Your cart is empty.</p>
        ) : (
          <>
            <div className="results-grid">

              {cart.map((item) => (
                <div
                  className="dish-card"
                  key={item.dish_id}
                >

                  <div className="dish-emoji">
                    {getDishEmoji(item.name)}
                  </div>

                  <h3>{item.name}</h3>

                  <p>Price: ₹{item.price}</p>

                  <div className="quantity-control">

                    <button
                      type="button"
                      className="quantity-button"
                      onClick={() =>
                        updateQuantity(
                          item.dish_id,
                          item.quantity - 1
                        )
                      }
                      disabled={
                        updatingDish !== "" ||
                        item.quantity <= 1
                      }
                    >
                      −
                    </button>

                    <strong>{item.quantity}</strong>

                    <button
                      type="button"
                      className="quantity-button"
                      onClick={() =>
                        updateQuantity(
                          item.dish_id,
                          item.quantity + 1
                        )
                      }
                      disabled={
                        updatingDish !== "" ||
                        item.quantity >= 50
                      }
                    >
                      +
                    </button>

                  </div>

                  <p>
                    Subtotal: ₹{item.line_total}
                  </p>

                  <button
                    className="search-button"
                    onClick={() => removeItem(item.dish_id)}
                    disabled={updatingDish !== ""}
                  >
                    {updatingDish === item.dish_id
                      ? "Updating..."
                      : "Remove Item"}
                  </button>

                </div>
              ))}

            </div>

            <div className="dish-card cart-summary">

              <h2>Cart Summary</h2>

              <p>Total Items: {cartItemCount}</p>

              <h2>Total Amount: ₹{cartTotal}</h2>

              <button
                className="search-button"
                onClick={previewOrder}
                disabled={previewLoading || !accessToken}
              >
                {previewLoading
                  ? "Preparing Preview..."
                  : "Preview Order"}
              </button>

            </div>
          </>
        )}

      </section>

      {/* ORDER PREVIEW */}
      {orderPreview && (
        <section className="results-section">

          <h2>Order Preview 📋</h2>

          <div className="dish-card">

            <h3>{orderPreview.restaurant}</h3>

            {orderPreview.items?.map((item, index) => (
              <div key={index}>
                <p>
                  {item.name} × {item.quantity}
                </p>
                <p>₹{item.line_total}</p>
              </div>
            ))}

            <h2>Total: ₹{orderPreview.total}</h2>

            {orderPreview.total > 2000 && (
              <label>
                <input
                  type="checkbox"
                  checked={confirmHighValue}
                  onChange={(e) =>
                    setConfirmHighValue(e.target.checked)
                  }
                />
                I confirm this order above ₹2,000.
              </label>
            )}

            <button
              className="search-button"
              onClick={placeOrder}
              disabled={
                placingOrder ||
                (orderPreview.total > 2000 && !confirmHighValue)
              }
            >
              {placingOrder
                ? "Placing Order..."
                : "Confirm & Place Order"}
            </button>

          </div>

        </section>
      )}

      {/* ORDER CONFIRMATION */}
      {orderResult && (
        <section className="results-section">

          <h2>
            {orderResult.status === "cancelled"
              ? "❌ Order Cancelled!"
              : "🎉 Order Confirmed!"}
          </h2>

          <div className="dish-card">

            <h3>
              {orderResult.status === "cancelled"
                ? "Your order has been cancelled."
                : "Your order was placed successfully!"}
            </h3>

            <p>
              Order ID: <strong>{orderResult.order_id}</strong>
            </p>

            <h2>Total: ₹{orderResult.total}</h2>

            <p>
              Status: <strong>{orderResult.status}</strong>
            </p>

            {orderResult.status === "confirmed" && (
              <>
                <button
                  className="search-button"
                  onClick={trackOrder}
                  disabled={trackingOrder}
                >
                  {trackingOrder
                    ? "Loading..."
                    : "Track My Order 📦"}
                </button>

                <button
                  className="search-button"
                  onClick={cancelOrder}
                  disabled={cancellingOrder}
                >
                  {cancellingOrder
                    ? "Cancelling..."
                    : "Cancel Order"}
                </button>
              </>
            )}

            {trackedOrder && (
              <div>
                <h3>Order Tracking Details</h3>
                <p>Order ID: {trackedOrder.order_id}</p>
                <p>Status: {trackedOrder.status}</p>
                <p>Total: ₹{trackedOrder.total}</p>
              </div>
            )}

          </div>

        </section>
      )}

      {/* SEARCH RESULTS */}
      {results.length > 0 && (
        <section className="results-section">

          <h2>Delicious dishes for you 🍴</h2>

          <div className="results-grid">

            {results.map((dish) => (
              <div
                className="dish-card"
                key={dish.id}
              >

                <div className="dish-emoji">
                  {getDishEmoji(dish.name)}
                </div>

                <h3>{dish.name}</h3>

                <p>₹{dish.price}</p>
                <p>{dish.veg_type}</p>
                <p>⭐ {dish.rating}</p>

                <button
                  className="search-button"
                  onClick={() => addToCart(dish)}
                  disabled={
                    tokenLoading ||
                    !accessToken ||
                    updatingDish !== ""
                  }
                >
                  {updatingDish === dish.id
                    ? "Adding..."
                    : "Add to Cart 🛒"}
                </button>

              </div>
            ))}

          </div>

        </section>
      )}

      {/* FEATURES */}
      <section className="features">

        <h2>How Twiggy Genie works</h2>

        <div className="feature-grid">

          <div>
            🔎
            <h3>Discover</h3>
            <p>Find dishes that match your cravings.</p>
          </div>

          <div>
            🛒
            <h3>Build your cart</h3>
            <p>Add and manage your favourite meals.</p>
          </div>

          <div>
            ✨
            <h3>Order with AI</h3>
            <p>Preview and confirm your order.</p>
          </div>

        </div>

      </section>

    </div>
  );
}

export default App;