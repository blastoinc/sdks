use crate::BlastoClient;
#[derive(Clone)]
pub struct BlastoFairing(pub BlastoClient);
impl BlastoFairing {
    pub fn on_response(&self, status: u16) {
        super::status(&self.0, status)
    }
}
pub fn capture_catcher(client: &BlastoClient, status: u16) {
    super::status(client, status)
}
#[macro_export]
macro_rules! rocket_fairing {
    ($client:expr) => {{
        let observer = $crate::adapters::rocket::BlastoFairing($client.clone());
        rocket::fairing::AdHoc::on_response("Blasto", move |_, res| {
            observer.on_response(res.status().code);
            Box::pin(async {})
        })
    }};
}
