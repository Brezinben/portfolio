// bun faille/assemble.ts : écrit faille/index.html, avec les scripts mis en ligne.
const read = (name: string) => Bun.file(`${import.meta.dir}/${name}`).text();
const [shell, common, body] = await Promise.all([
  read("gabarit.html"),
  read("commun.js"),
  read("faille.js"),
]);
await Bun.write(
  `${import.meta.dir}/index.html`,
  shell.replace("/*COMMUN*/", () => common).replace("/*PAGE*/", () => body),
);
