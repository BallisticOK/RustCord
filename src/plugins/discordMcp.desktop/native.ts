/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 BallisticOK and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// A tiny Model Context Protocol server (Streamable HTTP transport, JSON responses only).
// It listens on 127.0.0.1 only, requires a bearer token, refuses browser requests, and
// forwards tool calls to the Discord window, which does the actual work.

import { randomUUID, timingSafeEqual } from "crypto";
import { IpcMainInvokeEvent, WebContents } from "electron";
import { createServer, IncomingMessage, Server, ServerResponse } from "http";

const SUPPORTED_PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];
// Room for a base64 file upload of up to 8MB
const MAX_BODY = 12 * 1024 * 1024;
const MAX_IMAGE = 5 * 1024 * 1024;
const IMAGE_HOSTS = ["cdn.discordapp.com", "media.discordapp.net"];

export interface McpTool {
    name: string;
    title?: string;
    description: string;
    inputSchema: Record<string, unknown>;
    annotations?: Record<string, unknown>;
}

let server: Server | null = null;
let sender: WebContents | null = null;
let token = "";
let tools: McpTool[] = [];
let port = 0;
let allowedHosts = new Set<string>();

// Streamable HTTP sessions: made on initialize and sent back in Mcp-Session-Id. Requests that carry a
// known id belong to that client; an unknown or expired id gets 404 so the client initializes again.
// Requests without an id still work (stateless), so older clients keep working.
interface Session { name: string; version: string; lastSeen: number; }
const sessions = new Map<string, Session>();
const SESSION_IDLE_MS = 24 * 60 * 60 * 1000;
const MAX_SESSIONS = 100;

function pruneSessions() {
    const now = Date.now();
    for (const [id, s] of sessions) if (now - s.lastSeen > SESSION_IDLE_MS) sessions.delete(id);
    // Drop the least recently used ones past the cap (Map keeps insertion order, refreshed on use)
    while (sessions.size > MAX_SESSIONS) sessions.delete(sessions.keys().next().value!);
}

interface RequestContext {
    /** The client name from this request's session, if it has one */
    clientName?: string;
    /** Set when this request held an initialize */
    newSessionId?: string;
}

function tokenMatches(header: string | undefined) {
    if (!header?.startsWith("Bearer ")) return false;
    const given = Buffer.from(header.slice(7).trim());
    const wanted = Buffer.from(token);
    return given.length === wanted.length && timingSafeEqual(given, wanted);
}

function send(res: ServerResponse, status: number, body?: unknown) {
    if (body === undefined) {
        res.writeHead(status).end();
        return;
    }
    const json = JSON.stringify(body);
    res.writeHead(status, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(json) }).end(json);
}

function rpcError(id: unknown, code: number, message: string) {
    return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

function readBody(req: IncomingMessage) {
    return new Promise<string>((resolve, reject) => {
        let size = 0;
        const chunks: Buffer[] = [];
        req.on("data", (chunk: Buffer) => {
            size += chunk.length;
            if (size > MAX_BODY) {
                reject(new Error("Request too large"));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
        req.on("error", reject);
    });
}

async function callRenderer(fn: string, ...args: unknown[]) {
    if (!sender || sender.isDestroyed()) throw new Error("Discord window is not available");
    const argList = args.map(a => JSON.stringify(a ?? null)).join(", ");
    return sender.executeJavaScript(`RustCord.Plugins.plugins.DiscordMCP.${fn}(${argList})`);
}

async function handleMessage(msg: any, ctx: RequestContext) {
    if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
        return rpcError(msg?.id, -32600, "Invalid request");
    }

    const isNotification = msg.id === undefined || msg.id === null;
    if (isNotification) return null;

    const { id, method, params } = msg;
    try {
        switch (method) {
            case "initialize": {
                const requested = params?.protocolVersion;
                const clientName = String(params?.clientInfo?.name ?? "An AI app").slice(0, 100);
                const clientVersion = String(params?.clientInfo?.version ?? "").slice(0, 50);
                pruneSessions();
                const sessionId = randomUUID();
                sessions.set(sessionId, { name: clientName, version: clientVersion, lastSeen: Date.now() });
                ctx.newSessionId = sessionId;
                ctx.clientName = clientName;
                // The only place the "connected" popup is triggered. The renderer applies the cooldown and settings
                callRenderer("onClientConnected", clientName, clientVersion).catch(() => { });
                return {
                    jsonrpc: "2.0",
                    id,
                    result: {
                        protocolVersion: SUPPORTED_PROTOCOLS.includes(requested) ? requested : SUPPORTED_PROTOCOLS[0],
                        capabilities: { tools: { listChanged: false } },
                        serverInfo: { name: "rustcord-discord", title: "RustCord Discord", version: "1.0.0" },
                        instructions:
                            "Tools for using the user's Discord through RustCord. Reading is free. Actions that change something " +
                            "(sending, reacting, editing, deleting, uploading, status) usually show the user an approval prompt and only " +
                            "happen if they approve. Only act when the user asked you to, and prefer draft_message when unsure."
                    }
                };
            }
            case "ping":
                return { jsonrpc: "2.0", id, result: {} };
            case "tools/list":
                return { jsonrpc: "2.0", id, result: { tools } };
            case "tools/call": {
                const name = String(params?.name ?? "");
                if (!tools.some(t => t.name === name)) return rpcError(id, -32602, `Unknown tool: ${name}`);
                const result = await callRenderer("callTool", name, params?.arguments ?? {}, ctx.clientName ?? null);
                return { jsonrpc: "2.0", id, result };
            }
            default:
                return rpcError(id, -32601, `Method not found: ${method}`);
        }
    } catch (e) {
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: `Error: ${String((e as Error)?.message ?? e)}` }], isError: true } };
    }
}

