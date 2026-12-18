"""Decimal arithmetic and business sums, with no eval or executable input.

Percentages behave like an ordinary desk calculator: 200 + 10% is 220,
whereas 200 x 10% is 20. Multiplication precedes addition. Money is rounded
half up to cents, after calculating at 34 significant digits.
"""
from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal, DecimalException, ROUND_HALF_UP, localcontext
import re


class CalculationError(ValueError):
    """A message that can be shown directly beside a user's calculation."""


CENT = Decimal("0.01")
HUNDRED = Decimal(100)
MAX_AMOUNT = Decimal("1e18")
NUMBER = r"(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?"
TOKEN = re.compile(rf"\s*({NUMBER}|sqrt|[+*/()%\-])")


def plain(value: Decimal) -> str:
    """Keep entered/continued values exact, without binary float conversion."""
    if not value:
        return "0"
    if value.adjusted() > 24 or value.adjusted() < -12:
        mantissa, exponent = format(value, "E").split("E")
        if "." in mantissa:
            mantissa = mantissa.rstrip("0").rstrip(".")
        return mantissa + "E" + exponent
    text = format(value, "f")
    return text.rstrip("0").rstrip(".") if "." in text else text


def money(value: Decimal) -> str:
    with localcontext() as ctx:
        ctx.prec = 48
        rounded = value.quantize(CENT, rounding=ROUND_HALF_UP)
        if not rounded:
            rounded = abs(rounded)
        return f"-${abs(rounded):,.2f}" if rounded < 0 else f"${rounded:,.2f}"


def _bound(value: Decimal) -> Decimal:
    if not value.is_finite() or (value and abs(value.adjusted()) > 100):
        raise CalculationError("That number is too large or too small.")
    return value


def _normalise(text: str) -> str:
    text = text.strip().replace("×", "*").replace("÷", "/").replace("−", "-").replace("√", "sqrt")
    # Accept proper thousands groups when pasting, but reject ambiguous 1,2.
    text = re.sub(r"(?<![\d.,])\d{1,3}(?:,\d{3})+(?:\.\d*)?(?![\d.,])",
                  lambda match: match.group().replace(",", ""), text)
    if text.startswith("NZ$"):
        text = text[3:].lstrip()
    elif text.startswith("$"):
        text = text[1:].lstrip()
    return text


@dataclass(frozen=True)
class _Value:
    number: Decimal
    percent: bool = False


class _Parser:
    def __init__(self, expression: str):
        if len(expression) > 512:
            raise CalculationError("Keep calculations under 512 characters.")
        self.tokens: list[str] = []
        cursor = 0
        while cursor < len(expression):
            match = TOKEN.match(expression, cursor)
            if not match:
                raise CalculationError("Use numbers, +, −, ×, ÷, %, or brackets.")
            self.tokens.append(match.group(1))
            cursor = match.end()
        if len(self.tokens) > 200:
            raise CalculationError("That calculation has too many steps.")
        self.index = 0

    def peek(self) -> str:
        return self.tokens[self.index] if self.index < len(self.tokens) else ""

    def take(self) -> str:
        token = self.peek()
        if not token:
            raise CalculationError("Finish the calculation first.")
        self.index += 1
        return token

    def expression(self) -> _Value:
        left = self.term()
        while self.peek() in ("+", "-"):
            operator = self.take()
            right = self.term()
            amount = left.number * right.number if right.percent else right.number
            left = _Value(_bound(left.number + amount if operator == "+" else left.number - amount))
        return left

    def term(self) -> _Value:
        left = self.unary()
        while self.peek() in ("*", "/"):
            operator = self.take()
            right = self.unary().number
            if operator == "/" and not right:
                raise CalculationError("You cannot divide by zero.")
            left = _Value(_bound(left.number * right if operator == "*" else left.number / right))
        return left

    def unary(self) -> _Value:
        if self.peek() in ("+", "-"):
            operator = self.take()
            value = self.unary()
            return _Value(-value.number if operator == "-" else value.number, value.percent)
        if self.peek() == "sqrt":
            self.take()
            if self.take() != "(":
                raise CalculationError("Put brackets around a square root: sqrt(9).")
            number = self.expression().number
            if self.take() != ")":
                raise CalculationError("A closing bracket is missing.")
            if number < 0:
                raise CalculationError("A negative number has no real square root.")
            result = _Value(_bound(number.sqrt()))
        elif self.peek() == "(":
            self.take()
            result = self.expression()
            if self.take() != ")":
                raise CalculationError("A closing bracket is missing.")
        else:
            token = self.take()
            if not re.fullmatch(NUMBER, token):
                raise CalculationError("Enter a number here.")
            result = _Value(_bound(Decimal(token)))
        while self.peek() == "%":
            self.take()
            result = _Value(_bound(result.number / HUNDRED), True)
        return result


