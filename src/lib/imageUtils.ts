export interface CompressedLogoResult {
  blob: Blob;
  dataUrl: string;
}

const MAX_DATA_URL_LENGTH = 52000;

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = src;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read selected file.'));
    reader.readAsDataURL(file);
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode compressed logo.'));
      },
      mime,
      quality
    );
  });
}

/**
 * Resizes and compresses a user-selected logo image cleanly on an offscreen canvas
 * so it stays crisp at 240px max edge and fits well below Firestore field limits (<52KB).
 */
export async function compressLogoImage(file: File): Promise<CompressedLogoResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a PNG, JPG, WebP, or SVG image.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image file is too large (max 10 MB).');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  if (file.type === 'image/svg+xml' && rawDataUrl.length <= MAX_DATA_URL_LENGTH) {
    return { blob: file, dataUrl: rawDataUrl };
  }

  const img = await loadImageElement(rawDataUrl);
  const srcW = img.naturalWidth || img.width || 192;
  const srcH = img.naturalHeight || img.height || 192;

  const dimensionSteps = [224, 176, 144, 112];
  const preserveTransparency =
    file.type === 'image/png' || file.type === 'image/webp' || file.type === 'image/svg+xml';

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas image processor unavailable.');
  }

  for (const maxDim of dimensionSteps) {
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const width = Math.max(24, Math.round(srcW * scale));
    const height = Math.max(24, Math.round(srcH * scale));
    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    if (preserveTransparency) {
      // Try WebP first (supports alpha + tiny footprint), then PNG
      for (const quality of [0.88, 0.72, 0.56]) {
        const webpUrl = canvas.toDataURL('image/webp', quality);
        if (webpUrl.startsWith('data:image/webp') && webpUrl.length <= MAX_DATA_URL_LENGTH) {
          const blob = await canvasToBlob(canvas, 'image/webp', quality);
          return { blob, dataUrl: webpUrl };
        }
      }
      const pngUrl = canvas.toDataURL('image/png');
      if (pngUrl.length <= MAX_DATA_URL_LENGTH) {
        const blob = await canvasToBlob(canvas, 'image/png');
        return { blob, dataUrl: pngUrl };
      }
    }

    // JPEG fallback on clean white backdrop for photos/non-transparent logos
    ctx.save();
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.restore();

    for (const quality of [0.86, 0.72, 0.58, 0.45]) {
      const jpgUrl = canvas.toDataURL('image/jpeg', quality);
      if (jpgUrl.length <= MAX_DATA_URL_LENGTH) {
        const blob = await canvasToBlob(canvas, 'image/jpeg', quality);
        return { blob, dataUrl: jpgUrl };
      }
    }
  }

  throw new Error('Could not compress image small enough. Please choose a simpler logo.');
}
