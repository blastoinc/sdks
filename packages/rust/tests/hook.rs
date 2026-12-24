use blasto_sdk::*;
use std::{io, sync::mpsc, time::Duration};
struct Sink(mpsc::Sender<String>);
impl Transport for Sink {
    fn post(&self, _: &str, _: &str, b: &str, _: Duration) -> io::Result<u16> {
        self.0.send(b.to_string()).unwrap();
        Ok(204)
    }
}
#[test]
fn panic_forwarded() {
    let (tx, rx) = mpsc::channel();
    BlastoClient::with_transport(
        "http://localhost",
        "intake",
        Sink(tx),
        Duration::from_secs(1),
    )
    .install_panic_hook();
    assert!(std::panic::catch_unwind(|| panic!("test@example.org")).is_err());
    let _ = std::panic::take_hook();
    assert!(rx
        .recv_timeout(Duration::from_secs(1))
        .unwrap()
        .contains(MASK))
}
