package org.loginsight.plugin.codex;

import java.math.BigDecimal;
import java.nio.file.Path;
import org.json.JSONObject;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.loginsight.api.ParseException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class RolloutParserTest {
    private final RolloutParser parser = new RolloutParser();

    @Test
    void selectsRolloutsForLiveSessionsAndNamedJsonlForDemos() {
        Path rollout = Path.of("2026", "12", "11", "rollout-timestamp-session42.jsonl");
        assertTrue(parser.matchesSessionFile(rollout, ""));
        assertTrue(parser.matchesSessionFile(rollout, "session42"));
        assertFalse(parser.matchesSessionFile(rollout, "session4"));
        assertFalse(parser.matchesSessionFile(Path.of("list-lab.jsonl"), ""));
        assertTrue(parser.matchesDemoFile(Path.of("list-lab.jsonl")));
    }

    private String record(String type, JSONObject payload) {
        return new JSONObject().put("type", type).put("timestamp", "2026-12-07T00:00:00Z")
                .put("payload", payload).toString();
    }

    @Test
    void usesReportedTotalsAndIgnoresCacheBreakdown() throws ParseException {
        JSONObject tokens = new JSONObject().put("total_tokens", 30).put("cached_input_tokens", 12);
        JSONObject usage = new JSONObject().put("turn_id", "test-turn").put("thread_token_usage", tokens)
                .put("turn_token_usage", new JSONObject().put("total_tokens", 14));
        var parsed = parser.parse(record("token_usage_record", usage));
        assertEquals("test-turn", parsed.requestId());
        assertEquals(30, new JSONObject(parsed.message()).getLong("total"));
        assertEquals(14, new JSONObject(parsed.message()).getLong("turnTotal"));
    }

    @Test
    void missingUsageDoesNotCreateZeroMeasurement() throws ParseException {
        assertTrue(parser.readEvent(record("token_usage_record", new JSONObject())).isEmpty());
    }

    @ParameterizedTest
    @ValueSource(strings = {"1.9", "-0.5", "-1", "18446744073709551617"})
    void dropsInvalidCountsWithoutLosingTheOtherSnapshot(String count) throws ParseException {
        JSONObject invalid = new JSONObject().put("total_tokens", new BigDecimal(count));
        JSONObject usage = new JSONObject().put("thread_token_usage", invalid).put("turn_token_usage", invalid);
        assertTrue(parser.readEvent(record("token_usage_record", usage)).isEmpty());

        usage.put("turn_token_usage", new JSONObject().put("total_tokens", 0));
        JSONObject turn = new JSONObject(parser.parse(record("token_usage_record", usage)).message());
        assertFalse(turn.has("total"));
        assertEquals(0, turn.getLong("turnTotal"));

        usage.put("thread_token_usage", new JSONObject().put("total_tokens", 30)).put("turn_token_usage", invalid);
        JSONObject thread = new JSONObject(parser.parse(record("token_usage_record", usage)).message());
        assertEquals(30, thread.getLong("total"));
        assertFalse(thread.has("turnTotal"));
    }

    @Test
    void excludesReasoningAndRejectsBrokenJson() throws ParseException {
        assertTrue(parser.readEvent(record("response_item", new JSONObject().put("type", "reasoning"))).isEmpty());
        assertThrows(ParseException.class, () -> parser.readEvent("{"));
    }
}
