import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { it } from "node:test";
import { readdir } from "node:fs/promises";
import { relative } from "node:path";

const OUTPUT = fileURLToPath(
    new URL(`../../${process.env.PORTFOLIO_DIST ?? "dist.test"}/`, import.meta.url),
  ),
  walk = async (directory: string): Promise<Array<string>> => {
    const entries = await readdir(directory, { withFileTypes: true }),
      found = await Promise.all(
        entries.map(async (entry) => {
          const full = `${directory}/${entry.name}`;

          return entry.isDirectory() ? await walk(full) : [full];
        }),
      );

    return found.flat();
  },
  // Un dossier vide n'apparaît pas dans walk(), qui ne rend que des fichiers.
  emptyDirs = async (directory: string): Promise<Array<string>> => {
    const entries = await readdir(directory, { withFileTypes: true }),
      found = await Promise.all(
        entries
          .filter((entry) => {
            return entry.isDirectory();
          })
          .map(async (entry) => {
            const full = `${directory}/${entry.name}`,
              inside = await readdir(full);

            return inside.length === 0 ? [full] : await emptyDirs(full);
          }),
      );

    return found.flat();
  };

// Le bundle absorbe les modules : aucune source ne doit atteindre l'artefact. Une liste
// de noms ne le garantissait pas — un renommage a suffi pour publier 23 Ko de TypeScript.
it("should publish no source file in the artefact", async () => {
  const files = await walk(OUTPUT).catch(() => {
    return [];
  });

  assert.notEqual(files.length, 0, "the artefact must be built before this test");

  const sources = files
    .filter((file) => {
      return file.endsWith(".ts") || file.endsWith(".map");
    })
    .map((file) => {
      return relative(OUTPUT, file);
    });

  assert.deepEqual(sources, [], "a source file was copied instead of being bundled");
});

// Le filtre de copie s'applique aussi aux dossiers, et un dossier n'a pas d'extension : un
// dossier qui ne porte que du TypeScript était créé puis vidé de ses enfants, et publié
// vide. Le test des sources ne le voyait pas, puisqu'il ne liste que des fichiers.
it("should publish no empty directory in the artefact", async () => {
  const files = await walk(OUTPUT).catch(() => {
    return [];
  });

  assert.notEqual(files.length, 0, "the artefact must be built before this test");

  const found = await emptyDirs(OUTPUT),
    empty = found.map((directory) => {
      return relative(OUTPUT, directory);
    });

  assert.deepEqual(empty, [], "a source directory was created then emptied");
});

// Les CONTEXT.md ont été publiés une fois : ils ne portent pas l'extension que le test des
// sources filtre, et leur présence empêchait en plus l'élagage de retirer le dossier qui ne
// contenait qu'eux. Un artefact ne sert que ce qu'un visiteur demande.
it("should publish no repository documentation", async () => {
  const files = await walk(OUTPUT).catch(() => {
    return [];
  });

  assert.notEqual(files.length, 0, "the artefact must be built before this test");

  const docs = files
    .filter((file) => {
      return file.endsWith(".md");
    })
    .map((file) => {
      return relative(OUTPUT, file);
    });

  assert.deepEqual(docs, [], "repository documentation was copied into the artefact");
});
