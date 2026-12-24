use std::collections::BTreeMap;
use std::fmt::Write;

pub const MASK: &str = "[REDACTED]";
pub type Headers = BTreeMap<String, String>;
#[derive(Debug, Clone, PartialEq)]
pub enum Value {
    Null,
    Bool(bool),
    Number(i64),
    String(String),
    Array(Vec<Value>),
    Object(BTreeMap<String, Value>),
}
fn sensitive(key: &str) -> bool {
    let k = key.to_ascii_lowercase().replace(['-', '_'], "");
    [
        "password",
        "passwd",
        "secret",
        "token",
        "apikey",
        "authorization",
        "cookie",
        "creditcard",
        "ssn",
    ]
    .iter()
    .any(|part| k.contains(part))
}
pub fn redact_headers(headers: &Headers) -> Headers {
    headers
        .iter()
        .map(|(k, v)| {
            (
                redact_string(k),
                if sensitive(k) {
                    MASK.into()
                } else {
                    redact_string(v)
                },
            )
        })
        .collect()
}

fn atom(b: u8) -> bool {
    b.is_ascii_alphanumeric() || b"_-".contains(&b)
}
fn prefix(s: &[u8], pattern: &[u8]) -> bool {
    s.get(..pattern.len())
        .is_some_and(|p| p.eq_ignore_ascii_case(pattern))
}
fn match_len(s: &[u8]) -> Option<usize> {
    if prefix(s, b"bearer") && s.get(6)?.is_ascii_whitespace() {
        let start = 6 + s[6..]
            .iter()
            .take_while(|b| b.is_ascii_whitespace())
            .count();
        let n = s[start..]
            .iter()
            .take_while(|&&b| atom(b) || b".~+/=".contains(&b))
            .count();
        if n > 0 {
            return Some(start + n);
        }
    }
    if prefix(s, b"sk-") || prefix(s, b"ghp_") || prefix(s, b"akia") || prefix(s, b"xai-") {
        return Some(s.iter().take_while(|&&b| atom(b)).count());
    }
    if prefix(s, b"eyj") {
        let n = s.iter().take_while(|&&b| atom(b) || b == b'.').count();
        if s[..n].iter().filter(|&&b| b == b'.').count() >= 2 {
            return Some(n);
        }
    }
    if s[0].is_ascii_digit() {
        let (mut count, mut end) = (0, 0);
        for (i, &b) in s.iter().enumerate() {
            if b.is_ascii_digit() {
                count += 1;
                end = i + 1
            } else if !b" -".contains(&b) || s.get(i + 1).map_or(true, |v| !v.is_ascii_digit()) {
                break;
            }
        }
        if count >= 9 {
            return Some(end);
        }
    }
    None
}
// Scan email runs separately so an address is removed from its first byte.
pub fn redact_string(text: &str) -> String {
    let mut clean = String::new();
    for run in text.split_inclusive(|c: char| !c.is_alphanumeric() && !"._%+-@".contains(c)) {
        let word = run.trim_end_matches(|c: char| !c.is_alphanumeric() && !"._%+-@".contains(c));
        if word.contains('@') {
            clean.push_str(MASK);
            clean.push_str(&run[word.len()..])
        } else {
            clean.push_str(run)
        }
    }
    let mut s = clean.as_str();
    let mut out = String::new();
    while !s.is_empty() {
        if let Some(n) = match_len(s.as_bytes()) {
            out.push_str(MASK);
            s = &s[n..]
        } else if s.as_bytes()[0].is_ascii_digit() {
            let n = s.bytes().take_while(u8::is_ascii_digit).count();
            out.push_str(&s[..n]);
            s = &s[n..]
        } else {
            let c = s.chars().next().unwrap();
            out.push(c);
            s = &s[c.len_utf8()..]
        }
    }
    out
}
pub fn redact_value(v: &Value) -> Value {
    match v {
        Value::Object(m) => Value::Object(
            m.iter()
                .map(|(k, v)| {
                    (
                        redact_string(k),
                        if sensitive(k) {
                            Value::String(MASK.into())
                        } else {
                            redact_value(v)
                        },
                    )
                })
                .collect(),
        ),
        Value::Array(a) => Value::Array(a.iter().map(redact_value).collect()),
        Value::String(s) => Value::String(redact_string(s)),
        Value::Number(n) if n.unsigned_abs() >= 100_000_000 => Value::String(MASK.into()),
        _ => v.clone(),
    }
}

pub(crate) fn quote(s: &str) -> String {
    let mut o = String::from("\"");
    for c in s.chars() {
        match c {
            '"' => o.push_str("\\\""),
            '\\' => o.push_str("\\\\"),
            '\0'..='\x1f' => {
                let _ = write!(o, "\\u{:04x}", c as u32);
            }
            _ => o.push(c),
        }
    }
    o.push('"');
    o
}
impl Value {
    pub(crate) fn json(&self) -> String {
        match self {
            Value::Null => "null".into(),
            Value::Bool(b) => b.to_string(),
            Value::Number(n) => n.to_string(),
            Value::String(s) => quote(s),
            Value::Array(a) => format!(
                "[{}]",
                a.iter().map(Self::json).collect::<Vec<_>>().join(",")
            ),
            Value::Object(m) => format!(
                "{{{}}}",
                m.iter()
                    .map(|(k, v)| format!("{}:{}", quote(k), v.json()))
                    .collect::<Vec<_>>()
                    .join(",")
            ),
        }
    }
}
