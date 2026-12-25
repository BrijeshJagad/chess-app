//! Minimal, strict, zero-dependency JSON parser & encoder for REST payloads.

use std::collections::BTreeMap;
use std::fmt;

#[derive(Debug, Clone, PartialEq)]
pub enum JsonValue {
    Null,
    Bool(bool),
    Number(f64),
    String(String),
    Array(Vec<JsonValue>),
    Object(BTreeMap<String, JsonValue>),
}

impl JsonValue {
    pub fn as_str(&self) -> Option<&str> {
        match self {
            JsonValue::String(s) => Some(s.as_str()),
            _ => None,
        }
    }

    pub fn as_u64(&self) -> Option<u64> {
        match self {
            JsonValue::Number(n) if n.is_finite() && *n >= 0.0 => Some(*n as u64),
            _ => None,
        }
    }

    #[allow(dead_code)]
    pub fn as_i64(&self) -> Option<i64> {
        match self {
            JsonValue::Number(n) if n.is_finite() => Some(*n as i64),
            _ => None,
        }
    }

    #[allow(dead_code)]
    pub fn as_bool(&self) -> Option<bool> {
        match self {
            JsonValue::Bool(b) => Some(*b),
            _ => None,
        }
    }

    pub fn get(&self, key: &str) -> Option<&JsonValue> {
        match self {
            JsonValue::Object(map) => map.get(key),
            _ => None,
        }
    }
}

pub fn escape_str(s: &str, out: &mut String) {
    out.push('"');
    for ch in s.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if (c as u32) < 0x20 => {
                out.push_str(&format!("\\u{:04x}", c as u32));
            }
            c => out.push(c),
        }
    }
    out.push('"');
}

pub fn quote(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 2);
    escape_str(s, &mut out);
    out
}

#[derive(Debug, Clone)]
pub struct ParseError(pub String);

impl fmt::Display for ParseError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "JSON parse error: {}", self.0)
    }
}

impl std::error::Error for ParseError {}

struct Parser<'a> {
    bytes: &'a [u8],
    pos: usize,
    depth: usize,
}

const MAX_DEPTH: usize = 32;

impl<'a> Parser<'a> {
    fn new(input: &'a str) -> Self {
        Self {
            bytes: input.as_bytes(),
            pos: 0,
            depth: 0,
        }
    }

    fn skip_ws(&mut self) {
        while self.pos < self.bytes.len() {
            match self.bytes[self.pos] {
                b' ' | b'\t' | b'\r' | b'\n' => self.pos += 1,
                _ => break,
            }
        }
    }

    fn peek(&self) -> Option<u8> {
        self.bytes.get(self.pos).copied()
    }

    fn next(&mut self) -> Option<u8> {
        let b = self.peek()?;
        self.pos += 1;
        Some(b)
    }

    fn expect_bytes(&mut self, expected: &[u8]) -> Result<(), ParseError> {
        if self.bytes.len().saturating_sub(self.pos) < expected.len()
            || &self.bytes[self.pos..self.pos + expected.len()] != expected
        {
            return Err(ParseError(format!("expected {:?} at {}", expected, self.pos)));
        }
        self.pos += expected.len();
        Ok(())
    }

    fn parse_value(&mut self) -> Result<JsonValue, ParseError> {
        if self.depth > MAX_DEPTH {
            return Err(ParseError("nesting depth exceeded".into()));
        }
        self.skip_ws();
        match self.peek() {
            Some(b'{') => self.parse_object(),
            Some(b'[') => self.parse_array(),
            Some(b'"') => Ok(JsonValue::String(self.parse_string()?)),
            Some(b't') => {
                self.expect_bytes(b"true")?;
                Ok(JsonValue::Bool(true))
            }
            Some(b'f') => {
                self.expect_bytes(b"false")?;
                Ok(JsonValue::Bool(false))
            }
            Some(b'n') => {
                self.expect_bytes(b"null")?;
                Ok(JsonValue::Null)
            }
            Some(b'-') | Some(b'0'..=b'9') => self.parse_number(),
            Some(c) => Err(ParseError(format!("unexpected byte '{}' at {}", c as char, self.pos))),
            None => Err(ParseError("unexpected EOF".into())),
        }
    }

    fn parse_object(&mut self) -> Result<JsonValue, ParseError> {
        self.next(); // '{'
        self.depth += 1;
        let mut map = BTreeMap::new();
        self.skip_ws();
        if self.peek() == Some(b'}') {
            self.next();
            self.depth -= 1;
            return Ok(JsonValue::Object(map));
        }
        loop {
            self.skip_ws();
            if self.peek() != Some(b'"') {
                return Err(ParseError(format!("expected string key at {}", self.pos)));
            }
            let key = self.parse_string()?;
            self.skip_ws();
            if self.next() != Some(b':') {
                return Err(ParseError(format!("expected ':' at {}", self.pos)));
            }
            let val = self.parse_value()?;
            map.insert(key, val);
            self.skip_ws();
            match self.next() {
                Some(b',') => continue,
                Some(b'}') => break,
                _ => return Err(ParseError(format!("expected ',' or '}}' at {}", self.pos))),
            }
        }
        self.depth -= 1;
        Ok(JsonValue::Object(map))
    }

