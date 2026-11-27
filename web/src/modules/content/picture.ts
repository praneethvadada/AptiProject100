// Lesson pictures are made small before they are stored, so students on slow connections are not kept waiting (R-16).
const MAX_SIDE = 1200, AIM = 120 * 1024, LIMIT = 300 * 1024;
const bytes = (dataUrl: string) => Math.floor(((dataUrl.length - dataUrl.indexOf(',') - 1) * 3) / 4);
const readFile = (file: File) => new Promise<string>((ok, fail) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => fail(r.error); r.readAsDataURL(file); });
const load = (src: string) => new Promise<HTMLImageElement>((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error('not a picture')); i.src = src; });

/** The picture as a data URL, shrunk as far as needed. Null when it cannot be brought under the limit. */
export async function smallPicture(file: File): Promise<{ dataUrl: string; kb: number } | null> {
  const original = await readFile(file);
  const img = await load(original);
  let best: string | null = bytes(original) <= LIMIT && Math.max(img.width, img.height) <= MAX_SIDE ? original : null;
  // Smaller and rougher in turn, until the picture is comfortably small.
  for (const [side, quality] of [[MAX_SIDE, 0.85], [1000, 0.8], [800, 0.75], [640, 0.65]] as const) {
    const scale = Math.min(1, side / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const draw = canvas.getContext('2d')!;
    draw.drawImage(img, 0, 0, canvas.width, canvas.height);
    let out = canvas.toDataURL('image/webp', quality);
    if (!out.startsWith('data:image/webp')) { // a browser that cannot write WebP: JPEG, on white
      draw.globalCompositeOperation = 'destination-over'; draw.fillStyle = '#fff'; draw.fillRect(0, 0, canvas.width, canvas.height);
      out = canvas.toDataURL('image/jpeg', quality);
    }
    if (!best || bytes(out) < bytes(best)) best = out;
    if (bytes(best) <= AIM) break;
  }
  return best && bytes(best) <= LIMIT ? { dataUrl: best, kb: Math.max(1, Math.round(bytes(best) / 1024)) } : null;
}
