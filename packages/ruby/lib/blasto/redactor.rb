module Blasto
  module Redactor
    KEY = /password|passwd|secret|token|api[-_]?key|authorization|cookie|credit[-_]?card|ssn/i
    TEXT = %r{bearer\s+[a-z0-9._~+/=-]+|(?:sk-|ghp_|akia|xai-)[a-z0-9_-]+|eyj[a-z0-9_-]*\.[a-z0-9_-]+\.[a-z0-9_-]+|[a-z0-9._%+-]{1,254}@[a-z0-9.-]+\.[a-z]{2,}|[0-9]{3}[- ][0-9]{2}[- ][0-9]{4}|(?:[0-9][ -]?){12,18}[0-9]|[0-9]{9}}i
    MASK = "[REDACTED]".freeze
    module_function

    def redact_string(value)
      value.gsub(TEXT, MASK)
    end

    def redact_value(value, depth = 0)
      return MASK if depth > 24
      case value
      when Hash
        value.to_h do |k, v|
          key = k.to_s
          [redact_string(key), KEY.match?(key) ? MASK : redact_value(v, depth + 1)]
        end
      when Array then value.map { |v| redact_value(v, depth + 1) }
      when String then redact_string(value)
      when Integer then value.abs >= 100_000_000 ? MASK : value
      when Float, TrueClass, FalseClass, NilClass then value
      else raise ArgumentError, "Expected JSON data"
      end
    end

    def redact_headers(headers)
      redact_value(headers)
    end
  end
end
