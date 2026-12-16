// Turns one storyboard grid into short notes: download it, stamp each frame with its time, describe it.
import { SHEET_SYSTEM } from "../core/prompts";
import type { Sheet } from "../core/storyboard";
import { THUMBNAIL_HOST } from "../shared/config";
import { complete } from "./anthropic";

function assertThumbnailUrl(url: string): void {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || !THUMBNAIL_HOST.test(parsed.hostname)) {
    throw new Error("Refused to download thumbnails from " + parsed.hostname);
  }
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

export async function describeSheet(sheet: Sheet): Promise<string> {
  assertThumbnailUrl(sheet.url);
  const response = await fetch(sheet.url);
  if (!response.ok) throw new Error("Thumbnail download failed: " + response.status);
  const image = await createImageBitmap(await response.blob());
  const canvas = new OffscreenCanvas(image.width, image.height);
  const g = canvas.getContext("2d");
  if (!g) throw new Error("Could not draw the thumbnails.");
  g.drawImage(image, 0, 0);
  g.font = "bold 13px sans-serif";
  const frames = Math.min(sheet.cols * sheet.rows, sheet.count - sheet.first);
  for (let i = 0; i < frames; i++) {
    const x = (i % sheet.cols) * sheet.w;
    const y = Math.floor(i / sheet.cols) * sheet.h;
    g.fillStyle = "black";
    g.fillRect(x, y, 44, 16);
    g.fillStyle = "yellow";
    g.fillText(String(Math.round((sheet.first + i) * sheet.step)), x + 3, y + 13);
  }
  const jpeg = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.85 });
  const data = toBase64(new Uint8Array(await jpeg.arrayBuffer()));
  return complete({ system: SHEET_SYSTEM, content: [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data } }] });
}
