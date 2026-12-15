import mongoose, { Schema } from "mongoose";
import { Comparison } from "@acg/shared";

const comparisonSchema = new Schema({
  name: String,
  status: { type: String, enum: ["completed", "failed"], default: "completed" },
  summary: { type: Object, required: true },
  findings: { type: [Object], default: [] },
  baseline: { type: Object, required: true },
  candidate: { type: Object, required: true },
  createdAt: { type: Date, default: Date.now },
});
comparisonSchema.index({ createdAt: -1 });
comparisonSchema.index({ name: 1 });
const ComparisonModel = mongoose.models.Comparison || mongoose.model("Comparison", comparisonSchema);
let memory: Comparison[] = [];

export async function connectMongo(uri: string): Promise<boolean> {
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 2500 });
    return true;
  } catch {
    return false;
  }
}

export function databaseReady(): boolean {
  return mongoose.connection.readyState === 1;
}

export async function saveComparison(comparison: Comparison): Promise<Comparison> {
  if (databaseReady()) {
    const document = await ComparisonModel.create(comparison);
    return { ...comparison, id: document._id.toString() };
  }
  memory.unshift(comparison);
  return comparison;
}

export async function listComparisons(
  search = "",
  page = 1,
  limit = 20,
  status?: "completed" | "failed",
) {
  const safePage = Math.max(1, page);
  const safeLimit = Math.min(100, Math.max(1, limit));
  if (databaseReady()) {
    const query: Record<string, unknown> = {};
    if (search) query.name = { $regex: search, $options: "i" };
    if (status) query.status = status;
    const [documents, total] = await Promise.all([
      ComparisonModel.find(query).sort({ createdAt: -1 }).skip((safePage - 1) * safeLimit).limit(safeLimit).lean(),
      ComparisonModel.countDocuments(query),
    ]);
    return {
      items: documents.map((document) => ({ ...document, id: String(document._id), _id: undefined })),
      page: safePage,
      limit: safeLimit,
      total,
      pages: Math.ceil(total / safeLimit),
    };
  }
  const filtered = memory
    .filter((item) => !search || item.name?.toLowerCase().includes(search.toLowerCase()))
    .filter((item) => !status || item.status === status)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const total = filtered.length;
  return {
    items: filtered.slice((safePage - 1) * safeLimit, safePage * safeLimit),
    page: safePage,
    limit: safeLimit,
    total,
    pages: Math.ceil(total / safeLimit),
  };
}

export async function getComparison(id: string): Promise<Comparison | null> {
  if (databaseReady()) {
    if (!mongoose.isValidObjectId(id)) return null;
    const document = await ComparisonModel.findById(id).lean() as unknown as ({ _id: unknown } & Comparison) | null;
    if (!document) return null;
    return { ...document, id: String(document._id), _id: undefined } as unknown as Comparison;
  }
  return memory.find((item) => item.id === id) || null;
}

export async function deleteComparison(id: string): Promise<boolean> {
  if (databaseReady()) {
    if (!mongoose.isValidObjectId(id)) return false;
    return Boolean(await ComparisonModel.findByIdAndDelete(id));
  }
  const before = memory.length;
  memory = memory.filter((item) => item.id !== id);
  return memory.length !== before;
}
