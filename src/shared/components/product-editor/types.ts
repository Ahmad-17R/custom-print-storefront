// Core types for the config-driven product customization canvas engine.

export type CanvasShape = "rectangle" | "rounded" | "circle" | "oval";

export interface GradientStop {
  color: string;
  position: number; // 0–100
}

export interface GradientConfig {
  type: "linear" | "radial";
  angle: number; // degrees, used for linear
  stops: GradientStop[]; // always exactly 2 for now
}

// ── Template types ────────────────────────────────────────────────────────────

export interface TemplateZone {
  id: string;
  label: string;
  width: number;  // mm
  height: number; // mm
  bleed: number;  // mm
  safety: number; // mm, inward from bleed edge
}

export interface ProductTemplate {
  label: string;
  canvasShape: CanvasShape;   // how the editing surface is clipped
  cornerRadius: number;       // mm, only used when canvasShape = "rounded"
  dpi: number;                // of the print file
  pxPerMm: number;            // of the editing surface at 100% zoom
  folds: number;              // fold lines to show (evenly spread)
  zones: TemplateZone[];
}

// ── Layer types ───────────────────────────────────────────────────────────────

export type LayerType = "text" | "image" | "shape";

interface BaseLayer {
  id: string;
  type: LayerType;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  z: number;
  opacity: number; // 0–1
  visible: boolean;
}

export interface TextLayer extends BaseLayer {
  type: "text";
  text: string;
  fontSize: number;
  color: string;
  fontFamily: string;
  fontWeight: "normal" | "bold";
  fontStyle: "normal" | "italic";
  textDecoration: "none" | "underline";
  textAlign: "left" | "center" | "right";
}

export interface ImageLayer extends BaseLayer {
  type: "image";
  src: string;
  flipH: boolean;
  flipV: boolean;
  objectFit: "contain" | "cover";
  borderRadius: number; // 0–50, where 50 = full circle
}

export interface ShapeLayer extends BaseLayer {
  type: "shape";
  fill: string;
  gradient: GradientConfig | null;
  borderRadius: number;
}

export type Layer = TextLayer | ImageLayer | ShapeLayer;

export type DragMode = "move" | "resize" | "rotate";

// Everything the customer has put on the design, per side ("<zone id>")
export interface EditorState {
  layers: Record<string, Layer[]>;
  bg: Record<string, string>;
  bgGradient: Record<string, GradientConfig | null>;
  bgImage: Record<string, string | null>;
  bgMode: Record<string, "Solid" | "Gradient" | "Image">;
  bgTransform: Record<string, { scale: number; offsetX: number; offsetY: number }>;
}
