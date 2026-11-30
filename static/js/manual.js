/*
 * Seclusa Calc — built-in user manual data & safe DOM renderer.
 *
 * Pure data + createElement/textContent rendering (no innerHTML, no eval,
 * CSP & Trusted Types clean, zero network access).
 */

(function (root) {
  "use strict";

  var TABS = [
    { id: "all", label: "All" },
    { id: "basics", label: "Basics" },
    { id: "display", label: "Display & Keys" },
    { id: "shift", label: "2nd Shift" },
    { id: "percent", label: "% & Memory" },
    { id: "trig", label: "Trig & Angles" },
    { id: "powers", label: "Powers & Logs" },
    { id: "tools", label: "Math Tools" },
    { id: "convert", label: "Unit Converter" },
    { id: "keyboard", label: "Keyboard" }
  ];

  var QUICK_HIGHLIGHTS = [
    {
      title: "Full expressions",
      body: "Type entire formulas like 2+3×(4+5) and press =. Standard order of operations and implicit multiplication (2π, 3(4+5)) work automatically."
    },
    {
      title: "2nd shift",
      body: "Tap 2nd to flip dual-label keys to their alternate function (sin → asin, ( → comma). Resets automatically after one key."
    },
    {
      title: "Percent of a value",
      body: "Built for real calculations: 200+10% = 220 (tax/tip), 200−10% = 180 (discount), 200×15% = 30, and 50÷200% = 25."
    },
    {
      title: "Unit converter",
      body: "Tap Conv (bottom-right) to convert across 11 categories right on the LCD, then tap →Calc to drop the converted result back into your calculation."
    },
    {
      title: "Private & offline",
      body: "Zero accounts, tracking, or network calls. Your last result, memory, angle mode, converter units, and theme stay on this device."
    }
  ];

  /* Compact reference table shown inside the 2nd Shift section. */
  var SECOND_REFERENCE = [
    { primary: "sin", alt: "asin", note: "Inverse sine" },
    { primary: "cos", alt: "acos", note: "Inverse cosine" },
    { primary: "tan", alt: "atan", note: "Inverse tangent" },
    { primary: "cot", alt: "sec", note: "Secant (1 ÷ cos)" },
    { primary: "csc", alt: "atan2", note: "Two-arg arctan(y, x)" },
    { primary: "ln", alt: "eˣ", note: "Natural exponential exp(x)" },
    { primary: "sinh", alt: "asinh", note: "Inverse hyperbolic sine" },
    { primary: "cosh", alt: "acosh", note: "Inverse hyperbolic cosine" },
    { primary: "tanh", alt: "atanh", note: "Inverse hyperbolic tangent" },
    { primary: "log", alt: "10ˣ", note: "Power of 10" },
    { primary: "log₂", alt: "2ˣ", note: "Power of 2" },
    { primary: "√", alt: "∛", note: "Cube root" },
    { primary: "xʸ", alt: "ʸ√x", note: "n-th root: root(n, x)" },
    { primary: "x²", alt: "x³", note: "Cube (^3)" },
    { primary: "π", alt: "φ", note: "Golden ratio (1.618…)" },
    { primary: "e", alt: "rand", note: "Random number [0, 1)" },
    { primary: "(", alt: ",", note: "Argument separator comma" },
    { primary: ")", alt: "|x|", note: "Absolute value abs(x)" },
    { primary: "n!", alt: "nPr", note: "Permutations npr(n, r)" },
    { primary: "floor", alt: "round", note: "Nearest integer" },
    { primary: "ceil", alt: "trunc", note: "Drop decimal part" },
    { primary: "±", alt: "EE", note: "Scientific exponent" },
    { primary: "%", alt: "frac", note: "Fractional part" },
    { primary: "1/x", alt: "sign", note: "Sign (−1, 0, or 1)" },
    { primary: "Ans", alt: "deg", note: "Radians → degrees" }
  ];

  var KEYBOARD_SHORTCUTS = [
    { keys: ["0–9", "."], action: "Digits and decimal point", example: "12.5" },
    { keys: ["+", "-", "*", "/"], action: "Add, subtract, multiply (×), divide (÷)", example: "8*5 → 8×5" },
    { keys: ["%"], action: "Percent of a value", example: "200+10% = 220" },
    { keys: ["^"], action: "Power (xʸ)", example: "2^10 = 1024" },
    { keys: ["(", ")"], action: "Grouping parentheses", example: "(2+3)*4 = 20" },
    { keys: ["!"], action: "Factorial (n!)", example: "5! = 120" },
    { keys: ["Enter", "="], action: "Evaluate expression", example: "Shows expr=answer" },
    { keys: ["Backspace"], action: "Delete last character (⌫)", example: "Fixes last digit" },
    { keys: ["Delete", "Esc"], action: "All clear (AC); Esc closes open sheets or exits Converter first", example: "Resets display to 0" },
    { keys: ["p"], action: "Insert π (ignored with Ctrl/Cmd/Alt)", example: "2p → 2π" },
    { keys: ["e"], action: "Insert Euler’s number e (ignored with Ctrl/Cmd/Alt)", example: "e^2" }
  ];

  /*
   * Each key badge: { label: string, tone?: "digit"|"fn"|"op"|"warn"|"eq"|"shift"|"chip" }
   * Each example:
   *   input: human-readable expression or key sequence
   *   result: expected display string (verified by test/logic.test.mjs when tryKeys is present)
   *   note?: short explanation
   *   tryKeys?: array of Calc.applyKey inputs to run live
   *   angleMode?: "deg" | "rad" | "grad"
   *   dynamicResult?: true (for rand())
   */
  var SECTIONS = [
    {
      id: "basics",
      cat: "basics",
      title: "Everyday Math & Expression Rules",
      intro: "Enter expressions naturally from left to right. Seclusa Calc evaluates using full mathematical precedence, not simple left-to-right running totals.",
      items: [
        {
          id: "digits-ops",
          keys: [
            { label: "0–9", tone: "digit" },
            { label: ".", tone: "digit" },
            { label: "+", tone: "op" },
            { label: "−", tone: "op" },
            { label: "×", tone: "op" },
            { label: "÷", tone: "op" },
            { label: "=", tone: "eq" }
          ],
          title: "Arithmetic & Equals",
          desc: "Enter numbers and operators, then press = to calculate. After =, the sum stays faded beside the full-ink answer. + − × ÷ % and n! continue from that answer. A digit, function, constant, or xʸ starts a new expression.",
          keywords: "add subtract multiply divide decimal equals chain continue arithmetic",
          examples: [
            {
              input: "12.5 + 7.5 =",
              result: "20",
              note: "Basic addition",
              tryKeys: ["1", "2", ".", "5", "+", "7", ".", "5", "="]
            },
            {
              input: "15 ÷ 4 =",
              result: "3.75",
              note: "Exact decimal division",
              tryKeys: ["1", "5", "÷", "4", "="]
            },
            {
              input: "6 × 7 =  then  + 8 =",
              result: "50",
              note: "Operator right after = continues from 42",
              tryKeys: ["6", "×", "7", "=", "+", "8", "="]
            }
          ]
        },
        {
          id: "pemdas",
          keys: [
            { label: "(", tone: "fn" },
            { label: ")", tone: "fn" }
          ],
          title: "Order of Operations & Parentheses",
          desc: "Evaluates in standard scientific order: parentheses ( ) → factorial ! → unary minus − → powers ^ (right-to-left) → multiply × / divide ÷ → add + / subtract −. Use parentheses to group sub-expressions.",
          keywords: "pemdas bodmas brackets parentheses precedence order grouping",
          examples: [
            {
              input: "2 + 3 × 4 =",
              result: "14",
              note: "Multiplication runs before addition",
              tryKeys: ["2", "+", "3", "×", "4", "="]
            },
            {
              input: "(2 + 3) × 4 =",
              result: "20",
              note: "Parentheses override precedence",
              tryKeys: ["(", "2", "+", "3", ")", "×", "4", "="]
            }
          ]
        },
        {
          id: "implicit-mul",
          keys: [
            { label: "2π", tone: "chip" },
            { label: "3(4+5)", tone: "chip" }
          ],
          title: "Implicit Multiplication",
          desc: "You do not need to press × before parentheses, constants (π, e, φ), Ans, or function names. Placing a number or closing bracket directly beside them multiplies automatically.",
          keywords: "implicit multiply shorthand adjacent parentheses constants",
          examples: [
            {
              input: "3(4 + 5) =",
              result: "27",
              note: "Number beside parenthesis",
              tryKeys: ["3", "(", "4", "+", "5", ")", "="]
            },
            {
              input: "2π =",
              result: "6.28318530718",
              note: "Number beside constant π",
              tryKeys: ["2", "π", "="]
            }
          ]
        },
        {
          id: "sign-toggle",
          keys: [{ label: "±", tone: "fn" }],
          title: "Plus / Minus (Negate)",
          desc: "Flips the sign of your number or wraps the active expression in −(…). Right after =, and after AC while Ans is kept, it negates that answer so you can keep working with it.",
          keywords: "negate negative sign plus minus flip",
          examples: [
            {
              input: "42  →  ±  →  =",
              result: "-42",
              note: "Negates the entered value",
              tryKeys: ["4", "2", "±", "="]
            },
            {
              input: "10 − 3 =  then  ±  →  =",
              result: "-7",
              note: "Negates the previous answer",
              tryKeys: ["1", "0", "-", "3", "=", "±", "="]
            }
          ]
        },
        {
          id: "clear-keys",
          keys: [
            { label: "AC", tone: "warn" },
            { label: "⌫", tone: "warn" }
          ],
          title: "All Clear (AC) & Backspace (⌫)",
          desc: "⌫ deletes the last character while typing, or clears the display after = or Error. AC clears the expression, the error, and 2nd shift back to 0. It keeps Ans, Memory, and the angle mode. Clear saved data (in Theme) is what wipes those.",
          keywords: "ac clear delete backspace erase undo error reset",
          examples: [
            {
              input: "123  →  ⌫  →  4 =",
              result: "124",
              note: "Fix a mistyped final digit",
              tryKeys: ["1", "2", "3", "C", "4", "="]
            },
            {
              input: "9 ÷ 0 =  (Error)  →  AC",
              result: "0",
              note: "Clears an error cleanly",
              tryKeys: ["9", "÷", "0", "=", "AC"]
            }
          ]
        }
      ]
    },
    {
      id: "display",
      cat: "display",
      title: "Display, Indicators & Device Controls",
      intro: "The status row and the display give immediate feedback and one-tap utilities.",
      items: [
        {
          id: "lcd-readout",
          keys: [{ label: "LCD", tone: "chip" }],
          title: "Two-Row Scrollable LCD & Precision",
          desc: "Results format to 12 significant digits. Very large numbers (≥ 10¹²) or tiny decimals (< 10⁻⁹) switch automatically to scientific notation (e.g. 1.2e15). Expressions up to 512 characters wrap cleanly and scroll vertically inside the glass.",
          keywords: "lcd screen display scroll wrap precision digits scientific error",
          examples: [
            {
              input: "10^15 =",
              result: "1e15",
              note: "Auto scientific notation for huge values",
              tryKeys: ["1", "0", "x^y", "1", "5", "="]
            },
            {
              input: "1 ÷ 10^10 =",
              result: "1e-10",
              note: "Auto scientific notation for tiny values",
              tryKeys: ["1", "÷", "1", "0", "x^y", "1", "0", "="]
            }
          ]
        },
        {
          id: "lcd-chips",
          keys: [
            { label: "DEG", tone: "chip" },
            { label: "2nd", tone: "chip" },
            { label: "M", tone: "chip" },
            { label: "Copy", tone: "chip" }
          ],
          title: "Status Chips & Copy Answer",
          desc: "Tap DEG / RAD / GRAD on the LCD to cycle angle units (same as DRG). The orange 2nd badge lights while shift is latched; M shows whenever memory is not zero. Copy copies the answer on the glass (not the faded sum) and does nothing on Error.",
          keywords: "copy clipboard chip indicator deg rad grad status badge",
          examples: [
            {
              input: "Tap Copy after  355 ÷ 113 =",
              result: "3.14159292035",
              note: "Copies the displayed result to clipboard",
              tryKeys: ["3", "5", "5", "÷", "1", "1", "3", "="]
            }
          ]
        },
        {
          id: "theme-privacy",
          keys: [
            { label: "Theme", tone: "chip" },
            { label: "Clear saved data", tone: "chip" }
          ],
          title: "Theme, Auto-Save & Clear Data",
          desc: "Your expression, Ans, Memory, angle mode, and theme are automatically saved locally so reopening the app picks up right where you left off. Open Theme to switch System / Light / Dark or tap Clear saved data to wipe everything stored on this device.",
          keywords: "theme dark light system storage save offline privacy clear data reset",
          examples: [
            {
              input: "Theme → Dark / Light / System",
              result: "Saved locally",
              note: "Zero network requests; works fully offline"
            }
          ]
        }
      ]
    },
    {
      id: "shift",
      cat: "shift",
      title: "The 2nd Shift Layer & Comma Key",
      intro: "Many keys hold two functions. Tap 2nd once to reveal every secondary label directly on the keypad at full font size.",
      items: [
        {
          id: "second-key",
          keys: [{ label: "2nd", tone: "shift" }],
          title: "Using the 2nd Key",
          desc: "Tap 2nd: the button turns orange, an orange 2nd badge appears on the LCD, and dual-function keys flip to their alternate names. The next key turns 2nd off. A key with an alternate inserts that function; a key without one (a digit, for example) is typed as itself. Tap 2nd again to cancel without typing. DRG does not cancel shift.",
          keywords: "2nd shift second layer alternate inverse toggle",
          examples: [
            {
              input: "2nd  →  √  →  27  →  ) =",
              result: "3",
              note: "2nd + √ inserts cbrt( (cube root)",
              tryKeys: ["2nd", "sqrt", "2", "7", ")", "="]
            },
            {
              input: "2nd  →  sin  →  0.5  →  ) =",
              result: "30",
              note: "2nd + sin inserts asin( (DEG mode)",
              angleMode: "deg",
              tryKeys: ["2nd", "sin", "0", ".", "5", ")", "="]
            }
          ]
        },
        {
          id: "comma-key",
          keys: [
            { label: "2nd", tone: "shift" },
            { label: "(", tone: "fn" }
          ],
          title: "Comma ( , ) for Two-Input Functions",
          desc: "Functions that take two inputs (atan2, root, logb, nCr, nPr, hypot, gcd, lcm, min, max) separate their arguments with a comma. Tap 2nd then ( to insert a comma, then finish with ).",
          syntax: "fn(a, b)",
          keywords: "comma separator argument two input parameter syntax",
          examples: [
            {
              input: "hypot(  →  3  →  2nd (  →  4  →  ) =",
              result: "5",
              note: "Inserts hypot(3,4) using 2nd + (",
              tryKeys: ["hypot", "3", "2nd", "(", "4", ")", "="]
            }
          ]
        }
      ],
      showSecondTable: true
    },
    {
      id: "percent",
      cat: "percent",
      title: "Percentage, Memory & Ans",
      intro: "Percent is for discounts, tax, tips, and ratios. Memory and Ans keep running totals.",
      items: [
        {
          id: "percent-key",
          keys: [{ label: "%", tone: "op" }],
          title: "Percentage (%)",
          desc: "Unlike programming languages, % is not remainder. Standalone n% divides by 100. After × it finds b% of a; after + or − it adds or subtracts b% of a; after ÷ it finds what percentage a is of b (a ÷ b × 100).",
          keywords: "percent percentage discount tax tip markup ratio",
          examples: [
            {
              input: "50% =",
              result: "0.5",
              note: "Standalone: 50 ÷ 100",
              tryKeys: ["5", "0", "%", "="]
            },
            {
              input: "200 × 15% =",
              result: "30",
              note: "15% of 200",
              tryKeys: ["2", "0", "0", "×", "1", "5", "%", "="]
            },
            {
              input: "200 + 10% =",
              result: "220",
              note: "Add 10% (e.g. tax or tip)",
              tryKeys: ["2", "0", "0", "+", "1", "0", "%", "="]
            },
            {
              input: "200 − 10% =",
              result: "180",
              note: "Subtract 10% (e.g. discount)",
              tryKeys: ["2", "0", "0", "-", "1", "0", "%", "="]
            },
            {
              input: "50 ÷ 200% =",
              result: "25",
              note: "50 is 25% of 200 (50 ÷ 200 × 100)",
              tryKeys: ["5", "0", "÷", "2", "0", "0", "%", "="]
            }
          ]
        },
        {
          id: "memory-keys",
          keys: [
            { label: "M+", tone: "fn" },
            { label: "M−", tone: "fn" },
            { label: "MR", tone: "fn" },
            { label: "MC", tone: "fn" }
          ],
          title: "Memory (M+, M−, MR, MC)",
          desc: "After =, M+ and M− add or subtract that answer. AC and ⌫ on a finished result leave the screen at 0, and M+ / M− still use Ans. While an expression is on screen, they evaluate that expression. Neither key changes what is showing. MR after = or Error replaces the display with Memory; while you are still typing, MR appends it. MC sets Memory to 0. The M chip shows whenever Memory is not zero.",
          keywords: "memory store recall add subtract clear m+ m- mr mc total",
          examples: [
            {
              input: "15 × 2 = → M+ → 10 = → M+ → MR",
              result: "40",
              note: "Stores 30, then 10; MR replaces the display",
              tryKeys: ["1", "5", "×", "2", "=", "M+", "1", "0", "=", "M+", "MR"]
            },
            {
              input: "With 40 in M: 12 = → M− → MR",
              result: "28",
              note: "Press = before MR. Without it, MR would append and show 1228"
            }
          ]
        },
        {
          id: "ans-key",
          keys: [{ label: "Ans", tone: "fn" }],
          title: "Last Answer (Ans)",
          desc: "Inserts the exact result of the last successful = anywhere in a new formula, including inside functions or powers (ans²). Ans survives AC and a reload. Clear saved data removes it.",
          syntax: "ans",
          keywords: "ans answer previous result reuse chain",
          examples: [
            {
              input: "5 + 5 =  then  Ans × 3 =",
              result: "30",
              note: "Reuses 10 inside a new expression",
              tryKeys: ["5", "+", "5", "=", "ans", "×", "3", "="]
            },
            {
              input: "3 + 4 =  then  Ans x² =",
              result: "49",
              note: "Squares the last answer (7²)",
              tryKeys: ["3", "+", "4", "=", "ans", "x²", "="]
            }
          ]
        }
      ]
    },
    {
      id: "trig",
      cat: "trig",
      title: "Trigonometry, Hyperbolics & Angle Units",
      intro: "All standard, reciprocal, and inverse trig functions respect your active angle mode (DEG, RAD, or GRAD). Hyperbolic functions take plain real numbers.",
      items: [
        {
          id: "drg-mode",
          keys: [{ label: "DRG", tone: "fn" }],
          title: "Angle Mode (DRG: DEG / RAD / GRAD)",
          desc: "Cycles between Degrees (360° per full turn), Radians (2π per turn), and Gradians (400 per turn). You can also tap the DEG/RAD/GRAD chip on the LCD. Pressing DRG does not cancel an active 2nd shift.",
          keywords: "drg deg rad grad degrees radians gradians angle mode",
          examples: [
            {
              input: "In DEG mode:  sin(90) =",
              result: "1",
              note: "90° is a quarter turn",
              angleMode: "deg",
              tryKeys: ["sin", "9", "0", ")", "="]
            },
            {
              input: "In RAD mode:  sin(π ÷ 2) =",
              result: "1",
              note: "π/2 radians = 90°",
              angleMode: "rad",
              tryKeys: ["sin", "π", "÷", "2", ")", "="]
            },
            {
              input: "In GRAD mode:  sin(100) =",
              result: "1",
              note: "100 gradians = 90°",
              angleMode: "grad",
              tryKeys: ["sin", "1", "0", "0", ")", "="]
            }
          ]
        },
        {
          id: "trig-basic",
          keys: [
            { label: "sin", tone: "fn" },
            { label: "cos", tone: "fn" },
            { label: "tan", tone: "fn" }
          ],
          title: "Sine, Cosine & Tangent",
          desc: "Computes standard trigonometric ratios using the active angle unit shown in the top-left of the LCD.",
          syntax: "sin(x) · cos(x) · tan(x)",
          keywords: "sin cos tan sine cosine tangent trig trigonometry",
          examples: [
            {
              input: "sin(30) =",
              result: "0.5",
              note: "DEG mode",
              angleMode: "deg",
              tryKeys: ["sin", "3", "0", ")", "="]
            },
            {
              input: "cos(60) =",
              result: "0.5",
              note: "DEG mode",
              angleMode: "deg",
              tryKeys: ["cos", "6", "0", ")", "="]
            },
            {
              input: "tan(45) =",
              result: "1",
              note: "DEG mode",
              angleMode: "deg",
              tryKeys: ["tan", "4", "5", ")", "="]
            }
          ]
        },
        {
          id: "trig-inv",
          keys: [
            { label: "2nd", tone: "shift" },
            { label: "sin", tone: "fn" },
            { label: "cos", tone: "fn" },
            { label: "tan", tone: "fn" }
          ],
          title: "Inverse Trig (asin, acos, atan)",
          desc: "Returns the angle for a given ratio in the active angle mode. Domain: asin and acos require inputs between −1 and 1; atan accepts any real number.",
          syntax: "asin(x) · acos(x) · atan(x)",
          keywords: "asin acos atan arcsin arccos arctan inverse trig",
          examples: [
            {
              input: "asin(0.5) =",
              result: "30",
              note: "2nd + sin (DEG mode)",
              angleMode: "deg",
              tryKeys: ["2nd", "sin", "0", ".", "5", ")", "="]
            },
            {
              input: "acos(0.5) =",
              result: "60",
              note: "2nd + cos (DEG mode)",
              angleMode: "deg",
              tryKeys: ["2nd", "cos", "0", ".", "5", ")", "="]
            },
            {
              input: "atan(1) =",
              result: "45",
              note: "2nd + tan (DEG mode)",
              angleMode: "deg",
              tryKeys: ["2nd", "tan", "1", ")", "="]
            }
          ]
        },
        {
          id: "trig-recip",
          keys: [
            { label: "cot", tone: "fn" },
            { label: "csc", tone: "fn" },
            { label: "2nd", tone: "shift" },
            { label: "cot → sec", tone: "fn" }
          ],
          title: "Reciprocal Trig (cot, sec, csc)",
          desc: "Cotangent (1 ÷ tan), secant (1 ÷ cos, via 2nd + cot), and cosecant (1 ÷ sin). Respects the active angle mode; undefined poles (like cot(0)) return Error.",
          syntax: "cot(x) · sec(x) · csc(x)",
          keywords: "cot sec csc cotangent secant cosecant reciprocal trig",
          examples: [
            {
              input: "cot(45) =",
              result: "1",
              note: "DEG mode",
              angleMode: "deg",
              tryKeys: ["cot", "4", "5", ")", "="]
            },
            {
              input: "sec(60) =",
              result: "2",
              note: "2nd + cot (DEG mode)",
              angleMode: "deg",
              tryKeys: ["2nd", "cot", "6", "0", ")", "="]
            },
            {
              input: "csc(30) =",
              result: "2",
              note: "DEG mode",
              angleMode: "deg",
              tryKeys: ["csc", "3", "0", ")", "="]
            }
          ]
        },
        {
          id: "atan2",
          keys: [
            { label: "2nd", tone: "shift" },
            { label: "csc → atan2", tone: "fn" }
          ],
          title: "Full-Quadrant Arctangent (atan2)",
          desc: "Returns the angle from the positive x-axis to coordinates (x, y) across all four quadrants (−180° to +180° in DEG). Argument order is y first, then comma (2nd + ( ), then x.",
          syntax: "atan2(y, x)",
          keywords: "atan2 quadrant polar vector angle coordinates",
          examples: [
            {
              input: "atan2(1, 1) =",
              result: "45",
              note: "Quadrant I (DEG mode)",
              angleMode: "deg",
              tryKeys: ["2nd", "csc", "1", "2nd", "(", "1", ")", "="]
            },
            {
              input: "atan2(1, −1) =",
              result: "135",
              note: "Quadrant II (DEG mode)",
              angleMode: "deg",
              tryKeys: ["2nd", "csc", "1", "2nd", "(", "-", "1", ")", "="]
            }
          ]
        },
        {
          id: "hyperbolic",
          keys: [
            { label: "sinh", tone: "fn" },
            { label: "cosh", tone: "fn" },
            { label: "tanh", tone: "fn" },
            { label: "2nd", tone: "shift" }
          ],
          title: "Hyperbolic & Inverse Hyperbolic",
          desc: "Computes sinh, cosh, and tanh; use 2nd on each key for asinh, acosh (x ≥ 1), and atanh (−1 < x < 1). Independent of DEG/RAD/GRAD.",
          syntax: "sinh(x) · cosh(x) · tanh(x) · asinh · acosh · atanh",
          keywords: "sinh cosh tanh asinh acosh atanh hyperbolic",
          examples: [
            {
              input: "cosh(0) =",
              result: "1",
              note: "cosh(0) is always 1",
              tryKeys: ["cosh", "0", ")", "="]
            },
            {
              input: "asinh(sinh(2)) =",
              result: "2",
              note: "Inverse undoes sinh",
              tryKeys: ["2nd", "sinh", "sinh", "2", ")", ")", "="]
            }
          ]
        },
        {
          id: "angle-convert",
          keys: [
            { label: "2nd", tone: "shift" },
            { label: "Ans → deg", tone: "fn" },
            { label: "rad", tone: "fn" },
            { label: "→grad", tone: "fn" }
          ],
          title: "Angle Converters (deg, rad, →grad)",
          desc: "Direct unit conversion functions: rad(x) converts degrees → radians; deg(x) (2nd + Ans) converts radians → degrees; grad(x) (→grad) converts radians → gradians. Tip: to convert degrees to gradians, nest grad(rad(x)).",
          syntax: "rad(deg) · deg(rad) · grad(rad)",
          keywords: "convert deg rad grad radians degrees gradians unit conversion",
          examples: [
            {
              input: "rad(180) =",
              result: "3.14159265359",
              note: "180° in radians (= π)",
              tryKeys: ["rad", "1", "8", "0", ")", "="]
            },
            {
              input: "deg(π) =",
              result: "180",
              note: "2nd + Ans: π radians in degrees",
              tryKeys: ["2nd", "ans", "π", ")", "="]
            },
            {
              input: "grad(π) =",
              result: "200",
              note: "π radians in gradians",
              tryKeys: ["grad", "π", ")", "="]
            },
            {
              input: "grad(rad(90)) =",
              result: "100",
              note: "Convert 90° → gradians via radians",
              tryKeys: ["grad", "rad", "9", "0", ")", ")", "="]
            }
          ]
        }
      ]
    },
    {
      id: "powers",
      cat: "powers",
      title: "Powers, Roots, Logarithms & Scientific Notation",
      intro: "Fast keys for squares, cubes, arbitrary powers and roots, all logarithm bases, reciprocals, and ×10ⁿ entry.",
      items: [
        {
          id: "squares-powers",
          keys: [
            { label: "x²", tone: "fn" },
            { label: "2nd → x³", tone: "shift" },
            { label: "xʸ", tone: "fn" }
          ],
          title: "Squares, Cubes & Powers (x², x³, xʸ)",
          desc: "x² appends ^2 and 2nd + x² appends ^3. xʸ raises any base to any exponent (^). Stacked powers evaluate right-to-left (2^3^2 = 2^9 = 512).",
          syntax: "x^2 · x^3 · x^y",
          keywords: "square cube power exponent caret raise x2 x3 xy",
          examples: [
            {
              input: "9² =",
              result: "81",
              note: "Press 9, x², =",
              tryKeys: ["9", "x²", "="]
            },
            {
              input: "4³ =",
              result: "64",
              note: "Press 4, 2nd, x², =",
              tryKeys: ["4", "2nd", "x²", "="]
            },
            {
              input: "2^10 =",
              result: "1024",
              note: "Press 2, xʸ, 10, =",
              tryKeys: ["2", "x^y", "1", "0", "="]
            },
            {
              input: "2 ^ 3 ^ 2 =",
              result: "512",
              note: "Right to left: 2^(3^2), not (2^3)^2",
              tryKeys: ["2", "x^y", "3", "x^y", "2", "="]
            }
          ]
        },
        {
          id: "roots",
          keys: [
            { label: "√", tone: "fn" },
            { label: "2nd → ∛", tone: "shift" },
            { label: "2nd + xʸ → ʸ√x", tone: "fn" }
          ],
          title: "Square Root, Cube Root & n-th Root",
          desc: "√ computes square root (x ≥ 0). 2nd + √ computes cube root (works on negative numbers too). 2nd + xʸ inserts root(n, x) for any n-th root — enter the root degree n first, comma (2nd + ( ), then x.",
          syntax: "sqrt(x) · cbrt(x) · root(n, x)",
          keywords: "sqrt cbrt root radical square cube nth root",
          examples: [
            {
              input: "sqrt(144) =",
              result: "12",
              note: "Square root",
              tryKeys: ["sqrt", "1", "4", "4", ")", "="]
            },
            {
              input: "cbrt(−8) =",
              result: "-2",
              note: "2nd + √ handles negative cube roots",
              tryKeys: ["2nd", "sqrt", "-", "8", ")", "="]
            },
            {
              input: "root(4, 81) =",
              result: "3",
              note: "4th root of 81 (degree 4 first)",
              tryKeys: ["2nd", "x^y", "4", "2nd", "(", "8", "1", ")", "="]
            }
          ]
        },
        {
          id: "logs-exps",
          keys: [
            { label: "ln", tone: "fn" },
            { label: "log", tone: "fn" },
            { label: "log₂", tone: "fn" },
            { label: "logᵇ", tone: "fn" }
          ],
          title: "Logarithms & Exponentials (ln/eˣ, log/10ˣ, log₂/2ˣ, logᵇ)",
          desc: "ln is natural log (base e), log is base-10, log₂ is base-2, and logᵇ computes any base with logb(base, x) (base first!). Tap 2nd on ln, log, or log₂ for their inverses: eˣ, 10ˣ, and 2ˣ.",
          syntax: "ln(x) · log(x) · log2(x) · logb(base, x)",
          keywords: "log ln log2 log10 logb logarithm exp exp10 exp2 antilog exponential",
          examples: [
            {
              input: "log(1000) =",
              result: "3",
              note: "Base-10 log (10³ = 1000)",
              tryKeys: ["log", "1", "0", "0", "0", ")", "="]
            },
            {
              input: "log2(1024) =",
              result: "10",
              note: "Base-2 log (2¹⁰ = 1024)",
              tryKeys: ["log2", "1", "0", "2", "4", ")", "="]
            },
            {
              input: "logb(3, 81) =",
              result: "4",
              note: "Custom base 3: 3⁴ = 81",
              tryKeys: ["logb", "3", "2nd", "(", "8", "1", ")", "="]
            },
            {
              input: "exp2(8) =",
              result: "256",
              note: "2nd + log₂ computes 2⁸",
              tryKeys: ["2nd", "log2", "8", ")", "="]
            }
          ]
        },
        {
          id: "reciprocal",
          keys: [{ label: "1/x", tone: "fn" }],
          title: "Reciprocal (1/x)",
          desc: "Wraps your current expression in (1/(…)). Right after =, and after AC while Ans is kept, it inverts that answer. Press = to evaluate.",
          syntax: "(1/(x))",
          keywords: "reciprocal inverse 1/x divide one over",
          examples: [
            {
              input: "4  →  1/x  →  =",
              result: "0.25",
              note: "Computes 1 ÷ 4",
              tryKeys: ["4", "1/x", "="]
            },
            {
              input: "0.2  →  1/x  →  =",
              result: "5",
              note: "Computes 1 ÷ 0.2",
              tryKeys: ["0", ".", "2", "1/x", "="]
            }
          ]
        },
        {
          id: "ee-sci",
          keys: [
            { label: "EE", tone: "fn" },
            { label: "2nd + ±", tone: "shift" }
          ],
          title: "Scientific Notation Entry (EE)",
          desc: "Enters powers of 10 cleanly (× 10ⁿ). After a digit or decimal, EE inserts e (e.g. 1.5e6). At the start of an expression, EE inserts 1e. Follow with − for negative exponents. Also reachable via 2nd + ±.",
          syntax: "a e n  (= a × 10ⁿ)",
          keywords: "ee exp scientific notation power of 10 engineering",
          examples: [
            {
              input: "1.5  →  EE  →  6 =",
              result: "1500000",
              note: "1.5 × 10⁶",
              tryKeys: ["1", ".", "5", "EE", "6", "="]
            },
            {
              input: "2.5  →  EE  →  −  →  3 =",
              result: "0.0025",
              note: "2.5 × 10⁻³",
              tryKeys: ["2", ".", "5", "EE", "-", "3", "="]
            }
          ]
        }
      ]
    },
    {
      id: "tools",
      cat: "tools",
      title: "Constants, Combinatorics, Rounding & Number Tools",
      intro: "Built-in mathematical constants, counting formulas, precision rounding functions, and two-number utilities.",
      items: [
        {
          id: "constants",
          keys: [
            { label: "π", tone: "fn" },
            { label: "e", tone: "fn" },
            { label: "2nd + π → φ", tone: "shift" },
            { label: "2nd + e → rand", tone: "shift" }
          ],
          title: "Constants (π, e, φ) & Random (rand)",
          desc: "π (3.14159265359…), Euler’s number e (2.71828182846…), and the golden ratio φ = (1+√5)/2 (1.61803398875…). 2nd + e inserts rand(), generating a random decimal from 0 up to 1.",
          syntax: "π · e · φ · rand()",
          keywords: "pi euler phi golden ratio constant random rand dice",
          examples: [
            {
              input: "ln(e) =",
              result: "1",
              note: "Natural log of Euler’s e",
              tryKeys: ["ln", "e", ")", "="]
            },
            {
              input: "φ² − φ =",
              result: "1",
              note: "Golden ratio identity (2nd + π)",
              tryKeys: ["2nd", "π", "x²", "-", "2nd", "π", "="]
            },
            {
              input: "floor(rand() × 6) + 1 =",
              result: "1 to 6",
              note: "Simulates rolling a 6-sided die",
              dynamicResult: true,
              tryKeys: ["floor", "2nd", "e", "×", "6", ")", "+", "1", "="]
            }
          ]
        },
        {
          id: "combinatorics",
          keys: [
            { label: "n!", tone: "fn" },
            { label: "nCr", tone: "fn" },
            { label: "2nd → nPr", tone: "shift" }
          ],
          title: "Factorial (n!), Combinations (nCr) & Permutations (nPr)",
          desc: "n! is the factorial of a whole number from 0 to 170 (0! is 1). A fraction, a negative, or anything above 170 shows Error. nCr counts unordered choices of r items from n. nPr (2nd + n!) counts ordered arrangements.",
          syntax: "n! · ncr(n, r) · npr(n, r)",
          keywords: "factorial n! ncr npr combinations permutations probability counting",
          examples: [
            {
              input: "5! =",
              result: "120",
              note: "5 × 4 × 3 × 2 × 1",
              tryKeys: ["5", "!", "="]
            },
            {
              input: "ncr(5, 2) =",
              result: "10",
              note: "Ways to pick 2 items from 5 (order ignored)",
              tryKeys: ["ncr", "5", "2nd", "(", "2", ")", "="]
            },
            {
              input: "npr(5, 2) =",
              result: "20",
              note: "Ordered arrangements of 2 from 5 (2nd + n!)",
              tryKeys: ["2nd", "!", "5", "2nd", "(", "2", ")", "="]
            }
          ]
        },
        {
          id: "rounding",
          keys: [
            { label: "floor", tone: "fn" },
            { label: "ceil", tone: "fn" },
            { label: "2nd → round", tone: "shift" },
            { label: "2nd → trunc", tone: "shift" },
            { label: "2nd → frac", tone: "shift" }
          ],
          title: "Rounding & Decimal Parts (floor, ceil, round, trunc, frac)",
          desc: "floor rounds down (−∞); ceil rounds up (+∞); round (2nd + floor) rounds to nearest integer; trunc (2nd + ceil) chops off decimals toward zero; frac (2nd + %) returns only the decimal part (x − trunc(x)).",
          syntax: "floor(x) · ceil(x) · round(x) · trunc(x) · frac(x)",
          keywords: "floor ceil round trunc truncate frac fractional integer decimal",
          examples: [
            {
              input: "floor(3.9) =",
              result: "3",
              note: "Rounds down",
              tryKeys: ["floor", "3", ".", "9", ")", "="]
            },
            {
              input: "ceil(3.1) =",
              result: "4",
              note: "Rounds up",
              tryKeys: ["ceil", "3", ".", "1", ")", "="]
            },
            {
              input: "round(3.6) =",
              result: "4",
              note: "2nd + floor: nearest integer",
              tryKeys: ["2nd", "floor", "3", ".", "6", ")", "="]
            },
            {
              input: "trunc(−2.9) =",
              result: "-2",
              note: "2nd + ceil: drops decimal toward zero",
              tryKeys: ["2nd", "ceil", "-", "2", ".", "9", ")", "="]
            },
            {
              input: "frac(7.45) =",
              result: "0.45",
              note: "2nd + %: keeps only the decimal part",
              tryKeys: ["2nd", "%", "7", ".", "4", "5", ")", "="]
            }
          ]
        },
        {
          id: "abs-sign",
          keys: [
            { label: "2nd + ) → |x|", tone: "shift" },
            { label: "2nd + 1/x → sign", tone: "shift" }
          ],
          title: "Absolute Value (|x|) & Sign (sign)",
          desc: "abs(x) (2nd + )) returns magnitude without a minus sign. sign(x) (2nd + 1/x) returns 1 for positive numbers, −1 for negative numbers, and 0 for zero.",
          syntax: "abs(x) · sign(x)",
          keywords: "abs absolute magnitude sign positive negative",
          examples: [
            {
              input: "abs(−42) =",
              result: "42",
              note: "2nd + )",
              tryKeys: ["2nd", ")", "-", "4", "2", ")", "="]
            },
            {
              input: "sign(−9) =",
              result: "-1",
              note: "2nd + 1/x",
              tryKeys: ["2nd", "1/x", "-", "9", ")", "="]
            }
          ]
        },
        {
          id: "pair-tools",
          keys: [
            { label: "hypot", tone: "fn" },
            { label: "gcd", tone: "fn" },
            { label: "lcm", tone: "fn" },
            { label: "min", tone: "fn" },
            { label: "max", tone: "fn" }
          ],
          title: "Geometry & Integer Helpers (hypot, gcd, lcm, min, max)",
          desc: "Five two-argument tools. Separate the inputs with a comma (2nd then (). hypot(a, b) is the right-triangle hypotenuse √(a²+b²). gcd and lcm round each value to the nearest integer first, then find the greatest common divisor or least common multiple. min and max pick the smaller or larger value.",
          syntax: "hypot(a,b) · gcd(a,b) · lcm(a,b) · min(a,b) · max(a,b)",
          keywords: "hypot hypotenuse pythagoras gcd lcm divisor multiple min max",
          examples: [
            {
              input: "hypot(3, 4) =",
              result: "5",
              note: "3-4-5 right triangle",
              tryKeys: ["hypot", "3", "2nd", "(", "4", ")", "="]
            },
            {
              input: "gcd(48, 18) =",
              result: "6",
              note: "Greatest common divisor",
              tryKeys: ["gcd", "4", "8", "2nd", "(", "1", "8", ")", "="]
            },
            {
              input: "lcm(12, 18) =",
              result: "36",
              note: "Least common multiple",
              tryKeys: ["lcm", "1", "2", "2nd", "(", "1", "8", ")", "="]
            },
            {
              input: "min(12, 7) =",
              result: "7",
              note: "Smaller of two values",
              tryKeys: ["min", "1", "2", "2nd", "(", "7", ")", "="]
            },
            {
              input: "max(12, 7) =",
              result: "12",
              note: "Larger of two values",
              tryKeys: ["max", "1", "2", "2nd", "(", "7", ")", "="]
            }
          ]
        }
      ]
    },
    {
      id: "convert",
      cat: "convert",
      title: "Built-in Unit Converter (Conv)",
      intro: "Tap Conv at the bottom-right of the keypad to switch the calculator into a full offline unit converter across 11 categories (78 units). Your last category and units stay saved on this device.",
      items: [
        {
          id: "conv-open-categories",
          keys: [
            { label: "Conv", tone: "shift" },
            { label: "⇄", tone: "op" },
            { label: "Calc", tone: "shift" }
          ],
          title: "Opening, Categories & Swap",
          desc: "Tap Conv to open the converter right inside the calculator chassis. If the calculator already shows a number or answer, it loads automatically. The first digit you type replaces that number, or a number saved from last time. Backspace still deletes one character. Pick any of the 11 categories — Length, Mass, Temperature, Volume, Area, Speed, Time, Pressure, Energy, Data (binary 1024), or Angle — choose From and To units, and tap ⇄ to swap direction. Tap Calc (or press Esc) to return to the calculator without changing its expression.",
          keywords: "convert unit converter length mass temperature volume area speed time pressure energy data angle swap",
          examples: [
            {
              input: "Length: 100 km → mi",
              result: "62.137119 mi",
              note: "Kilometres to miles"
            },
            {
              input: "Temperature: 100 °C → °F",
              result: "212 °F",
              note: "Exact Celsius, Fahrenheit, and Kelvin formulas"
            },
            {
              input: "Data: 1 GB → MB",
              result: "1024 MB",
              note: "Binary powers of 1024"
            }
          ]
        },
        {
          id: "conv-bridge",
          keys: [
            { label: "Ans", tone: "fn" },
            { label: "→Calc", tone: "eq" },
            { label: "Copy", tone: "chip" }
          ],
          title: "Sending Values Between Converter & Calc",
          desc: "Type numbers on the converter keypad (0–9, ., ±, EE, AC, ⌫) or with a desktop keyboard. Tap Ans to pull the calculator’s last answer into the converter. Tap →Calc (or press Enter / =) to drop the converted number straight into the calculator so you can keep calculating with it. Tap Copy on the LCD to copy just the converted number.",
          keywords: "send to calc ans bridge copy keyboard enter escape",
          examples: [
            {
              input: "5 × 12 = → Conv → 60 mi → km → →Calc",
              result: "96.56064",
              note: "Feeds Calc answer into Conv and sends the result back to Calc"
            }
          ]
        }
      ]
    },
    {
      id: "keyboard",
      cat: "keyboard",
      title: "Desktop Keyboard Shortcuts",
      intro: "When using a hardware keyboard, type calculations directly without clicking buttons. Shortcuts pause automatically whenever the Manual or Theme sheet is open.",
      items: [],
      showKeyboardTable: true
    }
  ];

  /* ------------------------------------------------------------- DOM helpers */

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function makeKeyBadge(spec) {
    var tone = spec.tone || "fn";
    return el("span", "mk mk-" + tone, spec.label);
  }

  function buildSearchHaystack(section, item) {
    var parts = [section.title, item.title, item.desc, item.syntax || "", item.keywords || ""];
    for (var i = 0; i < item.keys.length; i++) parts.push(item.keys[i].label);
    if (item.examples) {
      for (var j = 0; j < item.examples.length; j++) {
        parts.push(item.examples[j].input, item.examples[j].result, item.examples[j].note || "");
      }
    }
    return parts.join(" ").toLowerCase();
  }

  function renderQuickHighlights() {
    var wrap = el("div", "m-quick");
    for (var i = 0; i < QUICK_HIGHLIGHTS.length; i++) {
      var q = QUICK_HIGHLIGHTS[i];
      var card = el("div", "m-quick-card");
      card.appendChild(el("div", "m-quick-title", q.title));
      card.appendChild(el("p", "m-quick-body", q.body));
      wrap.appendChild(card);
    }
    return wrap;
  }

  function renderSecondTable() {
    var box = el("div", "m-table-wrap");
    box.appendChild(el("div", "m-subhead", "Complete 2nd-Layer Lookup"));
    var grid = el("div", "m-shift-grid");
    for (var i = 0; i < SECOND_REFERENCE.length; i++) {
      var row = SECOND_REFERENCE[i];
      var cell = el("div", "m-shift-row");
      cell.setAttribute("data-search", (row.primary + " " + row.alt + " " + row.note + " 2nd shift").toLowerCase());
      var left = el("span", "m-shift-keys");
      left.appendChild(el("span", "mk mk-fn mk-sm", row.primary));
      left.appendChild(el("span", "m-arrow", "→"));
      left.appendChild(el("span", "mk mk-shift mk-sm", row.alt));
      cell.appendChild(left);
      cell.appendChild(el("span", "m-shift-note", row.note));
      grid.appendChild(cell);
    }
    box.appendChild(grid);
    return box;
  }

  function renderKeyboardTable() {
    var box = el("div", "m-table-wrap");
    var list = el("div", "m-kb-list");
    for (var i = 0; i < KEYBOARD_SHORTCUTS.length; i++) {
      var k = KEYBOARD_SHORTCUTS[i];
      var row = el("div", "m-kb-row");
      row.setAttribute("data-search", (k.keys.join(" ") + " " + k.action + " " + k.example + " keyboard shortcut").toLowerCase());
      var kcol = el("div", "m-kb-keys");
      for (var j = 0; j < k.keys.length; j++) {
        kcol.appendChild(el("kbd", "m-kbd", k.keys[j]));
      }
      var desc = el("div", "m-kb-desc");
      desc.appendChild(el("div", "m-kb-action", k.action));
      desc.appendChild(el("div", "m-kb-ex", k.example));
      row.appendChild(kcol);
      row.appendChild(desc);
      list.appendChild(row);
    }
    box.appendChild(list);
    return box;
  }

  function renderItemCard(section, item, onTry) {
    var card = el("article", "m-card");
    card.setAttribute("data-search", buildSearchHaystack(section, item));

    var head = el("div", "m-card-head");
    var keyRow = el("div", "m-key-row");
    for (var i = 0; i < item.keys.length; i++) {
      keyRow.appendChild(makeKeyBadge(item.keys[i]));
    }
    head.appendChild(keyRow);

    var titleWrap = el("div", "m-title-row");
    titleWrap.appendChild(el("h5", "m-card-title", item.title));
    if (item.syntax) {
      titleWrap.appendChild(el("code", "m-syntax", item.syntax));
    }
    head.appendChild(titleWrap);
    card.appendChild(head);

    card.appendChild(el("p", "m-card-desc", item.desc));

    if (item.examples && item.examples.length) {
      var exList = el("div", "m-ex-list");
      for (var j = 0; j < item.examples.length; j++) {
        (function (ex) {
          var row = el("div", "m-ex-row");
          var main = el("div", "m-ex-main");
          main.appendChild(el("div", "m-ex-in", ex.input));
          var resultLine = el("div", "m-ex-resultline");
          resultLine.appendChild(el("span", "m-ex-out", ex.result));
          if (ex.note) resultLine.appendChild(el("span", "m-ex-note", ex.note));
          main.appendChild(resultLine);
          row.appendChild(main);

          if (ex.tryKeys && onTry) {
            var btn = el("button", "m-try-btn", "Try");
            btn.type = "button";
            btn.setAttribute("aria-label", "Try example: " + ex.input);
            btn.addEventListener("click", function () {
              onTry(ex);
            });
            row.appendChild(btn);
          }
          exList.appendChild(row);
        })(item.examples[j]);
      }
      card.appendChild(exList);
    }

    return card;
  }

  /**
   * Mounts the interactive manual inside the guide sheet.
   * Safe against repeated calls (idempotent per mount call).
   */
  function mount(opts) {
    var tabsHost = opts.tabsEl;
    var bodyHost = opts.bodyEl;
    var searchInput = opts.searchEl;
    var clearSearchBtn = opts.clearSearchEl;
    var statusEl = opts.statusEl;
    var onTry = opts.onTry;

    if (!tabsHost || !bodyHost) return null;

    var activeTab = "all";
    var query = "";

    /* Build tabs */
    tabsHost.textContent = "";
    var tabButtons = [];
    for (var t = 0; t < TABS.length; t++) {
      (function (tab) {
        var btn = el("button", "m-tab", tab.label);
        btn.type = "button";
        btn.setAttribute("role", "tab");
        btn.setAttribute("data-tab", tab.id);
        btn.setAttribute("aria-selected", tab.id === activeTab ? "true" : "false");
        btn.addEventListener("click", function () {
          activeTab = tab.id;
          applyFilter();
          bodyHost.scrollTop = 0;
        });
        tabsHost.appendChild(btn);
        tabButtons.push(btn);
      })(TABS[t]);
    }

    /* Build body */
    bodyHost.textContent = "";
    var quickNode = renderQuickHighlights();
    bodyHost.appendChild(quickNode);

    var sectionNodes = [];
    for (var s = 0; s < SECTIONS.length; s++) {
      var sec = SECTIONS[s];
      var secEl = el("section", "m-section");
      secEl.setAttribute("data-cat", sec.cat);

      var secHead = el("div", "m-sec-head");
      secHead.appendChild(el("h4", "m-sec-title", sec.title));
      secHead.appendChild(el("p", "m-sec-intro", sec.intro));
      secEl.appendChild(secHead);

      var cards = [];
      for (var c = 0; c < sec.items.length; c++) {
        var cardNode = renderItemCard(sec, sec.items[c], onTry);
        secEl.appendChild(cardNode);
        cards.push(cardNode);
      }

      var tableWrap = null;
      if (sec.showSecondTable) {
        tableWrap = renderSecondTable();
        secEl.appendChild(tableWrap);
      } else if (sec.showKeyboardTable) {
        tableWrap = renderKeyboardTable();
        secEl.appendChild(tableWrap);
      }

      bodyHost.appendChild(secEl);
      sectionNodes.push({
        cat: sec.cat,
        el: secEl,
        cards: cards,
        tableWrap: tableWrap
      });
    }

    /* Empty search state */
    var emptyNode = el("div", "m-empty");
    emptyNode.hidden = true;
    emptyNode.appendChild(el("p", "m-empty-text", "No matching keys or instructions found."));
    var resetBtn = el("button", "btn", "Clear search");
    resetBtn.type = "button";
    resetBtn.addEventListener("click", function () {
      query = "";
      if (searchInput) searchInput.value = "";
      activeTab = "all";
      applyFilter();
      if (searchInput) searchInput.focus();
    });
    emptyNode.appendChild(resetBtn);
    bodyHost.appendChild(emptyNode);

    function applyFilter() {
      var q = query.trim().toLowerCase();
      var tokens = q ? q.split(/\s+/) : [];

      for (var i = 0; i < tabButtons.length; i++) {
        var id = tabButtons[i].getAttribute("data-tab");
        tabButtons[i].setAttribute("aria-selected", id === activeTab ? "true" : "false");
      }

      if (clearSearchBtn) clearSearchBtn.hidden = !q;

      /* Quick highlights show on All / Basics when not searching. */
      quickNode.hidden = !!q || (activeTab !== "all" && activeTab !== "basics");

      var totalMatches = 0;

      for (var sIdx = 0; sIdx < sectionNodes.length; sIdx++) {
        var sn = sectionNodes[sIdx];
        var tabAllowed = activeTab === "all" || sn.cat === activeTab;
        if (!tabAllowed && !q) {
          sn.el.hidden = true;
          continue;
        }
        /* When searching, search across all sections if user is on All,
           otherwise scope to the active tab unless zero results. */
        var allowSection = tabAllowed;
        var secMatches = 0;

        for (var k = 0; k < sn.cards.length; k++) {
          var card = sn.cards[k];
          var hay = card.getAttribute("data-search") || "";
          var match = allowSection && matchesTokens(hay, tokens);
          card.hidden = !match;
          if (match) secMatches++;
        }

        if (sn.tableWrap) {
          var rows = sn.tableWrap.querySelectorAll("[data-search]");
          var tableMatches = 0;
          for (var r = 0; r < rows.length; r++) {
            var rHay = rows[r].getAttribute("data-search") || "";
            var rMatch = allowSection && matchesTokens(rHay, tokens);
            rows[r].hidden = !rMatch;
            if (rMatch) tableMatches++;
          }
          sn.tableWrap.hidden = tableMatches === 0;
          secMatches += tableMatches;
        }

        sn.el.hidden = secMatches === 0;
        totalMatches += secMatches;
      }

      emptyNode.hidden = totalMatches > 0;

      if (statusEl) {
        if (q) {
          var scope = activeTab === "all" ? "" : " in this section";
          statusEl.textContent = totalMatches + (totalMatches === 1 ? " result" : " results") + scope;
          statusEl.hidden = false;
        } else {
          statusEl.textContent = "";
          statusEl.hidden = true;
        }
      }
    }

    function matchesTokens(haystack, tokens) {
      for (var i = 0; i < tokens.length; i++) {
        if (haystack.indexOf(tokens[i]) === -1) return false;
      }
      return true;
    }

    if (searchInput) {
      searchInput.addEventListener("input", function () {
        query = searchInput.value || "";
        /* Auto-switch to All when typing a query so results are never hidden by a tab. */
        if (query.trim() && activeTab !== "all") {
          activeTab = "all";
        }
        applyFilter();
      });
    }

    if (clearSearchBtn) {
      clearSearchBtn.addEventListener("click", function () {
        query = "";
        if (searchInput) {
          searchInput.value = "";
          searchInput.focus();
        }
        applyFilter();
      });
    }

    applyFilter();

    return {
      resetScroll: function () { bodyHost.scrollTop = 0; },
      clearSearch: function () {
        query = "";
        if (searchInput) searchInput.value = "";
        applyFilter();
      },
      hasQuery: function () { return !!query.trim(); }
    };
  }

  root.Manual = {
    TABS: TABS,
    QUICK_HIGHLIGHTS: QUICK_HIGHLIGHTS,
    SECOND_REFERENCE: SECOND_REFERENCE,
    KEYBOARD_SHORTCUTS: KEYBOARD_SHORTCUTS,
    SECTIONS: SECTIONS,
    mount: mount
  };
})(typeof window !== "undefined" ? window : globalThis);
