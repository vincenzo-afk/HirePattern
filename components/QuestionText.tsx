/** Prose first line(s), then any code (lines that look like code) in a monospace block. */
export default function QuestionText({ text, className = "text-[15px] font-medium" }: { text: string; className?: string }) {
  const NL = String.fromCharCode(10);
  const lines = text.split(NL);
  const codeAt = lines.findIndex((l, i) => i > 0 && /^(\s{2,}|#include|int |void |char |class |public |def |for |while |if |SELECT |CREATE |[{}])/.test(l));
  const prose = codeAt > 0 ? lines.slice(0, codeAt).join(NL) : text;
  return (
    <div className="space-y-3" data-q>
      <p className={`whitespace-pre-wrap break-words leading-relaxed ${className}`}>{prose}</p>
      {codeAt > 0 && <pre className="code"><code>{lines.slice(codeAt).join(NL)}</code></pre>}
    </div>
  );
}
