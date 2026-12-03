const HTML_ESC_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function esc(str: string): string {
  return str.replace(/[&<>"']/g, (c) => HTML_ESC_MAP[c] ?? c);
}

/** Minimal markdown-to-HTML for section content — line-based state machine */
export function mdToHtml(text: string): string {
  const lines = text.split("\n");
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // Skip blank lines
    if (!trimmed) {
      i++;
      continue;
    }

    // Code block (fenced)
    if (trimmed.startsWith("```")) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing ```
      out.push(
        `<pre><code${lang ? ` class="lang-${esc(lang)}"` : ""}>${esc(codeLines.join("\n"))}</code></pre>`,
      );
      continue;
    }

    // Heading
    const hMatch = trimmed.match(/^(#{1,4})\s+(.+)/);
    if (hMatch) {
      const level = Math.min(hMatch[1].length + 2, 6);
      out.push(`<h${level}>${inlineFormat(hMatch[2])}</h${level}>`);
      i++;
      continue;
    }

    // Table: line starts with |, and next line is a separator (|---|)
    if (
      trimmed.startsWith("|") &&
      i + 1 < lines.length &&
      /^\|[\s-:|]+\|$/.test(lines[i + 1].trim())
    ) {
      const tableLines: string[] = [trimmed];
      i++;
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        tableLines.push(lines[i].trim());
        i++;
      }
      out.push(renderTable(tableLines.join("\n")));
      continue;
    }

    // Checkbox list (- [ ] or - [x])
    if (/^[-*]\s\[[ xX]\]\s/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s\[[ xX]\]\s/.test(lines[i].trim())) {
        items.push(lines[i].trim());
        i++;
      }
      out.push(
        `<ul class="checklist">${items
          .map((t) => {
            const checked = /^[-*]\s\[[xX]\]/.test(t);
            const text = t.replace(/^[-*]\s\[[ xX]\]\s+/, "");
            return `<li class="checklist-item${checked ? " checked" : ""}" onclick="toggleCheck(this)"><span class="checkbox${checked ? " checkbox-checked" : ""}">${checked ? "&#10003;" : ""}</span><span class="checklist-text">${inlineFormat(text)}</span></li>`;
          })
          .join("")}</ul>`,
      );
      continue;
    }

    // Unordered list
    if (/^[-*]\s/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ""));
        i++;
      }
      out.push(`<ul>${items.map((t) => `<li>${inlineFormat(t)}</li>`).join("")}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\d+\.\s/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
        i++;
      }
      out.push(`<ol>${items.map((t) => `<li>${inlineFormat(t)}</li>`).join("")}</ol>`);
      continue;
    }

    // Paragraph: collect consecutive non-blank, non-special lines
    const paraLines: string[] = [trimmed];
    i++;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        !next ||
        next.startsWith("```") ||
        next.startsWith("#") ||
        next.startsWith("|") ||
        /^[-*]\s/.test(next) ||
        /^\d+\.\s/.test(next)
      )
        break;
      paraLines.push(next);
      i++;
    }
    out.push(`<p>${inlineFormat(paraLines.join(" "))}</p>`);
  }

  return out.join("\n");
}

export function isSafeUrl(url: string): boolean {
  const decoded = url
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .trim();
  const scheme = decoded.toLowerCase().split(":")[0];
  if (!decoded.includes(":")) return true; // relative URLs are safe
  return scheme === "http" || scheme === "https" || scheme === "mailto";
}

function inlineFormat(text: string): string {
  return esc(text)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/`([^`]+)`/g, '<code class="inline">$1</code>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_match, label, url) => {
      if (isSafeUrl(url)) {
        return `<a href="${esc(url)}">${label}</a>`;
      }
      return label;
    });
}

function renderTable(text: string): string {
  const rows = text
    .split("\n")
    .map((r) => r.trim())
    .filter(Boolean);
  if (rows.length < 2) return `<p>${esc(text)}</p>`;

  const parseRow = (row: string) =>
    row
      .split("|")
      .map((c) => c.trim())
      .filter(Boolean);

  const headers = parseRow(rows[0]);
  const bodyRows = rows.slice(2).map(parseRow); // skip separator

  return `<div class="table-wrap"><table>
<thead><tr>${headers.map((h) => `<th>${inlineFormat(h)}</th>`).join("")}</tr></thead>
<tbody>${bodyRows.map((cells) => `<tr>${cells.map((c) => `<td>${inlineFormat(c)}</td>`).join("")}</tr>`).join("")}</tbody>
</table></div>`;
}
