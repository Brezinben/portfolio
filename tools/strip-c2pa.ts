// L'outil du designer ajoute à chaque PNG un chunk de provenance C2PA (« caBX ») de 5758
// octets, réécrit à chaque export. C'est plus que les pixels sur la plupart des feuilles, et
// le budget de poids compare des tailles de fichier : sans ce retrait, il ne mesure rien.
//
//     bun tools/strip-c2pa.ts src/assets/sprites/cube/*.png
//
// Ne garde que les chunks dont le rendu dépend. Relancer sur un fichier déjà propre ne
// change rien.

import { readFile, writeFile } from "node:fs/promises";

const KEPT = new Set(["IDAT", "IEND", "IHDR", "PLTE", "tRNS"]),
  // Les huit octets que la spécification PNG place en tête de tout fichier. Même constante
  // que « PNG_SIGNATURE » dans build.ts, donc écrite dans la même base.
  SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  HEADER = 8,
  // Longueur sur 4 octets, type sur 4, puis les données, puis 4 octets de CRC.
  AROUND = 12,
  strip = (bytes: Buffer) => {
    if (!bytes.subarray(0, HEADER).equals(SIGNATURE)) {
      throw new Error("ce fichier n'est pas un PNG");
    }

    const kept: Array<Buffer> = [bytes.subarray(0, HEADER)];
    let at = HEADER,
      dropped = 0;

    while (at < bytes.length) {
      const length = bytes.readUInt32BE(at),
        type = bytes.subarray(at + 4, at + 8).toString("latin1"),
        whole = bytes.subarray(at, at + AROUND + length);

      if (KEPT.has(type)) {
        kept.push(whole);
      } else {
        dropped += whole.length;
      }

      at += AROUND + length;

      if (type === "IEND") {
        break;
      }
    }

    return { bytes: Buffer.concat(kept), dropped };
  },
  files = process.argv.slice(2);

if (files.length === 0) {
  throw new Error("aucun fichier : passez les PNG a nettoyer en arguments");
}

const dropped = await Promise.all(
    files.map(async (file) => {
      const stripped = strip(await readFile(file));

      if (stripped.dropped > 0) {
        await writeFile(file, stripped.bytes);
      }

      return stripped.dropped;
    }),
  ),
  total = dropped.reduce((sum, bytes) => {
    return sum + bytes;
  }, 0);

console.log(`${files.length} fichiers lus, ${Math.round(total / 102.4) / 10} Ko retires`);
