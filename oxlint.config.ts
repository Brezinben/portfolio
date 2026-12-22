import cloudflare from "@cloudflare/oxlint-config";
import { defineConfig } from "oxlint";

export default defineConfig({
  extends: [cloudflare],
  plugins: ["eslint", "typescript", "jest", "unicorn", "oxc", "promise", "import"],
  jsPlugins: [
    "@stylistic/eslint-plugin",
    { name: "landmines-structure", specifier: "@interfere/landmines/structure" },
    { name: "landmines-testing", specifier: "@interfere/landmines/testing" },
    { name: "portfolio", specifier: "./tools/oxlint/portfolio/index.ts" },
  ],
  env: { browser: true, es2024: true },
  // Le contrôle de types a son étape à part, tsc, dans .config/hk.pkl.
  options: { typeAware: true, typeCheck: false },
  categories: {
    correctness: "error",
    perf: "error",
    style: "error",
    suspicious: "error",
    pedantic: "warn",
  },
  rules: {
    "landmines-structure/package-exports": "error",
    "landmines-testing/no-fixed-sleep": "error",
    "landmines-testing/no-flake-masking": "error",
    "landmines-testing/no-unsignaled-poll": "error",
    "landmines-testing/strict-msw": "error",
    "portfolio/max-lines-per-comment-block": "error",
    "portfolio/no-boolean-flag-parameter": "error",
    // La cible ES2024 n'a pas les helpers d'itérateur que la règle propose.
    "quality/no-array-filter-map": "off",
    "quality/no-known-value-widening": "error",
    "quality/no-object-parameters": "error",
    // « instanceof » rétrécit un nœud du DOM sans assertion de type : le preset interdit l'assertion.
    "@nkzw/no-instanceof": "off",
    // Le preset charge le plugin vitest, dont les catégories activent ces règles. Les tests
    // tournent sous Bun et Playwright.
    "vitest/consistent-test-filename": "off",
    "vitest/no-import-node-test": "off",
    "vitest/require-hook": "off",
    // @stylistic/padding-line-between-statements porte déjà l'espacement de la maison.
    "jest/padding-around-all": "off",
    "jest/padding-around-expect-groups": "off",
    "vitest/padding-around-all": "off",
    "vitest/padding-around-expect-groups": "off",
    "@stylistic/line-comment-position": "error",
    "@stylistic/lines-around-comment": [
      "error",
      {
        beforeBlockComment: true,
        beforeLineComment: false,
        afterBlockComment: false,
        afterLineComment: false,
        allowBlockStart: true,
        allowBlockEnd: true,
        allowObjectStart: true,
        allowObjectEnd: true,
        allowArrayStart: true,
        allowArrayEnd: true,
        allowClassStart: true,
        allowClassEnd: true,
        allowEnumStart: true,
        allowEnumEnd: true,
        allowInterfaceStart: true,
        allowInterfaceEnd: true,
        allowModuleStart: true,
        allowModuleEnd: true,
        allowTypeStart: true,
        allowTypeEnd: true,
        ignorePattern: String.raw`^\s*(eslint|oxlint|prettier|oxfmt|@ts-)`,
      },
    ],
    "@stylistic/padding-line-between-statements": [
      "error",
      { blankLine: "always", prev: "*", next: "if" },
      { blankLine: "always", prev: "*", next: "return" },
      { blankLine: "always", prev: "*", next: ["class", "function"] },
      { blankLine: "always", prev: ["class", "function"], next: "*" },
      { blankLine: "always", prev: "*", next: "break" },
      { blankLine: "always", prev: "*", next: "throw" },
      { blankLine: "always", prev: ["const", "let", "var"], next: "*" },
      { blankLine: "any", prev: ["const", "let", "var"], next: ["const", "let", "var"] },
      { blankLine: "never", prev: "singleline-const", next: "singleline-const" },
    ],
    "@stylistic/spaced-comment": [
      "error",
      "always",
      { markers: ["/"], exceptions: ["-", "+", "*"] },
    ],
    // Une fonction porte ses accolades et son return, rappel d'une ligne compris. La forme
    // courte faisait lire deux styles dans un même fichier, et l'objet qu'elle rend demande
    // une paire de parenthèses qu'on retire par erreur : l'objet devient alors un bloc.
    "arrow-body-style": ["error", "always"],
    "capitalized-comments": ["error", "always", { ignoreConsecutiveComments: true }],
    complexity: "error",
    "default-case": "error",
    "no-cond-assign": ["error", "always"],
    "no-console": "error",
    "no-use-before-define": "error",
    // Le preset ne refuse que « @nocommit » : un TODO doit aussi échouer.
    "no-warning-comments": "error",
    "unicorn/prefer-top-level-await": "error",
    // Les helpers sont des fléchées : la règle refuse seulement « const f = function ».
    "func-style": ["error", "declaration", { allowArrowFunctions: true }],
    // « !!valeur » se lit comme une conversion en booléen ; les autres conversions implicites
    // cachent l'intention.
    "no-implicit-coercion": ["error", { boolean: false }],
    // Un tiret bas en tête marque un paramètre ou une variable gardés exprès.
    "no-unused-vars": ["error", { varsIgnorePattern: "^_", argsIgnorePattern: "^_" }],
    // Import/no-duplicates couvre ce cas, et accepte un « import type » à part du même module.
    "no-duplicate-imports": "off",
    "import/no-webpack-loader-syntax": "error",
    // Un index qui réexporte un dossier cache où vit le code.
    "oxc/no-barrel-file": "error",
    "promise/catch-or-return": "error",
    // Les deux formes de méthode conviennent ; la règle n'en choisit qu'une.
    "typescript/method-signature-style": "off",
    "typescript/no-explicit-any": "error",
    "typescript/no-non-null-assertion": "error",
    "typescript/strict-boolean-expressions": [
      "error",
      { allowNullableBoolean: true, allowNullableString: true },
    ],
    "import/no-cycle": "error",
    "max-statements": ["error", 20],
    // Elle signale chaque littéral, 0, 1 et les index de tableau compris.
    "no-magic-numbers": "off",
    // Elle interdit l'opérateur ternaire.
    "no-ternary": "off",
    // Les exports nommés sont la convention : ces règles poussent vers l'export par défaut.
    "import/no-named-export": "off",
    "import/prefer-default-export": "off",
    // Chaque export reste à sa définition : ces règles les veulent groupés ou en fin de fichier.
    "import/group-exports": "off",
    "import/exports-last": "off",
    // Elle signale les noms courts, lisibles dans une petite portée : i, x, e.
    "id-length": "off",
    // Elle exige une seule déclaration par portée, ce qui mélange des lignes sans rapport.
    "eslint/one-var": "off",
    // Les imports de type en ligne sont la forme courante ; un override plus bas impose l'autre.
    "import/consistent-type-specifier-style": "off",
    // Le formateur décide de la casse des littéraux numériques.
    "unicorn/number-literal-case": "off",
    // Attendre dans une boucle est souvent voulu : appels en séquence, effets dans l'ordre.
    "no-await-in-loop": "off",
    // Un tiret bas en tête est une convention de nommage, pas un défaut.
    "no-underscore-dangle": "off",
    // Un if/else se lit souvent mieux que le ternaire que la règle demande.
    "unicorn/prefer-ternary": "off",
    // « type » et « interface » conviennent ; la règle n'en choisit qu'un.
    "typescript/consistent-type-definitions": "off",
    // La règle trie par le premier nom importé, et disperse les groupes d'imports.
    "sort-imports": "off",
    // Les API du DOM prennent et rendent null.
    "unicorn/no-null": "off",
    // Les types du DOM sont mutables : presque aucun paramètre n'est readonly en profondeur.
    "typescript/prefer-readonly-parameter-types": "off",
    eqeqeq: "error",
    "require-await": "error",
    "import/no-nodejs-modules": "error",
    "typescript/no-confusing-void-expression": "error",
    "typescript/prefer-nullish-coalescing": "error",
    "typescript/switch-exhaustiveness-check": "error",
    "unicorn/no-negated-condition": "error",
    // Les dessins de la page n'emploient que des glyphes d'un seul point de code : un point
    // de code y vaut une case, et le découpage par graphème n'apporterait rien.
    "typescript/no-misused-spread": "off",
    // L'ordre des déclarations suit leurs dépendances : une constante lit souvent celle du dessus.
    "sort-vars": "off",
    // Elle contredit consistent-return et init-declarations, qui exigent un « undefined » explicite.
    "unicorn/no-useless-undefined": "off",
    // Max-statements et complexity bornent déjà la taille d'une fonction.
    "max-lines-per-function": "off",
    // Le découpage en fichiers suit les contextes de CONTEXT-MAP.md, pas un compte de lignes.
    "max-lines": "off",
    // Le point d'entrée compose toutes les tranches de la coquille : il les importe toutes.
    "import/max-dependencies": "off",
    // Elle compte aussi les conditions des rappels (filter, page.evaluate), pas seulement le test.
    "jest/no-conditional-in-test": "off",
    // Un rappel async qui rend une promesse sous condition l'attend : sinon require-await et
    // await-thenable se contredisent sur Promise.all.
    "typescript/return-await": ["error", "always"],
    // ParseFloat lit les longueurs CSS (« 12px ») : Number y rend NaN.
    "unicorn/prefer-number-coercion": "off",
    // Un Element hors HTML et un Locator de Playwright n'ont pas de dataset.
    "unicorn/prefer-dom-node-dataset": "off",
    // Un tableau de cas lu par it.each cache le scénario que chaque test raconte.
    "jest/prefer-each": "off",
    // Bun test n'a pas besoin d'un hook pour préparer l'état au niveau du module.
    "jest/require-hook": "off",
    // Les tests vivent sous tests/, et Playwright nomme ses fichiers *.spec.ts.
    "landmines-structure/test-file-names": "off",
    "landmines-structure/colocated-tests": "off",
    // Elle ne prend pas de liste d'exceptions, et refuse les bouchons légitimes des tests :
    // localStorage, document.hidden, navigator.clipboard et route.fulfill de Playwright.
    "landmines-testing/no-test-doubles": "off",
    // Landmines ne voit pas la pause fixe de Playwright.
    "no-restricted-properties": [
      "error",
      {
        object: "page",
        property: "waitForTimeout",
        message: "Await a locator assertion or an event, not a fixed delay.",
      },
    ],
  },
  ignorePatterns: [
    ".agents/**",
    ".claude/**",
    "dist*/**",
    ".versions/**",
    "node_modules/**",
    "playwright-report/**",
    "src/vendor/**",
    "docs/mascotte/**",
    "test-results/**",
  ],
  overrides: [
    // Les overrides du preset passent après « rules » : ces règles se redéclarent ici.
    {
      files: ["**/*.ts"],
      rules: {
        // « it » de node:test rend une promesse que le lanceur attend lui-même.
        "typescript/no-floating-promises": [
          "error",
          {
            allowForKnownSafeCalls: [
              { from: "package", package: "node:test", name: ["describe", "it", "test"] },
            ],
          },
        ],
      },
    },
    {
      // Le preset les coupe dans les tests ; un test ment aussi bien avec un « any ».
      files: ["**/*.{test,spec}.ts"],
      rules: {
        "typescript/no-explicit-any": "error",
        "typescript/no-non-null-assertion": "error",
        "typescript/no-unsafe-argument": "error",
        "typescript/no-unsafe-assignment": "error",
        "typescript/no-unsafe-member-access": "error",
        "typescript/only-throw-error": "error",
        "typescript/unbound-method": "error",
      },
    },
    {
      // Chaque commentaire précède sa règle, et « prev » se lit avant « next ».
      files: ["oxlint.config.ts"],
      rules: {
        "sort-keys": "off",
      },
    },
    {
      files: ["tests/unit/**"],
      rules: {
        "jest/consistent-test-it": ["error", { fn: "it" }],
      },
    },
    {
      files: ["src/terminal/shell.ts"],
      rules: {
        "import/consistent-type-specifier-style": ["error", "prefer-top-level"],
      },
    },
    {
      files: ["tests/**", "tools/**"],
      env: {
        node: true,
      },
      rules: {
        // Les tests et les outils tournent sous Bun ou Node : « node:fs » et « node:path » y sont normaux.
        "import/no-nodejs-modules": "off",
        // Un outil en ligne de commande parle sur la console.
        "no-console": "off",
      },
    },
    {
      files: ["tests/**"],
      rules: {
        // Un scénario de test se lit d'un bloc : le découper disperserait ses étapes.
        "max-statements": "off",
      },
    },
    {
      // Base de départ : ces fichiers prouvent une absence sur une durée (rien ne part, rien ne
      // bouge), sans événement à attendre. Retirer un fichier dès qu'il n'a plus de pause fixe.
      files: [
        "tests/browser/boot.spec.ts",
        "tests/browser/durcissement.spec.ts",
        "tests/browser/eggs.spec.ts",
        "tests/browser/erreur.spec.ts",
        "tests/browser/mascotte.spec.ts",
        "tests/browser/radio.spec.ts",
      ],
      rules: {
        "no-restricted-properties": "off",
      },
    },
  ],
});
