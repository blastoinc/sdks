using Blasto.Sdk.Tests;

foreach (string path in new[] { "telemetry", "bugs", "feature-requests" })
    await ClientChecks.Contract(path);
await ClientChecks.FailOpen();
await ClientChecks.Middleware(true);
await ClientChecks.Middleware(false);
ClientChecks.RedactsText();
Console.WriteLine("All seven .NET client and middleware checks passed");
