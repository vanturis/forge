import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import { App } from "./App";
import { queryClient } from "./lib/queries";
import { evictSessionBuffers, startServerEvents } from "./lib/server-events";
import { startResting } from "./lib/resting";
import { startPresenceReporting } from "./lib/presence";
import { chatWindowTarget, prepareChatWindowUi, startChatWindowTracking } from "./lib/chat-windows";
import { startChatWindowEvents } from "./lib/chat-window-events";
import { startPushOnClose } from "./lib/push-on-close";
import { paintStoredDesign } from "./lib/design";
import "./styles.css";

paintStoredDesign();

const root = createRoot(document.getElementById("root")!);

const chatWindow = chatWindowTarget();
if (chatWindow) {
  prepareChatWindowUi(chatWindow);
  startChatWindowEvents(queryClient);
} else {
  startServerEvents(queryClient);
  void startPushOnClose().catch(() => {});
}
startPresenceReporting();
// In the background only the chats on screen stay loaded.
startResting(() => evictSessionBuffers(0));
void startChatWindowTracking().catch(() => {});

root.render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <App chatWindow={chatWindow} />
      </TooltipProvider>
    </QueryClientProvider>
  </StrictMode>,
);
