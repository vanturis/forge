"use client";

import { useState } from "react";
import { useI18n } from "../locale";

/**
 * The questions as an index on the left, the answer to the chosen one large on the right. On narrow screens the
 * answer stands below its question. Every answer is in the page, the others only hidden.
 */
export function Faq() {
  const { items } = useI18n().t.landing.faq;
  const [on, setOn] = useState(0);
  return (
    <ul className="faq">
      {items.map((item, i) => (
        <li key={item.q} data-on={on === i}>
          <h3>
            <button type="button" aria-expanded={on === i} aria-controls={`faq-${i}`} onClick={() => setOn(i)} onPointerEnter={(e) => e.pointerType === "mouse" && setOn(i)}>
              {item.q}
            </button>
          </h3>
          <div className="faq-answer" id={`faq-${i}`} hidden={on !== i}>
            <p>{item.a}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
