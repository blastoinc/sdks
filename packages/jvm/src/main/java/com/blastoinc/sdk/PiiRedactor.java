package com.blastoinc.sdk;

import java.util.*;
import java.util.regex.Pattern;
import java.lang.reflect.Array;

public final class PiiRedactor {
    private static final String MASK = "[REDACTED]";
    private static final Pattern KEY = Pattern.compile("(?i)password|passwd|secret|token|api[-_]?key|authorization|cookie|credit[-_]?card|ssn");
    private static final Pattern TEXT = Pattern.compile("(?i)bearer\\s+[a-z0-9._~+/=-]+|(?:sk-|ghp_|akia|xai-)[a-z0-9_-]+|eyj[a-z0-9_-]*\\.[a-z0-9_-]+\\.[a-z0-9_-]+|[a-z0-9._%+-]{1,254}@[a-z0-9.-]+\\.[a-z]{2,}|[0-9]{3}[- ][0-9]{2}[- ][0-9]{4}|(?:[0-9][ -]?){12,18}[0-9]|[0-9]{9}");
    public static String redactString(String s) {
        return TEXT.matcher(s).replaceAll(MASK);
    }
    public static Object redactValue(Object value) {
        return clean(value, 0);
    }
    public static Object redactHeaders(Map<String, ?> headers) {
        return redactValue(headers);
    }
    private static Object clean(Object v, int depth) {
        if (depth > 24) return MASK;
        if (v == null || v instanceof Boolean) return v;
        if (v instanceof Map) {
            Map<String,Object> out = new LinkedHashMap<>();
            ((Map<?,?>)v).forEach((key, value) -> {
                String k = String.valueOf(key);
                out.put(redactString(k), KEY.matcher(k).find() ? MASK : clean(value, depth + 1));
            });
            return out;
        }
        if (v instanceof Iterable || v.getClass().isArray()) {
            List<Object> items = new ArrayList<>();
            if (v instanceof Iterable) {
                for (Object item : (Iterable<?>)v) items.add(clean(item, depth+1));
            } else {
                for (int i=0; i<Array.getLength(v); ++i) items.add(clean(Array.get(v,i), depth+1));
            }
            return items;
        }
        if (v instanceof Integer || v instanceof Long || v instanceof Double || v instanceof Float) {
            double n = ((Number)v).doubleValue();
            if (Double.isFinite(n) && Math.abs(n)<100000000) return v;
            return MASK;
        }
        if (!(v instanceof String)) throw new IllegalArgumentException("Expected a JSON value");
        return redactString((String)v);
    }
    static String json(Object v) {
        if (v instanceof Map) {
            StringJoiner result = new StringJoiner(",", "{", "}");
            ((Map<?,?>)v).forEach((k,x) -> result.add(json(k) + ":" + json(x)));
            return result.toString();
        }
        if (v instanceof List) {
            StringJoiner result = new StringJoiner(",", "[", "]");
            for (Object item : (List<?>)v) result.add(json(item));
            return result.toString();
        }
        if (!(v instanceof String)) return String.valueOf(v);
        StringBuilder s = new StringBuilder("\"");
        for (char c : ((String)v).toCharArray()) {
            if (c == '"' || c == '\\') s.append('\\');
            if (c < 32 || Character.isSurrogate(c)) s.append(String.format("\\u%04x", (int)c));
            else s.append(c);
        }
        return s.append('"').toString();
    }
}
