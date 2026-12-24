# C# and ASP.NET Core

[Setup and privacy](part2-index.md) · [.NET solution](../../packages/dotnet/)

## 1. Reference the projects

Install the .NET 8 SDK. In the directory containing your application project, add the core.
For a web app add the second reference as well. The adapter uses the ASP.NET Core shared framework.

~~~sh
dotnet add reference ../sdks/packages/dotnet/Blasto.Sdk/Blasto.Sdk.csproj
dotnet add reference ../sdks/packages/dotnet/Blasto.Sdk.AspNetCore/Blasto.Sdk.AspNetCore.csproj
~~~

## 2. Configure and send

~~~csharp
using Blasto.Sdk;

var options = new BlastoOptions {
    Endpoint = Environment.GetEnvironmentVariable("BLASTO_CORE_URL") ?? "",
    IntakeToken = Environment.GetEnvironmentVariable("BLASTO_INTAKE_KEY") ?? "",
    Timeout = TimeSpan.FromSeconds(2)
};
var intake = new BlastoClient(options);

await intake.CaptureAsync(new TelemetryEvent("Preview failed", new { step = "render" }));
await intake.SubmitBugAsync(new BugReport("Blank preview", "Open a draft"));
await intake.SubmitFeatureRequestAsync(new FeatureRequest("Preview", "Add zoom"));
~~~

Inside a catch block use `_ = intake.CaptureErrorAsync(error);` and retain the existing application recovery path.
In a short-lived command, await the task before exit. A failed submission resolves to false.
Context values must serialize with System.Text.Json. A circular object can cause the report to be dropped.

## 3. Install HTTP middleware

Add the following around your existing application builder in `Program.cs`. Import `Blasto.Sdk.AspNetCore`.
Reuse the configured client for all requests.

~~~csharp
var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton(intake);
var app = builder.Build();
app.UseExceptionHandler("/error");
app.UseBlastoIntake();
app.MapGet("/error", () => Results.Problem());
// Map your other endpoints here.
app.Run();
~~~

Place the intake middleware inside your exception handler and before the endpoints to observe exceptions.
It starts a report and rethrows. It also observes a returned 500 through 599 and leaves the response unchanged.
Register it once. If the handler handles multiple HTTP verbs, ensure your error route accepts them too.

## 4. Test without a gateway

From `packages/dotnet` run `dotnet run --project OfflineTests` for the SDK-only runner.
Run `dotnet test Blasto.sln` for the same checks under xUnit when the NuGet test packages are available.
Both exercise all three routes and verify middleware behavior on a 503 and a thrown exception.

To test your host, inject a `new HttpClient(testHandler)` as the second argument to `BlastoClient`.
Return a synthetic status and examine the sanitized JSON in the handler. The shared sender disables redirects and cookies.
Keep these protections and a finite timeout if you replace it.
