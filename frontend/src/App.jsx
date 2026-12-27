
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
  const [city, setCity] = useState("Bengaluru");
  const [diet, setDiet] = useState("veg");

  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [accessToken, setAccessToken] = useState("");
  const [tokenLoading, setTokenLoading] = useState(true);

  const [cartMessage, setCartMessage] = useState("");
  const [cart, setCart] = useState([]);
  const [cartLoadingId, setCartLoadingId] = useState("");

  const [orderPreview, setOrderPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const [orderResult, setOrderResult] = useState(null);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [confirmHighValue, setConfirmHighValue] = useState(false);

  const [trackedOrder, setTrackedOrder] = useState(null);
  const [trackingOrder, setTrackingOrder] = useState(false);
  const [cancellingOrder, setCancellingOrder] = useState(false);

  // 1. Generate access token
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
          throw new Error(
            typeof data.detail === "string"
              ? data.detail
              : JSON.stringify(data.detail || data)
          );
        }

        const token = data.access_token || data.token;

        if (!token) {
          throw new Error("Access token not received.");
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

  // 2. Search food
  const searchFood = async () => {
    if (!query.trim()) {
      setError("Please enter a dish name.");
      return;
    }

    setLoading(true);
    setError("");
    setResults([]);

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
        throw new Error(data.detail || "Food search failed.");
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

  // 3. Fetch cart
  const fetchCart = async () => {
    if (!accessToken) return;

    try {
      const response = await fetch(`${API}/cart`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : JSON.stringify(data.detail || data)
        );
      }

      setCart(data.items || []);
      setCartMessage("");
    } catch (err) {
      setCartMessage(err.message);
    }
  };

  // 4. Add dish to cart
  const addToCart = async (dish) => {
    if (!accessToken) {
      setCartMessage("Please wait. Preparing your account...");
      return;
    }

    setCartLoadingId(dish.id);
    setCartMessage("");
    setOrderPreview(null);
    setError("");

    try {
      const response = await fetch(`${API}/cart/items`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          dish_id: dish.id,
          quantity: 1,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : JSON.stringify(data.detail || data)
        );
      }

      setCartMessage(`${dish.name} added to cart! 🛒`);
      await fetchCart();
    } catch (err) {
      setCartMessage(err.message);
    } finally {
      setCartLoadingId("");
    }
  };

  // 5. Calculate cart total
  const cartTotal = cart.reduce(
    (total, item) =>
      total +
      Number(item.price || 0) * Number(item.quantity || 0),
    0
  );

  // 6. Preview order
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
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({}),
      });

      const data = await response.json();

      if (!response.ok) {
        const message =
          typeof data.detail === "string"
            ? data.detail
            : JSON.stringify(data.detail || data);

        throw new Error(message || "Order preview failed.");
      }

      setOrderPreview(data);
      setConfirmHighValue(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setPreviewLoading(false);
    }
  };

  // 7. Place order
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
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          confirmation_id: orderPreview.confirmation_id,
          confirm_over_2000: confirmHighValue,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        const message =
          typeof data.detail === "string"
            ? data.detail
            : JSON.stringify(data.detail || data);

        throw new Error(message || "Unable to place order.");
      }

      setOrderResult(data.order);
      setOrderPreview(null);
      setTrackedOrder(null);
      setConfirmHighValue(false);
      setCart([]);
      setCartMessage(data.message || "Order placed successfully! 🎉");
    } catch (err) {
      setError(err.message);
    } finally {
      setPlacingOrder(false);
    }
  };

  // 8. Track order
  const trackOrder = async () => {
    if (!orderResult?.order_id) return;

    setTrackingOrder(true);
    setError("");
    setTrackedOrder(null);

    try {
      const response = await fetch(
        `${API}/orders/${orderResult.order_id}`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Order tracking failed.");
      }

      setTrackedOrder(data.order);
    } catch (err) {
      setError(err.message);
    } finally {
      setTrackingOrder(false);
    }
  };

  // 9. Cancel order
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
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Order cancellation failed.");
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

  return (
    <div className="app">

      {/* Navbar */}
      <nav className="navbar">
        <h2>🍽️ Twiggy Genie</h2>
        <span>AI Food Ordering Assistant</span>
      </nav>

      {/* Hero */}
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
              Your city
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
              />
            </label>

            <label>
              Food preference
              <select
                value={diet}
                onChange={(e) => setDiet(e.target.value)}
              >
                <option value="veg">Vegetarian</option>
                <option value="nonveg">Non-Vegetarian</option>
                <option value="jain">Jain</option>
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

      {/* Messages */}
      {tokenLoading && (
        <p>Preparing your account...</p>
      )}

      {error && (
        <p className="error-message">{error}</p>
      )}

      {cartMessage && (
        <p className="cart-message">{cartMessage}</p>
      )}

      {/* Shopping Cart */}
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
          <div className="results-grid">

            {cart.map((item, index) => (
              <div
                className="dish-card"
                key={item.dish_id || item.id || index}
              >
                <div className="dish-emoji">
                  {getDishEmoji(item.name || item.dish_name)}
                </div>

                <h3>{item.name || item.dish_name}</h3>

                <p>Quantity: {item.quantity}</p>
                <p>Price: ₹{item.price}</p>

                <p>
                  Subtotal: ₹
                  {Number(item.price) * Number(item.quantity)}
                </p>
              </div>
            ))}

            <div className="dish-card">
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

          </div>
        )}

      </section>

      {/* Order Preview */}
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
                <p>
                  ₹
                  {Number(item.price) * Number(item.quantity)}
                </p>
              </div>
            ))}

            <h2>Total: ₹{orderPreview.total}</h2>

            <p>Order preview generated successfully!</p>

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

      {/* Order Confirmation */}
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

      {/* Food Search Results */}
      {results.length > 0 && (
        <section className="results-section">

          <h2>Delicious dishes for you 🍴</h2>

          <div className="results-grid">

            {results.map((dish) => (
              <div className="dish-card" key={dish.id}>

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
                    cartLoadingId === dish.id
                  }
                >
                  {cartLoadingId === dish.id
                    ? "Adding..."
                    : "Add to Cart 🛒"}
                </button>

              </div>
            ))}

          </div>

        </section>
      )}

      {/* Features */}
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
            <p>Add your favourite meals.</p>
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
