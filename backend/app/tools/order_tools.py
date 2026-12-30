import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from uuid import uuid4

from app.data.orders import OrderStore, order_store as default_store


ORDER_ID_PATTERN = re.compile(r"^(?:ORD[\s-]*)?(\d{3,})$", re.IGNORECASE)
PHONE_LAST4_PATTERN = re.compile(r"^\d{4}$")


def normalize_order_id(raw_id: Any) -> Optional[str]:
    """Normalize inputs like 'ord-103', 'ord 103', or '103' to 'ORD-103'."""
    if not isinstance(raw_id, str):
        return None
    cleaned = raw_id.strip()
    if not cleaned:
        return None
    match = ORDER_ID_PATTERN.match(cleaned)
    if not match:
        return None
    return f"ORD-{match.group(1)}"


def normalize_phone_last4(raw_phone: Any) -> Optional[str]:
    """Extract and validate strictly 4 digits."""
    if raw_phone is None:
        return None
    cleaned = re.sub(r"\s+", "", str(raw_phone).strip())
    if not PHONE_LAST4_PATTERN.match(cleaned):
        return None
    return cleaned


def _verify_order(
    order_id: Any,
    phone_last4: Any,
    store: OrderStore,
) -> Dict[str, Any]:
    """Shared verification gate used by both get_order_details and cancel_order."""
    norm_id = normalize_order_id(order_id)
    if not norm_id:
        return {
            "ok": False,
            "error_code": "INVALID_ORDER_ID",
            "message": "Invalid or missing order ID. Please ask the customer to share their order ID (for example, ORD-103).",
        }

    norm_phone = normalize_phone_last4(phone_last4)
    if not norm_phone:
        return {
            "ok": False,
            "error_code": "INVALID_PHONE_LAST4",
            "message": "Please ask the customer for the last 4 digits of their phone number to verify the order.",
        }

    order = store.get(norm_id)
    if not order:
        return {
            "ok": False,
            "error_code": "ORDER_NOT_FOUND",
            "message": f"No order found with ID {norm_id}. Please ask the customer to double-check the order ID. Do not guess.",
        }

    if order.phone_last4 != norm_phone:
        return {
            "ok": False,
            "error_code": "VERIFICATION_FAILED",
            "message": "The last 4 digits of the phone number do not match this order. Do NOT share any order details. Ask the customer to verify and try again.",
        }

    return {"ok": True, "order": order}


def get_order_details(
    order_id: str,
    phone_last4: str,
    store: Optional[OrderStore] = None,
) -> Dict[str, Any]:
    """Look up an order ONLY after verifying order_id + last 4 phone digits in code."""
    active_store = store or default_store
    check = _verify_order(order_id, phone_last4, active_store)
    if not check["ok"]:
        return {"verified": False, **check}

    order = check["order"]
    return {
        "ok": True,
        "verified": True,
        "order": order.model_dump(),
        "message": f"Verified order {order.order_id} for {order.customer}.",
    }


def cancel_order(
    order_id: str,
    phone_last4: str,
    customer_confirmed: bool = False,
    store: Optional[OrderStore] = None,
) -> Dict[str, Any]:
    """Cancel an order ONLY if verified, confirmed, and currently in 'Processing'."""
    active_store = store or default_store
    check = _verify_order(order_id, phone_last4, active_store)
    if not check["ok"]:
        return {"cancelled": False, "verified": False, **check}

    order = check["order"]

    # Hard rule in code: refuse anything not in Processing
    if order.status == "Cancelled":
        return {
            "ok": False,
            "verified": True,
            "cancelled": False,
            "error_code": "ALREADY_CANCELLED",
            "message": f"Order {order.order_id} is already cancelled.",
            "order": order.model_dump(),
        }

    if order.status != "Processing":
        guidance = (
            "The customer may refuse the delivery at the door."
            if order.status in ("Shipped", "Out for Delivery")
            else "If eligible (unopened within 7 days of delivery), they may request a return instead."
        )
        return {
            "ok": False,
            "verified": True,
            "cancelled": False,
            "error_code": "NOT_CANCELLABLE",
            "message": (
                f"Cannot cancel order {order.order_id} because its status is '{order.status}'. "
                f"Cancellation is only allowed while an order is in 'Processing'. {guidance}"
            ),
            "order": order.model_dump(),
        }

    # Require explicit confirmation from customer before mutating state
    if customer_confirmed is not True:
        return {
            "ok": False,
            "verified": True,
            "cancelled": False,
            "error_code": "CONFIRMATION_REQUIRED",
            "message": (
                f"Confirmation required before cancelling {order.order_id} ({order.item}, ₹{order.value}). "
                "Please repeat the order ID and item to the customer and wait for a clear yes."
            ),
            "order": order.model_dump(),
        }

    updated = active_store.update_status(
        order.order_id,
        "Cancelled",
        note_suffix="Cancelled via Aria voice support.",
    )
    return {
        "ok": True,
        "verified": True,
        "cancelled": True,
        "order": updated.model_dump(),
        "message": f"Order {updated.order_id} ({updated.item}) has been successfully cancelled.",
    }


