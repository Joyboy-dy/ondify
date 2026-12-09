import type { ImportResponse, Usage } from "@ondify/shared";

export type UploadAnswer =
  | { kind: "done"; response: ImportResponse }
  | { kind: "refused"; message: string; usage: Usage | null };

/**
 * Sends one file to the import as the raw request body. XMLHttpRequest, not fetch: only it
 * reports how much of the upload has gone.
 */
export function uploadFile(file: File, onProgress: (percent: number) => void) {
  return new Promise<UploadAnswer>((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/admin/imports");
    xhr.setRequestHeader("x-file-name", encodeURIComponent(file.name));
    xhr.setRequestHeader("x-file-size", String(file.size));
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.floor((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      let body: unknown = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        // An empty or broken answer falls back to the generic message below.
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve({ kind: "done", response: body as ImportResponse });
        return;
      }
      const answer = (body ?? {}) as { message?: unknown; usage?: Usage };
      resolve({
        kind: "refused",
        message:
          typeof answer.message === "string"
            ? answer.message
            : "L'envoi a échoué. Réessaie dans un instant.",
        usage: answer.usage ?? null,
      });
    };
    xhr.onerror = () =>
      resolve({
        kind: "refused",
        message: "Le serveur ne répond pas. Vérifie ta connexion puis réessaie.",
        usage: null,
      });
    xhr.send(file);
  });
}
