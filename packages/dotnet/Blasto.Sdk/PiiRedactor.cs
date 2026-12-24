using System.Text.Json;
using System.Text.RegularExpressions;

namespace Blasto.Sdk;

public static class PiiRedactor
{
    private const string Mask = "[REDACTED]";
    private static readonly Regex Text = new(@"(?i)bearer\s+[a-z0-9._~+/=-]+|(?:sk-|ghp_|akia|xai-)[a-z0-9_-]+|eyj[a-z0-9_-]*\.[a-z0-9_-]+\.[a-z0-9_-]+|[a-z0-9._%+-]{1,254}@[a-z0-9.-]+\.[a-z]{2,}|[0-9]{3}[- ][0-9]{2}[- ][0-9]{4}|(?:[0-9][ -]?){12,18}[0-9]|[0-9]{9}", RegexOptions.CultureInvariant, TimeSpan.FromMilliseconds(200));
    private static readonly Regex Sensitive = new(@"(?i)password|passwd|secret|token|api[-_]?key|authorization|cookie|credit[-_]?card|ssn", RegexOptions.CultureInvariant);

    public static string RedactString(string text) => Text.Replace(text, Mask);
    public static object? RedactHeaders(object headers) => RedactValue(JsonSerializer.SerializeToElement(headers));
    public static object? RedactValue(JsonElement value)
    {
        switch (value.ValueKind)
        {
            case JsonValueKind.Object:
                var result = new Dictionary<string, object?>();
                foreach (var property in value.EnumerateObject())
                    result[RedactString(property.Name)] = Sensitive.IsMatch(property.Name) ? Mask : RedactValue(property.Value);
                return result;
            case JsonValueKind.Array: return value.EnumerateArray().Select(RedactValue).ToArray();
            case JsonValueKind.String: return RedactString(value.GetString()!);
            case JsonValueKind.Number when Math.Abs(value.GetDouble()) >= 100000000: return Mask;
            default: return value;
        }
    }
}
