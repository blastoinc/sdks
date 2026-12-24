import re
from itertools import islice

MASK = "[REDACTED]"
PRIVATE = re.compile(
    "authorization|authheader|cookie|password|passwd|passphrase|secret|token|apikey|"
    "intakekey|creditcard|cardnumber|ssn|socialsecurity|email|sessionid|privatekey|"
    "^auth$|^pwd$|^cvv$"
)
PATTERNS = [
    re.compile(r"""\b(?:[\w.-]{0,64}(?:authorization|auth[-_ ]?header|cookie|password|passwd|pwd|secret|token|api[-_ ]?key|intake[-_ ]?key|session[-_ ]?id)|auth)["']?\s*[:=][^\r\n]*""", re.I),
    re.compile(r"\b(?:Bearer|Basic)\s+[^\s,;]+", re.I),
    re.compile(r"\b(?:sk[-_]|gh[pousr]_|AKIA|xox[baprs]-)[a-zA-Z0-9_-]{6,}"),
    re.compile(r"""(?<![^\s@:<>,"'])[^\s@:<>,"']+@[^\s@<>,"']+"""),
    re.compile(r"\b\d{3}[- ]?\d{2}[- ]?\d{4}\b"),
    re.compile(r"\b(?:\d[ -]?){12,18}\d\b"),
]


def normalize(key):
    return re.sub("[^a-z0-9]", "", key.lower())


class Redactor:
    def __init__(self, denylist=(), intake_key=""):
        self.denied = {normalize(k) for k in denylist}
        self._key = intake_key

    def text(self, value):
        if len(value) > 8192:
            return MASK
        if self._key:
            value = value.replace(self._key, MASK)
        for pattern in PATTERNS:
            value = pattern.sub(MASK, value)
        return value

    def redact(self, value):
        remaining = 1000

        def visit(item, depth):
            nonlocal remaining
            remaining -= 1
            if depth > 10 or remaining < 0:
                return MASK
            if isinstance(item, str):
                return self.text(item)
            if item is None or isinstance(item, bool):
                return item
            if isinstance(item, (int, float)):
                return MASK if re.search(r"\d{9}", str(item)) else item
            if isinstance(item, (list, tuple)):
                return [visit(v, depth + 1) for v in item[:100]]
            if isinstance(item, dict):
                result = {}
                for key, val in islice(item.items(), 100):
                    if remaining <= 0:
                        break
                    if not isinstance(key, str) or len(key) > 256:
                        continue
                    name = normalize(key)
                    sensitive = name in self.denied or PRIVATE.search(name)
                    result[self.text(key)] = MASK if sensitive else visit(val, depth + 1)
                return result
            return MASK

        return visit(value, 0)
