/**
 * Client-side avatar compressor that validates image files and shrinks them
 * to a crisp 256×256 JPEG data URL (~15–30 KB) safe for DB/API sync.
 */
export const MAX_AVATAR_FILE_BYTES = 5 * 1024 * 1024; // 5 MB raw upload limit

export async function compressAvatarFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image file (JPG, PNG, or WebP).');
  }
  if (file.size > MAX_AVATAR_FILE_BYTES) {
    throw new Error('Image is too large. Please choose a photo under 5 MB.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
    el.src = dataUrl;
  });

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image processing is not supported in this browser.');

  // Center-crop square
  const srcSide = Math.min(img.width, img.height);
  const sx = (img.width - srcSide) / 2;
  const sy = (img.height - srcSide) / 2;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(img, sx, sy, srcSide, srcSide, 0, 0, size, size);

  let output = canvas.toDataURL('image/jpeg', 0.82);
  if (output.length > 350_000) {
    output = canvas.toDataURL('image/jpeg', 0.62);
  }
  return output;
}
