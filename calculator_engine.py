"""Calculator state and arithmetic, independent of Kivy and safe to unit-test.

Operations are applied as buttons are pressed (like a pocket calculator), not
as a parsed expression. Decimal avoids binary floating-point surprises such as
0.1 + 0.2 displaying as 0.30000000000000004.
"""

from decimal import Decimal, DecimalException, ROUND_HALF_UP, localcontext


class CalculatorEngine:
    OP_SYMBOL = {"+": "+", "-": "−", "*": "×", "/": "÷"}
    MAX_INPUT_DIGITS = 14
    SIGNIFICANT_DIGITS = 14
    HISTORY_LIMIT = 15

    def __init__(self):
        self.history = []
        self.reset()

    def reset(self):
        """Clear the current calculation, but keep the session's history."""
        self.current = "0"
        self.first_value = None
        self.operator = None
        self.wait_next = False
        self.has_error = False
        self.prev_text = ""
        self.last_operator = None
        self.last_operand = None

    def clear_history(self):
        self.history.clear()

    @classmethod
    def format_number(cls, number):
        """Keep up to 14 significant digits and use scientific notation if needed."""
        if not isinstance(number, Decimal):
            number = Decimal(str(number))
        if not number.is_finite():
            raise ValueError("Non-finite result")
        if number.is_zero():
            return "0"

        exponent = number.adjusted()
        if exponent > 13 or exponent < -8:
            mantissa, power = format(number, ".13E").split("E")
            return f"{mantissa.rstrip('0').rstrip('.')}e{int(power):+d}"

        quantum = Decimal(1).scaleb(exponent - cls.SIGNIFICANT_DIGITS + 1)
        with localcontext() as context:
            context.prec = 32
            rounded = number.quantize(quantum, rounding=ROUND_HALF_UP)
        # Rounding 99999999999999.9 may cross into scientific-notation range.
        if rounded.adjusted() > 13:
            return cls.format_number(rounded)
        text = format(rounded, "f")
        return text.rstrip("0").rstrip(".") if "." in text else text

    @staticmethod
    def _compute(left, right, operator):
        if operator == "/" and right == 0:
            raise ZeroDivisionError
        with localcontext() as context:
            context.prec = 32
            if operator == "+":
                result = left + right
            elif operator == "-":
                result = left - right
            elif operator == "*":
                result = left * right
            elif operator == "/":
                result = left / right
            else:
                raise ValueError("Unknown operator")
        if not result.is_finite() or (result and abs(result.adjusted()) > 99):
            raise OverflowError
        return result

    def _calculate(self, left, right, operator):
        try:
            return self.format_number(self._compute(left, right, operator))
        except ZeroDivisionError:
            self._set_error("Cannot divide by zero")
        except (DecimalException, OverflowError, ValueError):
            self._set_error("Result out of range")
        return None

    def _clear_repeat(self):
        self.last_operator = None
        self.last_operand = None

    def input_char(self, char):
        if not isinstance(char, str) or len(char) != 1 or char not in "0123456789.":
            raise ValueError("Only digits and decimal point can be entered")
        if self.has_error:
            self.reset()

        # A digit after '=' starts a new calculation; a digit after an operator
        # starts its right operand. Scientific notation must not be edited as
        # though its exponent were a string of ordinary input digits.
        if self.wait_next or "e" in self.current.lower():
            if self.operator is None:
                self.prev_text = ""
                self._clear_repeat()
            self.current = "0." if char == "." else char
            self.wait_next = False
            return

        if char == ".":
            if "." not in self.current:
                self.current += "."
        elif sum(digit.isdigit() for digit in self.current) < self.MAX_INPUT_DIGITS:
            if self.current == "0":
                self.current = char
            elif self.current == "-0":
                self.current = "-" + char
            else:
                self.current += char

    def set_operator(self, next_operator):
        if next_operator not in self.OP_SYMBOL:
            raise ValueError("Unknown operator")
        if self.has_error:
            return

        if self.first_value is None:
            self.first_value = Decimal(self.current)
        elif self.operator is not None and not self.wait_next:
            result = self._calculate(
                self.first_value, Decimal(self.current), self.operator
            )
            if result is None:
                return
            self.current = result
            self.first_value = Decimal(result)

        # Pressing another operator while waiting for a digit replaces it.
        self.operator = next_operator
        self.wait_next = True
        self._clear_repeat()
        self.prev_text = f"{self.format_number(self.first_value)} {self.OP_SYMBOL[next_operator]}"

    def equals(self):
        if self.has_error:
            return
        if self.operator is not None:
            left = self.first_value
            right = Decimal(self.current)
            operator = self.operator
        elif self.wait_next and self.last_operator is not None:
            left = Decimal(self.current)
            right = self.last_operand
            operator = self.last_operator
        else:
            return

        result = self._calculate(left, right, operator)
        if result is None:
            return
        expression = (
            f"{self.format_number(left)} {self.OP_SYMBOL[operator]} "
            f"{self.format_number(right)}"
        )
        self.history.insert(0, (expression, result))
        del self.history[self.HISTORY_LIMIT :]
        self.prev_text = expression + " ="
        self.current = result
        self.first_value = None
        self.operator = None
        self.wait_next = True
        self.last_operator = operator
        self.last_operand = right

    def backspace(self):
        if self.has_error:
            self.reset()
        elif not self.wait_next:
            if "e" in self.current.lower():
                self.current = "0"
            else:
                self.current = self.current[:-1] or "0"
                if self.current == "-":
                    self.current = "0"

    def toggle_sign(self):
        if self.has_error or (self.wait_next and self.operator is not None):
            return
        if self.wait_next:
            self.wait_next = False
            self.prev_text = ""
            self._clear_repeat()
        if self.current != "0":
            self.current = (
                self.current[1:] if self.current.startswith("-") else "-" + self.current
            )

    def percent(self):
        if self.has_error or (self.wait_next and self.operator is not None):
            return
        if self.wait_next:
            self.prev_text = ""
            self._clear_repeat()
        result = self._calculate(Decimal(self.current), Decimal(100), "/")
        if result is not None:
            self.current = result
            # With no pending operation, the next digit starts a fresh value.
            self.wait_next = self.operator is None

    def _set_error(self, message):
        self.has_error = True
        self.current = message
        self.first_value = None
        self.operator = None
        self.wait_next = True
        self.prev_text = ""
        self._clear_repeat()
