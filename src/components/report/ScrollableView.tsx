import { Box, Text, useInput } from "ink";
import React, { useMemo, useState } from "react";

const ANSI_ESCAPE = new RegExp(
  [
    String.raw`[\u001B\u009B][[\]()#;?]*`,
    String.raw`(?:(?:(?:[a-zA-Z\d]*(?:;[-a-zA-Z\d/#&.:=?%@~_]*)*)?\u0007)`,
    String.raw`|(?:(?:\d{1,4}(?:;\d{0,4})*)?[\dA-PR-TZcf-nq-uy=><~]))`,
  ].join(""),
  "g",
);
const stripAnsi = (s: string) => s.replace(ANSI_ESCAPE, "");

interface ScrollableViewProps {
  content: string;
  height?: number;
  onExit?: () => void;
}

export function ScrollableView({ content, height = 20, onExit }: ScrollableViewProps) {
  const lines = useMemo(() => content.split("\n"), [content]);
  const [scrollOffset, setScrollOffset] = useState(0);

  // Search state
  const [searchMode, setSearchMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchMatchSet, setSearchMatchSet] = useState<Set<number>>(new Set());
  const [searchMatchList, setSearchMatchList] = useState<number[]>([]);
  const [currentMatch, setCurrentMatch] = useState(0);

  // Reserve 1 line for status bar, 1 for search bar when active
  const viewHeight = searchMode ? height - 2 : height - 1;
  const maxScroll = Math.max(0, lines.length - viewHeight);

  function performSearch(query: string) {
    if (!query) {
      setSearchMatchSet(new Set());
      setSearchMatchList([]);
      setCurrentMatch(0);
      return;
    }
    const q = query.toLowerCase();
    const matches: number[] = [];
    for (let i = 0; i < lines.length; i++) {
      if (stripAnsi(lines[i]).toLowerCase().includes(q)) {
        matches.push(i);
      }
    }
    setSearchMatchSet(new Set(matches));
    setSearchMatchList(matches);
    setCurrentMatch(0);
    if (matches.length > 0) {
      setScrollOffset(Math.min(matches[0], maxScroll));
    }
  }

  useInput((input, key) => {
    // Search mode: capture all input for the query
    if (searchMode) {
      if (key.return) {
        setSearchMode(false);
        performSearch(searchQuery);
      } else if (key.escape) {
        setSearchMode(false);
        setSearchQuery("");
      } else if (key.delete || key.backspace) {
        setSearchQuery((prev) => prev.slice(0, -1));
      } else if (input && !key.ctrl && !key.meta) {
        setSearchQuery((prev) => prev + input);
      }
      return;
    }

    // Normal mode
    if (key.upArrow) {
      setScrollOffset((prev) => Math.max(0, prev - 1));
    } else if (key.downArrow) {
      setScrollOffset((prev) => Math.min(maxScroll, prev + 1));
    } else if (key.pageUp) {
      setScrollOffset((prev) => Math.max(0, prev - viewHeight));
    } else if (key.pageDown) {
      setScrollOffset((prev) => Math.min(maxScroll, prev + viewHeight));
    } else if (input === "g") {
      setScrollOffset(0);
    } else if (input === "G") {
      setScrollOffset(maxScroll);
    } else if (input === "/") {
      setSearchMode(true);
      setSearchQuery("");
    } else if (input === "n" && searchMatchList.length > 0) {
      const next = (currentMatch + 1) % searchMatchList.length;
      setCurrentMatch(next);
      setScrollOffset(Math.min(searchMatchList[next], maxScroll));
    } else if (input === "N" && searchMatchList.length > 0) {
      const prev = (currentMatch - 1 + searchMatchList.length) % searchMatchList.length;
      setCurrentMatch(prev);
      setScrollOffset(Math.min(searchMatchList[prev], maxScroll));
    } else if (key.escape) {
      if (searchMatchList.length > 0) {
        setSearchMatchSet(new Set());
        setSearchMatchList([]);
        setSearchQuery("");
        setCurrentMatch(0);
      } else {
        onExit?.();
      }
    } else if (input === "q") {
      onExit?.();
    }
  });

  const visibleLines = lines.slice(scrollOffset, scrollOffset + viewHeight);
  const scrollPercentage = maxScroll > 0 ? Math.round((scrollOffset / maxScroll) * 100) : 100;

  // Status bar text
  let statusLeft: string;
  if (searchMatchList.length > 0) {
    statusLeft = `Match ${currentMatch + 1}/${searchMatchList.length} [n/N next/prev] [esc clear]`;
  } else if (searchQuery && !searchMode) {
    statusLeft = "No matches";
  } else {
    statusLeft = `Lines ${scrollOffset + 1}-${Math.min(scrollOffset + viewHeight, lines.length)} of ${lines.length}`;
  }

  return (
    <Box flexDirection="column">
      <Box flexDirection="column" height={viewHeight}>
        {visibleLines.map((line, i) => {
          const lineIdx = scrollOffset + i;
          const isCurrentMatch = searchMatchList[currentMatch] === lineIdx;
          const isMatch = searchMatchSet.has(lineIdx);

          return (
            <Box key={lineIdx} flexDirection="row">
              {searchMatchList.length > 0 && (
                <Text color={isCurrentMatch ? "yellow" : isMatch ? "cyan" : undefined}>
                  {isCurrentMatch ? ">" : isMatch ? "│" : " "}
                </Text>
              )}
              <Text>{line}</Text>
            </Box>
          );
        })}
      </Box>

      {/* Search input bar */}
      {searchMode && (
        <Box>
          <Text color="yellow">/</Text>
          <Text>{searchQuery}</Text>
          <Text color="gray">█</Text>
        </Box>
      )}

      {/* Status bar */}
      <Box justifyContent="space-between" paddingX={1}>
        <Text color="gray">{statusLeft}</Text>
        <Text color="gray">{scrollPercentage}%</Text>
      </Box>
    </Box>
  );
}
