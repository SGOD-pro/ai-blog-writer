import { QdrantClient } from "@qdrant/js-client-rest";
export const qdrantClient = new QdrantClient({ url: process.env.QUADRENT_URL,apiKey: process.env.QUADRENT_KEY });