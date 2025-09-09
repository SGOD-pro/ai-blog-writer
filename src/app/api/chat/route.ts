// src/app/api/chat/route.ts
import { NextRequest, NextResponse } from "next/server";
import { Annotation, StateGraph } from "@langchain/langgraph";
import { ChatOpenRouter } from "@/config/llm";
import {
  SystemMessage,
  HumanMessage,
  AIMessage,
} from "@langchain/core/messages";
import { TavilyBaseSearchResponse, TavilySearch } from "@langchain/tavily";
import { QdrantVectorStore } from "@langchain/qdrant";
import { qdrantClient } from "@/config/Quadrent";
import { NvidiaEmbeddings } from "@/utlis/nvidia";
import { RecursiveCharacterTextSplitter } from "langchain/text_splitter";
import { tool } from "@langchain/core/tools";

import {
  draftNodeLLM,
  finalPolishLLM,
  planPromptLLM,
  reviewNodeLLM,
  underStandPromptLLM,
} from "@/ai/models";
import {
  BaseCallbackHandler,
  NewTokenIndices,
} from "@langchain/core/callbacks/base";
class StreamCallback extends BaseCallbackHandler {
  name = "StreamCallback";
  private controller: ReadableStreamDefaultController<Uint8Array>;
  private encoder = new TextEncoder();

  constructor(controller: ReadableStreamDefaultController<Uint8Array>) {
    super();
    this.controller = controller;
  }

  async handleLLMNewToken(
    token: string,
    _idx?: NewTokenIndices,
    _runId?: string
  ) {
    this.controller.enqueue(
      this.encoder.encode(JSON.stringify({ type: "final", data: token }) + "\n")
    );
  }

  async handleLLMEnd() {
    this.controller.close();
  }

  async handleLLMError(e: Error) {
    this.controller.enqueue(this.encoder.encode(`[Error: ${e.message}]`));
    this.controller.close();
  }
}
// ---------- Utils ----------
function cleanJson<T = any>(raw: string): T | null {
  try {
    const firstBrace = raw.indexOf("{");
    const lastBrace = raw.lastIndexOf("}");
    if (firstBrace === -1 || lastBrace === -1) return null;
    const jsonString = raw.slice(firstBrace, lastBrace + 1);
    return JSON.parse(jsonString) as T;
  } catch (err) {
    console.error("cleanJson parse failure:", err, "\nRaw:\n", raw);
    return null;
  }
}

// ---------- Types ----------
export interface ContentInfo {
  topic: string;
  tone: string;
  audience: string;
  goal: string;
  keywords: string[];
}

export interface PlanInfo {
  title: string;
  outline: string[];
  queries: string[];
}

export interface ResearchPage {
  title: string;
  url: string;
  text: string;
}

export interface ReviewInfo {
  score: number; // 0-100
  needsRevision: boolean;
  flow: string;
  engagement: string;
  missingPoints: string[]; // keywords/topics reviewer says are missing
  recommendations: string;
}

// ---------- LangChain Setup ----------
const tavily = new TavilySearch({ tavilyApiKey: process.env.TAVILY_API_KEY });
const embedder = new NvidiaEmbeddings({ model: "nvidia/nv-embed-v1" });
const vectorStore = await QdrantVectorStore.fromExistingCollection(embedder, {
  client: qdrantClient,
  collectionName: "blog_chunks_v1",
});
const splitter = new RecursiveCharacterTextSplitter({
  chunkSize: 700,
  chunkOverlap: 120,
});

// ---------- State ----------
const StateAnnotation = Annotation.Root({
  userMessage: Annotation<string>(),
  content: Annotation<ContentInfo>(),
  plan: Annotation<PlanInfo>(),
  researchData: Annotation<ResearchPage[]>(),
  chunks: Annotation<any[]>(), // LangChain Documents
  draft: Annotation<string>(),
  review: Annotation<ReviewInfo>(),
  revised: Annotation<string>(),
  final: Annotation<string>(),
  processedMissing: Annotation<boolean>(),
});
type MyState = typeof StateAnnotation.State;

async function searchQdrant(query: string, k = 4): Promise<string> {
  console.log("🔍 Searching Qdrant for:", query);
  const hits = await vectorStore.similaritySearch(query, k);
  return hits.map((h) => h.pageContent).join("\n\n");
}
const searchTool = tool(
  async (query: string) => {
    return await searchQdrant(query);
  },
  {
    name: "searchQdrant",
    description:
      "Searches the vector store for supporting evidence based on a query string.",
  }
);

