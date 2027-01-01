import { apiErrorFromResponse } from "./recipes";
import { downloadBlob } from "../utils/downloadBlob";

export interface RecipeTransferPreview {
  items: {
    index: number;
    title: string;
    description: string | null;
    ingredient_count: number;
    duplicate: boolean;
  }[];
}

export async function uploadTransfer<T>(
  path: string,
  file: File,
  selected?: number[],
): Promise<T> {
  const body = new FormData();
  body.append("file", file);
  if (selected) body.append("selected", JSON.stringify(selected));
  const response = await fetch(`/api/transfer${path}`, {
    method: "POST",
    headers: { "X-Kuechenzentrale": "1" },
    body,
  });
  if (!response.ok) {
    throw await apiErrorFromResponse(response, "Import fehlgeschlagen.");
  }
  return (await response.json()) as T;
}

export async function downloadTransfer(
  path: string,
  filename: string,
): Promise<void> {
  const response = await fetch(`/api/transfer${path}`);
  if (!response.ok) {
    throw await apiErrorFromResponse(response, "Export fehlgeschlagen.");
  }
  downloadBlob(await response.blob(), filename);
}
