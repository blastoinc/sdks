pub use blasto_sdk::*;
#[derive(Clone)]
pub struct BlastoPlugin(pub BlastoClient);
impl BlastoPlugin {
    pub fn install_panic_hook(&self) {
        self.0.install_panic_hook()
    }
    pub fn command(&self, kind: &str, title: &str, description: &str) -> bool {
        match kind {
            "error" => self.0.capture_error(title),
            "bug" => self.0.submit_bug(title, description),
            "feature" => self.0.submit_feature_request(title, description),
            _ => false,
        }
    }
}
/// Expand inside a Tauri 2 application with its own runtime and permissions.
#[macro_export]
macro_rules! blasto_plugin {
    ($plugin:expr) => {{
        #[tauri::command]
        async fn submit(
            state: tauri::State<'_, $crate::BlastoPlugin>,
            kind: String,
            title: String,
            description: String,
        ) -> bool {
            let plugin = state.inner().clone();
            tauri::async_runtime::spawn_blocking(move || {
                plugin.command(&kind, &title, &description)
            })
            .await
            .unwrap_or(false)
        }
        let plugin = $plugin;
        tauri::plugin::Builder::new("blasto")
            .setup(move |app, _| {
                use tauri::Manager;
                app.manage(plugin.clone());
                Ok(())
            })
            .invoke_handler(tauri::generate_handler![submit])
            .build()
    }};
}
#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        io,
        sync::{Arc, Mutex},
        time::Duration,
    };
    struct Sink(Arc<Mutex<Vec<String>>>);
    impl Transport for Sink {
        fn post(&self, url: &str, token: &str, b: &str, _: Duration) -> io::Result<u16> {
            assert_eq!(token, "intake");
            self.0.lock().unwrap().push(format!("{url} {b}"));
            Ok(202)
        }
    }
    #[test]
    fn commands() {
        let logs = Arc::new(Mutex::new(vec![]));
        let p = BlastoPlugin(BlastoClient::with_transport(
            "http://localhost",
            "intake",
            Sink(logs.clone()),
            Duration::from_secs(1),
        ));
        assert!(!p.command("arbitrary", "ignored", ""));
        for (kind, path) in [
            ("error", "telemetry"),
            ("bug", "bugs"),
            ("feature", "feature-requests"),
        ] {
            assert!(p.command(kind, "test@abc.org", "Bearer abc"));
            let s = logs.lock().unwrap().pop().unwrap();
            assert!(s.contains(path) && s.contains(MASK) && !s.contains("abc"))
        }
    }
    #[test]
    fn offline() {
        assert!(!BlastoPlugin(BlastoClient::new("", "")).command("bug", "x", ""))
    }
}