async function underStandPrompt(state: MyState) {
  console.log("🟢 Running node: underStandPrompt");
  console.time("⏱️ underStandPrompt");
  const date = new Date();

  const res = await underStandPromptLLM.invoke([
    new SystemMessage(
      `You will reply with ONLY valid JSON that EXACTLY matches the schema below. No explanations, no backticks, no extra text.\n\n 
       Extract topic, tone, audience, goal, keywords as JSON.Curent date:${date.getFullYear()}-${date.getMonth()}-${date.getDate()}. If the topic is inclues time related information (eg. Taxes that change yearly, new researches that inovating daily), so make the topic,goal,keywords acording to it. Return JSON only with the schema:
      {
        topic: string;
        tone: string;
        audience: string;
        goal: string;
        keywords: string[];
      }
      `
    ),
    new HumanMessage(state.userMessage),
  ]);
  console.log(res.content);
  const parsed = cleanJson<ContentInfo>(res.content as string);
  if (!parsed) throw new Error("Failed to parse content JSON");

  console.timeEnd("⏱️ underStandPrompt");
  console.log("✅ End node: underStandPrompt");
  return { content: parsed };
}

async function planPrompt(state: MyState) {
  console.log("🟢 Running node: planPrompt");
  console.time("⏱️ planPrompt");
  const date = new Date();

  const messages = [
    new SystemMessage(
      `You will reply with ONLY valid JSON that EXACTLY matches the schema below. No explanations, no backticks, no extra text.\n\n 
      You are a blog planner.Create a blog plan as JSON: {title, outline: string[], queries: string[]},Curent date: ${date.getFullYear()}-${date.getMonth()}-${date.getDate()}. If the topic is inclues time related information (eg. Taxes that change yearly, new researches that inovating daily). inclues time also and make the pland acording to it.Return JSON only with the schema:
      {
      title: string;
      outline: string[];
      queries: string[];
     }`
    ),
    new HumanMessage(JSON.stringify(state.content)),
  ];
  const res = await planPromptLLM.invoke(messages);

  const parsed = cleanJson<PlanInfo>(res.content as string);
  if (!parsed) throw new Error("Failed to parse plan JSON");

  console.timeEnd("⏱️ planPrompt");
  console.log("✅ End node: planPrompt");
  return { plan: parsed };
}

async function researchNode(state: MyState) {
  console.log("🟢 Running node: researchNode");
  console.time("⏱️ researchNode");

  const baseQueries = state.plan?.queries || [];
  const missingQueries = state.review?.missingPoints || [];
  const shouldUseMissing = missingQueries.length > 0 && !state.processedMissing;

  const queries = shouldUseMissing
    ? [...baseQueries, ...missingQueries]
    : baseQueries;

  const result = await Promise.all(
    queries.map(async (q) => {
      try {
        const res: TavilyBaseSearchResponse = await tavily.invoke({ query: q });
        const parsedResults = res.results || [];

        const pageResult = parsedResults.map((r) => ({
          title: r.title || "Untitled",
          url: r.url || "",
          text: r.content,
        }));
        const llmResponse = await reviewNodeLLM.invoke([
          new SystemMessage(
            `You are a text summarizer.Summarize texts for creating blog post along with title, content,url's. Return only the summarized text only.`
          ),
          new HumanMessage(
            `The query is: ${q}\n\n 
              ${res.answer ? "Ans of the query: " + res.answer : ""}
              \n\n
              Some query results:
              \n${JSON.stringify(pageResult, null, 2)}\n\n`
          ),
        ]);
        const metadatas = pageResult.map((p) => ({
          source: p.url || "",
          title: p.title || "Untitled",
        }));
        return { content: llmResponse.content.toString(), metadatas };
      } catch (err) {
        console.error("❌ Tavily error for query:", q, err);
        return null;
      }
    })
  );
  const filteredResults = result.filter((r) => r !== null);
  for (const r of filteredResults) {
    if (!r) continue;
    const docs = await splitter.createDocuments(
      [r.content], // single summary
      r.metadatas // keep title + url
    );
    await vectorStore.addDocuments(docs);
  }
  console.log("✅ End node: researchNode");
  console.timeEnd("⏱️ researchNode");
}

