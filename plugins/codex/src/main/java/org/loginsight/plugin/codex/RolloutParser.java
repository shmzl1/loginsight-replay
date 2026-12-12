package org.loginsight.plugin.codex;

import java.io.BufferedReader;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.loginsight.api.AgentLogParser;
import org.loginsight.api.ParseException;
import org.loginsight.api.ParsedEvent;

/** Reads the public-facing projection of Codex rollout JSONL. */
public final class RolloutParser implements AgentLogParser {
    private Path titleIndex;
    private FileTime indexModified;
    private Map<String, String> titles = Map.of();

    @Override
    public String format() {
        return "codex";
    }

    @Override
    public String displayName() {
        return "Codex";
    }

    @Override
    public Path sessionsDirectory() {
        String home = System.getenv("CODEX_HOME");
        Path base = home == null || home.isBlank() ? Path.of(System.getProperty("user.home"), ".codex") : Path.of(home);
        return base.resolve("sessions");
    }

    @Override
    public boolean matchesSessionFile(Path path, String sessionId) {
        String name = path.getFileName().toString();
        return name.startsWith("rollout-") && name.endsWith(".jsonl")
                && (sessionId.isEmpty() || name.endsWith("-" + sessionId + ".jsonl"));
    }

    @Override
    public boolean matchesDemoFile(Path path) {
        return path.getFileName().toString().endsWith(".jsonl");
    }

    @Override
    public synchronized Map<String, String> sessionTitles(Path sessionsDir) throws IOException {
        Path parent = sessionsDir.toAbsolutePath().normalize().getParent();
        if (parent == null) {
            return Map.of();
        }
        Path index = parent.resolve("session_index.jsonl");
        if (!Files.isRegularFile(index)) {
            titleIndex = null;
            titles = Map.of();
            return titles;
        }
        FileTime modified = Files.getLastModifiedTime(index);
        if (index.equals(titleIndex) && modified.equals(indexModified)) {
            return titles;
        }
        Map<String, String> parsed = new HashMap<>();
        try (BufferedReader lines = Files.newBufferedReader(index)) {
            for (String line; (line = lines.readLine()) != null;) {
                try {
                    JSONObject entry = new JSONObject(line);
                    String title = entry.optString("thread_name");
                    if (!title.isBlank()) {
                        parsed.put(entry.getString("id"), title);
                    }
                } catch (JSONException ignored) {
                    // A final line can still be incomplete while Codex is writing the index.
                }
            }
        }
        titles = Map.copyOf(parsed);
        titleIndex = index;
        indexModified = modified;
        return titles;
    }

    @Override
    public Optional<ParsedEvent> readEvent(String line) throws ParseException {
        try {
            JSONObject row = new JSONObject(line);
            JSONObject p = row.getJSONObject("payload");
            String turn = p.optString("turn_id", "");
            JSONObject fields = switch (row.getString("type")) {
                case "session_meta" -> event(isGuardianReview(p) ? "guardian_review" : "session").put("id", p.optString("id"))
                        .put("cwd", p.optString("cwd"));
                case "turn_context" -> event("context");
                case "token_usage_record" -> usage(p, "thread_token_usage", "turn_token_usage");
                case "event_msg" -> message(p);
                case "response_item" -> tool(p);
                default -> null;
            };
            if (fields == null) {
                return Optional.empty();
            }
            return Optional.of(new ParsedEvent(Instant.parse(row.getString("timestamp")),
                    turn.isBlank() ? "-" : turn, fields.getString("kind"), "INFO", fields.toString()));
        } catch (RuntimeException ex) {
            throw new ParseException("Invalid Codex rollout record", ex);
        }
    }

    private static boolean isGuardianReview(JSONObject meta) {
        if ("guardian_review".equals(meta.opt("thread_source"))) {
            return true;
        }
        JSONObject source = meta.optJSONObject("source");
        JSONObject subagent = source == null ? null : source.optJSONObject("subagent");
        return subagent != null && "guardian".equals(subagent.opt("other"));
    }

