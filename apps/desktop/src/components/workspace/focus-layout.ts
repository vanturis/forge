import { createContext, useContext } from "react";

/** The chat shows its focus view: text without the gutter, prompts as bubbles, work as single lines. */
export interface FocusLayout {
  /** opens or closes the work of a finished turn */
  toggleFold: (key: string) => void;
  /** a row is about to grow under the reader: stop following the end, or the row would jump away */
  hold: () => void;
}

export const FocusLayoutContext = createContext<FocusLayout | null>(null);

/** null outside the focus view */
export const useFocusLayout = () => useContext(FocusLayoutContext);
