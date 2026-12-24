//! Best effort JSON intake with a bounded background sender.
pub mod adapters;
mod redact;
mod transport;
pub use redact::*;
use std::{
    panic::{self, AssertUnwindSafe},
    sync::mpsc::{self, SyncSender},
    time::Duration,
};
pub use transport::*;

type Job = (String, String, SyncSender<bool>);
#[derive(Clone)]
pub struct BlastoClient {
    queue: SyncSender<Job>,
    timeout: Duration,
}
fn guard<T: Default>(f: impl FnOnce() -> T) -> T {
    panic::catch_unwind(AssertUnwindSafe(f)).unwrap_or_default()
}
impl BlastoClient {
    pub fn new(endpoint: &str, intake_token: &str) -> Self {
        Self::with_transport(
            endpoint,
            intake_token,
            HttpTransport,
            Duration::from_secs(2),
        )
    }
    pub fn with_transport(
        endpoint: &str,
        intake_token: &str,
        transport: impl Transport,
        timeout: Duration,
    ) -> Self {
        let (queue, rx) = mpsc::sync_channel::<Job>(16);
        let client = Self { queue, timeout };
        let authority = endpoint
            .strip_prefix("https://")
            .or_else(|| endpoint.strip_prefix("http://"))
            .and_then(|rest| rest.split('/').next())
            .unwrap_or("");
        if authority.is_empty()
            || authority.contains('@')
            || endpoint.contains(['?', '#', '\\'])
            || !endpoint.bytes().all(|b| b.is_ascii_graphic())
            || timeout.is_zero()
            || intake_token.is_empty()
            || !intake_token
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"._~+/=-".contains(&b))
            || ["sk-", "ghp_", "akia", "xai-"]
                .iter()
                .any(|k| intake_token.to_ascii_lowercase().starts_with(k))
        {
            return client;
        }
        let token = intake_token.to_owned();
        let base = endpoint.trim_end_matches('/').to_owned();
        let _ = std::thread::Builder::new()
            .name("blasto-intake".into())
            .spawn(move || {
                while let Ok((path, json, done)) = rx.recv() {
                    let ok = guard(|| {
                        transport
                            .post(&format!("{base}/api/intake/{path}"), &token, &json, timeout)
                            .is_ok_and(|s| (200..300).contains(&s))
                    });
                    let _ = done.try_send(ok);
                }
            });
        client
    }
    fn send(&self, path: &str, data: Value, wait: bool) -> bool {
        guard(|| {
            let (done, rx) = mpsc::sync_channel(1);
            if self
                .queue
                .try_send((path.into(), redact_value(&data).json(), done))
                .is_err()
            {
                return false;
            }
            !wait || rx.recv_timeout(self.timeout).unwrap_or(false)
        })
    }
    pub fn capture_error(&self, error: impl std::fmt::Display) -> bool {
        guard(|| self.capture(&error.to_string(), Value::Null))
    }
    pub fn capture(&self, message: &str, context: Value) -> bool {
        self.send(
            "telemetry",
            Value::Object(
                [
                    ("message".into(), Value::String(message.into())),
                    ("context".into(), context),
                ]
                .into(),
            ),
            true,
        )
    }
    pub fn capture_panic(&self, message: &str) -> bool {
        self.capture_error(format!("panic: {message}"))
    }
    /// Queue without blocking a framework executor.
    pub fn report(&self, message: &str) -> bool {
        self.send(
            "telemetry",
            Value::Object([("message".into(), Value::String(message.into()))].into()),
            false,
        )
    }
    fn feedback(&self, path: &str, title: &str, description: &str) -> bool {
        self.send(
            path,
            Value::Object(
                [
                    ("title".into(), Value::String(title.into())),
                    ("description".into(), Value::String(description.into())),
                ]
                .into(),
            ),
            true,
        )
    }
    pub fn submit_bug(&self, title: &str, description: &str) -> bool {
        self.feedback("bugs", title, description)
    }
    pub fn submit_feature_request(&self, title: &str, description: &str) -> bool {
        self.feedback("feature-requests", title, description)
    }
    pub fn install_panic_hook(&self) {
        install_panic_hook(self.clone())
    }
}
// Never wait for a network request while unwinding or report sender failures recursively.
pub fn install_panic_hook(client: BlastoClient) {
    if std::thread::panicking() {
        return;
    }
    let previous = panic::take_hook();
    panic::set_hook(Box::new(move |info| {
        if std::thread::current().name() != Some("blasto-intake") {
            let message = info
                .payload()
                .downcast_ref::<String>()
                .map(String::as_str)
                .or_else(|| info.payload().downcast_ref::<&str>().copied())
                .unwrap_or("non-string panic");
            client.report(&format!("panic: {message}"));
        }
        previous(info)
    }));
}
