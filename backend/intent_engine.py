
import re
from backend.data import restaurants, dishes


# ==========================================
# 1. DIET CHECK
# ==========================================

def check_diet(dish, diet):
    diet = diet.lower()
    veg_type = dish.get("veg_type", "").lower()

    if diet == "veg":
        return veg_type == "veg"

    if diet == "nonveg":
        return veg_type in ["nonveg", "non-veg"]

    if diet == "jain":
        return (
            veg_type == "veg"
            and dish.get("jain_friendly", False) is True
        )

    return True


# ==========================================
# 2. ALLERGEN CHECK
# ==========================================

def check_allergens(dish, allergens):
    dish_allergens = [
        str(item).lower()
        for item in dish.get("allergens", [])
    ]

    for allergen in allergens:
        if allergen.lower() in dish_allergens:
            return False

    return True


# ==========================================
# 3. DIET, ALLERGY, CITY AND BUDGET FILTER
# ==========================================

def filter_dishes(profile, max_budget=None):

    safe_dishes = []

    for dish in dishes:

        restaurant = next(
            (
                r for r in restaurants
                if r["id"] == dish["restaurant_id"]
            ),
            None
        )

        if not restaurant:
            continue

        user_city = profile.get("city")

        if user_city:
            if restaurant["city"].lower() != user_city.lower():
                continue

        if not check_diet(dish, profile.get("diet", "")):
            continue

        if not check_allergens(
            dish,
            profile.get("allergens", [])
        ):
            continue

        if max_budget is not None:
            if dish["price"] > max_budget:
                continue

        safe_dishes.append(dish)

    return safe_dishes


# ==========================================
# 4. BUDGET EXTRACTION
# ==========================================

def extract_budget(text):

    match = re.search(
        r"(?:under|below|within|budget of)\s*₹?\s*(\d+)",
        text.lower()
    )

    if match:
        return int(match.group(1))

    return None


# ==========================================
# 5. QUANTITY EXTRACTION
# ==========================================

def extract_quantity(text):

    text = text.lower()

    patterns = [
        r"\b(\d+)\s+(?:(?:[\w-]+\s+){0,3})?(?:plates?|items?|pieces?|orders?|biryanis?|dosas?|meals?)\b",
        r"\bfor\s+(\d+)\b",
        r"\b(\d+)\s+(?:of\s+them|please)\b"
    ]

    for pattern in patterns:
        match = re.search(pattern, text)

        if match:
            return int(match.group(1))

    return 1


# ==========================================
# 6. SPICE PREFERENCE EXTRACTION
# ==========================================

def extract_spice_preference(text):

    text = text.lower()

    if any(word in text for word in [
        "very spicy", "extra spicy", "hot"
    ]):
        return "very_spicy"

    if any(word in text for word in [
        "mild", "less spicy", "not spicy"
    ]):
        return "mild"

    if "spicy" in text:
        return "spicy"

    return None


# ==========================================
# 7. SPICE-BASED DISH FILTERING
# ==========================================

def filter_by_spice(dish_list, preference):

    if preference is None:
        return dish_list

    filtered_dishes = []

    for dish in dish_list:

        spice_level = dish.get("spice_level", 0)

        if preference == "mild" and spice_level <= 2:
            filtered_dishes.append(dish)

        elif preference == "spicy" and 3 <= spice_level <= 4:
            filtered_dishes.append(dish)

        elif preference == "very_spicy" and spice_level >= 4:
            filtered_dishes.append(dish)

    return filtered_dishes


# ==========================================
# 8. FOOD NAME FILTERING
# ==========================================

def normalize_word(word):

    if word.endswith("ies") and len(word) > 4:
        return word[:-3] + "y"

    if word.endswith("s") and len(word) > 3:
        return word[:-1]

    return word


def filter_by_food_name(dish_list, text):

    text = text.lower()

    stop_words = {
        "i", "want", "need", "order", "me", "some",
        "please", "under", "below", "within",
        "spicy", "very", "mild", "extra", "hot",
        "for", "the", "a", "an", "get", "food",
        "give", "show", "find", "buy", "of",
        "my", "and", "with", "in", "on",
        "budget", "rupees", "rs", "₹"
    }

    words = re.findall(r"[a-z]+", text)

    food_words = [
        normalize_word(word)
        for word in words
        if word not in stop_words
    ]

    # Remove non-food numeric and common quantity words
    food_words = [
        word for word in food_words
        if not word.isdigit()
    ]

    if not food_words:
        return dish_list

    matching = []

    for dish in dish_list:

        dish_words = {
            normalize_word(word)
            for word in re.findall(
                r"[a-z]+",
                dish["name"].lower()
            )
        }

        if all(word in dish_words for word in food_words):
            matching.append(dish)

    return matching


# ==========================================
# 9. COMPLETE FOOD REQUEST PROCESSOR
# ==========================================


def process_food_request(text, profile):

    budget = extract_budget(text)
    quantity = extract_quantity(text)
    spice = extract_spice_preference(text)

    # Apply city, diet, allergy and unit-price filters
    matching_dishes = filter_dishes(
        profile,
        max_budget=budget
    )

    # Apply spice preference
    matching_dishes = filter_by_spice(
        matching_dishes,
        spice
    )

    # Apply food-name filter
    matching_dishes = filter_by_food_name(
        matching_dishes,
        text
    )

    # Keep matching dishes before total-budget filtering
    candidates = matching_dishes.copy()

    # Check total cost according to quantity
    if budget is not None:

        matching_dishes = [
            dish for dish in candidates
            if dish["price"] * quantity <= budget
        ]

    # Prepare clarification if no affordable dish exists
    clarification = None
    minimum_budget = None

    if not matching_dishes:

        if candidates and budget is not None:

            minimum_budget = min(
                dish["price"] * quantity
                for dish in candidates
            )

            clarification = (
                f"Your budget is too low for {quantity} items. "
                f"Please increase your budget to at least "
                f"₹{minimum_budget}."
            )

        elif not candidates:

            clarification = (
                "Sorry, no matching dishes were found. "
                "Would you like to try another dish or preference?"
            )

    return {
        "budget": budget,
        "quantity": quantity,
        "spice_preference": spice,
        "total_matching_dishes": len(matching_dishes),
        "suggestions": matching_dishes[:5],
        "needs_clarification": clarification is not None,
        "clarification": clarification,
        "minimum_budget": minimum_budget
    }
