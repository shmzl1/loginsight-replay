package org.loginsight.app;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;
import org.loginsight.api.ParsedEvent;

/** A projection of one rollout file, in recorded order. */
final class BoardSession {
    final Map<String, Turn> turns = new LinkedHashMap<>();
    String id;
    String project = "项目未知";
    private String title = "";
    private JSONObject titleSource;
    String state = "状态未知";
    String last = "";
    String latestRequest = "";
    long eventCount;
    Instant time;
    Long total;
    private Turn current;
    private String startedTurn = "";
    private String endedTurn = "";
    private String startedAt = "";
    private String pending = "";
    private final java.util.Set<String> asynchronousQuestions = new java.util.HashSet<>();

    BoardSession(String id) {
        this.id = id;
    }

    void setTitle(String title) {
        this.title = title;
        titleSource = null;
    }

    static final class Turn {
        final String id;
        final String time;
        final List<JSONObject> parts = new ArrayList<>();
        final Long baseline;
        Long cumulative;
        Long usage;
        Integer sourceOrdinal;
        boolean measured;
        boolean finished;
        Turn(String id, String time, Long baseline) {
            this.id = id;
            this.time = time;
            this.baseline = baseline;
        }
        JSONObject json(boolean details) {
            JSONObject j = new JSONObject().put("id", id).put("time", time)
                    .put("tokens", usage == null ? JSONObject.NULL : usage);
            String name = parts.stream().filter(p -> p.getString("kind").equals("user"))
                    .map(p -> p.getString("text")).findFirst().orElse("");
            j.put("title", name.lines().findFirst().orElse("").strip());
            if (sourceOrdinal != null) {
                j.put("ordinal", sourceOrdinal);
            }
            if (details) {
                j.put("parts", new JSONArray(parts));
            }
            return j;
        }
    }

    void apply(ParsedEvent event) {
        JSONObject f = new JSONObject(event.message());
        String kind = event.service();
        String timestamp = event.timestamp().toString();
        if (kind.equals("session")) {
            String path = f.optString("cwd").replace('\\', '/');
            if (!path.isBlank()) {
                project = path.substring(path.lastIndexOf('/') + 1);
            }
            if (!f.optString("id").isBlank()) {
                id = f.getString("id");
            }
            return;
        }
        String turn = event.requestId();
        if (turn.equals("-") && current != null) {
            turn = current.id;
        }
        if (turn.equals("-")) {
            return;
        }
        Long baseline = current != null && current.finished ? current.cumulative : null;
        Turn t = turns.computeIfAbsent(turn, key -> new Turn(key, timestamp, baseline));
        if (current == null || kind.equals("start") || kind.equals("context")) {
            current = t;
        }
        time = event.timestamp();
        eventCount++;
        switch (kind) {
            case "context" -> { }
            case "answers" -> {
                for (Object key : f.getJSONArray("ids")) {
                    asynchronousQuestions.remove(key.toString());
                }
            }
            case "usage" -> {
                if (f.has("total")) {
                    long value = f.getLong("total");
                    t.cumulative = value;
                    if (!t.measured && t.baseline != null && value > t.baseline) {
                        t.usage = value - t.baseline;
                    }
                    total = value;
                }
                if (f.has("turnTotal")) {
                    t.measured = true;
                    t.usage = f.getLong("turnTotal");
                }
            }
            case "start", "end", "aborted" -> {
                if (!kind.equals("start")) {
                    t.finished = true;
                }
                if (current == t) {
                    if (kind.equals("start")) {
                        startedTurn = t.id;
                        startedAt = timestamp;
                    } else if (kind.equals("end")) {
                        endedTurn = t.id;
                    }
                    state = switch (kind) {
                        case "start" -> "进行中";
                        case "end" -> "本轮已结束";
                        default -> "本轮已中断";
                    };
                    pending = "";
                    last = state;
                }
            }
            default -> {
                String text = f.optString("text");
                if (kind.equals("user")) {
                    latestRequest = text.strip();
                }
                if (kind.equals("user") && title.isBlank()) {
                    title = text.lines().findFirst().orElse("").split("[。！？]", 2)[0].strip();
                    // The generated title belongs to this prompt and follows its export selection.
                    titleSource = new JSONObject().put("turn", t.id).put("part", t.parts.size());
                }
                if (kind.equals("waiting")) {
                    if (f.optBoolean("async")) {
                        asynchronousQuestions.add(f.getString("call"));
                    } else {
                        pending = f.optString("call");
                        state = "待处理";
                    }
                } else if (kind.equals("output") && !pending.isEmpty() && pending.equals(f.optString("call"))) {
                    pending = "";
                    state = "进行中";
                }
                add(t, kind.equals("execution") ? "command" : kind, text, timestamp);
                if (kind.equals("execution")) {
                    add(t, "output", f.optString("output"), timestamp);
                }
                last = switch (kind) {
                    case "user" -> "收到用户要求";
                    case "assistant" -> "收到助手回复";
                    case "waiting" -> "请求用户输入";
                    case "output" -> "收到工具输出";
                    default -> "执行命令";
                };
            }
        }
    }

    private static void add(Turn t, String kind, String text, String timestamp) {
        if (!text.isEmpty()) {
            t.parts.add(new JSONObject().put("kind", kind).put("text", text).put("time", timestamp));
        }
    }

    JSONObject summary() {
        return new JSONObject().put("id", id).put("title", title.isBlank() ? "未命名会话" : title)
                .put("titleSource", titleSource)
                .put("project", project).put("state", asynchronousQuestions.isEmpty() ? state : "待处理")
                .put("time", time == null ? "" : time.toString()).put("action", last)
                .put("latestRequest", latestRequest.substring(0, Math.min(240, latestRequest.length())))
                .put("startedTurn", startedTurn).put("startedAt", startedAt).put("endedTurn", endedTurn)
                .put("eventCount", eventCount).put("tokens", total == null ? JSONObject.NULL : total).put("count", turns.size());
    }

    void search(String query, List<JSONObject> hits) {
        int ordinal = 0;
        for (Turn t : turns.values()) {
            ordinal++;
            int score = 0;
            String excerpt = "";
            for (JSONObject p : t.parts) {
                String value = p.getString("text");
                int i = value.toLowerCase(Locale.ROOT).indexOf(query);
                if (i >= 0) {
                    score++;
                    if (excerpt.isEmpty() || p.getString("kind").equals("user")) {
                        int start = i;
                        int end = i + query.length();
                        String breaks = "。！？!?\r\n";
                        while (start > 0 && breaks.indexOf(value.charAt(start - 1)) < 0) {
                            start--;
                        }
                        while (end < value.length() && breaks.indexOf(value.charAt(end)) < 0) {
                            end++;
                        }
                        excerpt = value.substring(start, Math.min(value.length(), end + 1)).strip();
                    }
                }
            }
            if (score > 0) {
                hits.add(new JSONObject().put("session", id).put("turn", t.id).put("project", project)
                        .put("ordinal", t.sourceOrdinal == null ? ordinal : t.sourceOrdinal)
                        .put("title", title).put("time", t.time).put("excerpt", excerpt).put("score", score));
            }
        }
    }
}
