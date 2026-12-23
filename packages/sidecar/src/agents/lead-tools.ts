import { z } from "zod";
import type { SessionTool } from "../claude/runtime.js";
import { tr } from "../i18n/index.js";
import type { DriverQuestion } from "./driver.js";

export const ASK_USER = "ask_user";
export const PRESENT_PLAN = "present_plan";

export interface LeadToolHost {
  /** the user's answers by question id; null when declined */
  ask(questions: Array<DriverQuestion & { multiSelect?: boolean }>): Promise<Record<string, string> | null>;
  planning(): boolean;
  /** shows the plan; accepted, the session leaves plan mode. The text goes back to the program. */
  plan(plan: string): Promise<string>;
}

/**
 * What Claude Code brings along and other programs lack: questions with choices and a plan the user accepts.
 * Both show up as the cards of AskUserQuestion and ExitPlanMode.
 */
export function leadTools(host: LeadToolHost): SessionTool[] {
  const m = tr().core.providers;
  return [
    {
      name: ASK_USER,
      description: m.askUserDescription,
      shape: {
        questions: z
          .array(
            z.object({
              question: z.string().min(1).max(1000).describe(m.askUserQuestion),
              header: z.string().max(30).optional().describe(m.askUserHeader),
              options: z.array(z.object({ label: z.string().min(1).max(200), description: z.string().max(500).optional() })).min(2).max(4).describe(m.askUserOptions),
              multi_select: z.boolean().optional().describe(m.askUserMulti),
            }),
          )
          .min(1)
          .max(4),
      },
      autoAllow: true,
      run: async (a) => {
        const questions = (a.questions as Array<{ question: string; header?: string; options: Array<{ label: string; description?: string }>; multi_select?: boolean }>).map((q, i) => ({
          id: String(i),
          header: q.header ?? "",
          question: q.question,
          options: q.options.map((o) => ({ label: o.label, description: o.description ?? "" })),
          multiSelect: q.multi_select === true,
        }));
        const answers = await host.ask(questions);
        if (!answers) return m.askUserDeclined;
        return questions.map((q) => `${q.question}\n${answers[q.id] ?? m.askUserSkipped}`).join("\n\n");
      },
    },
    {
      name: PRESENT_PLAN,
      description: m.presentPlanDescription,
      shape: { plan: z.string().min(1).max(100_000).describe(m.presentPlanPlan) },
      autoAllow: true,
      run: async (a) => (host.planning() ? host.plan(String(a.plan)) : m.presentPlanNotNeeded),
    },
  ];
}
