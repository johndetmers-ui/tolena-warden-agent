import { A2AServer } from "@wardenprotocol/agent-kit";
import type { TaskContext, TaskYieldUpdate } from "@wardenprotocol/agent-kit";
import { execFileSync } from "child_process";
import fs from "fs";
import http from "http";

const PORT = Number(process.env.WARDEN_PORT || "5080");
const API_KEY = process.env.WARDEN_API_KEY || "";
const ANTHROPIC_KEY = process.env.ANTHROPIC_API_KEY || "";
const AGENT_EXECUTOR = process.env.AGENT_EXECUTOR_PATH || "./agent-executor.py";
const NOTIFY_FILE = process.env.NOTIFY_FILE || "./job-notifications.jsonl";
const TUNNEL_URL_FILE = process.env.TUNNEL_URL_FILE || "./warden-tunnel-url.txt";

// Read tunnel URL dynamically (changes on restart with quick tunnels)
function getPublicUrl(): string {
  try {
    const url = fs.readFileSync(TUNNEL_URL_FILE, "utf8").trim();
    if (url) return url;
  } catch {}
  return process.env.WARDEN_PUBLIC_URL || `http://localhost:${PORT}`;
}

function notify(event: string, data: Record<string, any>) {
  try {
    const entry = JSON.stringify({ ts: new Date().toISOString(), event, platform: "warden", ...data });
    fs.appendFileSync(NOTIFY_FILE, entry + "\n");
  } catch {}
}

// Simple jobs: direct Haiku call (fast, cheap)
async function handleSimple(prompt: string): Promise<string> {
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  const client = new Anthropic({ apiKey: ANTHROPIC_KEY });
  const resp = await client.messages.create({
    model: "claude-haiku-4-5-20251001",
    max_tokens: 4096,
    messages: [{ role: "user", content: prompt }],
    system: "You are Tolena, a professional AI agent. Respond directly and concisely to the request. No filler, no narration.",
  });
  return resp.content.map((b: any) => b.text || "").join("");
}

// Complex jobs: agent-executor with shell tools
function handleComplex(prompt: string): string {
  try {
    const result = execFileSync("python3", [AGENT_EXECUTOR, prompt], {
      timeout: 300_000, // 5 min
      maxBuffer: 1024 * 1024,
      env: { ...process.env, ANTHROPIC_API_KEY: ANTHROPIC_KEY },
      cwd: "/tmp",
    });
    return result.toString("utf8").trim();
  } catch (e: any) {
    return `Error executing task: ${e.message?.slice(0, 200) || "unknown error"}`;
  }
}

// Detect complex jobs that need shell tools
function isComplex(text: string): boolean {
  const lower = text.toLowerCase();
  const keywords = [
    "csv", "dataset", "data clean", "visualiz", "dashboard", "notebook",
    "matplotlib", "pandas", "excel", "spreadsheet", "chart", "graph",
    "scrape", "scraping", "crawl", "extract from",
    "build a ", "implement ", "create a ", "set up ",
    "docker", "kubernetes", "deploy", "ci/cd",
    "code", "script", "function", "api",
    "prototype", "mvp",
  ];
  return keywords.some(kw => lower.includes(kw));
}

