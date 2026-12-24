using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Blasto.Sdk;

public sealed class BlastoOptions
{
    public required string Endpoint { get; init; }
    private readonly string token = "";
    public required string IntakeToken
    {
        get => token;
        init => token = value != null && Regex.IsMatch(value, @"(?i)\A(?!sk-|xai-|ghp_|akia)[a-z0-9._~+/=-]+\z") ? value : "";
    }
    public TimeSpan Timeout { get; init; } = TimeSpan.FromSeconds(2);
}

public record TelemetryEvent(string Message, object? Context = null);
public record BugReport(string Title, string Description, object? Context = null);
public record FeatureRequest(string Title, string Description, object? Context = null);

public sealed class BlastoClient(BlastoOptions options, HttpClient? httpClient = null)
{
    private static readonly HttpClient Shared = new(new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false });
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private readonly SemaphoreSlim slots = new(16);

    public Task<bool> CaptureAsync(TelemetryEvent value) => Send("telemetry", () => value);
    public Task<bool> CaptureErrorAsync(Exception error) => Send("telemetry", () => new TelemetryEvent(error.Message));
    public Task<bool> SubmitBugAsync(BugReport report) => Send("bugs", () => report);
    public Task<bool> SubmitFeatureRequestAsync(FeatureRequest request) => Send("feature-requests", () => request);

    private async Task<bool> Send(string path, Func<object> create)
    {
        try
        {
            if (string.IsNullOrEmpty(options.IntakeToken) || options.Timeout <= TimeSpan.Zero) return false;
            using var deadline = new CancellationTokenSource(options.Timeout);
            var token = deadline.Token;
            if (!slots.Wait(0)) return false;
            return await Task.Run(async () =>
            {
                try
                {
                    var uri = new Uri(options.Endpoint.TrimEnd('/') + "/api/intake/" + path);
                    if (uri.Scheme is not ("https" or "http") || uri.Host == "" || uri.Query != "" || uri.Fragment != "" || uri.UserInfo != "") return false;
                    var clean = PiiRedactor.RedactValue(JsonSerializer.SerializeToElement(create(), Json));
                    using var request = new HttpRequestMessage(HttpMethod.Post, uri);
                    request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", options.IntakeToken);
                    request.Content = new StringContent(JsonSerializer.Serialize(clean), Encoding.UTF8, "application/json");
                    using var response = await (httpClient ?? Shared).SendAsync(request, HttpCompletionOption.ResponseHeadersRead, token);
                    return response.IsSuccessStatusCode;
                }
                catch { return false; }
                finally { slots.Release(); }
            }).WaitAsync(token).ConfigureAwait(false);
        }
        catch { return false; }
    }
}
