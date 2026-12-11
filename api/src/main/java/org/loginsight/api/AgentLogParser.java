package org.loginsight.api;

import java.io.IOException;
import java.nio.file.Path;
import java.util.Map;

/** A LogParser SPI provider whose sessions can be opened as an agent board. */
public interface AgentLogParser extends SelectiveLogParser {
    /** Human-readable name shown on the installed agents page. */
    String displayName();

    /** Default directory containing the agent's session files. */
    Path sessionsDirectory();

    /** Accept a candidate file during the recursive scan. An empty session ID selects all sessions. */
    boolean matchesSessionFile(Path path, String sessionId);

    /** Accept a sample file under this agent's demo directory. */
    default boolean matchesDemoFile(Path path) {
        return matchesSessionFile(path, "");
    }

    /** Optional display titles keyed by session ID, for the directory being scanned. */
    default Map<String, String> sessionTitles(Path sessionsDir) throws IOException {
        return Map.of();
    }
}
