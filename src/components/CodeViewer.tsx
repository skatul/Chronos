import React, { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { triggerFileDownload } from '../utils/tarBuilder';

interface CodeViewerProps {
  path: string;
  language: string;
  content: string;
  summary?: string;
}

export const CodeViewer: React.FC<CodeViewerProps> = ({
  path,
  language,
  content,
  summary,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const fileName = path.split('/').pop() || 'artifact.txt';
    triggerFileDownload(fileName, content, 'text/plain;charset=utf-8');
  };

  const lineCount = content.split('\n').length;

  return (
    <div className="border border-slate-800 rounded-lg bg-[#111827] overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4 bg-[#0F1624]">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-mono text-slate-200 truncate">
            <span className="font-medium truncate">{path}</span>
            <span className="text-slate-500" aria-hidden="true">·</span>
            <span className="text-slate-400">{language}</span>
            <span className="text-slate-500" aria-hidden="true">·</span>
            <span className="text-slate-400 tabular-nums">{lineCount} lines</span>
          </div>
          {summary && <p className="text-xs text-slate-400 mt-1">{summary}</p>}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Copy</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download</span>
          </button>
        </div>
      </div>

      <div className="overflow-x-auto max-h-[540px] overflow-y-auto bg-[#0B101B]">
        <pre className="p-4 text-xs leading-relaxed font-mono text-slate-200 tabular-nums">
          <code>{content}</code>
        </pre>
      </div>
    </div>
  );
};
