/** Why a model could not be shown. Kept free of Three.js so the component can import it eagerly. */
export type ViewerErrorCode =
  "invalid-url" | "http" | "too-large" | "too-many-triangles" | "invalid-file";

const USER_MESSAGES: Record<ViewerErrorCode, string> = {
  "invalid-url": "La dirección del modelo 3D no es válida.",
  http: "No se pudo cargar el modelo 3D. Inténtalo de nuevo más tarde.",
  "too-large": "El modelo es demasiado grande.",
  "too-many-triangles": "El modelo es demasiado complejo.",
  "invalid-file": "El archivo del modelo 3D no es válido.",
};

export class ViewerLoadError extends Error {
  readonly code: ViewerErrorCode;
  /** Spanish text that is safe to show to the user. */
  readonly userMessage: string;

  constructor(code: ViewerErrorCode, detail?: string) {
    super(detail ? `${code}: ${detail}` : code);
    this.name = "ViewerLoadError";
    this.code = code;
    this.userMessage = USER_MESSAGES[code];
  }
}
