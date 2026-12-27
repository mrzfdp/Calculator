"""Touch-friendly Kivy calculator for Android (also runs on desktop)."""

from kivy.app import App
from kivy.core.window import Window
from kivy.graphics import Color, RoundedRectangle
from kivy.metrics import dp, sp
from kivy.uix.boxlayout import BoxLayout
from kivy.uix.button import Button
from kivy.uix.gridlayout import GridLayout
from kivy.uix.label import Label
from kivy.uix.popup import Popup
from kivy.uix.scrollview import ScrollView
from kivy.utils import get_color_from_hex, platform

from calculator_engine import CalculatorEngine


BACKGROUND = get_color_from_hex("#0F172A")
PANEL = get_color_from_hex("#1E293B")
NUMBER = get_color_from_hex("#334155")
FUNCTION = get_color_from_hex("#475569")
OPERATOR = get_color_from_hex("#2563EB")
CLEAR = get_color_from_hex("#DC2626")
EQUALS = get_color_from_hex("#059669")
WHITE = get_color_from_hex("#F8FAFC")
MUTED = get_color_from_hex("#94A3B8")
ERROR = get_color_from_hex("#FB7185")

Window.clearcolor = BACKGROUND
if platform != "android":
    Window.size = (380, 720)


def align_label(label):
    """Give a label's horizontal alignment a real text bounding box."""
    label.bind(size=lambda instance, size: setattr(instance, "text_size", size))
    return label


class RoundedButton(Button):
    def __init__(self, fill=NUMBER, **kwargs):
        super().__init__(**kwargs)
        self._normal_fill = fill
        self.background_normal = ""
        self.background_down = ""
        self.background_color = (0, 0, 0, 0)
        with self.canvas.before:
            self._fill_color = Color(*fill)
            self._rectangle = RoundedRectangle(
                pos=self.pos, size=self.size, radius=[dp(16)]
            )
        self.bind(pos=self._update_canvas, size=self._update_canvas, state=self._update_canvas)

    def _update_canvas(self, *_):
        self._rectangle.pos = self.pos
        self._rectangle.size = self.size
        self._fill_color.rgba = (
            tuple(min(1, value + 0.10) for value in self._normal_fill[:3]) + (1,)
            if self.state == "down"
            else self._normal_fill
        )