    private static JSONObject event(String kind) {
        return new JSONObject().put("kind", kind);
    }

    private static JSONObject usage(JSONObject data, String total, String perTurn) {
        JSONObject result = event("usage");
        if (data != null) {
            for (String key : new String[]{total, perTurn}) {
                JSONObject value = data.optJSONObject(key);
                if (value == null || !(value.opt("total_tokens") instanceof Number n)) {
                    continue;
                }
                long tokens;
                try {
                    tokens = new BigDecimal(n.toString()).longValueExact();
                } catch (ArithmeticException invalidCount) {
                    // A fractional or overflowing count does not invalidate the other snapshot.
                    continue;
                }
                if (tokens >= 0) {
                    result.put(key.equals(total) ? "total" : "turnTotal", tokens);
                }
            }
        }
        return result.length() > 1 ? result : null;
    }

    private static JSONObject message(JSONObject p) {
        return switch (p.getString("type")) {
            case "task_started" -> event("start");
            case "task_complete" -> event("end");
            case "turn_aborted" -> event("aborted");
            case "token_count" -> usage(p.optJSONObject("info"), "total_token_usage", "unused");
            case "user_message" -> text("user", p.optString("message"));
            case "agent_message" -> text("assistant", p.optString("message"));
            case "item_completed" -> item(p.getJSONObject("item"));
            default -> null;
        };
    }

    private static JSONObject text(String kind, String value) {
        return value.isBlank() ? null : event(kind).put("text", value);
    }

    private static JSONObject item(JSONObject i) {
        String kind = i.optString("type");
        if (kind.equals("CommandExecution")) {
            JSONArray cmd = i.optJSONArray("command");
            String command = cmd == null ? i.optString("command") : String.join(" ",
                    cmd.toList().stream().map(Object::toString).toList());
            return event("execution").put("text", command).put("output", i.optString("aggregated_output"));
        }
        if (kind.equals("AgentMessage") || kind.equals("UserMessage")) {
            JSONArray content = i.optJSONArray("content");
            StringBuilder out = new StringBuilder();
            if (content != null) {
                for (Object part : content) {
                    if (part instanceof JSONObject o && o.has("text")) {
                        if (!out.isEmpty()) {
                            out.append("\n");
                        }
                        out.append(o.getString("text"));
                    }
                }
            }
            return text(kind.equals("UserMessage") ? "user" : "assistant", out.toString());
        }
        return null;
    }

    private static JSONObject answer(JSONObject message) {
        if (!"user".equals(message.optString("role"))) {
            return null;
        }
        JSONArray content = message.optJSONArray("content");
        if (content == null) {
            return null;
        }
        for (Object part : content) {
            if (part instanceof JSONObject text) {
                String body = text.optString("text").strip();
                String open = "<send_user_message_question_reply>";
                String close = "</send_user_message_question_reply>";
                if (body.startsWith(open) && body.endsWith(close)) {
                    JSONArray replies = new JSONArray(body.substring(open.length(), body.length() - close.length()));
                    JSONArray ids = new JSONArray();
                    for (Object value : replies) {
                        if (value instanceof JSONObject reply && reply.has("questionItemId")) {
                            JSONArray key = new JSONArray(reply.getString("questionItemId"));
                            if (key.length() > 1) {
                                ids.put(key.getString(1));
                            }
                        }
                    }
                    return event("answers").put("ids", ids);
                }
            }
        }
        return null;
    }

    private static JSONObject tool(JSONObject p) {
        String name = p.optString("name");
        String id = p.optString("call_id");
        return switch (p.optString("type")) {
            case "message" -> answer(p);
            case "function_call", "custom_tool_call" -> event(
                    name.endsWith("request_user_input") || name.endsWith("request_user_input_async") ? "waiting" : "command")
                    .put("text", name + "\n" + p.optString("arguments", p.optString("input")))
                    .put("call", id).put("async", name.endsWith("_async"));
            case "function_call_output", "custom_tool_call_output" -> event("output")
                    .put("text", p.optString("output")).put("call", id);
            default -> null;
        };
    }
}
