from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal


def week_bounds(selected_date: date) -> tuple[date, date]:
    week_start = selected_date - timedelta(days=selected_date.weekday())
    return week_start, week_start + timedelta(days=6)


def scale_amount(
    amount: Decimal,
    planned_servings: int,
    base_servings: int,
) -> Decimal:
    if planned_servings < 1 or base_servings < 1:
        raise ValueError("Serving counts must be positive.")
    factor = Decimal(planned_servings) / Decimal(base_servings)
    return (amount * factor).quantize(Decimal("0.001"), rounding=ROUND_HALF_UP)