async function draftNode(state: MyState) {
  console.log("🟢 Running node: draftNode");
  console.time("⏱️ draftNode");

  const llm = draftNodeLLM.bindTools([searchTool]);

  const data = {
    title: state.plan.title,
    outline: state.plan.outline,
    queries: state.plan.queries,
    tone: state.content.tone,
    audiance: state.content.audience,
  };

  const res = await llm.invoke([
    new SystemMessage(`detailed thinking off.\n\n`),
    new SystemMessage(
      `You are a blog writer.
      You are writing a blog based on the following json data.
       You must structure the blog according to the "outline".
       For each section in the outline, write a clear and engaging explanation.
       Call the tool "searchQdrant" for any supporting evidence and write the blog.
       "searchQdrant" contains results from a vector store of relevant given queries from the json data.
       Return only the draft blog text, not JSON.`
    ),
    new HumanMessage(`Data:\n${JSON.stringify(data, null, 2)}`),
  ]);
  if (!res.content) throw new Error("No draft generated");
  console.timeEnd("⏱️ draftNode");
  console.log("✅ End node: draftNode");
  return { draft: res.content as string };
}

async function reviewNode(state: MyState) {
  console.log("🟢 Running node: reviewNode");
  console.time("⏱️ reviewNode");
  const draft = state.draft || "";
  if (!draft) throw new Error("No draft available for review");

  const system = new SystemMessage(
    `
    You will reply with ONLY valid JSON that EXACTLY matches the schema below. No explanations, no backticks, no extra text.\n\n 
    You are a professional blog editor. Review the provided draft for:
- Flow & structure: does it follow the plan? is the sequence smooth?
- Audience fit: is it appropriate for the intended audience?
- Goal alignment: does it meet the stated goal?
- Tone & style: is it consistent and suitable?
- SEO: are keywords well integrated without keyword stuffing?
- Completeness: what is missing? (list specific topics / keywords)
- Engagement: is it compelling and easy to read?


Return review as JSON only with the schema:
{
  "score": number (0-100),
  "needsRevision": boolean,
  "flow": string,
  "engagement": string,
  "missingPoints": string[], // short phrases or keywords that need more info
  "recommendations": string
} 
  Strictly return json only.`
  );

  const human = new HumanMessage(`DRAFT:\n${draft}\n
      \nTitle: ${state.plan.title}
      \nOutline:\n${JSON.stringify(state.plan.outline, null, 2)}
      \nContent Info:\n${JSON.stringify(state.content, null, 2)}
    `);

  const res = await reviewNodeLLM.invoke([system, human]);
  const parsed = cleanJson<{
    score: number;
    needsRevision: boolean;
    flow: string;
    engagement: string;
    missingPoints: string[];
    recommendations: string;
  }>(String(res.content || ""));
  const fallback = {
    score: 50,
    needsRevision: true,
    flow: "Parsing failed: reviewer could not return JSON. Treat as needs revision.",
    engagement: "Unknown due to parse failure.",
    missingPoints: [] as string[],
    recommendations: "Retry review or inspect raw LLM output in system logs.",
  };

  const finalParsed = parsed || fallback;

  const review: ReviewInfo = {
    score: finalParsed.score,
    needsRevision: finalParsed.needsRevision,
    flow: finalParsed.flow,
    engagement: finalParsed.engagement,
    missingPoints: finalParsed.missingPoints || [],
    recommendations: finalParsed.recommendations,
  };
  console.log("✅ End node: reviewNode");
  console.timeEnd("⏱️ reviewNode");
  return { review };
}

async function reviseNode(state: MyState) {
  console.log("🟢 Running node: reviseNode");
  console.time("⏱️ reviseNode");
  const llm = draftNodeLLM.bindTools([searchTool]);

  const evidenceQueries = [state.plan?.title || ""].concat(
    state.review?.missingPoints || []
  );
  const gatheredEvidenceParts: string[] = [];
  for (const q of evidenceQueries.filter(Boolean)) {
    const ev = await searchQdrant(q, 4);
    if (ev && ev.trim())
      gatheredEvidenceParts.push(`EVIDENCE FOR: ${q}\n${ev}`);
  }
  const evidenceCombined = gatheredEvidenceParts.join("\n\n");

  const system = new SystemMessage(
    `You are a senior blog editor. Re-write the existing draft to incorporate new evidence and address reviewer recommendations.Check for seo,readability, external links, structure, etc.
    If reviewer recommended structural changes, apply them. Keep the overall plan structure (outline) but improve clarity, accuracy, and flow.You may call the tool "searchQdrant" whenever you need supporting evidence.`
  );

  const human = new HumanMessage(
    `OLD DRAFT:\n${state.draft}\n\nREVIEWER RECOMMENDATIONS:\n${
      state.review?.recommendations || "None"
    }\n\nNEW EVIDENCE:\n${evidenceCombined}\n\nWrite the full revised draft.`
  );

  const res = await llm.invoke([system, human]);
  console.timeEnd("⏱️ reviseNode");
  console.log("✅ End node: reviseNode");
  return { revised: String(res.content || res.text || "") };
}

