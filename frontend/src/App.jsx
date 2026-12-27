import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./App.css";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
const PAGE_SIZE = 12;
const CHAT_PAGE_SIZE = 12;

const DEMO_PROFILE = {
  name: "Twiggy Genie User",
  email: "demo@twiggygenie.app"
};

// ==========================================
// HELPERS
// ==========================================

function getDishEmoji(name = "") {
  const dish = String(name).toLowerCase();

  if (dish.includes("dosa") || dish.includes("idli")) return "🥞";
  if (dish.includes("biryani") || dish.includes("rice") || dish.includes("pulao")) return "🍚";
  if (dish.includes("pizza")) return "🍕";
  if (dish.includes("burger")) return "🍔";
  if (dish.includes("sandwich")) return "🥪";
  if (dish.includes("cake") || dish.includes("pastry") || dish.includes("sweet")) return "🍰";
  if (dish.includes("ice cream")) return "🍨";
  if (dish.includes("noodle") || dish.includes("pasta")) return "🍜";
  if (dish.includes("chicken") || dish.includes("fish") || dish.includes("egg")) return "🍗";
  if (dish.includes("chaat") || dish.includes("samosa")) return "🥙";
  if (dish.includes("coffee") || dish.includes("tea")) return "☕";

  return "🍽️";
}

