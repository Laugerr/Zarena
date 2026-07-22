"use client";

export type GalleryItem = {
  word: string;
  drawerName: string;
  image: string; // data URL
};

const fileName = (word: string) => `zarena-${word.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.jpg`;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/** One sheet with every drawing of the game, captioned with the word and the artist */
async function saveAll(items: GalleryItem[]) {
  const cols = Math.min(3, items.length);
  const rows = Math.ceil(items.length / cols);
  const W = 400, H = 300, CAPTION = 44, GAP = 16, HEADER = 64;
  const canvas = document.createElement("canvas");
  canvas.width = GAP + cols * (W + GAP);
  canvas.height = HEADER + rows * (H + CAPTION + GAP) + GAP;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.fillStyle = "#14142b";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 28px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("🎨 Zarena — Drawing Gallery", canvas.width / 2, 42);

  const images = await Promise.all(items.map((i) => loadImage(i.image)));
  images.forEach((img, i) => {
    const x = GAP + (i % cols) * (W + GAP);
    const y = HEADER + Math.floor(i / cols) * (H + CAPTION + GAP);
    ctx.drawImage(img, x, y, W, H);
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 18px system-ui, sans-serif";
    ctx.fillText(items[i].word, x + W / 2, y + H + 22);
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.font = "500 13px system-ui, sans-serif";
    ctx.fillText(`by ${items[i].drawerName}`, x + W / 2, y + H + 39);
  });

  const link = document.createElement("a");
  link.download = "zarena-gallery.jpg";
  link.href = canvas.toDataURL("image/jpeg", 0.9);
  link.click();
}

export default function DrawingGallery({ items }: { items: GalleryItem[] }) {
  if (items.length === 0) return null;

  return (
    <section className="animate-slide-up w-full max-w-3xl">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-foreground/50">
          <span className="text-base">🖼️</span> Drawing Gallery
        </h2>
        <button
          onClick={() => saveAll(items)}
          className="rounded-xl bg-accent px-3 py-1.5 text-xs font-black text-white transition-all hover:bg-accent-light active:scale-95"
        >
          💾 Save all
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {items.map((item, i) => (
          <figure key={i} className="group glass overflow-hidden rounded-2xl">
            <div className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element -- data URL drawn in the browser */}
              <img src={item.image} alt={`Drawing of ${item.word}`} className="aspect-[4/3] w-full bg-white object-cover" />
              <a
                href={item.image}
                download={fileName(item.word)}
                aria-label={`Save the ${item.word} drawing`}
                className="absolute right-2 top-2 rounded-lg bg-surface/80 px-2 py-1 text-[11px] font-bold text-white opacity-100 backdrop-blur transition-opacity hover:bg-accent sm:opacity-0 sm:group-hover:opacity-100"
              >
                💾
              </a>
            </div>
            <figcaption className="px-3 py-2">
              <p className="truncate text-sm font-black">{item.word}</p>
              <p className="truncate text-[11px] text-foreground/40">by {item.drawerName}</p>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