    fn parse_array(&mut self) -> Result<JsonValue, ParseError> {
        self.next(); // '['
        self.depth += 1;
        let mut arr = Vec::new();
        self.skip_ws();
        if self.peek() == Some(b']') {
            self.next();
            self.depth -= 1;
            return Ok(JsonValue::Array(arr));
        }
        loop {
            arr.push(self.parse_value()?);
            self.skip_ws();
            match self.next() {
                Some(b',') => continue,
                Some(b']') => break,
                _ => return Err(ParseError(format!("expected ',' or ']' at {}", self.pos))),
            }
        }
        self.depth -= 1;
        Ok(JsonValue::Array(arr))
    }

    fn parse_string(&mut self) -> Result<String, ParseError> {
        if self.next() != Some(b'"') {
            return Err(ParseError(format!("expected '\"' at {}", self.pos)));
        }
        let start = self.pos;
        let mut out = String::new();
        let mut chunk_start = start;
        while self.pos < self.bytes.len() {
            let b = self.bytes[self.pos];
            if b == b'"' {
                let slice = std::str::from_utf8(&self.bytes[chunk_start..self.pos])
                    .map_err(|_| ParseError("invalid UTF-8".into()))?;
                out.push_str(slice);
                self.pos += 1;
                return Ok(out);
            }
            if b == b'\\' {
                let slice = std::str::from_utf8(&self.bytes[chunk_start..self.pos])
                    .map_err(|_| ParseError("invalid UTF-8".into()))?;
                out.push_str(slice);
                self.pos += 1;
                match self.next() {
                    Some(b'"') => out.push('"'),
                    Some(b'\\') => out.push('\\'),
                    Some(b'/') => out.push('/'),
                    Some(b'b') => out.push('\u{0008}'),
                    Some(b'f') => out.push('\u{000c}'),
                    Some(b'n') => out.push('\n'),
                    Some(b'r') => out.push('\r'),
                    Some(b't') => out.push('\t'),
                    Some(b'u') => {
                        if self.bytes.len().saturating_sub(self.pos) < 4 {
                            return Err(ParseError("truncated unicode escape".into()));
                        }
                        let hex = std::str::from_utf8(&self.bytes[self.pos..self.pos + 4])
                            .map_err(|_| ParseError("bad unicode escape".into()))?;
                        let code = u32::from_str_radix(hex, 16)
                            .map_err(|_| ParseError("invalid hex escape".into()))?;
                        let ch = char::from_u32(code)
                            .ok_or_else(|| ParseError("invalid unicode scalar".into()))?;
                        out.push(ch);
                        self.pos += 4;
                    }
                    _ => return Err(ParseError("invalid escape sequence".into())),
                }
                chunk_start = self.pos;
            } else {
                self.pos += 1;
            }
        }
        Err(ParseError("unterminated string".into()))
    }

    fn parse_number(&mut self) -> Result<JsonValue, ParseError> {
        let start = self.pos;
        if self.peek() == Some(b'-') {
            self.pos += 1;
        }
        while let Some(b'0'..=b'9') = self.peek() {
            self.pos += 1;
        }
        if self.peek() == Some(b'.') {
            self.pos += 1;
            while let Some(b'0'..=b'9') = self.peek() {
                self.pos += 1;
            }
        }
        if matches!(self.peek(), Some(b'e' | b'E')) {
            self.pos += 1;
            if matches!(self.peek(), Some(b'+' | b'-')) {
                self.pos += 1;
            }
            while let Some(b'0'..=b'9') = self.peek() {
                self.pos += 1;
            }
        }
        let s = std::str::from_utf8(&self.bytes[start..self.pos])
            .map_err(|_| ParseError("invalid number bytes".into()))?;
        let val = s
            .parse::<f64>()
            .map_err(|_| ParseError(format!("invalid number '{}'", s)))?;
        if !val.is_finite() {
            return Err(ParseError("non-finite number".into()));
        }
        Ok(JsonValue::Number(val))
    }
}

pub fn parse(input: &str) -> Result<JsonValue, ParseError> {
    let mut p = Parser::new(input);
    let val = p.parse_value()?;
    p.skip_ws();
    if p.pos != p.bytes.len() {
        return Err(ParseError(format!("trailing bytes at {}", p.pos)));
    }
    Ok(val)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_analysis_payload() {
        let raw = r#"{"fen":"rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1","depth":12,"movetimeMs":200,"multipv":3}"#;
        let v = parse(raw).unwrap();
        assert_eq!(v.get("depth").and_then(|x| x.as_u64()), Some(12));
        assert_eq!(v.get("movetimeMs").and_then(|x| x.as_u64()), Some(200));
        assert_eq!(v.get("multipv").and_then(|x| x.as_u64()), Some(3));
        assert_eq!(
            v.get("fen").and_then(|x| x.as_str()),
            Some("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1")
        );
    }

    #[test]
    fn rejects_invalid_trailing_input() {
        assert!(parse(r#"{"a":1} junk"#).is_err());
    }
}
