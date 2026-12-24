use crate::BlastoClient;
#[derive(Clone)]
pub struct BlastoLayer(pub BlastoClient);
pub struct BlastoService<S> {
    client: BlastoClient,
    inner: S,
}
impl BlastoLayer {
    pub fn layer<S>(&self, inner: S) -> BlastoService<S> {
        BlastoService {
            client: self.0.clone(),
            inner,
        }
    }
    pub fn on_response(&self, status: u16) {
        super::status(&self.0, status)
    }
}
impl<S> BlastoService<S> {
    pub async fn call<R, F: std::future::Future>(
        &self,
        request: R,
        status: impl FnOnce(&F::Output) -> u16,
    ) -> F::Output
    where
        S: Fn(R) -> F,
    {
        let response = (self.inner)(request).await;
        crate::guard(|| super::status(&self.client, status(&response)));
        response
    }
}
pub fn capture_error(client: &BlastoClient, error: impl std::fmt::Display) {
    super::error(client, error)
}
/// Expand in a host with axum in scope.
#[macro_export]
macro_rules! axum_layer {
    ($client:expr) => {{
        let layer = $crate::adapters::axum::BlastoLayer($client.clone());
        axum::middleware::from_fn(
            move |req: axum::extract::Request, next: axum::middleware::Next| {
                let layer = layer.clone();
                async move {
                    let res = next.run(req).await;
                    layer.on_response(res.status().as_u16());
                    res
                }
            },
        )
    }};
}