function formatMoney(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function dishId(dish) {
  return dish?.dish_id ?? dish?.id ?? dish?.DISH_ID ?? "";
}

function dishName(dish) {
  return dish?.name ?? dish?.dish_name ?? dish?.title ?? "Food item";
}

function dishPrice(dish) {
  return Number(dish?.price ?? dish?.unit_price ?? dish?.display_price ?? 0);
}

function cartItemId(item) {
  return item?.dish_id ?? item?.id ?? item?.dish?.dish_id ?? "";
}

function cartItemName(item) {
  return item?.name ?? item?.dish_name ?? item?.dish?.name ?? "Food item";
}

function cartItemPrice(item) {
  return Number(item?.price ?? item?.unit_price ?? item?.dish?.price ?? 0);
}

function cartItemQuantity(item) {
  return Number(item?.quantity ?? item?.qty ?? 1);
}

function unwrapList(data) {
  if (Array.isArray(data)) return data;

  for (const key of ["dishes", "items", "results", "data"]) {
    if (Array.isArray(data?.[key])) return data[key];
  }

  return [];
}

function normalizeCart(data) {
  if (Array.isArray(data)) return data;

  for (const key of ["items", "cart_items", "dishes"]) {
    if (Array.isArray(data?.[key])) return data[key];
  }

  if (Array.isArray(data?.cart?.items)) return data.cart.items;

  return [];
}

function normalizeOrderResponse(data) {
  const order =
    data?.order ||
    data?.data?.order ||
    data?.data ||
    data ||
    {};

  return {
    ...order,
    order_id:
      order.order_id ||
      order.orderId ||
      data?.order_id ||
      data?.orderId ||
      "",
    status:
      order.status ||
      order.order_status ||
      data?.status ||
      data?.order_status ||
      "Status unavailable",
    total: order.total ?? data?.total,
    message: data?.message || order.message || ""
  };
}

function isCancelledStatus(status) {
  const normalized = String(status || "").trim().toLowerCase();

  return [
    "cancelled",
    "canceled",
    "cancel",
    "cancellation",
    "order cancelled",
    "order canceled"
  ].includes(normalized);
}

// ==========================================
// MAIN APP
// ==========================================

function App() {
  const [token, setToken] = useState("");
  const [authLoading, setAuthLoading] = useState(true);

  const [query, setQuery] = useState("");
  const [diet, setDiet] = useState("any");

  const [dishes, setDishes] = useState([]);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const [cart, setCart] = useState([]);
  const [cartLoading, setCartLoading] = useState(false);
  const [busyId, setBusyId] = useState("");

  const [preview, setPreview] = useState(null);
  const [orderResult, setOrderResult] = useState(null);
  const [tracking, setTracking] = useState(null);
  const [orderIdInput, setOrderIdInput] = useState("");

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);

  const [chatMessages, setChatMessages] = useState([
    {
      id: 1,
      role: "bot",
      text: "Hi! I'm Twiggy Genie 🍊 Tell me what you'd like to eat. For example, '2 dosa' or 'show paneer'."
    }
  ]);

  const [chatChoices, setChatChoices] = useState([]);
  const [chatPending, setChatPending] = useState(null);
  const [chatOrderConfirmation, setChatOrderConfirmation] = useState(false);
  const [cancelMode, setCancelMode] = useState(false);

  const chatEndRef = useRef(null);

  // ========================================
  // CHAT MESSAGE
  // ========================================

  const addChatMessage = useCallback((role, text) => {
    setChatMessages(previous => [
      ...previous,
      {
        id: `${Date.now()}-${Math.random()}`,
        role,
        text
      }
    ]);
  }, []);

  // ========================================
  // LOAD CART
  // ========================================

  const loadCart = useCallback(async activeToken => {
    if (!activeToken) return;

    setCartLoading(true);

    try {
      const data = await request(
        "/cart",
        { method: "GET" },
        activeToken
      );

      setCart(normalizeCart(data));
    } catch (err) {
      setError(err.message);
    } finally {
      setCartLoading(false);
    }
  }, []);

  // ========================================
  // AUTHENTICATION
  // ========================================

  useEffect(() => {
    let active = true;

    async function initialize() {
      try {
        const data = await request("/api/eval/token", {
          method: "POST",
          body: JSON.stringify(DEMO_PROFILE)
        });

        const newToken = data?.access_token || data?.token;

        if (!newToken) {
          throw new Error("The server did not return an access token.");
        }

        if (!active) return;

        setToken(newToken);
        await loadCart(newToken);

      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setAuthLoading(false);
      }
    }

    initialize();

    return () => {
      active = false;
    };
  }, [loadCart]);

  // ========================================
  // CHAT AUTO SCROLL
  // ========================================

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end"
    });
  }, [chatMessages, chatChoices, chatBusy]);

  // ========================================
  // TOTAL
  // ========================================

  const total = useMemo(() => {
    return cart.reduce(
      (sum, item) =>
        sum + cartItemPrice(item) * cartItemQuantity(item),
      0
    );
  }, [cart]);

  const basketCount = useMemo(() => {
    return cart.reduce(
      (sum, item) => sum + cartItemQuantity(item),
      0
    );
  }, [cart]);

  // ========================================
  // NAVIGATION
  // ========================================

  const scrollToSection = id => {
    document.getElementById(id)?.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  };

  // ========================================
  // SEARCH DISHES
  // ========================================

  const searchDishes = async (
    searchText = query,
    selectedDiet = diet
  ) => {
    const clean = searchText.trim();

    if (!clean) {
      setError("Please enter a dish name to search.");
      return;
    }

    setError("");
    setMessage("");
    setSearchLoading(true);
    setSearched(true);
    setVisibleCount(PAGE_SIZE);
    setDishes([]);

    try {
      const params = new URLSearchParams({
        query: clean,
        veg_type: selectedDiet
      });

      const data = await request(
        `/dishes/search?${params.toString()}`
      );

      const list = unwrapList(data);
      setDishes(list);

      if (!list.length) {
        setMessage(`No matching dishes found for "${clean}". Try another dish name.`);
      }

    } catch (err) {
      setError(err.message);
    } finally {
      setSearchLoading(false);
    }
  };

  // ========================================
  // ADD TO CART
  // ========================================

  const addToCart = async (dish, quantity = 1) => {
    const id = dishId(dish);

    if (!id) {
      setError("This dish is missing its dish ID.");
      return;
    }

    setBusyId(String(id));
    setError("");
    setMessage("");

    try {
      await request(
        "/cart/items",
        {
          method: "POST",
          body: JSON.stringify({
            dish_id: id,
            quantity
          })
        },
        token
      );

      await loadCart(token);

      setPreview(null);
      setOrderResult(null);
      setTracking(null);

      setMessage(`${dishName(dish)} added to your food basket successfully!`);

      setTimeout(() => {
        scrollToSection("basket");
      }, 200);

    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId("");
    }
  };

  // ========================================
  // UPDATE QUANTITY
  // ========================================

  const updateQuantity = async (item, nextQuantity) => {
    const id = cartItemId(item);

    if (!id) return;

    if (nextQuantity <= 0) {
      await removeFromCart(item);
      return;
    }

    setBusyId(String(id));
    setError("");
    setMessage("");

    try {
      await request(
        `/cart/items/${encodeURIComponent(id)}`,
        {
          method: "PUT",
          body: JSON.stringify({
            quantity: nextQuantity
          })
        },
        token
      );

      await loadCart(token);
      setPreview(null);

    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId("");
    }
  };

  // ========================================
  // REMOVE ITEM
  // ========================================

  const removeFromCart = async item => {
    const id = cartItemId(item);

    if (!id) return;

    setBusyId(String(id));
    setError("");
    setMessage("");

    try {
      await request(
        `/cart/items/${encodeURIComponent(id)}`,
        { method: "DELETE" },
        token
      );

      await loadCart(token);
      setPreview(null);

      setMessage(`${cartItemName(item)} removed from your food basket.`);

    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId("");
    }
  };

  // ========================================
  // CLEAR BASKET
  // ========================================

  const clearBasket = async () => {
    setError("");
    setMessage("");

    try {
      await request(
        "/cart",
        { method: "DELETE" },
        token
      );

      await loadCart(token);
      setPreview(null);

      setMessage("Your food basket is now empty.");

    } catch (err) {
      setError(err.message);
    }
  };

  // ========================================
  // ORDER PREVIEW
  // ========================================

  const createPreview = async () => {
    if (!cart.length) {
      setError("Your food basket is empty. Add a dish before checkout.");
      return;
    }

    setError("");
    setMessage("");

    try {
      const data = await request(
        "/orders/preview",
        {
          method: "POST",
          body: JSON.stringify({})
        },
        token
      );

      setPreview(data);
      setOrderResult(null);
      setTracking(null);
      setChatOrderConfirmation(false);

      setTimeout(() => scrollToSection("checkout"), 150);

    } catch (err) {
      setError(err.message);
    }
  };

  // ========================================
  // PLACE ORDER
  // ========================================

  const placeOrder = async (confirmOver2000 = false) => {
    if (!preview?.confirmation_id) {
      setError("Please generate an order preview first.");
      return null;
    }

    setError("");
    setMessage("");

    try {
      const data = await request(
        "/orders",
        {
          method: "POST",
          body: JSON.stringify({
            confirmation_id: preview.confirmation_id,
            confirm_over_2000: confirmOver2000
          })
        },
        token
      );

      const confirmedOrder = normalizeOrderResponse(data);

      if (!confirmedOrder.order_id) {
        throw new Error("Order response did not contain an Order ID.");
      }

      setOrderResult(confirmedOrder);
      setTracking(confirmedOrder);
      setOrderIdInput(confirmedOrder.order_id);

      setPreview(null);
      setChatOrderConfirmation(false);

      await loadCart(token);

      setMessage(`Your order has been placed successfully! Order ID: ${confirmedOrder.order_id}`);

      setTimeout(() => scrollToSection("checkout"), 200);

      return confirmedOrder;

    } catch (err) {
      setError(err.message);
      return null;
    }
  };

  // ========================================
  // TRACK ORDER
  // ========================================

  const trackOrder = async (
    id = orderIdInput || orderResult?.order_id
  ) => {
    const cleanId = String(id || "").trim().toUpperCase();

    if (!cleanId) {
      setError("Enter your Order ID to track your order.");
      return null;
    }

    setError("");
    setMessage("");

    try {
      const data = await request(
        `/orders/${encodeURIComponent(cleanId)}`,
        { method: "GET" },
        token
      );

      const details = normalizeOrderResponse(data);

      if (!details.order_id) {
        details.order_id = cleanId;
      }

      setTracking(details);
      setOrderIdInput(details.order_id);

      setOrderResult(previous => {
        if (previous?.order_id === cleanId) {
          return {
            ...previous,
            ...details
          };
        }

        return previous;
      });

      setMessage(
        isCancelledStatus(details.status)
          ? "This order has been cancelled."
          : "Latest order details loaded successfully."
      );

      setTimeout(() => scrollToSection("checkout"), 150);

      return details;

    } catch (err) {
      setError(err.message);
      return null;
    }
  };

  // ========================================
  // CANCEL ORDER
  // ========================================

  const cancelOrder = async (id = orderIdInput) => {
    const cleanId = String(id || "").trim().toUpperCase();

    if (!/^TG-[A-Z0-9-]+$/.test(cleanId)) {
      setError("Please enter a valid Order ID, for example TG-1234ABCD.");
      return null;
    }

    setError("");
    setMessage("");

    try {
      const data = await request(
        `/orders/${encodeURIComponent(cleanId)}/cancel`,
        { method: "POST" },
        token
      );

      const details = normalizeOrderResponse(data);

      if (!details.order_id) {
        details.order_id = cleanId;
      }

      // Successful cancellation response means cancelled.
      // Prefer the backend status when it is provided.
      const cancelledOrder = {
        ...details,
        order_id: cleanId,
        status: details.status === "Status unavailable"
          ? "cancelled"
          : details.status
      };

      setTracking(cancelledOrder);
      setOrderIdInput(cleanId);

      // Update the confirmation card if this is the currently shown order.
      setOrderResult(previous => {
        if (previous?.order_id === cleanId) {
          return {
            ...previous,
            ...cancelledOrder,
            status: cancelledOrder.status
          };
        }

        return previous;
      });

      setMessage(
        isCancelledStatus(cancelledOrder.status)
          ? `Your order has been cancelled successfully! Order ID: ${cleanId}`
          : (data?.message || "Cancellation request completed.")
      );

      setCancelMode(false);

      return cancelledOrder;

    } catch (err) {
      setError(err.message);
      return null;
    }
  };

  // ========================================
  // CHAT SEARCH AND COMMANDS
  // ========================================

  const startChatSearch = async text => {
    const original = text.trim();

    if (!original) return;

    addChatMessage("user", original);

    setChatInput("");
    setChatBusy(true);
    setChatChoices([]);
    setChatPending(null);

    setError("");
    setMessage("");

    const lower = original.toLowerCase();

    // CANCEL COMMAND
    if (
      lower.includes("cancel") ||
      lower.includes("cancellation")
    ) {
      setCancelMode(true);

      addChatMessage(
        "bot",
        "Sure! Please enter the Order ID you want to cancel. Example: TG-1234ABCD"
      );

      setChatBusy(false);
      return;
    }

    // TRACK COMMAND
    if (
      lower.includes("track") ||
      lower.includes("where is my order") ||
      lower.includes("order status")
    ) {
      const match = original.match(/TG-[A-Z0-9-]+/i);
      const id = match?.[0] || orderResult?.order_id;

      if (id) {
        const details = await trackOrder(id);

        if (details) {
          addChatMessage(
            "bot",
            `Your order details:\nOrder ID: ${details.order_id}\nStatus: ${details.status}\nTotal: ${formatMoney(details.total)}`
          );
        } else {
          addChatMessage(
            "bot",
            "I could not retrieve your order. Please check the Order ID."
          );
        }

      } else {
        setCancelMode(false);

        addChatMessage(
          "bot",
          "Please enter your Order ID (TG-...) in the Order Support section to track your order."
        );

        setTimeout(() => scrollToSection("checkout"), 150);
      }

      setChatBusy(false);
      return;
    }

    // QUANTITY
    const quantityMatch = lower.match(/\b(\d+)\b/);

    const quantity = Math.min(
      50,
      Math.max(1, Number(quantityMatch?.[1] || 1))
    );

    // CLEAN SEARCH TERM
    const searchTerm = original
      .replace(/\b\d+\b/g, " ")
      .replace(
        /\b(please|pls|i want|i need|i would like|order|buy|add|show me|show|some|one|a|an|the|to|me|for|of|my|dishes|dish|food|options|option|menu|items|item)\b/gi,
        " "
      )
      .replace(/\s+/g, " ")
      .trim();

    if (!searchTerm) {
      addChatMessage(
        "bot",
        "Please tell me the name of the dish you want to order."
      );

      setChatBusy(false);
      return;
    }

    try {
      const params = new URLSearchParams({
        query: searchTerm,
        veg_type: "any"
      });

      const data = await request(
        `/dishes/search?${params.toString()}`
      );

      const list = unwrapList(data);

      if (!list.length) {
        addChatMessage(
          "bot",
          `Sorry! I couldn't find "${searchTerm}" in the available menu. Please try another dish name.`
        );

      } else {
        setChatPending({
          quantity,
          searchTerm,
          allDishes: list
        });

        setChatChoices(list.slice(0, CHAT_PAGE_SIZE));

        addChatMessage(
          "bot",
          `I found ${list.length} matching dishes for ${quantity} ${searchTerm}. Please select the dish you want.`
        );
      }

    } catch (err) {
      addChatMessage("bot", err.message);

    } finally {
      setChatBusy(false);
    }
  };

  // ========================================
  // SHOW MORE CHAT OPTIONS
  // ========================================

  const showMoreChatChoices = () => {
    if (!chatPending?.allDishes) return;

    setChatChoices(
      chatPending.allDishes.slice(0, chatChoices.length + CHAT_PAGE_SIZE)
    );
  };

  // ========================================
  // SELECT CHAT DISH
  // ========================================

  const chooseChatDish = async dish => {
    const quantity = chatPending?.quantity || 1;
    const id = dishId(dish);

    if (!id) {
      addChatMessage("bot", "This dish does not have a valid dish ID.");
      return;
    }

    if (!token) {
      addChatMessage("bot", "Please wait while I connect to the server.");
      return;
    }

    setChatBusy(true);
    setChatChoices([]);
    setError("");

    try {
      const currentCartData = await request(
        "/cart",
        { method: "GET" },
        token
      );

      const currentCart = normalizeCart(currentCartData);

      if (currentCart.length > 0) {
        addChatMessage(
          "bot",
          "Your food basket already contains items. Please complete or clear your existing basket before placing a separate chat order."
        );

        setTimeout(() => scrollToSection("basket"), 150);
        return;
      }

      // ADD SELECTED DISH
      await request(
        "/cart/items",
        {
          method: "POST",
          body: JSON.stringify({
            dish_id: id,
            quantity
          })
        },
        token
      );

      await loadCart(token);

      addChatMessage(
        "bot",
        `${quantity} × ${dishName(dish)} selected. Preparing your order preview...`
      );

      // CREATE PREVIEW
      const previewData = await request(
        "/orders/preview",
        {
          method: "POST",
          body: JSON.stringify({})
        },
        token
      );

      setPreview(previewData);

      const amount = Number(
        previewData?.total ??
        previewData?.subtotal ??
        0
      );

      if (amount > 2000) {
        setChatOrderConfirmation(true);

        addChatMessage(
          "bot",
          `Your selected order total is ${formatMoney(amount)}. Please confirm before I place this order.`
        );

        setTimeout(() => scrollToSection("chat"), 150);
        return;
      }

      // AUTOMATIC ORDER PLACEMENT
      const placed = await request(
        "/orders",
        {
          method: "POST",
          body: JSON.stringify({
            confirmation_id: previewData.confirmation_id,
            confirm_over_2000: false
          })
        },
        token
      );

      const confirmedOrder = normalizeOrderResponse(placed);

      if (!confirmedOrder.order_id) {
        throw new Error("The order response did not contain an Order ID.");
      }

      setOrderResult(confirmedOrder);
      setTracking(confirmedOrder);
      setOrderIdInput(confirmedOrder.order_id);

      setPreview(null);
      setChatOrderConfirmation(false);

      await loadCart(token);

      addChatMessage(
        "bot",
        `🎉 Your order is confirmed!\n\nDish: ${dishName(dish)}\nQuantity: ${quantity}\nTotal: ${formatMoney(confirmedOrder.total || amount)}\nOrder ID: ${confirmedOrder.order_id}\nStatus: ${confirmedOrder.status}`
      );

      setTimeout(() => scrollToSection("checkout"), 200);

    } catch (err) {
      setError(err.message);

      addChatMessage(
        "bot",
        `I couldn't complete your order: ${err.message}`
      );

    } finally {
      setChatBusy(false);
    }
  };

  // ========================================
  // CONFIRM CHAT ORDER ABOVE ₹2000
  // ========================================

  const confirmChatOrder = async () => {
    setChatBusy(true);

    const placed = await placeOrder(true);

    if (placed) {
      addChatMessage(
        "bot",
        `🎉 Your order is confirmed!\nOrder ID: ${placed.order_id}\nStatus: ${placed.status}`
      );
    } else {
      addChatMessage(
        "bot",
        "I couldn't place your order. Please check the error message and try again."
      );
    }

    setChatBusy(false);
  };

  // ========================================
  // CHAT SUBMIT
  // ========================================

  const submitChat = () => {
    if (!chatInput.trim() || chatBusy) return;

    if (cancelMode) {
      const id = chatInput.trim();

      addChatMessage("user", id);
      setChatInput("");
      setChatBusy(true);

      (async () => {
        const result = await cancelOrder(id);

        if (result) {
          addChatMessage(
            "bot",
            `❌ Your order cancellation request completed!\nOrder ID: ${result.order_id}\nStatus: ${result.status}`
          );
        } else {
          addChatMessage(
            "bot",
            "I couldn't cancel this order. Please check the error message and Order ID."
          );
        }

        setChatBusy(false);
      })();

      return;
    }

    startChatSearch(chatInput);
  };

  // ========================================
  // PREVIEW DATA
  // ========================================

  const previewItems = preview?.items || preview?.order_items || [];

  const previewTotal = Number(
    preview?.total ??
    preview?.subtotal ??
    preview?.grand_total ??
    preview?.total_amount ??
    total
  );

  // ========================================
  // RENDER
  // ========================================

  return (
    <div className="app">

      {/* NAVBAR */}

      <nav className="navbar">
        <a className="brand" href="#home">
          <span className="brand-icon"></span>
          Twiggy Genie
        </a>

        <span className="nav-caption">
          AI Food Ordering Assistant
        </span>

        <div className="nav-actions">
          <a className="nav-chat" href="#chat">
            Chat with Genie
          </a>

          <button
            className="nav-cart"
            onClick={() => scrollToSection("basket")}
          >
            Your Food Basket 🍱 ({basketCount})
          </button>
        </div>
      </nav>

      <main>

        {/* HERO */}

        <section className="hero" id="home">

          <div className="hero-content">

            <span className="tag">
              YOUR AI FOOD COMPANION
            </span>

            <h1>
              Craving something <span>delicious?</span>
            </h1>

            <p>
              Discover dishes from the Twiggy Genie menu and order your
              favourites with a simple search or a conversation.
            </p>

            <form
              className="search-box"
              onSubmit={event => {
                event.preventDefault();
                searchDishes();
              }}
            >
              <span className="search-icon">⌕</span>

              <input
                value={query}
                onChange={event => setQuery(event.target.value)}
                placeholder="Search dosa, paneer, biryani..."
                aria-label="Search dishes"
              />

              <button
                className="primary-button"
                type="submit"
                disabled={searchLoading || authLoading}
              >
                {searchLoading ? "Searching..." : "Search"}
              </button>
            </form>

            <div className="preferences">
              <label htmlFor="diet">Food preference</label>

              <select
                id="diet"
                value={diet}
                onChange={event => setDiet(event.target.value)}
              >
                <option value="any">All food</option>
                <option value="veg">Vegetarian</option>
                <option value="nonveg">Non-vegetarian</option>
              </select>
            </div>

            <p className="small-status">
              {authLoading
                ? "Connecting to Twiggy Genie..."
                : "Search the menu and add dishes to your food basket."}
            </p>

          </div>

          <div className="food-art">
            <div className="food-glow" />
            <div className="food-circle">🥘</div>
            <span className="food-float food-float-one">🍕</span>
            <span className="food-float food-float-two">🥗</span>

            <h3>Good food. Smart choices.</h3>
            <p>Discover • Choose • Enjoy</p>
          </div>

        </section>

        {/* GLOBAL MESSAGES */}

        {error && (
          <div className="error-message" role="alert">
            {error}
            <button
              className="message-close"
              onClick={() => setError("")}
              aria-label="Close error"
            >
              ×
            </button>
          </div>
        )}

        {message && (
          <div className="cart-message" role="status">
            {message}
            <button
              className="message-close"
              onClick={() => setMessage("")}
              aria-label="Close message"
            >
              ×
            </button>
          </div>
        )}

        {/* SEARCH RESULTS */}

        <section className="results-section" id="results">

          <div className="section-heading">
            <div>
              <span className="eyebrow">FRESH FROM THE MENU</span>

              <h2>
                {searched ? "Your search results" : "Find your favourite food"}
              </h2>

              <p>
                {searched
                  ? `${dishes.length} matching dish(es) found`
                  : "Search for a dish to explore available options."}
              </p>
            </div>

            {searched && (
              <button
                className="outline-button"
                onClick={() => {
                  setDishes([]);
                  setSearched(false);
                  setQuery("");
                  setMessage("");
                  setError("");
                }}
              >
                Clear results
              </button>
            )}
          </div>

          {searchLoading ? (
            <div className="empty-cart">
              <span>🍳</span>
              <h3>Finding delicious options...</h3>
            </div>
          ) : searched && dishes.length > 0 ? (
            <>
              <div className="results-grid">
                {dishes.slice(0, visibleCount).map((dish, index) => {
                  const id = dishId(dish);

                  return (
                    <article className="dish-card" key={id || index}>
                      <div className="dish-emoji">
                        {getDishEmoji(dishName(dish))}
                      </div>

                      <div className="dish-card-info">
                        <span className="dish-category">
                          {String(
                            dish.veg_type || dish.category || "MENU ITEM"
                          ).toUpperCase()}
                        </span>

                        <h3>{dishName(dish)}</h3>
                        <h4>{formatMoney(dishPrice(dish))}</h4>

                        <p>
                          {dish.restaurant_name ||
                            dish.restaurant ||
                            "Twiggy Genie Restaurant"}
                        </p>

                        {dish.city && <p>📍 {dish.city}</p>}
                        {dish.cuisine && <p>{dish.cuisine}</p>}
                        {dish.rating != null && <p>⭐ {dish.rating}</p>}

                        {dish.restaurant_is_open != null && (
                          <p className={dish.restaurant_is_open ? "open" : "closed"}>
                            {dish.restaurant_is_open
                              ? "● Open"
                              : "● Currently closed"}
                          </p>
                        )}
                      </div>

                      <button
                        className="card-button"
                        disabled={
                          busyId === String(id) ||
                          authLoading ||
                          !dish.restaurant_is_open
                        }
                        onClick={() => addToCart(dish)}
                      >
                        {busyId === String(id)
                          ? "Adding..."
                          : !dish.restaurant_is_open
                            ? "Restaurant Closed"
                            : "Add to Basket"}
                      </button>
                    </article>
                  );
                })}
              </div>

              {visibleCount < dishes.length && (
                <button
                  className="load-more-button"
                  onClick={() => setVisibleCount(count => count + PAGE_SIZE)}
                >
                  Load More Dishes
                </button>
              )}
            </>
          ) : searched ? (
            <div className="empty-cart">
              <span>🔎</span>
              <h3>No dishes found</h3>
              <p>Try another dish name or change your food preference.</p>
            </div>
          ) : (
            <div className="empty-cart">
              <span>🍽️</span>
              <h3>Your next favourite dish is waiting</h3>
              <p>Use the search above to explore the available menu.</p>
            </div>
          )}

        </section>

        {/* CHAT SECTION */}

        <section className="chat-section" id="chat">

          <div className="chat-heading">
            <span className="eyebrow">ORDER THROUGH A CONVERSATION</span>
            <h2>Meet Twiggy Genie </h2>
            <p>
              Say what you're craving. Choose from real menu results
              and let Genie help with your order.
            </p>
          </div>

          <div className="chat-window">

            <div className="chat-topbar">
              <div className="chat-avatar"></div>

              <div>
                <strong>Twiggy Genie</strong>
                <small>Your food ordering assistant</small>
              </div>

              <span className="chat-online">● Online</span>
            </div>

            <div className="chat-messages">

              {chatMessages.map(item => (
                <div
                  key={item.id}
                  className={`chat-message ${
                    item.role === "user" ? "user-message" : "bot-message"
                  }`}
                >
                  {item.text}
                </div>
              ))}

              {/* CHAT DISH OPTIONS */}

              {chatChoices.length > 0 && (
                <div className="chat-choice-list">

                  {chatChoices.map((dish, index) => {
                    const id = dishId(dish);

                    return (
                      <button
                        className="chat-choice"
                        key={id || index}
                        disabled={chatBusy || !dish.restaurant_is_open}
                        onClick={() => chooseChatDish(dish)}
                      >
                        <span className="chat-choice-emoji">
                          {getDishEmoji(dishName(dish))}
                        </span>

                        <span className="chat-choice-info">
                          <strong>{dishName(dish)}</strong>

                          <small>
                            {formatMoney(dishPrice(dish))}
                            {" · "}
                            {dish.restaurant_name || dish.restaurant || "Available menu"}
                            {dish.city ? ` · ${dish.city}` : ""}
                          </small>
                        </span>

                        <span className="chat-choice-arrow">
                          {dish.restaurant_is_open === false
                            ? "CLOSED"
                            : "SELECT ›"}
                        </span>
                      </button>
                    );
                  })}

                  {chatPending?.allDishes?.length > chatChoices.length && (
                    <button
                      className="load-more-button"
                      onClick={showMoreChatChoices}
                      disabled={chatBusy}
                    >
                      Show More Options
                    </button>
                  )}

                </div>
              )}

              {/* HIGH VALUE ORDER CONFIRMATION */}

              {chatOrderConfirmation && (
                <div className="chat-confirm-panel">
                  <strong>Confirm your order</strong>

                  <p>
                    Order total: {formatMoney(previewTotal)}.
                    This order is above ₹2,000.
                  </p>

                  <button
                    className="primary-button"
                    disabled={chatBusy}
                    onClick={confirmChatOrder}
                  >
                    Confirm & Place Order
                  </button>

                  <button
                    className="outline-button"
                    disabled={chatBusy}
                    onClick={() => {
                      setChatOrderConfirmation(false);
                      setPreview(null);
                      addChatMessage(
                        "bot",
                        "Order confirmation cancelled. Your basket has not been ordered."
                      );
                    }}
                  >
                    Not now
                  </button>
                </div>
              )}

              {chatBusy && (
                <div className="chat-message bot-message">
                  Genie is working on that...
                </div>
              )}

              <div ref={chatEndRef} />

            </div>

            <form
              className="chat-input-area"
              onSubmit={event => {
                event.preventDefault();
                submitChat();
              }}
            >
              <input
                value={chatInput}
                onChange={event => setChatInput(event.target.value)}
                placeholder={
                  cancelMode
                    ? "Enter your Order ID (TG-...)"
                    : "Try '2 dosa' or 'cancel my order'..."
                }
                aria-label="Chat with Twiggy Genie"
              />

              <button
                className="primary-button chat-send"
                type="submit"
                disabled={chatBusy || !chatInput.trim()}
              >
                Send
              </button>
            </form>

            <p className="chat-hint">
              Examples: "2 dosa" · "show paneer" ·
              "track my order" · "cancel my order"
            </p>

          </div>

        </section>

        {/* FOOD BASKET */}

        <section className="results-section cart-section" id="basket">

          <div className="section-heading">
            <div>
              <span className="eyebrow">YOUR SELECTED FAVOURITES</span>
              <h2>Your Food Basket 🍱</h2>
              <p>
                Review your dishes and update quantities before checkout.
              </p>
            </div>

            {cart.length > 0 && (
              <button
                className="outline-button"
                onClick={clearBasket}
                disabled={cartLoading}
              >
                Clear Basket
              </button>
            )}
          </div>

          {cartLoading ? (
            <div className="empty-cart">
              <h3>Loading your food basket...</h3>
            </div>
          ) : cart.length > 0 ? (
            <>
              <div className="results-grid">
                {cart.map((item, index) => {
                  const id = cartItemId(item);
                  const quantity = cartItemQuantity(item);

                  return (
                    <article className="dish-card" key={id || index}>
                      <div className="dish-emoji">
                        {getDishEmoji(cartItemName(item))}
                      </div>

                      <div className="dish-card-info">
                        <h3>{cartItemName(item)}</h3>
                        <h4>{formatMoney(cartItemPrice(item))}</h4>

                        <p className="subtotal">
                          Subtotal:{" "}
                          {formatMoney(cartItemPrice(item) * quantity)}
                        </p>
                      </div>

                      <div className="quantity-control">
                        <button
                          aria-label="Decrease quantity"
                          disabled={busyId === String(id)}
                          onClick={() => updateQuantity(item, quantity - 1)}
                        >
                          −
                        </button>

                        <strong>{quantity}</strong>

                        <button
                          aria-label="Increase quantity"
                          disabled={busyId === String(id) || quantity >= 50}
                          onClick={() => updateQuantity(item, quantity + 1)}
                        >
                          +
                        </button>
                      </div>

                      <button
                        className="remove-button"
                        disabled={busyId === String(id)}
                        onClick={() => removeFromCart(item)}
                      >
                        Remove Item
                      </button>
                    </article>
                  );
                })}
              </div>

              <div className="cart-summary">
                <div>
                  <h3>Ready to place your order?</h3>
                  <p>
                    Review your basket total and generate a secure order preview.
                  </p>
                </div>

                <div className="summary-total">
                  <span>Basket total</span>
                  <strong>{formatMoney(total)}</strong>

                  <button
                    className="primary-button"
                    onClick={createPreview}
                    disabled={authLoading || cartLoading}
                  >
                    Proceed to Checkout
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="empty-cart">
              <span>🧺</span>
              <h3>Your food basket is empty</h3>
              <p>
                Search for dishes or order through Twiggy Genie chat.
              </p>

              <a className="primary-button inline-button" href="#home">
                Explore Menu
              </a>
            </div>
          )}

        </section>

        {/* CHECKOUT AND ORDER SUPPORT */}

        <section className="results-section" id="checkout">

          {/* ORDER PREVIEW */}

          {preview && (
            <div className="order-panel">
              <span className="eyebrow">FINAL REVIEW</span>
              <h2>Order Preview</h2>
              <p>Please review your order before confirming.</p>

              {preview.restaurant && (
                <p>
                  <strong>Restaurant:</strong> {preview.restaurant}
                </p>
              )}

              {previewItems.map((item, index) => (
                <div
                  className="preview-row"
                  key={item.dish_id || index}
                >
                  <span>
                    {item.name || item.dish_name}
                    {" × "}
                    {item.quantity || 1}
                  </span>

                  <strong>
                    {formatMoney(
                      Number(item.price || 0) *
                      Number(item.quantity || 1)
                    )}
                  </strong>
                </div>
              ))}

              <div className="preview-total">
                <span>Total</span>
                <strong>{formatMoney(previewTotal)}</strong>
              </div>

              {previewTotal > 2000 && (
                <p className="warning-text">
                  Your order exceeds ₹2,000. Additional confirmation is required.
                </p>
              )}

              <div className="order-actions">
                <button
                  className="primary-button"
                  onClick={() => placeOrder(previewTotal > 2000)}
                >
                  {previewTotal > 2000
                    ? "Confirm & Place Order"
                    : "Place Order"}
                </button>

                <button
                  className="outline-button"
                  onClick={() => {
                    setPreview(null);
                    setChatOrderConfirmation(false);
                    scrollToSection("basket");
                  }}
                >
                  Back to Basket
                </button>
              </div>
            </div>
          )}

          {/* ORDER STATUS - PLACED OR CANCELLED */}

          {orderResult && (
            <div
              className={`order-panel ${
                isCancelledStatus(orderResult.status)
                  ? "order-cancelled"
                  : "order-success"
              }`}
            >
              <span className="success-icon">
                {isCancelledStatus(orderResult.status) ? "❌" : "🎉"}
              </span>

              <span className="eyebrow">
                {isCancelledStatus(orderResult.status)
                  ? "ORDER CANCELLED"
                  : "ORDER CONFIRMED"}
              </span>

              <h2>
                {isCancelledStatus(orderResult.status)
                  ? "Your order has been cancelled successfully!"
                  : "Your order has been placed successfully!"}
              </h2>

              <p>
                <strong>Order ID:</strong> {orderResult.order_id}
              </p>

              <p>
                <strong>Status:</strong> {orderResult.status}
              </p>

              {orderResult.total != null && (
                <p>
                  <strong>Total:</strong> {formatMoney(orderResult.total)}
                </p>
              )}

              <div className="order-actions">
                <button
                  className="outline-button"
                  onClick={() => trackOrder(orderResult.order_id)}
                >
                  Track This Order
                </button>

                {!isCancelledStatus(orderResult.status) && (
                  <button
                    className="remove-button cancel-order-button"
                    onClick={() => cancelOrder(orderResult.order_id)}
                  >
                    Cancel This Order
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ORDER SUPPORT */}

          <div className="order-panel tracking-panel">
            <span className="eyebrow">ORDER SUPPORT</span>

            <h2>Track or Cancel an Order</h2>

            <p>Enter the Order ID you received after checkout.</p>

            <input
              className="order-id-input"
              value={orderIdInput}
              onChange={event => setOrderIdInput(event.target.value)}
              placeholder="e.g. TG-1234ABCD"
              aria-label="Order ID"
            />

            <div className="order-actions">
              <button
                className="primary-button"
                onClick={() => trackOrder()}
                disabled={!orderIdInput.trim()}
              >
                Track Order
              </button>

              <button
                className="remove-button cancel-order-button"
                onClick={() => cancelOrder()}
                disabled={!orderIdInput.trim()}
              >
                Cancel Order
              </button>
            </div>

            {tracking && (
              <div className="tracking-details">
                <h3>Order Details</h3>

                <p>
                  <strong>Order ID:</strong>{" "}
                  {tracking.order_id || orderIdInput}
                </p>

                <p>
                  <strong>Status:</strong> {tracking.status}
                </p>

                {tracking.total != null && (
                  <p>
                    <strong>Total:</strong> {formatMoney(tracking.total)}
                  </p>
                )}

                {tracking.items?.length > 0 && (
                  <div>
                    <strong>Items:</strong>

                    {tracking.items.map((item, index) => (
                      <p key={item.dish_id || index}>
                        {item.name} × {item.quantity}
                      </p>
                    ))}
                  </div>
                )}

                {tracking.created_at && (
                  <p>
                    <strong>Order date:</strong>{" "}
                    {new Date(tracking.created_at).toLocaleString("en-IN")}
                  </p>
                )}

                {tracking.message && <p>{tracking.message}</p>}
              </div>
            )}
          </div>

        </section>

        {/* FEATURES */}

        <section className="features">
          <span className="eyebrow">WHY TWIGGY GENIE</span>

          <h2>Good food. Smarter ordering.</h2>

          <p className="features-intro">
            A simple way to discover dishes and place food orders.
          </p>

          <div className="feature-grid">

            <a href="#results" className="feature-card">
              <span className="feature-icon">🔎</span>
              <h3>Discover Dishes</h3>
              <p>Search available dishes from the menu dataset.</p>
            </a>

            <a href="#chat" className="feature-card">
              <span className="feature-icon">💬</span>
              <h3>Chat to Order</h3>
              <p>
                Describe your craving, choose a dish, and order through chat.
              </p>
            </a>

            <a href="#checkout" className="feature-card">
              <span className="feature-icon">📦</span>
              <h3>Order Control</h3>
              <p>
                Review your basket, track orders, and request cancellations.
              </p>
            </a>

          </div>
        </section>

      </main>

      {/* FOOTER */}

      <footer className="footer">
        <h3>Twiggy Genie</h3>
        <p>Your AI Food Ordering Assistant</p>

        <span>
          © 2026 All Rights Reserved to Palak Bajpai (PB-devl).
        </span>
      </footer>

    </div>
  );
}

// ==========================================
// API REQUEST FUNCTION
// ==========================================

async function request(path, options = {}, token = "") {
  const headers = {
    Accept: "application/json",
    ...(options.headers || {})
  };

  if (options.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;

  try {
    response = await fetch(`${API}${path}`, {
      ...options,
      headers
    });
  } catch {
    throw new Error(
      "Cannot connect to Twiggy Genie server. Please check that the backend is running."
    );
  }

  const raw = await response.text();
  let data = {};

  try {
    data = raw ? JSON.parse(raw) : {};
  } catch {
    data = { detail: raw };
  }

  if (!response.ok) {
    const detail = data?.detail || data?.message || data?.error;

    throw new Error(
      typeof detail === "string"
        ? detail
        : `Request failed (${response.status})`
    );
  }

  return data;
}

export default App;