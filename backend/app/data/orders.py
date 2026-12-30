from copy import deepcopy
from threading import Lock
from typing import Dict, List, Optional

from app.schemas import Order, OrderStatus


AURA_SKINCARE_POLICIES = {
    "brand_name": "Aura Skincare",
    "shipping": (
        "Free on orders of ₹499 and above. Below ₹499, shipping is ₹50. "
        "Delivery takes 3–5 business days."
    ),
    "returns": (
        "Accepted within 7 days of delivery, only for unopened, unused items "
        "in original packaging."
    ),
    "damaged_or_defective": (
        "Must be reported within 48 hours of delivery, with photos, for a replacement."
    ),
    "cancellation": (
        "Allowed only while the order is in Processing. Once it is Shipped or "
        "Out for Delivery it cannot be cancelled, but the customer may refuse it at the door."
    ),
    "cod": "Available for orders up to ₹2,500. Cash or UPI at the door.",
    "discounts": (
        "Aria can mention an offer only if the manager has added it in Custom instructions."
    ),
    "skin_and_health": (
        "Aria does not give medical advice. She suggests speaking to a doctor."
    ),
}

POLICY_TEXT = "\n".join(
    f"- {key.replace('_', ' ').title()}: {value}"
    for key, value in AURA_SKINCARE_POLICIES.items()
    if key != "brand_name"
)

SEED_ORDERS: List[dict] = [
    {
        "order_id": "ORD-101",
        "customer": "Priya Sharma",
        "phone_last4": "4321",
        "item": "Vitamin C Serum (30ml)",
        "value": 699,
        "payment_method": "Prepaid",
        "status": "Out for Delivery",
        "notes": "BlueDart BD-982103. Expected by 6 PM today.",
    },
    {
        "order_id": "ORD-102",
        "customer": "Rahul Verma",
        "phone_last4": "8890",
        "item": "Hydrating Sunscreen SPF 50",
        "value": 499,
        "payment_method": "Prepaid",
        "status": "Delivered",
        "notes": "Delhivery DL-441029. Delivered 14 days ago.",
    },
    {
        "order_id": "ORD-103",
        "customer": "Ananya Patel",
        "phone_last4": "1177",
        "item": "Green Tea Face Wash + Toner",
        "value": 850,
        "payment_method": "COD",
        "status": "Processing",
        "notes": "Ordered 3 hours ago.",
    },
    {
        "order_id": "ORD-104",
        "customer": "Karan Mehta",
        "phone_last4": "5602",
        "item": "Night Repair Cream",
        "value": 1250,
        "payment_method": "Prepaid",
        "status": "Delivered",
        "notes": "BlueDart BD-982377. Delivered 3 days ago.",
    },
    {
        "order_id": "ORD-105",
        "customer": "Sneha Iyer",
        "phone_last4": "7345",
        "item": "Skincare Gift Box",
        "value": 2799,
        "payment_method": "Prepaid",
        "status": "Shipped",
        "notes": "Delhivery DL-441506. Expected in 2 days.",
    },
    {
        "order_id": "ORD-106",
        "customer": "Imran Khan",
        "phone_last4": "2468",
        "item": "Rose Toner (glass bottle)",
        "value": 450,
        "payment_method": "COD",
        "status": "Delivered",
        "notes": "BlueDart BD-982410. Delivered yesterday.",
    },
]


class OrderStore:
    """Thread-safe in-memory store for demo orders with clean reset support."""

    def __init__(self, seed: Optional[List[dict]] = None) -> None:
        self._seed = deepcopy(seed if seed is not None else SEED_ORDERS)
        self._lock = Lock()
        self._orders: Dict[str, dict] = {}
        self.reset()

    def reset(self) -> List[Order]:
        with self._lock:
            self._orders = {o["order_id"]: deepcopy(o) for o in self._seed}
            return [Order(**o) for o in self._orders.values()]

    def list_all(self) -> List[Order]:
        with self._lock:
            return [Order(**o) for o in self._orders.values()]

    def get(self, order_id: str) -> Optional[Order]:
        with self._lock:
            raw = self._orders.get(order_id)
            return Order(**deepcopy(raw)) if raw else None

    def update_status(
        self,
        order_id: str,
        new_status: OrderStatus,
        note_suffix: Optional[str] = None,
    ) -> Optional[Order]:
        with self._lock:
            raw = self._orders.get(order_id)
            if not raw:
                return None
            raw["status"] = new_status
            if note_suffix:
                raw["notes"] = f"{raw['notes']} {note_suffix}".strip()
            return Order(**deepcopy(raw))


order_store = OrderStore()
