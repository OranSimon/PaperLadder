import { execFile } from "node:child_process";
import { createServer, type RequestListener } from "node:http";
import path from "node:path";
import { promisify } from "node:util";
import { afterEach, describe, expect, it } from "vitest";

const execFileAsync = promisify(execFile);
const scriptPath = path.resolve("scripts/evaluate-paper-analysis.mjs");
const fixturePath = path.resolve("scripts/__fixtures__/synthetic-paper.txt");

const anchor = { paperId: "paper_1", sectionId: "section_1", blockId: "block_1" };
const groundedText = (id: string, basis: "explicit_statement" | "model_inference") => ({
  id,
  text: id,
  provenance: { sourceAnchors: [anchor], basis, confidence: 0.9 }
});

const analysis = {
  overview: {
    objective: groundedText("objective", "explicit_statement"),
    researchQuestion: groundedText("research-question", "model_inference"),
    coreContributions: [groundedText("contribution", "explicit_statement")],
    methodSummary: [groundedText("method", "explicit_statement")],
    mainFindings: [groundedText("finding", "explicit_statement")],
    limitations: [groundedText("limitation", "explicit_statement")]
  },
  concepts: [groundedText("concept", "model_inference")],
  argumentNodes: [groundedText("argument", "explicit_statement")],
  argumentRelations: [{ id: "relation_1" }],
  metadata: { stageDurationsMs: { overview: 10, concepts: 20, arguments: 30 } },
  stageStatuses: [{ stage: "structure", status: "completed" }],
  validationWarnings: [
    { code: "TEXT_MISMATCH", path: "overview.objective", message: "mismatch", severity: "warning" },
    { code: "MISSING_SOURCE", path: "concepts.0", message: "missing", severity: "warning" }
  ]
};

const servers: Array<ReturnType<typeof createServer>> = [];

afterEach(async () => {
  await Promise.all(
    servers
      .splice(0)
      .map(
        (server) =>
          new Promise<void>((resolve, reject) =>
            server.close((error) => (error === undefined ? resolve() : reject(error)))
          )
      )
  );
});

async function listen(
  handler: RequestListener
): Promise<{ baseUrl: string; server: ReturnType<typeof createServer> }> {
  const server = createServer(handler);
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (address === null || typeof address === "string")
    throw new Error("Missing test server address");
  return { baseUrl: `http://127.0.0.1:${address.port}`, server };
}

describe("evaluate-paper-analysis", () => {
  it("posts the fixture and prints the explicit quality metrics as one JSON report", async () => {
    let requestBody: unknown;
    let requestUrl: string | undefined;
    const { baseUrl } = await listen((request, response) => {
      requestUrl = request.url;
      let body = "";
      request.setEncoding("utf8");
      request.on("data", (chunk: string) => {
        body += chunk;
      });
      request.on("end", () => {
        requestBody = JSON.parse(body);
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ kind: "full", analysis }));
      });
    });

    const { stdout, stderr } = await execFileAsync(process.execPath, [
      scriptPath,
      fixturePath,
      baseUrl
    ]);

    expect(stderr).toBe("");
    expect(requestUrl).toBe("/api/papers/analyze");
    expect(requestBody).toEqual({
      mode: "full",
      text: expect.stringContaining("Traceable Grounded Retrieval")
    });
    expect(JSON.parse(stdout)).toEqual({
      overviewItems: 6,
      concepts: 1,
      argumentNodes: 1,
      argumentRelations: 1,
      sourceAnchorCoverage: 1,
      invalidAnchorCount: 1,
      explicitStatements: 6,
      modelInferences: 2,
      stageDurationsMs: { overview: 10, concepts: 20, arguments: 30 },
      stageStatuses: [{ stage: "structure", status: "completed" }],
      validationWarnings: analysis.validationWarnings
    });
  });

  it("fails without printing a report when the endpoint returns a non-2xx response", async () => {
    const { baseUrl } = await listen((_request, response) => {
      response.writeHead(502, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ error: { code: "PROVIDER_UPSTREAM" } }));
    });

    await expect(
      execFileAsync(process.execPath, [scriptPath, fixturePath, baseUrl])
    ).rejects.toMatchObject({
      code: 1,
      stdout: "",
      stderr: expect.stringContaining("Analysis request failed with HTTP 502")
    });
  });
});
