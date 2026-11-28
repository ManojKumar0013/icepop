import random

# Weights are percentages of all new cards. Monetary amounts are in paise.
_REWARDS = (
    ("cashback", 100, "₹1 Cashback"),
    ("cashback", 200, "₹2 Cashback"),
    ("cashback", 300, "₹3 Cashback"),
    ("cashback", 400, "₹4 Cashback"),
    ("cashback", 500, "₹5 Cashback"),
    ("free_delivery", 3000, "Free Delivery on Next Order"),
    ("loyalty_stamps", 2, "+2 Loyalty Stamps"),
)
_WEIGHTS = (10, 38, 32, 7, 3, 5, 5)


def draw_scratch_reward():
    return random.choices(_REWARDS, weights=_WEIGHTS, k=1)[0]
