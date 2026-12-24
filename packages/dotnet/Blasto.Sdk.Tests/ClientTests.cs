using Xunit;

namespace Blasto.Sdk.Tests;

public class ClientTests
{
    [Theory]
    [InlineData("telemetry")]
    [InlineData("bugs")]
    [InlineData("feature-requests")]
    public Task Contract(string path) => ClientChecks.Contract(path);

    [Fact]
    public Task FailOpen() => ClientChecks.FailOpen();

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public Task Middleware(bool throws) => ClientChecks.Middleware(throws);

    [Fact]
    public void RedactsText() => ClientChecks.RedactsText();
}
