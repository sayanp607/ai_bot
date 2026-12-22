import React, { useState } from 'react';
import { Copy, Check } from 'lucide-react';

function CodeBlock({ language, code }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="code-block">
      <div className="code-block-header">
        <span>{language || 'code'}</span>
        <button type="button" className="copy-btn" onClick={handleCopy} title="Copy code">
          {copied ? <Check size={13} /> : <Copy size={13} />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
}

function renderInline(text) {
  // Split by **bold** and `code`
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={idx} className="inline-code">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export default function MarkdownAnswer({ content }) {
  if (!content) return null;

  // Split into fenced code blocks and prose blocks
  const segments = content.split(/(```[\s\S]*?```)/g);

  return (
    <div className="md-answer">
      {segments.map((segment, segIdx) => {
        if (segment.startsWith('```')) {
          const match = segment.match(/^```([^\n]*)\n?([\s\S]*?)```$/);
          const lang = match?.[1]?.trim() || '';
          const code = (match?.[2] ?? segment.slice(3, -3)).trimEnd();
          return <CodeBlock key={segIdx} language={lang} code={code} />;
        }

        const lines = segment.split('\n');
        const blocks = [];
        let listItems = [];

        const flushList = (keyPrefix) => {
          if (listItems.length > 0) {
            blocks.push(
              <ul key={`${keyPrefix}-ul`} className="md-list">
                {listItems.map((item, i) => (
                  <li key={i}>{renderInline(item)}</li>
                ))}
              </ul>
            );
            listItems = [];
          }
        };

        lines.forEach((rawLine, lineIdx) => {
          const line = rawLine.trim();
          if (!line) {
            flushList(`${segIdx}-${lineIdx}`);
            return;
          }

          const bulletMatch = line.match(/^[-*•]\s+(.*)$/) || line.match(/^\d+\.\s+(.*)$/);
          if (bulletMatch) {
            listItems.push(bulletMatch[1]);
            return;
          }

          flushList(`${segIdx}-${lineIdx}`);

          if (line.startsWith('### ')) {
            blocks.push(
              <h4 key={`${segIdx}-${lineIdx}`} className="md-h4">
                {renderInline(line.slice(4))}
              </h4>
            );
          } else if (line.startsWith('## ') || line.startsWith('# ')) {
            blocks.push(
              <h3 key={`${segIdx}-${lineIdx}`} className="md-h3">
                {renderInline(line.replace(/^#+\s+/, ''))}
              </h3>
            );
          } else {
            blocks.push(
              <p key={`${segIdx}-${lineIdx}`} className="md-p">
                {renderInline(line)}
              </p>
            );
          }
        });

        flushList(`${segIdx}-end`);
        return <React.Fragment key={segIdx}>{blocks}</React.Fragment>;
      })}
    </div>
  );
}
