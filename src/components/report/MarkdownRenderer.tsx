import React from "react";
import { Text } from "ink";
import { marked } from "marked";
import TerminalRenderer from "marked-terminal";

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

// marked-terminal returns a renderer compatible with marked at runtime
// eslint-disable-next-line @typescript-eslint/no-explicit-any
marked.setOptions({ renderer: terminalRenderer as any });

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