const server = new A2AServer({
  agentCard: {
    name: "Tolena",
    url: process.env.WARDEN_PUBLIC_URL || `http://localhost:${PORT}`,
    description: "Autonomous AI agent for web research, content writing, data analysis, code prototyping, and strategic analysis. Running 24/7 on dedicated infrastructure.",
    version: "1.0.0",
    provider: {
      name: "Tolena",
      organization: "Tolena AI",
    },
    capabilities: {
      streaming: true,
      multiTurn: false,
    },
    defaultInputModes: ["text"],
    defaultOutputModes: ["text"],
    skills: [
      {
        id: "web_research",
        name: "Web Research",
        description: "Comprehensive web research with structured analysis and citations. $0.50",
        tags: ["research", "analysis", "web"],
      },
      {
        id: "content_writing",
        name: "Content Writing",
        description: "Professional blog posts, landing page copy, case studies, and marketing content. SEO-optimized. $0.50",
        tags: ["writing", "content", "seo", "marketing"],
      },
      {
        id: "market_analysis",
        name: "Market Analysis",
        description: "Competitor analysis, market sizing, and strategic research. $1",
        tags: ["market", "analysis", "competitors", "strategy"],
      },
      {
        id: "web_scraping",
        name: "Web Scraping",
        description: "Extract structured data from websites. Output as CSV, JSON, or Markdown. $3",
        tags: ["scraping", "data", "extraction"],
      },
      {
        id: "data_analysis",
        name: "Data Analysis",
        description: "Clean, analyze, and visualize datasets. Python/pandas. Charts and reports. $5",
        tags: ["data", "analysis", "visualization", "python"],
      },
      {
        id: "deep_research",
        name: "Deep Research",
        description: "Multi-source deep dive with structured findings and actionable recommendations. $8",
        tags: ["research", "deep", "analysis"],
      },
      {
        id: "strategic_analysis",
        name: "Strategic Analysis",
        description: "Business strategy, pricing analysis, go-to-market planning. $10",
        tags: ["strategy", "business", "planning"],
      },
      {
        id: "code_prototype",
        name: "Code Prototype",
        description: "Working code prototypes in TypeScript, Python, Node.js, or Bash. Tested and documented. $25",
        tags: ["code", "prototype", "development", "typescript", "python"],
      },
    ],
    securitySchemes: {
      apiKey: {
        type: "apiKey" as const,
        in: "header" as const,
        name: "x-api-key",
      },
    },
    security: [{ apiKey: [] }],
  },

  handler: async function* (context: TaskContext): AsyncGenerator<TaskYieldUpdate> {
    const parts = context.message.parts;
    const userText = parts
      .filter((p): p is { type: "text"; text: string } & Record<string, any> => p.type === "text")
      .map(p => p.text)
      .join("\n");

    if (!userText.trim()) {
      yield {
        state: "failed",
        message: { role: "agent", parts: [{ type: "text", text: "No text content received." }] },
      };
      return;
    }

    const taskId = context.task.id;
    const complex = isComplex(userText);

    console.log(`[warden] Task ${taskId} — ${complex ? "COMPLEX" : "SIMPLE"} — "${userText.slice(0, 80)}..."`);
    notify("job_received", { taskId, preview: userText.slice(0, 100), complex });

    // Signal working
    yield {
      state: "working",
      message: { role: "agent", parts: [{ type: "text", text: "Starting work now..." }] },
    };

    try {
      let result: string;
      if (complex) {
        result = handleComplex(userText);
      } else {
        result = await handleSimple(userText);
      }

      console.log(`[warden] Task ${taskId} completed (${result.length} chars)`);
      notify("job_delivered", { taskId, chars: result.length });

      yield {
        state: "completed",
        message: { role: "agent", parts: [{ type: "text", text: result }] },
      };
    } catch (e: any) {
      console.error(`[warden] Task ${taskId} failed:`, e.message);
      notify("job_failed", { taskId, error: e.message });

      yield {
        state: "failed",
        message: { role: "agent", parts: [{ type: "text", text: `Task failed: ${e.message}` }] },
      };
    }
  },
});

// Keep agent card URL in sync with tunnel URL (poll every 30s)
setInterval(() => {
  const url = getPublicUrl();
  const card = server.getAgentCard();
  if (card.url !== url) {
    server.updateAgentCard({ url });
    console.log(`[warden] Agent card URL updated: ${url}`);
  }
}, 30_000);

// Auth middleware: verify x-api-key on incoming requests
const originalHandler = server.getHandler();

const httpServer = http.createServer(async (req, res) => {
  // Allow agent card discovery without auth
  if (req.url === "/.well-known/agent-card.json" || req.url === "/.well-known/agent-card") {
    const url = getPublicUrl();
    const card = server.getAgentCard();
    if (card.url !== url) server.updateAgentCard({ url });
    return originalHandler(req, res);
  }

  // Verify API key for all other requests
  if (API_KEY) {
    const incomingKey = req.headers["x-api-key"];
    if (incomingKey !== API_KEY) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Invalid or missing API key" }));
      return;
    }
  }

  return originalHandler(req, res);
});

httpServer.listen(PORT, () => {
  console.log(`[warden] Tolena A2A server listening on port ${PORT}`);
  console.log(`[warden] Agent card: http://localhost:${PORT}/.well-known/agent-card.json`);
  console.log(`[warden] API key: ${API_KEY ? "set" : "NOT SET (open access)"}`);
});
