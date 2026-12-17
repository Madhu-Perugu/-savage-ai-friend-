import { PERSONAS } from "../data/personas";
import type { PersonalityMode, RoastIntensity } from "../types/chat";

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split(/\n+/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

export async function renderRoastCardBlob(params: {
  mode: PersonalityMode;
  roastContent: string;
  excusePrompt?: string;
  intensity?: RoastIntensity;
}): Promise<Blob> {
  const size = 1080;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context unavailable.");
  }

  // Dark background
  ctx.fillStyle = "#121110";
  ctx.fillRect(0, 0, size, size);

  // Subtle card frame
  ctx.fillStyle = "#181614";
  ctx.strokeStyle = "#2E2A26";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(64, 64, size - 128, size - 128, 36);
  ctx.fill();
  ctx.stroke();

  // Warm amber top accent bar
  ctx.fillStyle = "#E59A2E";
  ctx.beginPath();
  ctx.roundRect(112, 112, 96, 8, 4);
  ctx.fill();

  const persona = PERSONAS[params.mode];
  ctx.fillStyle = "#F2AE44";
  ctx.font = "600 28px sans-serif";
  const intensityLabel =
    params.intensity === "extra_crispy"
      ? " · EXTRA CRISPY"
      : params.intensity === "mild"
        ? " · MILD"
        : "";
  ctx.fillText(`${persona.name.toUpperCase()} MODE${intensityLabel}`, 112, 168);

  let cursorY = 230;

  if (params.excusePrompt && params.excusePrompt.trim()) {
    ctx.fillStyle = "#7B736A";
    ctx.font = "600 22px sans-serif";
    ctx.fillText("YOUR EXCUSE", 112, cursorY);
    cursorY += 38;

    ctx.fillStyle = "#A39B91";
    ctx.font = "italic 28px sans-serif";
    const excuseLines = wrapText(
      ctx,
      `“${params.excusePrompt.trim()}”`,
      size - 224
    ).slice(0, 3);
    for (const line of excuseLines) {
      ctx.fillText(line, 112, cursorY);
      cursorY += 38;
    }
    cursorY += 36;
  }

  // Roast body
  ctx.fillStyle = "#F4F1EC";
  ctx.font = "600 38px sans-serif";
  const roastLines = wrapText(
    ctx,
    params.roastContent.replace(/[*_`#>-]/g, ""),
    size - 224
  ).slice(0, 10);

  for (const line of roastLines) {
    if (cursorY > size - 180) break;
    ctx.fillText(line, 112, cursorY);
    cursorY += 52;
  }

  // Footer
  ctx.strokeStyle = "#2E2A26";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(112, size - 156);
  ctx.lineTo(size - 112, size - 156);
  ctx.stroke();

  ctx.fillStyle = "#7B736A";
  ctx.font = "500 24px sans-serif";
  ctx.fillText("Savage AI Friend", 112, size - 108);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Failed to export roast card PNG."));
    }, "image/png");
  });
}

export async function shareOrDownloadRoastCard(params: {
  mode: PersonalityMode;
  roastContent: string;
  excusePrompt?: string;
  intensity?: RoastIntensity;
}): Promise<"shared" | "downloaded"> {
  const blob = await renderRoastCardBlob(params);
  const file = new File([blob], "savage-ai-roast.png", { type: "image/png" });

  if (
    typeof navigator !== "undefined" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [file] })
  ) {
    await navigator.share({
      title: "Savage AI Friend Roast",
      files: [file],
    });
    return "shared";
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `savage-roast-${Date.now()}.png`;
  a.click();
  URL.revokeObjectURL(url);
  return "downloaded";
}
