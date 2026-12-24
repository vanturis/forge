"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { useI18n } from "../locale";

export function CopyCode({ code }: { code: string }) {
  const d = useI18n().t.docs;
  const [copied, setCopied] = useState(false);
  const copy = () =>
    void navigator.clipboard?.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  const label = copied ? d.copied : d.copy;
  return (
    <div className="doc-code">
      <pre tabIndex={0}>
        <code>{code}</code>
      </pre>
      <button type="button" onClick={copy} aria-label={label} title={label}>
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
      </button>
    </div>
  );
}