async function handleRequest(req: IncomingMessage, res: ServerResponse) {
    // Only local clients, plus any extra Host values the user explicitly allowed for a
    // reverse proxy they control (for example Tailscale Serve). Never web pages: a
    // browser always sends Origin on cross-site requests.
    const host = (req.headers.host ?? "").toLowerCase();
    if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}` && !allowedHosts.has(host)) return send(res, 403, rpcError(null, -32000, "Forbidden host"));
    if (req.headers.origin) return send(res, 403, rpcError(null, -32000, "Browser requests are not allowed"));

    const url = (req.url ?? "").split("?")[0];
    if (url !== "/mcp") return send(res, 404, rpcError(null, -32000, "Not found. Use /mcp"));
    if (!tokenMatches(req.headers.authorization)) {
        res.setHeader("WWW-Authenticate", "Bearer");
        return send(res, 401, rpcError(null, -32001, "Missing or wrong token. Copy it from RustCord's DiscordMCP plugin settings"));
    }

    const header = req.headers["mcp-session-id"];
    const sessionId = Array.isArray(header) ? header[0] : header;
    const session = sessionId ? sessions.get(sessionId) : undefined;

    if (req.method === "GET") return send(res, 405); // no server-initiated stream
    if (req.method === "DELETE") {
        if (!sessionId) return send(res, 200);
        if (!session) return send(res, 404, rpcError(null, -32001, "Session not found"));
        sessions.delete(sessionId);
        return send(res, 200);
    }
    if (req.method !== "POST") return send(res, 405);

    let payload: any;
    try {
        payload = JSON.parse(await readBody(req));
    } catch {
        return send(res, 400, rpcError(null, -32700, "Parse error"));
    }

    const messages: any[] = Array.isArray(payload) ? payload : [payload];
    const initializing = messages.some(m => m?.method === "initialize");

    // A session id the server doesn't know (expired, or from before Discord restarted): tell the
    // client to start over. An initialize request starts a fresh session whatever it carries.
    if (sessionId && !session && !initializing) {
        return send(res, 404, rpcError(null, -32001, "Session not found or expired. Send initialize again"));
    }

    const ctx: RequestContext = {};
    if (session && !initializing) {
        session.lastSeen = Date.now();
        // Move to the end so the size cap drops the least recently used sessions first
        sessions.delete(sessionId!);
        sessions.set(sessionId!, session);
        ctx.clientName = session.name;
    }

    const replies = (await Promise.all(messages.map(m => handleMessage(m, ctx)))).filter(Boolean);
    if (ctx.newSessionId) res.setHeader("Mcp-Session-Id", ctx.newSessionId);

    if (!replies.length) return send(res, 202);
    return send(res, 200, Array.isArray(payload) ? replies : replies[0]);
}

export function startServer(e: IpcMainInvokeEvent, listenPort: number, authToken: string, toolList: McpTool[], extraAllowedHosts: string[] = []) {
    stopServer();
    sender = e.sender;
    token = authToken;
    tools = toolList;
    port = listenPort;
    allowedHosts = new Set(extraAllowedHosts.map(h => h.trim().toLowerCase()).filter(Boolean));

    return new Promise<{ ok: boolean; error?: string; }>(resolve => {
        const s = createServer((req, res) => {
            handleRequest(req, res).catch(err => send(res, 500, rpcError(null, -32603, String(err?.message ?? err))));
        });
        s.once("error", err => {
            server = null;
            resolve({ ok: false, error: String((err as Error).message) });
        });
        s.listen(listenPort, "127.0.0.1", () => {
            server = s;
            resolve({ ok: true });
        });
    });
}

export function stopServer() {
    sessions.clear();
    server?.close();
    server?.closeAllConnections?.();
    server = null;
    sender = null;
}

// Attachments are fetched here rather than in Discord's page, which can't read them because of CORS
export async function fetchImage(_: IpcMainInvokeEvent, url: string): Promise<{ error?: string; mimeType?: string; data?: string; }> {
    let parsed: URL;
    try {
        parsed = new URL(url);
    } catch {
        return { error: "Bad url" };
    }
    if (parsed.protocol !== "https:" || !IMAGE_HOSTS.includes(parsed.hostname)) return { error: "Only Discord attachment links can be opened" };

    const res = await fetch(parsed);
    if (!res.ok) return { error: `Discord answered ${res.status}` };
    const mimeType = res.headers.get("content-type")?.split(";")[0] ?? "";
    if (!mimeType.startsWith("image/")) return { error: "That attachment is not an image" };
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length > MAX_IMAGE) return { error: "That image is too large (over 5MB)" };
    return { mimeType, data: buffer.toString("base64") };
}
