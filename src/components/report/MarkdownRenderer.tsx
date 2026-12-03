import { Text } from "ink";
import { type MarkedOptions, marked } from "marked";
import TerminalRenderer from "marked-terminal";
import React from "react";

const terminalRenderer = new TerminalRenderer({
  reflowText: true,
  showSectionPrefix: false,
  tab: 2,
  tableOptions: {
    chars: {
      top: "─",
      "top-mid": "┬",
      "top-left": "┌",
      "top-right": "┐",
      bottom: "─",
      "bottom-mid": "┴",
      "bottom-left": "└",
      "bottom-right": "┘",
      left: "│",
      "left-mid": "├",
      mid: "─",
      "mid-mid": "┼",
      right: "│",
      "right-mid": "┤",
      middle: "│",
    },
    style: {
      head: ["cyan", "bold"],
      border: ["gray"],
    },
  },
});

// marked-terminal is compatible with marked at runtime, but its typings don't match RendererObject.
marked.setOptions({ renderer: terminalRenderer as NonNullable<MarkedOptions["renderer"]> });

interface MarkdownRendererProps {
  content: string;
}

export function MarkdownRenderer({ content }: MarkdownRendererProps) {
  const rendered = renderMarkdown(content);
  return <Text>{rendered}</Text>;
}

export function renderMarkdown(content: string): string {
  return marked.parse(content) as string;
}
