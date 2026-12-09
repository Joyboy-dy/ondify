import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { dominantTone } from "@/lib/ambient-tone";

/** Tones already read, by picture: coming back to a page shows its colour at once. */
const tones = new Map<string, string | null>();

async function readTone(url: string): Promise<string | null> {
  const picture = new Image();
  picture.src = url;
  await picture.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 16;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(picture, 0, 0, 16, 16);
  return dominantTone(context.getImageData(0, 0, 16, 16).data);
}

/**
 * The colour of the page's picture washed over its top, as music apps do. It reads the picture
 * itself (served from this origin, so the canvas may look at it); without a picture, or while
 * it loads, the given tone, faded in once known.
 */
function Ambient({ image, tone }: { image: string | null; tone: string }) {
  const [, setRead] = useState(0);
  const known = image ? tones.get(image) : tone;
  useEffect(() => {
    if (!image || tones.has(image)) return;
    let current = true;
    readTone(image)
      .catch(() => null)
      .then((read) => {
        tones.set(image, read);
        if (current) setRead((n) => n + 1);
      });
    return () => {
      current = false;
    };
  }, [image]);
  const shown = known === undefined ? undefined : (known ?? tone);
  // The top bar, outside this page, takes the same colour once the page scrolls under it.
  useEffect(() => {
    if (!shown) return;
    const root = document.documentElement.style;
    root.setProperty("--page-tone", shown);
    return () => {
      root.removeProperty("--page-tone");
    };
  }, [shown]);
  return (
    <div
      aria-hidden="true"
      data-ready={shown ? "" : undefined}
      style={shown ? ({ "--ambient": shown } as CSSProperties) : undefined}
      className="ambient pointer-events-none absolute inset-x-0 top-0 -z-10 h-[460px] opacity-0 transition-opacity duration-500 data-ready:opacity-100 motion-reduce:transition-none"
    />
  );
}

/**
 * The top of a playlist, a category, a genre or an artist: its picture, what it is, its name and
 * how many tracks, on its colour. `title` replaces the plain heading (a playlist renamed in
 * place); `corner` holds its menu.
 */
export function CollectionHeader({
  art,
  kind,
  name,
  title,
  detail,
  image,
  tone,
  corner,
}: {
  art: ReactNode;
  kind: string;
  name: string;
  title?: ReactNode;
  detail: string;
  image: string | null;
  tone: string;
  corner?: ReactNode;
}) {
  return (
    <>
      <Ambient image={image} tone={tone} />
      <div className="relative flex flex-wrap items-end gap-8">
        {corner}
        {art}
        <div
          className={`flex min-w-0 flex-[1_1_320px] flex-col gap-2 pb-1 ${corner ? "sm:pr-12" : ""}`}
        >
          <span className="text-sm leading-5 text-text-2">{kind}</span>
          {title ?? <h1 className={collectionTitle}>{name}</h1>}
          <p className="m-0 text-sm leading-5 text-text-2">{detail}</p>
        </div>
      </div>
    </>
  );
}

export const collectionTitle =
  "m-0 text-[32px] leading-10 font-medium [overflow-wrap:anywhere] md:text-[40px] md:leading-[48px]";