async function finalPolishNode(state: MyState) {
  console.log("🟢 Running node: finalPolishNode");
  console.time("⏱️ finalPolishNode");

  const res = await finalPolishLLM.invoke([
    new SystemMessage(
      "Polish into final blog with title & meta description, headings,redirection links etc."
    ),
    new HumanMessage(state.revised || state.draft),
  ]);

  console.timeEnd("⏱️ finalPolishNode");
  console.log("✅ End node: finalPolishNode");
  return { final: res.content as string };
}

// ---------- API ----------
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const userInput = body?.topic || body?.message || body?.prompt || "";
    if (!userInput)
      return NextResponse.json({ error: "No input" }, { status: 400 });

    // --- Build graph WITHOUT finalPolishNode to avoid double-run of polish ---
    const graph = new StateGraph(StateAnnotation)
      .addNode("underStandPrompt", underStandPrompt)
      .addNode("planPrompt", planPrompt)
      .addNode("researchNode", researchNode)
      .addNode("draftNode", draftNode)
      .addNode("reviewNode", reviewNode)
      .addNode("reviseNode", reviseNode)
      // no finalPolishNode here — we'll polish outside the graph (streamed)
      .addEdge("__start__", "underStandPrompt")
      .addEdge("underStandPrompt", "planPrompt")
      .addEdge("planPrompt", "researchNode")
      .addEdge("researchNode", "draftNode")
      .addEdge("draftNode", "reviewNode")
      .addConditionalEdges("reviewNode", (state: MyState) => {
        const rev = state.review;
        if (rev && rev.needsRevision && rev.score < 90) {
          return "reviseNode";
        }
        return "__end__"; // end graph if no revise needed
      })
      .addEdge("reviseNode", "__end__")
      .compile();

    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder();

        try {
          // Step 1: Run the graph and stream node events
          const events = graph.streamEvents(
            { userMessage: userInput },
            { version: "v2" }
          );
          let finalState: MyState | null = null;

          for await (const ev of events) {
            if (ev.event === "on_chain_start" && ev.metadata?.langgraph_node) {
              controller.enqueue(
                encoder.encode(
                  JSON.stringify({
                    type: "node:start",
                    node: ev.metadata.langgraph_node,
                  }) + "\n"
                )
              );
            }

            if (ev.event === "on_chain_end" && ev.metadata?.langgraph_node) {
              controller.enqueue(
                encoder.encode(
                  JSON.stringify({
                    type: "node:end",
                    node: ev.metadata.langgraph_node,
                  }) + "\n"
                )
              );
              if (
                ev.metadata.langgraph_node === "reviseNode" ||
                ev.metadata.langgraph_node === "reviewNode"
              ) {
                finalState = ev.data?.output as MyState;
              }
            }
          }

          // Step 2: Outside the graph, stream final polish
          if (finalState) {
            const finalPolishLLM = new ChatOpenRouter({
              provider: "nvidia",
              model: "meta/llama-3.2-3b-instruct",
              temperature: 0.4,
              streaming: true,
              callbacks: [new StreamCallback(controller)],
            });
            // try {
              console.log("Final polish start");
              await finalPolishLLM.invoke([
                new SystemMessage(
                  "Polish into final blog with title, meta description, headings, links, etc.Also check the spelling filter unwanted html elements.Return the full blog with good text.No extra spaces in first and last give me proper response."
                ),
                new HumanMessage(finalState.revised || finalState.draft),
                // new HumanMessage("Ai in space science"),
              ]);
              console.log("Final polish complete");
            // } catch (error) {
            //   throw error;
            // }
            controller.enqueue(
              encoder.encode(JSON.stringify({ type: "final:end" }) + "\n")
            );
          }

          controller.close();
        } catch (err: any) {
          controller.enqueue(
            new TextEncoder().encode(
              JSON.stringify({ type: "error", message: err.message }) + "\n"
            )
          );
          controller.close();
        }
      },
    });

    return new NextResponse(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache",
        "Transfer-Encoding": "chunked",
      },
    });
  } catch (error) {
    console.error("POST handler error:", error);
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 }
    );
  }
}
