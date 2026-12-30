import pytest

from app.data.orders import OrderStore
from app.tools.order_tools import (
    cancel_order,
    execute_tool,
    get_order_details,
    normalize_order_id,
    transfer_to_human,
)


@pytest.fixture
def store() -> OrderStore:
    return OrderStore()


def test_normalize_order_id():
    assert normalize_order_id("ORD-103") == "ORD-103"
    assert normalize_order_id("ord-103") == "ORD-103"
    assert normalize_order_id("ord 103") == "ORD-103"
    assert normalize_order_id("103") == "ORD-103"
    assert normalize_order_id("") is None
    assert normalize_order_id("INVALID") is None
    assert normalize_order_id(None) is None


def test_get_order_details_success(store: OrderStore):
    res = get_order_details("ord-101", "4321", store=store)
    assert res["ok"] is True
    assert res["verified"] is True
    assert res["order"]["customer"] == "Priya Sharma"
    assert res["order"]["status"] == "Out for Delivery"


def test_get_order_details_wrong_phone_leaks_nothing(store: OrderStore):
    res = get_order_details("ORD-101", "9999", store=store)
    assert res["ok"] is False
    assert res["verified"] is False
    assert res["error_code"] == "VERIFICATION_FAILED"
    assert "order" not in res


def test_get_order_details_bad_inputs(store: OrderStore):
    assert get_order_details("BAD", "4321", store=store)["error_code"] == "INVALID_ORDER_ID"
    assert get_order_details("ORD-101", "43", store=store)["error_code"] == "INVALID_PHONE_LAST4"
    assert get_order_details("ORD-999", "4321", store=store)["error_code"] == "ORDER_NOT_FOUND"


def test_cancel_order_requires_confirmation(store: OrderStore):
    res = cancel_order("ORD-103", "1177", customer_confirmed=False, store=store)
    assert res["ok"] is False
    assert res["cancelled"] is False
    assert res["error_code"] == "CONFIRMATION_REQUIRED"
    assert store.get("ORD-103").status == "Processing"


def test_cancel_order_processing_mutates_and_persists(store: OrderStore):
    res = cancel_order("ORD-103", "1177", customer_confirmed=True, store=store)
    assert res["ok"] is True
    assert res["cancelled"] is True
    assert res["order"]["status"] == "Cancelled"

    # Subsequent lookup must show Cancelled
    follow_up = get_order_details("ORD-103", "1177", store=store)
    assert follow_up["order"]["status"] == "Cancelled"

    # Cancelling again must refuse
    again = cancel_order("ORD-103", "1177", customer_confirmed=True, store=store)
    assert again["ok"] is False
    assert again["error_code"] == "ALREADY_CANCELLED"

    # Reset restores original Processing status
    store.reset()
    assert store.get("ORD-103").status == "Processing"


@pytest.mark.parametrize(
    "order_id,phone",
    [
        ("ORD-101", "4321"),  # Out for Delivery
        ("ORD-102", "8890"),  # Delivered
        ("ORD-104", "5602"),  # Delivered
        ("ORD-105", "7345"),  # Shipped
        ("ORD-106", "2468"),  # Delivered
    ],
)
def test_cancel_order_refuses_non_processing_in_code(store: OrderStore, order_id: str, phone: str):
    res = cancel_order(order_id, phone, customer_confirmed=True, store=store)
    assert res["ok"] is False
    assert res["cancelled"] is False
    assert res["error_code"] == "NOT_CANCELLABLE"


def test_transfer_to_human():
    res = transfer_to_human(
        reason="Damaged item",
        summary="Glass bottle Rose Toner arrived cracked.",
        customer_name="Imran Khan",
        order_id="ord 106",
    )
    assert res["ok"] is True
    assert res["handed_off"] is True
    assert res["handoff"]["order_id"] == "ORD-106"
    assert res["handoff"]["customer_name"] == "Imran Khan"
    assert res["handoff"]["handoff_id"].startswith("HO-")


def test_execute_tool_dispatcher(store: OrderStore):
    res = execute_tool(
        "get_order_details",
        {"order_id": "ORD-104", "phone_last4": "5602"},
        store=store,
    )
    assert res["ok"] is True
    assert res["order"]["item"] == "Night Repair Cream"

    unknown = execute_tool("fake_tool", {}, store=store)
    assert unknown["ok"] is False
    assert unknown["error_code"] == "UNKNOWN_TOOL"
