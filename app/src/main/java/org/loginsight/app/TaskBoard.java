package org.loginsight.app;

import java.io.BufferedReader;
import java.io.IOException;
import java.nio.channels.Channels;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.loginsight.api.ParseException;
import org.loginsight.api.ParsedEvent;
import org.loginsight.api.SelectiveLogParser;
import org.loginsight.core.ParserRegistry;
import org.loginsight.core.replay.ReplayRecord;

final class TaskBoard {
    private static final Set<String> SHARE_ROLES = Set.of("user", "assistant", "command", "output", "waiting");
    private final SelectiveLogParser parser;
    private final Path sessions;
    private final Path demos;
    private final String sessionId;
    private final Map<Path, Cursor> files = new HashMap<>();
    private final Map<String, BoardSession> sharedSessions = new LinkedHashMap<>();
    private final List<DemoEvent> tape = new ArrayList<>();
    private int initial;
    private boolean demoLoaded;
    private final Map<String, String> titles = new HashMap<>();
    private long indexModified = -1;

    private void loadTitles() throws IOException {
        Path index = sessions.resolveSibling("session_index.jsonl");
        if (!Files.isRegularFile(index)) {
            return;
        }
        long modified = Files.getLastModifiedTime(index).toMillis();
        if (modified == indexModified) {
            return;
        }
        try (BufferedReader lines = Files.newBufferedReader(index)) {
            for (String line; (line = lines.readLine()) != null;) {
                try {
                    JSONObject entry = new JSONObject(line);
                    if (!entry.optString("thread_name").isBlank()) {
                        titles.put(entry.getString("id"), entry.getString("thread_name"));
                    }
                } catch (org.json.JSONException ignored) {
                    // The index can be appended while the board is refreshing.
                }
            }
        }
        indexModified = modified;
    }

    TaskBoard(ParserRegistry registry) {
        parser = (SelectiveLogParser) registry.select("codex");
        String home = System.getenv("CODEX_HOME");
        Path base = home == null || home.isBlank() ? Path.of(System.getProperty("user.home"), ".codex") : Path.of(home);
        sessions = Path.of(System.getProperty("loginsight.sessions", base.resolve("sessions").toString())).toAbsolutePath().normalize();
        sessionId = System.getenv().getOrDefault("CODEXTRACE_SESSION_ID", "").strip();
        demos = Path.of(System.getProperty("loginsight.demo", "samples/codex"));
    }

    private static final class Cursor {
        BoardSession session;
        long offset;
        long modified;
        int invalid;
        boolean excluded;
        boolean hasSessionMetadata;
        Cursor(Path path) {
            session = new BoardSession(path.getFileName().toString());
        }
    }
    private record DemoEvent(Path source, ParsedEvent event) { }

    private void refresh(Path path, Cursor c) throws IOException {
        long size = Files.size(path);
        long modified = Files.getLastModifiedTime(path).toMillis();
        if (size == c.offset && modified == c.modified) {
            return;
        }
        if (size < c.offset || (size == c.offset && modified != c.modified)) {
            c.excluded = false;
            c.hasSessionMetadata = false;
            c.offset = 0;
            c.invalid = 0;
            c.session = new BoardSession(path.getFileName().toString());
        }
        if (c.excluded) {
            c.offset = size;
            c.modified = modified;
            return;
        }
        try (FileChannel channel = FileChannel.open(path)) {
            channel.position(c.offset);
            var bytes = Channels.newInputStream(channel);
            var line = new java.io.ByteArrayOutputStream();
            byte[] buffer = new byte[32768];
            for (int length; (length = bytes.read(buffer)) != -1;) {
                int start = 0;
                for (int i = 0; i < length; i++) {
                    if (buffer[i] != '\n') {
                        continue;
                    }
                    line.write(buffer, start, i - start);
                    try {
                        var event = parser.readEvent(line.toString(StandardCharsets.UTF_8));
                        if (event.isPresent() && event.get().service().equals("guardian_review")) {
                            c.excluded = true;
                            c.session = null;
                            c.offset = size;
                            c.modified = modified;
                            return;
                        }
                        if (event.isPresent()) {
                            ParsedEvent record = event.get();
                            if (!record.service().equals("session") || !c.hasSessionMetadata) {
                                c.session.apply(record);
                                if (record.service().equals("session")) {
                                    c.hasSessionMetadata = true;
                                }
                            }
                        }
                    } catch (ParseException ex) {
                        c.invalid++;
                    }
                    c.offset += line.size() + 1L;
                    line.reset();
                    start = i + 1;
                }
                line.write(buffer, start, length - start);
            }
            // A writer may still be appending the final UTF-8 line. Re-read it on the next poll.
        }
        c.modified = modified;
    }

