using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;

namespace Blasto.Sdk.AspNetCore;

public sealed class BlastoIntakeMiddleware(RequestDelegate next, BlastoClient client)
{
    public async Task InvokeAsync(HttpContext context)
    {
        try { await next(context); }
        catch (Exception error)
        {
            _ = client.CaptureErrorAsync(error);
            throw;
        }
        if (context.Response.StatusCode is >= 500 and < 600)
            _ = client.CaptureAsync(new TelemetryEvent($"HTTP {context.Response.StatusCode}"));
    }
}

public static class BlastoExtensions
{
    public static IApplicationBuilder UseBlastoIntake(this IApplicationBuilder app) =>
        app.UseMiddleware<BlastoIntakeMiddleware>();
}
