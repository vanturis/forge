import { randomBytes, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { z } from "zod";
import { FORGE_MCP, type SessionTool, type ToolOutput } from "../claude/runtime.js";
import { obj, text } from "../providers/types.js";
import type { Json } from "./json-rpc.js";

const MAX_BODY = 8 * 1024 * 1024;
const PROTOCOL = "2025-06-18";
const METHOD_NOT_FOUND = -32601;
const INVALID_PARAMS = -32602;

export interface ForgeMcpCall {
  tool: SessionTool;
  args: Record<string, unknown>;
  /** the program's own id of the call, where it sends one along */
  callId: string | null;
  /** fires when the program hangs up */
  signal: AbortSignal;
}

export interface ForgeMcpResult {
  out: string | ToolOutput;
  isError?: boolean;
}

/** Where one session finds FORGE's tools. The token is only good for that session and only while it runs. */
export interface ForgeMcpAccess {
  url: string;
  token: string;
}

interface Client {
  token: Buffer;
  tools: SessionTool[];
  call(c: ForgeMcpCall): Promise<ForgeMcpResult>;
}

/** What a tool looks like in tools/list. */
export function describeTool(t: SessionTool) {
  const { $schema: _, ...inputSchema } = z.toJSONSchema(z.object(t.shape), { io: "input" }) as Record<string, unknown>;
  return { name: t.name, description: t.description, inputSchema, ...(t.autoAllow || t.parallel ? { annotations: { readOnlyHint: true } } : {}) };
}

/**
 * FORGE's tools for programs that are not Claude Code, whose SDK takes them in this process: an MCP server
 * (Streamable HTTP, answers as plain JSON) that listens on this computer only. Every session has a token of
 * its own, which decides whose tools a call reaches.
 */
export class ForgeMcpServer {
  private server: Server | null = null;
  private listening: Promise<string> | null = null;
  private readonly clients = new Set<Client>();

  /** Offers the tools until `release`. `call` decides whether one may run and runs it. */
  async offer(tools: SessionTool[], call: Client["call"]): Promise<ForgeMcpAccess & { release(): void }> {
    const url = await this.listen();
    const token = randomBytes(32).toString("base64url");
    const client: Client = { token: Buffer.from(token), tools, call };
    this.clients.add(client);
    return { url, token, release: () => void this.clients.delete(client) };
  }

  private listen(): Promise<string> {
    this.listening ??= new Promise<string>((resolve, reject) => {
      const server = createServer((req, res) => void this.handle(req, res).catch(() => res.destroy()));
      // A program may keep its connection between two turns; closing it early makes the next call fail.
      server.keepAliveTimeout = 10 * 60_000;
      server.requestTimeout = 60_000;
      server.once("error", (e) => {
        this.listening = null;
        reject(e);
      });
      server.listen(0, "127.0.0.1", () => {
        server.unref();
        resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`);
      });
      this.server = server;
    });
    return this.listening;
  }

  close() {
    this.clients.clear();
    this.server?.closeAllConnections();
    this.server?.close();
    this.server = null;
    this.listening = null;
  }

  private clientOf(req: IncomingMessage): Client | null {
    // Only programs FORGE started; a web page that guesses the port sends an Origin.
    if (req.headers.origin) return null;
    const given = Buffer.from(/^Bearer (.+)$/.exec(req.headers.authorization ?? "")?.[1] ?? "");
    return [...this.clients].find((c) => c.token.length === given.length && timingSafeEqual(c.token, given)) ?? null;
  }

  private async handle(req: IncomingMessage, res: ServerResponse) {
    const client = this.clientOf(req);
    if (!client) return void res.writeHead(401).end();
    // No stream of its own accord and no sessions to end: both are optional.
    if (req.method !== "POST") return void res.writeHead(405, { allow: "POST" }).end();
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const c of req as AsyncIterable<Buffer>) {
      size += c.length;
      if (size > MAX_BODY) return void res.writeHead(413).end();
      chunks.push(c);
    }
    let message: Json;
    try {
      message = obj(JSON.parse(Buffer.concat(chunks).toString("utf8")));
    } catch {
      return void res.writeHead(400).end();
    }
    if (message.id === undefined || typeof message.method !== "string") return void res.writeHead(202).end();
    const gone = new AbortController();
    res.once("close", () => {
      if (!res.writableEnded) gone.abort();
    });
    const answer = await this.answer(client, message.method, obj(message.params), gone.signal);
    if (res.destroyed) return;
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", id: message.id, ...answer }));
  }

  private async answer(client: Client, method: string, params: Json, signal: AbortSignal): Promise<{ result: unknown } | { error: { code: number; message: string } }> {
    switch (method) {
      case "initialize":
        return { result: { protocolVersion: text(params.protocolVersion) || PROTOCOL, capabilities: { tools: {} }, serverInfo: { name: FORGE_MCP, version: "1.0.0" } } };
      case "ping":
        return { result: {} };
      case "tools/list":
        return { result: { tools: client.tools.map(describeTool) } };
      case "tools/call": {
        const tool = client.tools.find((t) => t.name === params.name);
        if (!tool) return { error: { code: INVALID_PARAMS, message: `unknown tool: ${text(params.name)}` } };
        const parsed = z.object(tool.shape).safeParse(params.arguments ?? {});
        // As a result, not as an error of the protocol: the model reads it and corrects its call.
        if (!parsed.success) return { result: content(z.prettifyError(parsed.error), true) };
        const { out, isError } = await client.call({ tool, args: parsed.data, callId: text(obj(params._meta).callId) || null, signal });
        return { result: content(out, isError === true) };
      }
      default:
        return { error: { code: METHOD_NOT_FOUND, message: "method not found" } };
    }
  }
}

function content(out: string | ToolOutput, isError: boolean) {
  const { text: t, images = [] } = typeof out === "string" ? { text: out } : out;
  return { content: [{ type: "text", text: t }, ...images.map((i) => ({ type: "image", data: i.data, mimeType: i.mimeType }))], isError };
}
