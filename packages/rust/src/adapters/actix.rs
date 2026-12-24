use crate::BlastoClient;
#[derive(Clone)]
pub struct BlastoMiddleware(pub BlastoClient);
impl BlastoMiddleware {
    pub fn observe<R, E: std::fmt::Display>(
        &self,
        result: &Result<R, E>,
        status: impl FnOnce(&R) -> u16,
    ) {
        crate::guard(|| match result {
            Ok(r) => super::status(&self.0, status(r)),
            Err(e) => capture_error(&self.0, e),
        })
    }
}
pub fn capture_error(client: &BlastoClient, error: impl std::fmt::Display) {
    super::error(client, error)
}
#[macro_export]
macro_rules! actix_middleware {
    ($client:expr) => {{
        let observer = $crate::adapters::actix::BlastoMiddleware($client.clone());
        actix_web::middleware::from_fn(
            move |req: actix_web::dev::ServiceRequest, next: actix_web::middleware::Next<_>| {
                let monitor = observer.clone();
                async move {
                    let res = next.call(req).await;
                    monitor.observe(&res, |r| r.status().as_u16());
                    res
                }
            },
        )
    }};
}
