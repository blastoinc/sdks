pub mod actix;
pub mod axum;
pub mod rocket;
use crate::BlastoClient;
fn status(client: &BlastoClient, code: u16) {
    if (500..600).contains(&code) {
        client.report(&format!("HTTP {code}"));
    }
}
fn error(client: &BlastoClient, err: impl std::fmt::Display) {
    crate::guard(|| {
        client.report(&err.to_string());
    });
}