    private void loadDemo() throws IOException {
        if (demoLoaded || !Files.isDirectory(demos)) {
            return;
        }
        List<DemoEvent> loaded = new ArrayList<>();
        try (Stream<Path> paths = Files.list(demos)) {
            for (Path p : paths.filter(f -> f.toString().endsWith(".jsonl")).sorted().toList()) {
                List<DemoEvent> sourceEvents = new ArrayList<>();
                try (BufferedReader lines = Files.newBufferedReader(p)) {
                    for (String line; (line = lines.readLine()) != null;) {
                        try {
                            var event = parser.readEvent(line);
                            if (event.isPresent() && event.get().service().equals("guardian_review")) {
                                sourceEvents.clear();
                                break;
                            }
                            event.ifPresent(e -> sourceEvents.add(new DemoEvent(p, e)));
                        } catch (ParseException ex) {
                            throw new IOException("离线样例无法解析", ex);
                        }
                    }
                }
                loaded.addAll(sourceEvents);
            }
        }
        loaded.sort(Comparator.comparing(e -> e.event().timestamp()));
        // Start at the last recorded user request, with earlier turns available for search.
        for (int i = 0; i < loaded.size(); i++) {
            DemoEvent d = loaded.get(i);
            if (d.event().service().equals("user")) {
                initial = i + 1;
            }
        }
        tape.addAll(loaded);
        demoLoaded = true;
    }

    JSONObject importShared(List<ReplayRecord> records, String content) {
        String id = "shared:" + UUID.nameUUIDFromBytes(content.getBytes(StandardCharsets.UTF_8));
        BoardSession fragment = new BoardSession(id);
        fragment.project = "外部导入";
        String title = null;
        int previousRound = 0;
        for (ReplayRecord record : records) {
            try {
                if (!record.service().equals("codextrace-share-v1")
                        || !"INFO".equals(record.level())
                        || !record.requestId().matches("round-[1-9][0-9]*")) {
                    throw new IllegalArgumentException("请选择 CodexTrace 导出的会话片段");
                }
                int round = Integer.parseInt(record.requestId().substring("round-".length()));
                JSONObject entry = new JSONObject(record.message());
                String entryTitle = entry.getString("title");
                String role = entry.getString("role");
                String text = entry.getString("text");
                if (round < previousRound || entryTitle.isBlank() || text.isBlank()
                        || !SHARE_ROLES.contains(role) || (title != null && !title.equals(entryTitle))) {
                    throw new IllegalArgumentException("标题、轮次或发言内容无效");
                }
                title = entryTitle;
                previousRound = round;
                fragment.title = title;
                BoardSession.Turn turn = fragment.turns.computeIfAbsent(record.requestId(),
                        key -> new BoardSession.Turn(key, record.timestamp().toString(), null));
                turn.sourceOrdinal = round;
                turn.parts.add(new JSONObject().put("kind", role).put("text", text)
                        .put("time", record.timestamp().toString()));
            } catch (JSONException | IllegalArgumentException ex) {
                throw new IllegalArgumentException(record.sourceFile() + " 第 " + record.lineNumber()
                        + " 行：" + ex.getMessage(), ex);
            }
        }
        if (fragment.turns.isEmpty()) {
            throw new IllegalArgumentException("会话片段没有内容");
        }
        sharedSessions.put(id, fragment);
        return new JSONObject().put("id", id).put("title", title).put("turns", fragment.turns.size());
    }

