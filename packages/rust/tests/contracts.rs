use blasto_sdk::{adapters::*, *};
use std::{
    io::{self, BufRead, BufReader, Read, Write},
    net::TcpListener,
    sync::mpsc,
    thread,
    time::Duration,
};
const LIMIT: Duration = Duration::from_secs(2);
struct Mock(mpsc::Sender<(String, String)>, u16);
impl Transport for Mock {
    fn post(&self, url: &str, token: &str, b: &str, _: Duration) -> io::Result<u16> {
        assert_eq!(token, "intake");
        self.0.send((url.into(), b.into())).unwrap();
        match self.1 {
            0 => panic!("panic"),
            1 => Err(io::ErrorKind::NotConnected.into()),
            2 => {
                thread::sleep(LIMIT);
                Ok(201)
            }
            code => Ok(code),
        }
    }
}
fn fixture(code: u16) -> (BlastoClient, mpsc::Receiver<(String, String)>) {
    let (tx, rx) = mpsc::channel();
    (
        BlastoClient::with_transport(
            "https://tenant/",
            "intake",
            Mock(tx, code),
            if code == 2 {
                Duration::from_millis(10)
            } else {
                LIMIT
            },
        ),
        rx,
    )
}
#[test]
fn redaction() {
    for s in [
        "u+x@y.co",
        "123-45-6789",
        "123456789",
        "4111 1111 1111 1111",
        "Bearer abc.d-123",
        "eyJab.123.xyz",
        "sk-sample",
        "xai-sample",
        "ghp_fake",
        "AKIAEXAMPLE",
    ] {
        assert_eq!(redact_string(s), MASK, "{s}")
    }
    for k in [
        "password",
        "passwd",
        "secret",
        "token",
        "API_KEY",
        "apikey",
        "Authorization",
        "Cookie",
        "Set-Cookie",
        "credit_card",
        "ssn",
    ] {
        assert_eq!(
            redact_headers(&[(k.into(), "unsafe".into())].into())[k],
            MASK
        )
    }
    assert_eq!(
        redact_string("héllo test@example.org!"),
        "héllo [REDACTED]!"
    );
}
#[test]
fn contracts() {
    let (c, rx) = fixture(202);
    assert!(c.capture(
        "a\"b\n",
        Value::Array(vec![Value::Object(
            [("Password".into(), Value::String("leak".into()))].into()
        )])
    ));
    assert!(c.capture_panic("leak@x.org"));
    assert!(c.submit_bug("title", "Bearer leak"));
    assert!(c.submit_feature_request("title", "ghp_leak"));
    for (i, p) in ["telemetry", "telemetry", "bugs", "feature-requests"]
        .iter()
        .enumerate()
    {
        let (url, b) = rx.recv_timeout(LIMIT).unwrap();
        assert_eq!(url, format!("https://tenant/api/intake/{p}"));
        assert!(!b.contains("leak") && b.contains(MASK));
        if i == 0 {
            assert_eq!(
                b,
                r#"{"context":[{"Password":"[REDACTED]"}],"message":"a\"b\u000a"}"#
            )
        }
    }
}
#[test]
fn fail_open() {
    for code in [0, 1, 2, 301, 401, 503] {
        let (c, _rx) = fixture(code);
        assert!(!c.capture_error("error"))
    }
    for (base, token) in [
        ("https://name@tenant", "intake"),
        ("https://tenant?q=1", "intake"),
        ("https://tenant", "xai-invalid"),
        ("https://tenant", "sk-invalid"),
    ] {
        let (tx, rx) = mpsc::channel();
        let client = BlastoClient::with_transport(base, token, Mock(tx, 202), LIMIT);
        assert!(!client.capture_error("ignored"));
        assert!(rx.try_recv().is_err());
    }
    assert!(!BlastoClient::new("https://example.com", "intake").capture_error("offline"));
    assert!(!BlastoClient::new("http://localhost", "bad\nheader").capture_error("offline"));
}
#[test]
fn local_http() {
    let listener = match TcpListener::bind("127.0.0.1:0") {
        Ok(listener) => listener,
        Err(e) if e.kind() == io::ErrorKind::PermissionDenied => {
            // In a restricted process exercise the real TCP failure path.
            eprintln!("Loopback disabled. Testing fail-open socket handling.");
            assert!(!BlastoClient::new("http://127.0.0.1:0", "intake").capture_error("offline"));
            return;
        }
        Err(e) => panic!("Cannot start mock gateway: {e}"),
    };
    let c = BlastoClient::new(
        &format!("http://{}", listener.local_addr().unwrap()),
        "intake",
    );
    let server = thread::spawn(move || {
        for status in [202, 503] {
            let (mut stream, _) = listener.accept().unwrap();
            stream.set_read_timeout(Some(LIMIT)).unwrap();
            let mut reader = BufReader::new(&stream);
            let mut headers = String::new();
            while !headers.ends_with("\r\n\r\n") {
                assert!(reader.read_line(&mut headers).unwrap() > 0)
            }
            assert!(headers.starts_with("POST /api/intake/telemetry HTTP/1.1\r\n"));
            assert!(headers.contains("Authorization: Bearer intake\r\n"));
            let n = headers
                .split("Content-Length: ")
                .nth(1)
                .unwrap()
                .lines()
                .next()
                .unwrap()
                .parse::<usize>()
                .unwrap();
            let mut buf = vec![0; n];
            reader.read_exact(&mut buf).unwrap();
            assert!(String::from_utf8(buf).unwrap().contains("é [REDACTED]"));
            write!(
                stream,
                "HTTP/1.1 {status} Result\r\nContent-Length: 0\r\n\r\n"
            )
            .unwrap()
        }
    });
    assert!(c.capture_error("é a@b.co"));
    assert!(!c.capture_error("é a@b.co"));
    server.join().unwrap()
}
#[test]
fn axum_service() {
    use std::{
        future::Future,
        sync::Arc,
        task::{Context, Poll, Wake, Waker},
    };
    struct Noop;
    impl Wake for Noop {
        fn wake(self: Arc<Self>) {}
    }
    let (c, rx) = fixture(200);
    let layer = axum::BlastoLayer(c.clone());
    layer.on_response(200);
    let svc = layer.layer(std::future::ready::<u16>);
    let mut f = Box::pin(svc.call(501, |n| *n));
    let w = Waker::from(Arc::new(Noop));
    assert_eq!(
        f.as_mut().poll(&mut Context::from_waker(&w)),
        Poll::Ready(501)
    );
    axum::capture_error(&c, "failed");
    for s in ["501", "failed"] {
        assert!(rx.recv_timeout(LIMIT).unwrap().1.contains(s))
    }
}
#[test]
fn actix_results() {
    let (c, rx) = fixture(200);
    let m = actix::BlastoMiddleware(c);
    for result in [Ok(400), Ok(502), Err("failure")] {
        m.observe(&result, |s| *s)
    }
    m.observe(&Ok::<_, &str>(200), |_| panic!("status hook"));
    for s in ["502", "failure"] {
        assert!(rx.recv_timeout(LIMIT).unwrap().1.contains(s))
    }
}
#[test]
fn rocket_fairing() {
    let (c, rx) = fixture(200);
    let fairing = rocket::BlastoFairing(c.clone());
    fairing.on_response(404);
    fairing.on_response(500);
    rocket::capture_catcher(&c, 503);
    for s in ["500", "503"] {
        assert!(rx.recv_timeout(LIMIT).unwrap().1.contains(s))
    }
}
