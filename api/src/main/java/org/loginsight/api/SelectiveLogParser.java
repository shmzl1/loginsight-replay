package org.loginsight.api;

import java.util.Optional;

/** A format with both replayable and auxiliary records. */
public interface SelectiveLogParser extends LogParser {
    Optional<ParsedEvent> readEvent(String line) throws ParseException;

    @Override
    default ParsedEvent parse(String line) throws ParseException {
        return readEvent(line).orElseThrow(() -> new ParseException("No display event in this record"));
    }
}
