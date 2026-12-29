const id = /^[a-z0-9_][a-z0-9_.+-]*(?:\/[a-z0-9_][a-z0-9_.+-]*)?(?::[a-z0-9_][a-z0-9_.+-]*)?$/i;
const reserved = /^(?:[a-z]|https?|ftp|file|data|mailto|javascript):/i;
const credential = /(?:^|[/:])(?:sk-|AIza|gh[pousr]_|github_pat_|(?:\w+_)?(?:api[-_]?key|secret|token|password|authorization):)/i;

export function safeId(value) {
  if (typeof value !== "string" || value.length > 128 || value.includes("..")) return null;
  return id.test(value) && !reserved.test(value) && !credential.test(value) ? value : null;
}

export function modelIdentity(requested, reported) {
  const model = safeId(requested);
  const reportedModel = safeId(reported);
  let modelEvidence = "unknown";
  if (typeof requested === "string" && requested && typeof reported === "string" && reported && requested !== reported)
    modelEvidence = "mismatch";
  else if (model && reportedModel) modelEvidence = "exact";
  else if (model && !reported) modelEvidence = "pinned_only";
  else if (!requested && reportedModel) modelEvidence = "reported_only";
  return { model, reportedModel, modelEvidence };
}