def calculate(expression: str) -> Decimal:
    """Parse only the supported arithmetic grammar, using Decimal throughout."""
    expression = _normalise(expression)
    if not expression:
        raise CalculationError("Enter a number first.")
    try:
        with localcontext() as ctx:
            ctx.prec = 34
            parser = _Parser(expression)
            result = parser.expression().number
            if parser.peek():
                raise CalculationError("Check your brackets and arithmetic signs.")
            return _bound(result)
    except CalculationError:
        raise
    except (DecimalException, RecursionError, OverflowError) as error:
        raise CalculationError("That calculation is outside the supported range.") from error


def amount(text: str, label: str = "amount", *, negative: bool = False) -> Decimal:
    text = _normalise(text)
    if not re.fullmatch(r"[+-]?" + NUMBER, text):
        raise CalculationError(f"Enter a valid {label}.")
    try:
        value = Decimal(text)
        if not value.is_finite() or abs(value) > MAX_AMOUNT:
            raise CalculationError(f"Keep the {label} below one quintillion.")
        if value < 0 and not negative:
            raise CalculationError(f"The {label} cannot be negative.")
        if value and value.adjusted() < -12:
            raise CalculationError(f"The {label} is too small.")
        return value
    except DecimalException as error:
        raise CalculationError(f"Enter a valid {label}.") from error


@dataclass(frozen=True)
class BusinessResult:
    title: str
    value: Decimal
    rows: tuple[tuple[str, str], ...]
    description: str


def business(mode: str, first: str, rate: str, *, included: bool = False) -> BusinessResult:
    base = amount(first, "amount" if mode == "GST" else "price" if mode == "Discount" else "cost",
                  negative=(mode == "GST"))
    percent = amount(rate, "percentage")
    with localcontext() as ctx:
        ctx.prec = 48
        fraction = percent / HUNDRED
        p = plain(percent)
        if mode == "GST":
            if percent > 100:
                raise CalculationError("Use a GST rate between 0% and 100%.")
            if included:
                total = base.quantize(CENT, rounding=ROUND_HALF_UP)
                tax = (base * fraction / (1 + fraction)).quantize(CENT, rounding=ROUND_HALF_UP)
                net = total - tax
            else:
                net = base.quantize(CENT, rounding=ROUND_HALF_UP)
                tax = (base * fraction).quantize(CENT, rounding=ROUND_HALF_UP)
                total = net + tax
            rows = (("Before GST", money(net)), (f"GST ({p}%)", money(tax)), ("Including GST", money(total)))
            title, value = ("Before GST", net) if included else ("Including GST", total)
            description = f"Remove {p}% GST from {money(base)}" if included else f"Add {p}% GST to {money(base)}"
        elif mode == "Discount":
            if percent > 100:
                raise CalculationError("Use a discount between 0% and 100%.")
            original = base.quantize(CENT, rounding=ROUND_HALF_UP)
            saving = (base * fraction).quantize(CENT, rounding=ROUND_HALF_UP)
            value = original - saving
            title = "Discounted price"
            rows = (("Original price", money(original)), (f"You save ({p}%)", money(saving)))
            description = f"{p}% discount on {money(base)}"
        elif mode in ("Profit margin", "Markup"):
            if base <= 0:
                raise CalculationError("Enter a cost greater than zero.")
            if mode == "Profit margin" and percent >= 100:
                raise CalculationError("The profit margin must be below 100%.")
            value = (base / (1 - fraction) if mode == "Profit margin" else base * (1 + fraction))
            value = value.quantize(CENT, rounding=ROUND_HALF_UP)
            cost = base.quantize(CENT, rounding=ROUND_HALF_UP)
            if not value or not cost:
                raise CalculationError("Use a cost of at least one cent.")
            profit = value - cost
            other_label = "Markup" if mode == "Profit margin" else "Profit margin"
            other_value = profit / (cost if mode == "Profit margin" else value) * HUNDRED
            rows = (("Cost", money(cost)), ("Profit", money(profit)), (other_label, f"{other_value:.2f}%"))
            title = "Selling price"
            description = f"{p}% {mode.lower()} on {money(base)}"
        else:
            raise CalculationError("Choose a business calculation.")
        if abs(value) > MAX_AMOUNT:
            raise CalculationError("That result is too large. Use a smaller amount or percentage.")
        return BusinessResult(title, value, rows, description)
