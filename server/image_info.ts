import type { Redis } from "./redis.ts";
import { loadCached, requestPart } from "./remote_files.ts";


type ImageSize = {
  type: string;
  width?: number;
  height?: number;
};

export type ImageInfo = Partial<ImageSize> & {
  // False if the image could not be loaded.
  ok: boolean;
  bytes?: number;
};

const CACHE_SECONDS = 24 * 60 * 60;
const MOST_BYTES = 256 * 1024;

const MOST_WHATSAPP_BYTES = 600 * 1024;
const SMALLEST_SIDE = 200;

/**
 * Loads the size and type of an image. WhatsApp and Facebook only show an image the first
 * time that a link is shared if the page states them.
 */
export async function loadImageInfo(redis: Redis, url: string): Promise<ImageInfo> {
  return loadCached<ImageInfo>(redis, `img:${url}`, CACHE_SECONDS, { ok: false }, async () => {
    const hasSize = (bytes: Buffer) => readImageSize(bytes)?.width !== undefined;
    const { response, bytes } = await requestPart(url, "image/*", MOST_BYTES, hasSize);

    if (!response.ok) {
      throw new Error(`The image answered with status ${response.status}.`);
    }

    return {
      ok: true,
      type: response.headers.get("content-type")?.split(";")[0].trim() || undefined,
      bytes: Number(response.headers.get("content-length")) || undefined,
      ...readImageSize(bytes),
    };
  });
}

/**
 * Reads the size from the start of a PNG, GIF, WebP or JPEG file.
 */
export function readImageSize(bytes: Buffer): ImageSize | null {
  const readText = (start: number, end: number) => bytes.toString("latin1", start, end);

  if (bytes.length >= 24 && readText(1, 4) === "PNG") {
    return { type: "image/png", width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }

  if (bytes.length >= 10 && readText(0, 3) === "GIF") {
    return { type: "image/gif", width: bytes.readUInt16LE(6), height: bytes.readUInt16LE(8) };
  }

  if (bytes.length >= 30 && readText(0, 4) === "RIFF" && readText(8, 12) === "WEBP") {
    return { type: "image/webp", ...readWebpSize(bytes, readText(12, 16)) };
  }

  if (bytes.length >= 4 && bytes.readUInt16BE(0) === 0xffd8) {
    return { type: "image/jpeg", ...readJpegSize(bytes) };
  }

  return null;
}

function readWebpSize(bytes: Buffer, format: string) {
  switch (format) {
    case "VP8 ":
      return {
        width: bytes.readUInt16LE(26) & 0x3fff,
        height: bytes.readUInt16LE(28) & 0x3fff,
      };
    case "VP8L": {
      const sides = bytes.readUInt32LE(21);
      return { width: (sides & 0x3fff) + 1, height: ((sides >>> 14) & 0x3fff) + 1 };
    }
    case "VP8X":
      return { width: bytes.readUIntLE(24, 3) + 1, height: bytes.readUIntLE(27, 3) + 1 };
  }
}

function readJpegSize(bytes: Buffer) {
  let position = 2;

  while (position + 9 < bytes.length && bytes[position] === 0xff) {
    const marker = bytes[position + 1];

    // A frame starts with one of these markers, except for three with another meaning.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return {
        width: bytes.readUInt16BE(position + 7),
        height: bytes.readUInt16BE(position + 5),
      };
    }

    position += 2 + bytes.readUInt16BE(position + 2);
  }
}

/**
 * Explains why some apps may not show an image, or returns null if they should.
 */
export function describeImageProblem({ ok, type, width, height, bytes }: ImageInfo) {
  if (!ok) {
    return "The image cannot be loaded, so apps will not show it.";
  }

  if (type !== undefined && !/^image\/(jpeg|png|gif|webp)$/.test(type)) {
    return `Many apps do not show ${type} files. Use a JPEG or PNG.`;
  }

  if (bytes !== undefined && bytes > MOST_WHATSAPP_BYTES) {
    return `WhatsApp skips images over 600 KB, and this one has ${Math.round(bytes / 1024)} KB.`;
  }

  if (width && height && Math.min(width, height) < SMALLEST_SIDE) {
    return `The image is only ${width} × ${height}. Most apps want at least 300 pixels.`;
  }

  return null;
}
