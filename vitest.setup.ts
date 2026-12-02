import "@testing-library/jest-dom/vitest";

import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// React Testing Library only auto-registers cleanup when Vitest globals are
// enabled. We keep globals off, so unmount rendered trees explicitly —
// otherwise the DOM leaks between tests and queries match duplicates.
afterEach(() => {
  cleanup();
});
