import { pipeline, type FeatureExtractionPipeline } from "@huggingface/transformers";

// Embeddings run locally inside the API process (no API key, and document
// text is never sent to a third party just to be embedded).
// bge-small-en-v1.5 returns 384 numbers per text: matches vector(384) in db/schema.sql.
export const EMBEDDING_MODEL = "Xenova/bge-small-en-v1.5";
export const EMBEDDING_DIMENSIONS = 384;

// bge models work best when the *question* (not the passages) gets this prefix
const QUERY_PREFIX = "Represent this sentence for searching relevant passages: ";

let extractorPromise: Promise<FeatureExtractionPipeline> | null = null;

// Load the model once (first call downloads ~35 MB, then it is cached on disk)
function getExtractor(): Promise<FeatureExtractionPipeline> {
  extractorPromise ??= pipeline("feature-extraction", EMBEDDING_MODEL, { dtype: "q8" });
  return extractorPromise;
}

async function embed(texts: string[]): Promise<number[][]> {
  const extractor = await getExtractor();
  // "cls" pooling + normalize is how bge models are meant to be used;
  // normalized vectors make cosine distance meaningful
  const output = await extractor(texts, { pooling: "cls", normalize: true });
  return output.tolist() as number[][];
}

export async function embedPassages(texts: string[], batchSize = 16): Promise<number[][]> {
  const vectors: number[][] = [];
  for (let i = 0; i < texts.length; i += batchSize) {
    vectors.push(...(await embed(texts.slice(i, i + batchSize))));
  }
  return vectors;
}

export async function embedQuery(question: string): Promise<number[]> {
  const [vector] = await embed([QUERY_PREFIX + question]);
  return vector;
}

// pgvector expects the text form "[0.1,0.2,...]"
export function toPgVector(vector: number[]): string {
  return `[${vector.join(",")}]`;
}

// Start loading the model early so the first upload/question is not slow
export function warmUpEmbeddings(): void {
  getExtractor().catch((err) => console.error("Failed to load embedding model", err));
}
