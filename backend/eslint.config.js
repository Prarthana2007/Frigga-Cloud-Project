const tsParser=require("@typescript-eslint/parser");
module.exports=[{files:["**/*.ts"],languageOptions:{parser:tsParser,parserOptions:{ecmaVersion:"latest",sourceType:"module"}},rules:{}}];
