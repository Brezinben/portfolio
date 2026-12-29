import { eslintCompatPlugin } from "@oxlint/plugins";

import { maxLinesPerCommentBlockRule } from "./rules/max-lines-per-comment-block.ts";
import { noBooleanFlagParameterRule } from "./rules/no-boolean-flag-parameter.ts";

export default eslintCompatPlugin({
  meta: { name: "portfolio" },
  rules: {
    "max-lines-per-comment-block": maxLinesPerCommentBlockRule,
    "no-boolean-flag-parameter": noBooleanFlagParameterRule,
  },
});
