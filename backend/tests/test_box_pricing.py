import pytest
from pydantic import ValidationError

from core.pricing import custom_box_offer
from routes.cart import QuoteIn
from routes.orders import OrderIn


def request_data(size, quantity):
    return dict(items=[{"variant_id": 1, "quantity": quantity}], box_size=size,
                fulfilment_type="pickup", idempotency_key="box-test-123",
                customer_name="Test Customer", customer_phone="9000000000", payment_method="online")


@pytest.mark.parametrize("schema", [QuoteIn, OrderIn])
@pytest.mark.parametrize("size, quantity", [(6, 1), (6, 5), (6, 7), (12, 1), (12, 6), (12, 11), (12, 13), (1, 1)])
def test_invalid_box_cannot_be_quoted_or_ordered(schema, size, quantity):
    with pytest.raises(ValidationError):
        schema(**request_data(size, quantity))


@pytest.mark.parametrize("schema", [QuoteIn, OrderIn])
@pytest.mark.parametrize("size", [6, 12])
def test_count_slots_across_variants(schema, size):
    body = request_data(size, 1)
    body["items"].append({"variant_id": 2, "quantity": size - 1})
    assert schema(**body).box_size == size


def test_regular_single_item_is_still_valid():
    body = request_data(6, 1)
    del body["box_size"]
    assert OrderIn(**body).box_size is None
    assert custom_box_offer(6, [{"variant_id": 1, "quantity": 1, "line_total_paise": 2000}], 2000) is None


@pytest.mark.parametrize("size, price, savings", [(6, 2000, 1800), (12, 2000, 4800), (6, 5000, 2000), (12, 5000, 5000)])
def test_box_savings_and_line_allocation(size, price, savings):
    lines = [{"variant_id": 1, "quantity": 1, "line_total_paise": price - 1},
             {"variant_id": 2, "quantity": size - 1, "line_total_paise": price * (size - 1) + 1}]
    offer = custom_box_offer(size, lines, price * size)
    assert offer["amount"] == savings
    assert sum(offer["line_discounts"].values()) == savings
