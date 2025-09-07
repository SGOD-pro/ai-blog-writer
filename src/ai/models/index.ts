import { ChatOpenRouter } from "@/config/llm";

export const underStandPromptLLM = new ChatOpenRouter({
  provider: "nvidia",
  model: "openai/gpt-oss-20b",
  temperature: 0.5,
});

export const planPromptLLM = new ChatOpenRouter({
  provider: "nvidia",
  model: "meta/llama-3.3-70b-instruct",
  temperature: 0.6,
});

export const draftNodeLLM = new ChatOpenRouter({
  provider: "nvidia",
  model: "moonshotai/kimi-k2-instruct",
  temperature: 0.7,
});

export const reviewNodeLLM = new ChatOpenRouter({
  provider: "nvidia",
  model: "meta/llama-3.1-70b-instruct",
  temperature: 0.7,
});

export const reviseLLM = new ChatOpenRouter({
  provider: "nvidia",
  model: "nvidia/llama-3.1-nemotron-nano-8b-v1",
  temperature: 0.5,
});

export const finalPolishLLM = new ChatOpenRouter({
  provider: "nvidia",
  model: "openai/gpt-oss-120b",
  temperature: 0.3,
  streaming:true
});
