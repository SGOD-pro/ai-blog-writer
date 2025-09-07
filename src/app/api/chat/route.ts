// src/app/api/chat/route.ts
import { NextRequest, NextResponse } from "next/server";
import { Annotation, StateGraph } from "@langchain/langgraph";
import { ChatOpenRouter } from "@/config/llm";
import {
  SystemMessage,
  HumanMessage,
  AIMessage,
} from "@langchain/core/messages";
import { TavilySearch } from "@langchain/tavily";
import { QdrantVectorStore } from "@langchain/qdrant";
import { qdrantClient } from "@/config/Quadrent";
import { NvidiaEmbeddings } from "@/utlis/nvidia";
import { RecursiveCharacterTextSplitter } from "langchain/text_splitter";
import { tool } from "@langchain/core/tools";
import { ToolNode } from "@langchain/langgraph/prebuilt";
import { ConsoleCallbackHandler } from "@langchain/core/tracers/console";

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
  chunkSize: 600,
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
  const llm = new ChatOpenRouter({
    provider: "nvidia",
    model: "openai/gpt-oss-20b",
  });
  const res = await llm.invoke([
    new SystemMessage(
      `Extract topic, tone, audience, goal, keywords as JSON.Curent date:${date.getFullYear()}-${date.getMonth()}-${date.getDate()}. If the topic is inclues time related information (eg. Taxes that change yearly, new researches that inovating daily), so make the topic,goal,keywords acording to it. Return JSON only with the schema:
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

  const llm = new ChatOpenRouter({
    provider: "nvidia",
    model: "meta/llama-3.3-70b-instruct",
  });
  const messages = [
    new SystemMessage(
      `You are a blog planner.Create a blog plan as JSON: {title, outline: string[], queries: string[]},Curent date: ${date.getFullYear()}-${date.getMonth()}-${date.getDate()}. If the topic is inclues time related information (eg. Taxes that change yearly, new researches that inovating daily). inclues time also and make the pland acording to it.Return JSON only with the schema:
      {
      title: string;
      outline: string[];
      queries: string[];
     }`
    ),
    new HumanMessage(JSON.stringify(state.content)),
  ];
  if (
    state.review?.needsRevision &&
    (state.review.missingPoints || []).length > 0 &&
    !state.processedMissing
  ) {
    messages.push(
      new AIMessage(
        `After review writing and reviewer feedback, Noted reviewer's missing points: ${state.review.missingPoints.join(
          ", "
        )}, Reviewer's recommendations: ${
          state.review.recommendations
        }, engagement: ${state.review.engagement}, flow: ${state.review.flow}.`
      )
    );
    messages.push(
      new HumanMessage("Incorporate these missing points into the blog plan.")
    );
  }
  const res = await llm.invoke(messages);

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
  const pages: ResearchPage[] = [];

  const missingQueries = state.review?.missingPoints || [];
  const shouldUseMissing = missingQueries.length > 0 && !state.processedMissing;

  const queries = shouldUseMissing
    ? [...baseQueries, ...missingQueries]
    : baseQueries;

  for (const q of queries) {
    try {
      const res: any = await tavily.invoke({ query: q });
      const results = Array.isArray(res) ? res : res?.results;
      if (Array.isArray(results)) {
        for (const r of results) {
          if (r?.text && typeof r.text === "string") {
            pages.push({
              title: r.title || "Untitled",
              url: r.url || "",
              text: r.text,
            });
          }
        }
      }
    } catch (err) {
      console.error("Tavily error for query:", q, err);
      throw new Error(`Tavily search failed: ${err}`);
    }
  }

  const texts = pages.map((p) => p.text).filter(Boolean);
  const metadatas = pages.map((p) => ({ source: p.url || "" }));

  let docs: any[] = [];
  if (texts.length > 0) {
    docs = await splitter.createDocuments(texts, metadatas);
    if (docs.length > 0) {
      await vectorStore.addDocuments(docs);
    }
  }

  // mark we processed missing (so next time we won't fetch them again)
  const processedMissing = shouldUseMissing
    ? true
    : state.processedMissing || false;

  console.timeEnd("⏱️ researchNode");
  console.log("✅ End node: researchNode");
  return { researchData: pages, chunks: docs, processedMissing };
}

async function draftNode(state: MyState) {
  console.log("🟢 Running node: draftNode");
  console.time("⏱️ draftNode");

  const llm = new ChatOpenRouter({
    provider: "nvidia",
    model: "moonshotai/kimi-k2-instruct",
  }).bindTools([searchTool]);
  const res = await llm.invoke([
    new SystemMessage(`detailed thinking off.\n\n`),
    new SystemMessage(
      `You are writing a blog based on the following plan.
       You must structure the blog according to the "outline".
       For each section in the outline, write a clear and engaging explanation.
       You may call the tool "searchQdrant" whenever you need supporting evidence.
       Return only the draft blog text, not JSON.`
    ),
    new HumanMessage(`Plan:\n${JSON.stringify(state.plan, null, 2)}`),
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

  const llm = new ChatOpenRouter({
    provider: "nvidia",
    model: "meta/llama-3.3-70b-instruct",
  });

  const system = new SystemMessage(
    `You are a professional blog editor. Review the provided draft for:
