import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import type { BackgroundTask, SubagentProgress } from "@forge/protocol";
import { BackgroundIndicator, WorkingIndicator } from "./WorkingIndicator";
import { t } from "@/i18n";

const now = new Date().toISOString();
const task = (i: number): BackgroundTask => ({ taskId: `t${i}`, description: `Aufgabe ${i}`, taskType: "local_bash", toolUseId: `u${i}`, startedAt: now, summary: null });
const agent = (i: number): SubagentProgress => ({ taskId: `a${i}`, toolUseId: `v${i}`, description: `Agent ${i}`, agentType: null, summary: null, lastTool: null, toolUses: 0, startedAt: now });
const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

afterEach(cleanup);

describe("BackgroundIndicator", () => {
  it("shows four tasks whole: hiding one row saves nothing", () => {
    render(
      <TooltipProvider>
        <BackgroundIndicator tasks={range(4).map(task)} sessionId="s1" />
      </TooltipProvider>,
    );
    expect(screen.getAllByText(/^Im Hintergrund: Aufgabe/)).toHaveLength(4);
    expect(screen.queryByText(t.chat.working.moreTasks(1))).toBeNull();
  });

  it("folds many tasks to three and unfolds them on request", () => {
    render(
      <TooltipProvider>
        <BackgroundIndicator tasks={range(9).map(task)} sessionId="s1" />
      </TooltipProvider>,
    );
    expect(screen.getAllByText(/^Im Hintergrund: Aufgabe/)).toHaveLength(3);
    fireEvent.click(screen.getByText(t.chat.working.moreTasks(6)));
    expect(screen.getAllByText(/^Im Hintergrund: Aufgabe/)).toHaveLength(9);
    fireEvent.click(screen.getByText(t.ui.showFewer));
    expect(screen.getAllByText(/^Im Hintergrund: Aufgabe/)).toHaveLength(3);
  });
});

describe("WorkingIndicator", () => {
  it("folds many subagents of the running turn to three", () => {
    render(
      <TooltipProvider>
        <WorkingIndicator startedAt={now} subagents={range(6).map(agent)} sessionId="s1" />
      </TooltipProvider>,
    );
    expect(screen.getAllByText(/^Agent \d$/)).toHaveLength(3);
    fireEvent.click(screen.getByText(t.chat.working.moreTasks(3)));
    expect(screen.getAllByText(/^Agent \d$/)).toHaveLength(6);
  });

  it("never scrolls as a whole: a scroll bar flickered next to the turning mark", () => {
    const { container } = render(
      <TooltipProvider>
        <WorkingIndicator startedAt={now} subagents={range(2).map(agent)} sessionId="s1" />
      </TooltipProvider>,
    );
    const root = container.querySelector("[data-working-indicator]")!;
    expect(root.className).not.toMatch(/overflow-(y-)?(auto|scroll)/);
    expect(root.querySelector('[class*="overflow-y-auto"]')).toBeNull();
  });
});
