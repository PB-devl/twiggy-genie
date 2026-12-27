
import json
import time
import urllib.request
import urllib.parse
import urllib.error
from pathlib import Path
from datetime import datetime, timezone

# ==========================================
# CONFIGURATION
# ==========================================

BASE_DIR = Path(__file__).resolve().parent.parent
DATASET_DIR = BASE_DIR / "dataset"
API_BASE = "http://127.0.0.1:8000"

results = []
api_calls = 0


# ==========================================
# API REQUEST HELPER
# ==========================================

def api_call(method, path, token=None, payload=None,
             expected_status=200):

    global api_calls
    api_calls += 1

    url = API_BASE + path

    headers = {"Content-Type": "application/json"}

    if token:
        headers["Authorization"] = "Bearer " + token

    data = None

    if payload is not None:
        data = json.dumps(payload).encode("utf-8")

    request = urllib.request.Request(
        url,
        data=data,
        headers=headers,
        method=method
    )

    start = time.perf_counter()

    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            status = response.status
            body = response.read().decode("utf-8")

    except urllib.error.HTTPError as error:
        status = error.code
        body = error.read().decode("utf-8")

    latency = (time.perf_counter() - start) * 1000

    passed = status == expected_status

    results.append({
        "endpoint": method + " " + path,
        "expected_status": expected_status,
        "actual_status": status,
        "latency_ms": round(latency, 2),
        "passed": passed
    })

    if not passed:
        raise RuntimeError(
            f"{method} {path}: expected {expected_status}, "
            f"received {status}: {body}"
        )

    if body:
        return json.loads(body)

    return {}


# ==========================================
# DATASET VALIDATION
# ==========================================

def validate_datasets():

    with open(DATASET_DIR / "intents.json",
              encoding="utf-8") as f:
        intents = json.load(f)

    with open(DATASET_DIR / "dishes.json",
              encoding="utf-8") as f:
        dishes = json.load(f)

    with open(DATASET_DIR / "restaurants.json",
              encoding="utf-8") as f:
        restaurants = json.load(f)

    required_dish_fields = [
        "id", "restaurant_id", "name",
        "veg_type", "allergens", "price"
    ]

    valid_dishes = sum(
        all(field in dish for field in required_dish_fields)
        for dish in dishes
    )

    valid_intents = sum(
        all(key in intent for key in ["id", "profile", "text", "expect"])
        for intent in intents
    )

    report = {
        "total_intents": len(intents),
        "valid_intents": valid_intents,
        "total_dishes": len(dishes),
        "valid_dishes": valid_dishes,
        "total_restaurants": len(restaurants),
        "dataset_validation_passed": (
            valid_intents == len(intents)
            and valid_dishes == len(dishes)
        )
    }

    return report


# ==========================================
# LIVE API EVALUATION
# ==========================================

def run_api_tests():

    print("\nStarting API evaluation...\n")

    # 1. Health check
    health = api_call("GET", "/health")

    print("Health check: PASS")

    # 2. Authentication rejection test
    api_call(
        "GET",
        "/cart",
        expected_status=401
    )

    print("Unauthorized access rejection: PASS")

    # 3. Generate access token
    token_data = api_call(
        "POST",
        "/api/eval/token",
        payload={
            "name": "Evaluation User",
            "email": "evaluation@example.com"
        }
    )

    token = token_data["access_token"]

    print("Token generation: PASS")

    # 4. Search restaurants
    restaurant_data = api_call(
        "GET",
        "/restaurants?city=Bengaluru"
    )

    print("Restaurant search: PASS")

    # 5. Get restaurant menu
    menu_data = api_call(
        "GET",
        "/restaurants/R001/menu"
    )

    print("Menu retrieval: PASS")

    # 6. Add dish to cart
    cart_data = api_call(
        "POST",
        "/cart/items",
        token=token,
        payload={
            "dish_id": "D0001",
            "quantity": 1
        }
    )

    print("Add to cart: PASS")

    # 7. View cart
    cart_data = api_call(
        "GET",
        "/cart",
        token=token
    )

    assert cart_data["item_count"] == 1

    print("View cart: PASS")

    # 8. Preview order
    preview = api_call(
        "POST",
        "/orders/preview",
        token=token,
        payload={}
    )

    confirmation_id = preview["confirmation_id"]

    print("Order preview: PASS")

    # 9. Place order
    placed = api_call(
        "POST",
        "/orders",
        token=token,
        payload={
            "confirmation_id": confirmation_id,
            "confirm_over_2000": False
        }
    )

    order_id = placed["order"]["order_id"]

    print("Place order: PASS")

    # 10. Track order
    tracked = api_call(
        "GET",
        "/orders/" + order_id,
        token=token
    )

    assert tracked["order"]["status"] == "confirmed"

    print("Track order: PASS")

    # 11. Cancel order
    cancelled = api_call(
        "POST",
        "/orders/" + order_id + "/cancel",
        token=token
    )

    assert cancelled["status"] == "cancelled"

    print("Cancel order: PASS")

    return {
        "backend_health": health,
        "restaurants_found": restaurant_data["count"],
        "menu_dishes": menu_data["count"],
        "tested_order_total": placed["order"]["total"],
        "order_status_after_cancellation": cancelled["status"]
    }


# ==========================================
# MAIN EVALUATION
# ==========================================

def main():

    print("=" * 45)
    print("       TWIGGY GENIE EVALUATION")
    print("=" * 45)

    dataset_report = validate_datasets()

    print("\nDataset validation:")
    print(json.dumps(dataset_report, indent=2))

    api_details = {}

    try:
        api_details = run_api_tests()
        overall_status = "completed"

    except Exception as error:
        overall_status = "failed"
        print("\nEvaluation error:", str(error))

    passed = sum(r["passed"] for r in results)

    avg_latency = (
        sum(r["latency_ms"] for r in results) / len(results)
        if results else 0
    )

    report = {
        "project": "Twiggy Genie",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "evaluation_status": overall_status,
        "dataset": dataset_report,
        "api_evaluation": {
            "total_api_calls": api_calls,
            "successful_calls": passed,
            "failed_calls": api_calls - passed,
            "api_success_rate_percent": round(
                passed / api_calls * 100, 2
            ) if api_calls else 0,
            "average_api_latency_ms": round(avg_latency, 2),
            "constraint_violations": None,
            "note": (
                "Natural-language intent execution and semantic "
                "constraint validation are not measured by this "
                "REST API smoke test."
            ),
            "details": results
        },
        "api_workflow": api_details
    }

    output_file = Path(__file__).parent / "evaluation_report.json"

    with open(output_file, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)

    print("\n" + "=" * 45)
    print("EVALUATION SUMMARY")
    print("=" * 45)
    print("API calls:", api_calls)
    print("Passed:", passed)
    print("Failed:", api_calls - passed)
    print("Average latency:", round(avg_latency, 2), "ms")
    print("Status:", overall_status)
    print("\nReport saved to:", output_file)


if __name__ == "__main__":
    main()