- Flow & structure: does it follow the plan? is the sequence smooth?
- Audience fit: is it appropriate for the intended audience?
- Completeness: what is missing? (list specific topics / keywords)
- Engagement: is it compelling and easy to read?
Return JSON only with the schema:
{
  "score": number (0-100),
  "needsRevision": boolean,
  "flow": string,
  "engagement": string,
  "missingPoints": string[], // short phrases or keywords that need more info
  "recommendations": string
}`
  );

  const human = new HumanMessage(draft);

  const res = await llm.invoke([system, human]);
  
  const parsed = cleanJson<{
    score: number;
    needsRevision: boolean;
    flow: string;
    engagement: string;
    missingPoints: string[];
    recommendations: string;
  }>(String(res.content || res.text || ""));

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
  console.log(review);
  console.timeEnd("⏱️ reviewNode");
  console.log("✅ End node: reviewNode");
  return { review };
}

async function reviseNode(state: MyState) {
  console.log("🟢 Running node: reviseNode");
  console.time("⏱️ reviseNode");
  const llm = new ChatOpenRouter({
    provider: "nvidia",
    model: "nvidia/llama-3.1-nemotron-nano-8b-v1",
  });

  // Gather additional evidence from the vector store using both plan title and missing points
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

  // If there was a lot of new evidence, ask the LLM to rewrite comparing old draft and new evidence,
  // and to follow review.recommendations.
  const system = new SystemMessage(
    `You are a senior editor. Re-write the existing draft to incorporate new evidence and address reviewer recommendations.Chek for seo,readability, external links, structure, etc.
If reviewer recommended structural changes, apply them. Keep the overall plan structure (outline) but improve clarity, accuracy, and flow.`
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
  const llm = new ChatOpenRouter({
    provider: "nvidia",
    model: "meta/llama-3.2-1b-instruct",
  });
  const res = await llm.invoke([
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

    const graph = new StateGraph(StateAnnotation)
      .addNode("underStandPrompt", underStandPrompt)
      .addNode("planPrompt", planPrompt)
      .addNode("researchNode", researchNode)
      .addNode("draftNode", draftNode)
      .addNode("reviewNode", reviewNode)
      .addNode("reviseNode", reviseNode)
      .addNode("finalPolishNode", finalPolishNode)
      .addEdge("__start__", "underStandPrompt")
      .addEdge("underStandPrompt", "planPrompt")
      .addEdge("planPrompt", "researchNode")
      .addEdge("researchNode", "draftNode")
      .addEdge("draftNode", "reviewNode")
      .addConditionalEdges("reviewNode", (state: MyState) => {
        const rev = state.review;
        if (
          rev?.needsRevision &&
          (rev.missingPoints || []).length > 0 &&
          !state.processedMissing
        ) {
          return "planPrompt";
        }
        return "reviseNode";
      })
      //  .addEdge("reviewNode", "reviseNode")
      .addEdge("reviseNode", "finalPolishNode")
      .addEdge("finalPolishNode", "__end__")
      .compile();
    const handeler = new ConsoleCallbackHandler();
    //     let finalResult;
    //     for await (const state of graph.streamEvents(
    //       { userMessage: userInput },
    //       { version: "v2" }
    //     )) {
    //       if (state.event === "onStart" && state.name) {
    //         console.log(`🚀 Node started: ${state.name}`);
    //       }

    //       if (state.event === "onEnd" && state.name) {
    //         console.log(`✅ Node finished: ${state.name}`);
    //       }

    //       if (state.event === "onEnd" && state.name === "graph") {
    //         // The final output comes from the "graph" node
    //         finalResult = state.data.output;
    //       }
    //     }
    const result = await graph.invoke({ userMessage: userInput });
    return NextResponse.json({ success: true, result: result });
  } catch (error) {
    console.log(error);
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 }
    );
  }
}