def transfer_to_human(
    reason: str,
    summary: str,
    customer_name: Optional[str] = None,
    order_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Create a simulated human handoff payload so the customer never repeats themselves."""
    clean_reason = (reason or "").strip() or "Customer requested human support"
    clean_summary = (summary or "").strip() or "Escalated during voice support call."
    clean_name = (customer_name or "").strip() or "Unverified Customer"
    clean_order_id = normalize_order_id(order_id) if order_id else None

    handoff = {
        "handoff_id": f"HO-{uuid4().hex[:6].upper()}",
        "customer_name": clean_name,
        "order_id": clean_order_id,
        "reason": clean_reason,
        "summary": clean_summary,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    return {
        "ok": True,
        "handed_off": True,
        "handoff": handoff,
        "message": "Transferring the customer to a human support specialist with full context.",
    }


def execute_tool(
    tool_name: str,
    arguments: Dict[str, Any],
    store: Optional[OrderStore] = None,
) -> Dict[str, Any]:
    """Safe dispatcher for LLM tool calls."""
    args = arguments if isinstance(arguments, dict) else {}

    if tool_name == "get_order_details":
        return get_order_details(
            order_id=args.get("order_id", ""),
            phone_last4=args.get("phone_last4", ""),
            store=store,
        )

    if tool_name == "cancel_order":
        raw_confirmed = args.get("customer_confirmed", False)
        confirmed = raw_confirmed is True or (
            isinstance(raw_confirmed, str) and raw_confirmed.strip().lower() == "true"
        )
        return cancel_order(
            order_id=args.get("order_id", ""),
            phone_last4=args.get("phone_last4", ""),
            customer_confirmed=confirmed,
            store=store,
        )

    if tool_name == "transfer_to_human":
        return transfer_to_human(
            reason=args.get("reason", ""),
            summary=args.get("summary", ""),
            customer_name=args.get("customer_name"),
            order_id=args.get("order_id"),
        )

    return {
        "ok": False,
        "error_code": "UNKNOWN_TOOL",
        "message": f"Unknown tool: {tool_name}",
    }


TOOL_DEFINITIONS: List[Dict[str, Any]] = [
    {
        "type": "function",
        "function": {
            "name": "get_order_details",
            "description": (
                "Look up an Aura Skincare order. Requires BOTH the order ID (e.g. ORD-103) "
                "and the last 4 digits of the customer's phone number for verification. "
                "Never share order details unless this tool returns verified=true."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "order_id": {
                        "type": "string",
                        "description": "The order ID provided by the customer, e.g., ORD-103.",
                    },
                    "phone_last4": {
                        "type": "string",
                        "description": "The last 4 digits of the customer's phone number.",
                    },
                },
                "required": ["order_id", "phone_last4"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "cancel_order",
            "description": (
                "Cancel an order. Only succeeds if verified AND order status is 'Processing' "
                "AND customer_confirmed is true. Always repeat the order ID and item to the "
                "customer and wait for a clear yes before setting customer_confirmed=true."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "order_id": {
                        "type": "string",
                        "description": "The order ID to cancel, e.g., ORD-103.",
                    },
                    "phone_last4": {
                        "type": "string",
                        "description": "The last 4 digits of the customer's phone number.",
                    },
                    "customer_confirmed": {
                        "type": "boolean",
                        "description": "True only after the customer explicitly confirmed cancelling this specific order.",
                    },
                },
                "required": ["order_id", "phone_last4", "customer_confirmed"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "transfer_to_human",
            "description": (
                "Transfer the call to a human support specialist. Use when the product arrived "
                "damaged/defective, the customer asks for a human, or the question is not covered "
                "by Aura Skincare policies."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "reason": {
                        "type": "string",
                        "description": "Short reason for escalation (e.g., Damaged item, Customer requested human, Policy gap).",
                    },
                    "summary": {
                        "type": "string",
                        "description": "Brief summary of the conversation so the customer does not have to repeat themselves.",
                    },
                    "customer_name": {
                        "type": "string",
                        "description": "Customer name if verified, otherwise omit.",
                    },
                    "order_id": {
                        "type": "string",
                        "description": "Order ID if known, otherwise omit.",
                    },
                },
                "required": ["reason", "summary"],
            },
        },
    },
]
