import json
from pathlib import Path

# Project folders
BASE_DIR = Path(__file__).resolve().parent.parent
DATASET_DIR = BASE_DIR / "dataset"


def load_json(filename):
    file_path = DATASET_DIR / filename

    if not file_path.exists():
        raise FileNotFoundError(f"Dataset not found: {file_path}")

    with open(file_path, "r", encoding="utf-8") as file:
        return json.load(file)


# Load project datasets
restaurants = load_json("restaurants.json")
dishes = load_json("dishes.json")
intents = load_json("intents.json")


def get_restaurants():
    return restaurants


def get_dishes():
    return dishes


def get_intents():
    return intents


if __name__ == "__main__":
    print("Twiggy Genie Dataset Loaded!")
    print("Restaurants:", len(restaurants))
    print("Dishes:", len(dishes))
    print("Sample intents:", len(intents))
