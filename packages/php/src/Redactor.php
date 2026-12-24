<?php
declare(strict_types=1);

namespace Blasto;

final class Redactor
{
    private const MASK = '[REDACTED]';
    private const PRIVATE_FIELD = '/authorization|authheader|cookie|password|passwd|passphrase|secret|token|apikey|intakekey|creditcard|cardnumber|ssn|socialsecurity|email|sessionid|privatekey|^auth$|^pwd$|^cvv$/';
    private const PATTERNS = [
        '/\b(?:[\w.-]{0,64}(?:authorization|auth[-_ ]?header|cookie|password|passwd|pwd|secret|token|api[-_ ]?key|intake[-_ ]?key|session[-_ ]?id)|auth)["\']?\s*[:=][^\r\n]*/i',
        '/\b(?:Bearer|Basic)\s+[^\s,;]+/i',
        '/\b(?:sk[-_]|gh[pousr]_|AKIA|xox[baprs]-)[a-zA-Z0-9_-]{6,}/',
        '/(?<![^\s@:<>,"\'])[^\s@:<>,"\']+@[^\s@<>,"\']+/',
        '/\b\d{3}[- ]?\d{2}[- ]?\d{4}\b/',
        '/\b(?:\d[ -]?){12,18}\d\b/',
    ];
    private array $denied;

    public function __construct(array $denylist = [], private string $intakeKey = '')
    {
        $this->denied = array_map(self::normalize(...), $denylist);
    }

    private static function normalize(string $key): string
    {
        return preg_replace('/[^a-z0-9]/', '', strtolower($key));
    }

    public function text(string $value): string
    {
        if (strlen($value) > 8192) {
            return self::MASK;
        }
        if ($this->intakeKey !== '') {
            $value = str_replace($this->intakeKey, self::MASK, $value);
        }
        return preg_replace(self::PATTERNS, self::MASK, $value) ?? self::MASK;
    }

    public function redact(mixed $value): mixed
    {
        $remaining = 1000;
        return $this->visit($value, 0, $remaining);
    }

    private function visit(mixed $value, int $depth, int &$remaining): mixed
    {
        if (--$remaining < 0 || $depth > 10) {
            return self::MASK;
        }
        if (is_string($value)) {
            return $this->text($value);
        }
        if (!is_array($value)) {
            if (is_object($value) || is_resource($value) || preg_match('/\d{9}/', (string) $value)) {
                return self::MASK;
            }
            return $value;
        }
        $clean = [];
        $count = 0;
        foreach ($value as $key => $item) {
            if ($remaining <= 0 || $count++ >= 100) {
                break;
            }
            if (strlen((string) $key) > 256) {
                continue;
            }
            $name = self::normalize((string) $key);
            $private = in_array($name, $this->denied, true) || preg_match(self::PRIVATE_FIELD, $name);
            $clean[$this->text((string) $key)] = $private ? self::MASK : $this->visit($item, $depth + 1, $remaining);
        }
        return $clean;
    }
}
