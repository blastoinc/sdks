import Foundation

public enum PiiRedactor {
    public static let mask = "[REDACTED]"
    private static let key = #"(?i)password|passwd|secret|token|api[-_]?key|authorization|cookie|credit[-_]?card|ssn"#
    private static let text = #"(?i)bearer\s+[a-z0-9._~+/=-]+|(?:sk-|ghp_|akia|xai-)[a-z0-9_-]+|eyj[a-z0-9_-]*\.[a-z0-9_-]+\.[a-z0-9_-]+|[a-z0-9._%+-]{1,254}@[a-z0-9.-]+\.[a-z]{2,}|\d{3}[- ]\d{2}[- ]\d{4}|(?:\d[ -]?){12,18}\d|\d{9}"#

    public static func redactString(_ value: String) -> String {
        value.replacingOccurrences(of: text, with: mask, options: .regularExpression)
    }

    public static func redactHeaders(_ headers: [String: String]) -> [String: String] {
        redactValue(headers) as? [String: String] ?? [:]
    }

    public static func redactValue(_ value: Any) -> Any {
        clean(value, depth: 0)
    }

    private static func clean(_ value: Any, depth: Int) -> Any {
        guard depth <= 24 else { return mask }
        switch value {
        case let dict as [String: Any]:
            var output = [String: Any]()
            for (name, item) in dict {
                output[redactString(name)] = name.range(of: key, options: .regularExpression) == nil
                    ? clean(item, depth: depth + 1) : mask
            }
            return output
        case let list as [Any]:
            return list.map { clean($0, depth: depth + 1) }
        case let string as String:
            return redactString(string)
        case let number as NSNumber:
            if abs(number.doubleValue) >= 100_000_000 { return mask }
            return number
        case is NSNull:
            return NSNull()
        default:
            return mask
        }
    }
}
