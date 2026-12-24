use std::{
    io::{self, Read, Write},
    net::{TcpStream, ToSocketAddrs},
    time::Duration,
};
pub trait Transport: Send + Sync + 'static {
    fn post(&self, url: &str, intake_token: &str, json: &str, timeout: Duration)
        -> io::Result<u16>;
}
pub struct HttpTransport;
fn invalid() -> io::Error {
    io::Error::new(
        io::ErrorKind::InvalidInput,
        "invalid HTTP request or response",
    )
}
impl Transport for HttpTransport {
    fn post(
        &self,
        url: &str,
        intake_token: &str,
        json: &str,
        timeout: Duration,
    ) -> io::Result<u16> {
        let (host, path) = url
            .strip_prefix("http://")
            .and_then(|s| s.split_once('/'))
            .ok_or_else(invalid)?;
        if host.is_empty()
            || host.contains('@')
            || url.contains(['?', '#'])
            || !url
                .bytes()
                .chain(intake_token.bytes())
                .all(|b| b.is_ascii_graphic())
        {
            return Err(invalid());
        }
        let address = if host.contains(':') && !host.ends_with(']') {
            host.to_owned()
        } else {
            format!("{host}:80")
        };
        let addr = address.to_socket_addrs()?.next().ok_or_else(invalid)?;
        let mut stream = TcpStream::connect_timeout(&addr, timeout)?;
        stream.set_read_timeout(Some(timeout))?;
        stream.set_write_timeout(Some(timeout))?;
        exchange(&mut stream, host, path, intake_token, json)
    }
}
fn exchange(
    stream: &mut (impl Read + Write),
    host: &str,
    path: &str,
    intake_token: &str,
    json: &str,
) -> io::Result<u16> {
    write!(stream,"POST /{path} HTTP/1.1\r\nHost: {host}\r\nContent-Type: application/json\r\nAuthorization: Bearer {intake_token}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{json}",json.len())?;
    let mut buf = [0; 13];
    stream.read_exact(&mut buf)?;
    if !matches!(&buf[..9], b"HTTP/1.1 " | b"HTTP/1.0 ") || buf[12] != b' ' {
        return Err(invalid());
    }
    std::str::from_utf8(&buf[9..12])
        .ok()
        .and_then(|s| s.parse().ok())
        .ok_or_else(invalid)
}

#[cfg(test)]
mod tests {
    use super::*;
    struct Wire {
        request: Vec<u8>,
        response: &'static [u8],
    }
    impl Write for Wire {
        fn write(&mut self, data: &[u8]) -> io::Result<usize> {
            self.request.write(data)
        }
        fn flush(&mut self) -> io::Result<()> {
            Ok(())
        }
    }
    impl Read for Wire {
        fn read(&mut self, data: &mut [u8]) -> io::Result<usize> {
            self.response.read(data)
        }
    }
    #[test]
    fn http_exchange() {
        let mut wire = Wire {
            request: vec![],
            response: b"HTTP/1.1 202 Accepted\r\n",
        };
        assert_eq!(
            exchange(&mut wire, "tenant", "api/intake/bugs", "intake", "{}").unwrap(),
            202
        );
        assert_eq!(String::from_utf8(wire.request).unwrap(), "POST /api/intake/bugs HTTP/1.1\r\nHost: tenant\r\nContent-Type: application/json\r\nAuthorization: Bearer intake\r\nContent-Length: 2\r\nConnection: close\r\n\r\n{}");
        let mut bad = Wire {
            request: vec![],
            response: b"invalid reply",
        };
        assert!(exchange(&mut bad, "tenant", "api/intake/bugs", "intake", "{}").is_err());
    }
}