    JSONObject query(JSONObject request) throws IOException {
        String action = request.optString("action", "list");
        if (action.equals("removeShared")) {
            return new JSONObject().put("removed",
                    sharedSessions.remove(request.getString("session")) != null);
        }
        boolean demo = request.optString("mode").equals("demo");
        Map<String, BoardSession> data = new LinkedHashMap<>();
        int invalid = 0;
        int step = 0;
        if (demo) {
            loadDemo();
            step = Math.max(0, Math.min(tape.size(), request.optInt("step", initial)));
            var byFile = new LinkedHashMap<Path, BoardSession>();
            for (DemoEvent d : tape.subList(0, step)) {
                byFile.computeIfAbsent(d.source(), p -> new BoardSession(p.getFileName().toString())).apply(d.event());
            }
            byFile.values().forEach(s -> data.put(s.id, s));
        } else if (Files.isDirectory(sessions)) {
            if (sessionId.isEmpty()) {
                loadTitles();
            }
            try (Stream<Path> all = Files.walk(sessions)) {
                var paths = all.filter(p -> p.getFileName().toString().startsWith("rollout-")
                        && (sessionId.isEmpty() || p.getFileName().toString().endsWith("-" + sessionId + ".jsonl"))
                        && p.toString().endsWith(".jsonl") && Files.isRegularFile(p, java.nio.file.LinkOption.NOFOLLOW_LINKS)).toList();
                files.keySet().retainAll(paths);
                for (Path path : paths) {
                    Cursor cursor = files.computeIfAbsent(path, Cursor::new);
                    try {
                        refresh(path, cursor);
                    } catch (IOException ex) {
                        invalid++;
                    }
                    if (cursor.excluded) {
                        continue;
                    }
                    invalid += cursor.invalid;
                    if (titles.containsKey(cursor.session.id)) {
                        cursor.session.title = titles.get(cursor.session.id);
                    }
                    if (sessionId.isEmpty() || sessionId.equals(cursor.session.id)) {
                        data.put(cursor.session.id, cursor.session);
                    }
                }
            }
        }
        JSONObject result = new JSONObject().put("step", step).put("initial", initial)
                .put("length", tape.size()).put("invalid", invalid);
        if (!demo || !action.equals("list")) {
            data.putAll(sharedSessions);
        }
        if (action.equals("list")) {
            JSONArray list = new JSONArray();
            data.values().stream().filter(s -> !s.turns.isEmpty())
                    .sorted(Comparator.comparing((BoardSession s) -> s.time).reversed()
                            .thenComparing(s -> s.id)).forEach(s -> list.put(s.summary()));
            if (!demo && list.isEmpty()) {
                result.put("searchedDirectory", sessions.toString());
            }
            return result.put("sessions", list);
        }
        BoardSession selected = data.get(request.optString("session"));
        if (action.equals("search")) {
            String q = request.optString("q").strip().toLowerCase(Locale.ROOT);
            var hits = new ArrayList<JSONObject>();
            if (!q.isBlank()) {
                data.values().stream().filter(s -> s != selected).forEach(s -> s.search(q, hits));
            }
            hits.sort(Comparator.comparingInt((JSONObject h) -> h.getInt("score")).reversed()
                    .thenComparing(h -> h.getString("time"), Comparator.reverseOrder()));
            return result.put("hits", new JSONArray(hits.subList(0, Math.min(100, hits.size()))))
                    .put("found", hits.size());
        }
        if (selected == null) {
            throw new IllegalArgumentException("会话尚未载入");
        }
        if (action.equals("detail")) {
            JSONArray turns = new JSONArray();
            selected.turns.values().forEach(t -> turns.put(t.json(false)));
            return result.put("session", selected.summary()).put("turns", turns);
        }
        BoardSession.Turn turn = selected.turns.get(request.optString("turn"));
        if (!action.equals("turn") || turn == null) {
            throw new IllegalArgumentException("未找到所选轮次");
        }
        return result.put("turn", turn.json(true));
    }
}
