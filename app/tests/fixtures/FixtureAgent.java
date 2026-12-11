package fixture;

import java.nio.file.Path;
import java.time.Instant;
import java.util.Optional;
import org.loginsight.api.AgentLogParser;
import org.loginsight.api.ParsedEvent;

/** Test-only SPI provider. Each trace line contains an event kind and payload separated by a tab. */
public final class FixtureAgent implements AgentLogParser {
    public String format() {
        return "fixture-agent";
    }

    public String displayName() {
        return "Fixture Agent";
    }

    public Path sessionsDirectory() {
        return Path.of(System.getenv("FIXTURE_AGENT_SESSIONS"));
    }

    public boolean matchesSessionFile(Path path, String sessionId) {
        return path.getFileName().toString().endsWith(".trace");
    }

    public Optional<ParsedEvent> readEvent(String line) {
        String[] fields = line.split("\t", 2);
        if (fields.length != 2) {
            return Optional.empty();
        }
        return Optional.of(new ParsedEvent(Instant.EPOCH, "turn-1", fields[0], "INFO", fields[1]));
    }
}