class CalculatorLayout(BoxLayout):
    def __init__(self, **kwargs):
        super().__init__(
            orientation="vertical",
            padding=[dp(16), dp(18), dp(16), dp(16)],
            spacing=dp(12),
            **kwargs,
        )
        self.engine = CalculatorEngine()
        self._history_popup = None
        self._build_header()
        self._build_display()
        self._build_keypad()
        Window.bind(on_key_down=self._on_key_down)

    def _build_header(self):
        header = BoxLayout(size_hint_y=None, height=dp(50), spacing=dp(8))
        title = align_label(Label(
            text="Calculator", font_size=sp(22), bold=True,
            color=WHITE, halign="left", valign="middle",
        ))
        history_button = RoundedButton(
            text="History", fill=NUMBER, color=WHITE, font_size=sp(16),
            size_hint_x=None, width=dp(104),
        )
        history_button.bind(on_release=self.show_history)
        header.add_widget(title)
        header.add_widget(history_button)
        self.add_widget(header)

    def _build_display(self):
        panel = BoxLayout(
            orientation="vertical", size_hint_y=0.27,
            padding=[dp(18), dp(8), dp(18), dp(8)],
        )
        with panel.canvas.before:
            Color(*PANEL)
            rectangle = RoundedRectangle(pos=panel.pos, size=panel.size, radius=[dp(22)])
        panel.bind(
            pos=lambda _, value: setattr(rectangle, "pos", value),
            size=lambda _, value: setattr(rectangle, "size", value),
        )
        self.prev_label = align_label(Label(
            text="", font_size=sp(17), color=MUTED,
            halign="right", valign="bottom", size_hint_y=0.38, shorten=True,
        ))
        self.curr_label = align_label(Label(
            text="0", font_size=sp(46), bold=True, color=WHITE,
            halign="right", valign="middle", size_hint_y=0.62, shorten=True,
        ))
        panel.add_widget(self.prev_label)
        panel.add_widget(self.curr_label)
        self.add_widget(panel)

    def _build_keypad(self):
        keypad = GridLayout(cols=4, spacing=dp(10), size_hint_y=0.73)
        keys = [
            ("C", CLEAR, "clear"), ("DEL", FUNCTION, "backspace"),
            ("%", FUNCTION, "percent"), ("÷", OPERATOR, "/"),
            ("7", NUMBER, "7"), ("8", NUMBER, "8"),
            ("9", NUMBER, "9"), ("×", OPERATOR, "*"),
            ("4", NUMBER, "4"), ("5", NUMBER, "5"),
            ("6", NUMBER, "6"), ("−", OPERATOR, "-"),
            ("1", NUMBER, "1"), ("2", NUMBER, "2"),
            ("3", NUMBER, "3"), ("+", OPERATOR, "+"),
            ("±", FUNCTION, "sign"), ("0", NUMBER, "0"),
            (".", NUMBER, "."), ("=", EQUALS, "equals"),
        ]
        for text, fill, action in keys:
            button = RoundedButton(
                text=text, fill=fill, font_size=sp(24), bold=True, color=WHITE,
            )
            button.bind(on_release=lambda _, selected=action: self.on_press_action(selected))
            keypad.add_widget(button)
        self.add_widget(keypad)

    def on_press_action(self, action):
        if action in "0123456789.":
            self.engine.input_char(action)
        elif action in self.engine.OP_SYMBOL:
            self.engine.set_operator(action)
        elif action == "clear":
            self.engine.reset()
        elif action == "backspace":
            self.engine.backspace()
        elif action == "sign":
            self.engine.toggle_sign()
        elif action == "percent":
            self.engine.percent()
        elif action == "equals":
            self.engine.equals()
        self.refresh()

    def refresh(self):
        self.prev_label.text = self.engine.prev_text
        self.curr_label.text = self.engine.current
        length = len(self.engine.current)
        self.curr_label.font_size = sp(
            22 if self.engine.has_error or length > 18 else
            27 if length > 14 else 34 if length > 10 else 46
        )
        self.curr_label.color = ERROR if self.engine.has_error else WHITE

    def show_history(self, *_):
        if self._history_popup is not None:
            return
        content = BoxLayout(
            orientation="vertical", spacing=dp(12),
            padding=[dp(12), dp(10), dp(12), dp(12)],
        )
        scroll = ScrollView(do_scroll_x=False)
        if self.engine.history:
            entries = GridLayout(cols=1, spacing=dp(8), size_hint_y=None)
            entries.bind(minimum_height=entries.setter("height"))
            for expression, result in self.engine.history:
                row = BoxLayout(
                    orientation="vertical", size_hint_y=None, height=dp(66),
                )
                row.add_widget(align_label(Label(
                    text=expression + " =", font_size=sp(15), color=MUTED,
                    halign="right", valign="middle", shorten=True,
                )))
                row.add_widget(align_label(Label(
                    text=result, font_size=sp(22), bold=True, color=WHITE,
                    halign="right", valign="middle", shorten=True,
                )))
                entries.add_widget(row)
            scroll.add_widget(entries)
        else:
            scroll.add_widget(Label(
                text="No calculations yet.", font_size=sp(17), color=MUTED,
            ))
        content.add_widget(scroll)

        footer = BoxLayout(size_hint_y=None, height=dp(48), spacing=dp(10))
        clear_button = RoundedButton(
            text="Clear history", fill=FUNCTION, color=WHITE, font_size=sp(15),
            disabled=not self.engine.history,
        )
        close_button = RoundedButton(
            text="Close", fill=OPERATOR, color=WHITE, font_size=sp(15),
        )
        footer.add_widget(clear_button)
        footer.add_widget(close_button)
        content.add_widget(footer)

        popup = Popup(
            title="History", content=content, size_hint=(0.92, 0.72),
            separator_color=OPERATOR,
        )
        self._history_popup = popup
        popup.bind(on_dismiss=lambda *_: setattr(self, "_history_popup", None))
        close_button.bind(on_release=popup.dismiss)

        def clear_history(*_):
            self.engine.clear_history()
            popup.dismiss()

        clear_button.bind(on_release=clear_history)
        popup.open()

    def _on_key_down(self, _, key, scancode, text, modifiers):
        """Optional desktop keyboard support; Android is primarily touch-driven."""
        if self._history_popup is not None:
            return False
        if text and text in "0123456789.+-*/%":
            self.on_press_action("percent" if text == "%" else text)
        elif key in (8, 127):
            self.on_press_action("backspace")
        elif key in (13, 271):
            self.on_press_action("equals")
        else:
            return False
        return True


class CalculatorAndroidApp(App):
    def build(self):
        self.title = "Calculator"
        return CalculatorLayout()


if __name__ == "__main__":
    CalculatorAndroidApp().run()
