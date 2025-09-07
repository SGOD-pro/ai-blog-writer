// src/lib/NvidiaEmbeddings.ts
import { Embeddings } from "@langchain/core/embeddings";
import OpenAI from "openai";

export interface NvidiaEmbeddingsParams {
  apiKey?: string;
  baseURL?: string;
  model?: string;
  batchSize?: number;
}

export class NvidiaEmbeddings extends Embeddings {
  public client: OpenAI;
  public model: string;
  public batchSize: number;

  constructor(fields: NvidiaEmbeddingsParams = {}) {
    // pass something to satisfy LangChain constructor signature in some versions
    super({} as any);

    this.client = new OpenAI({
      apiKey: fields.apiKey ?? process.env.NIM_API,
      baseURL: fields.baseURL ?? process.env.NVIDIA_BASE_URL,
    });

    this.model =
      fields.model ?? "baai/bge-m3";

    // important: declare & set batchSize so TS sees it
    this.batchSize = fields.batchSize ?? 128;
  }

  // embed a single query vector
  async embedQuery(text: string): Promise<number[]> {
    const res = await this.client.embeddings.create({
      model: this.model,
      input: text ,
      encoding_format: "float",
    } as any);

    return res.data[0].embedding as number[];
  }

  // embed many documents (batched)
  async embedDocuments(documents: string[]): Promise<number[][]> {
    const out: number[][] = [];
    console.log(documents.length)
    for (let i = 0; i < documents.length; i += this.batchSize) {
      const batch = documents.slice(i, i + this.batchSize);
      const res = await this.client.embeddings.create({
        model: this.model,
        input: batch,
        encoding_format: "float",
        input_type: "passage",
      } as any);

      for (const d of res.data) {
        out.push(d.embedding as number[]);
      }
    }

    return out;
  }
}
