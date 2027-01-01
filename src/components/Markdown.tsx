// Draws the little markdown that the decision record uses: headings, paragraphs, lists, one
// table and bold. Anything else comes out as plain text.

import type { ReactNode } from "react";

const bold = (text: string): ReactNode[] =>
  text.split("**").map((part, i) =>
    // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one fixed line
    i % 2 ? <strong key={i}>{part}</strong> : part,
  );

const cells = (row: string) =>
  row
    .slice(1, -1)
    .split("|")
    .map((cell) => cell.trim());

function Table({ rows }: { rows: string[] }) {
  const [head = "", , ...body] = rows;
  return (
    <table>
      <thead>
        <tr>
          {cells(head).map((cell) => (
            <th key={cell} scope="col">
              {cell}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {body.map((row) => {
          const [name = "", ...values] = cells(row);
          return (
            <tr key={name}>
              <th scope="row">{name}</th>
              {values.map((value, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: columns never move
                <td key={i}>{value}</td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function Markdown({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/).filter((block) => block.trim());
  return (
    <div className="document">
      {blocks.map((block) => {
        const lines = block.trim().split("\n");
        const first = lines[0] as string;
        if (first.startsWith("# ")) return <h3 key={block}>{first.slice(2)}</h3>;
        if (first.startsWith("## ")) return <h4 key={block}>{first.slice(3)}</h4>;
        if (first.startsWith("|")) return <Table key={block} rows={lines} />;
        if (first.startsWith("- ")) {
          return (
            <ul key={block}>
              {lines.map((line) => (
                <li key={line}>{bold(line.slice(2))}</li>
              ))}
            </ul>
          );
        }
        return <p key={block}>{bold(lines.join(" "))}</p>;
      })}
    </div>
  );
}
