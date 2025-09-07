import { ChatOpenAI } from "@langchain/openai";
interface LLMConfig {
  model?: string;
  temperature?: number;
  streaming?: boolean;
  maxTokens?: number;
  callbacks?: any[];
  provider: "nvidia" | "openrouter";
  reasoning?: "low" | "medium" | "high";
}
export class ChatOpenRouter extends ChatOpenAI {
  constructor({
    model = "moonshotai/kimi-k2:free",
    temperature = 0.5,
    streaming = false,
    maxTokens = 5005,
    callbacks,
    provider = "openrouter",
    reasoning = "medium",
  }: LLMConfig) {
    const key =
      provider === "openrouter"
        ? process.env.OPENROUTER_API_KEY
        : process.env.NIM_API;
    const url =
      provider === "openrouter"
        ? process.env.OPENROUTER_BASE_URL
        : process.env.NVIDIA_BASE_URL;
    super({
      model,
      temperature,
      streaming,
      maxTokens,
      callbacks,
      apiKey: key,
      maxRetries: 3,

      configuration: {
        baseURL: url,
      },
    });
  }
}
