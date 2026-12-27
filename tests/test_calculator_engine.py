"""Run with: python -m unittest discover -s tests -v"""

import unittest

from calculator_engine import CalculatorEngine


class CalculatorEngineTests(unittest.TestCase):
    def setUp(self):
        self.calculator = CalculatorEngine()

    def press(self, *buttons):
        for button in buttons:
            if button in "0123456789.":
                self.calculator.input_char(button)
            elif button in CalculatorEngine.OP_SYMBOL:
                self.calculator.set_operator(button)
            elif button == "=":
                self.calculator.equals()
            elif button == "C":
                self.calculator.reset()
            elif button == "DEL":
                self.calculator.backspace()
            elif button == "%":
                self.calculator.percent()
            elif button == "±":
                self.calculator.toggle_sign()
            else:
                raise ValueError(button)

    def test_decimal_arithmetic_is_exact_for_common_inputs(self):
        self.press("0", ".", "1", "+", "0", ".", "2", "=")
        self.assertEqual(self.calculator.current, "0.3")
        self.assertEqual(self.calculator.history, [("0.1 + 0.2", "0.3")])

    def test_decimal_point_and_leading_zero(self):
        self.press("0", "0", ".", ".", "5")
        self.assertEqual(self.calculator.current, "0.5")
        self.press("DEL", "DEL")
        self.assertEqual(self.calculator.current, "0")
        self.press("DEL")
        self.assertEqual(self.calculator.current, "0")

    def test_operator_can_be_replaced_before_right_operand(self):
        self.press("7", "+", "-", "2", "=")
        self.assertEqual(self.calculator.current, "5")
        self.assertEqual(self.calculator.prev_text, "7 − 2 =")

    def test_chained_operations_are_evaluated_as_pressed(self):
        self.press("2", "+", "3", "*", "4", "=")
        self.assertEqual(self.calculator.current, "20")
        self.assertEqual(self.calculator.history, [("5 × 4", "20")])

    def test_equals_with_no_right_operand_reuses_left_operand(self):
        self.press("5", "+", "=")
        self.assertEqual(self.calculator.current, "10")

    def test_repeated_equals_repeats_last_operation(self):
        self.press("8", "/", "2", "=", "=")
        self.assertEqual(self.calculator.current, "2")
        self.assertEqual(
            self.calculator.history,
            [("4 ÷ 2", "2"), ("8 ÷ 2", "4")],
        )

    def test_divide_by_zero_and_recovery(self):
        self.press("5", "/", "0", "=")
        self.assertTrue(self.calculator.has_error)
        self.assertEqual(self.calculator.current, "Cannot divide by zero")
        self.assertEqual(self.calculator.history, [])
        self.press("7", "+", "1", "=")
        self.assertFalse(self.calculator.has_error)
        self.assertEqual(self.calculator.current, "8")

    def test_clear_preserves_history_but_clears_operation(self):
        self.press("2", "+", "3", "=", "C", "9", "=")
        self.assertEqual(self.calculator.current, "9")
        self.assertEqual(self.calculator.prev_text, "")
        self.assertEqual(self.calculator.history, [("2 + 3", "5")])
        self.calculator.clear_history()
        self.assertEqual(self.calculator.history, [])

    def test_new_digit_after_result_starts_new_calculation(self):
        self.press("1", "+", "1", "=", "9", "=")
        self.assertEqual(self.calculator.current, "9")
        self.assertEqual(self.calculator.prev_text, "")
        self.assertEqual(len(self.calculator.history), 1)

    def test_sign_percent_and_backspace(self):
        self.press("1", "2", "DEL", "±")
        self.assertEqual(self.calculator.current, "-1")
        self.press("±", "0", "0", "%")
        self.assertEqual(self.calculator.current, "1")
        self.press("3")
        self.assertEqual(self.calculator.current, "3")

    def test_percent_divides_the_current_value_by_100(self):
        self.press("2", "0", "0", "*", "1", "0", "%", "=")
        self.assertEqual(self.calculator.current, "20")
        self.assertEqual(self.calculator.history, [("200 × 0.1", "20")])

    def test_sign_does_not_change_a_waiting_left_operand(self):
        self.press("5", "+", "±", "2", "=")
        self.assertEqual(self.calculator.current, "7")
        self.press("±", "=")
        self.assertEqual(self.calculator.current, "-7")
        self.assertEqual(len(self.calculator.history), 1)

    def test_input_is_limited_and_big_results_use_scientific_notation(self):
        for digit in "9" * 20:
            self.calculator.input_char(digit)
        self.assertEqual(self.calculator.current, "9" * 14)
        self.press("+", "1", "=")
        self.assertEqual(self.calculator.current, "1e+14")
        self.press("DEL")  # An evaluated result is not editable until a new digit.
        self.assertEqual(self.calculator.current, "1e+14")

    def test_history_keeps_newest_fifteen_entries(self):
        for _ in range(18):
            self.press("C", "1", "+", "1", "=")
        self.assertEqual(len(self.calculator.history), 15)
        self.assertEqual(self.calculator.history[0], ("1 + 1", "2"))

    def test_invalid_input_is_rejected(self):
        for char in ("", "a", "12"):
            with self.subTest(char=char), self.assertRaises(ValueError):
                self.calculator.input_char(char)

    def test_result_out_of_range_is_an_error(self):
        self.calculator.current = "9e+99"
        self.press("*", "9", "=")
        self.assertTrue(self.calculator.has_error)
        self.assertEqual(self.calculator.current, "Result out of range")


if __name__ == "__main__":
    unittest.main()
