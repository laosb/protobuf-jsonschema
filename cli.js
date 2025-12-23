#!/usr/bin/env node

import { Command } from "commander";
import compile from "./index.js";
import yaml from "js-yaml";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const pkg = require("./package.json");

const program = new Command();

program
  .version(pkg.version)
  .arguments("<file> [model]")
  .option("-f, --format [format]", "output format: json or yaml [json]", "json")
  .action((file, model) => {
    const format = program.opts().format || "json";
    const result = compile(file, model);

    if (format === "json")
      process.stdout.write(JSON.stringify(result, false, 2) + "\n");
    else if (format === "yaml")
      process.stdout.write(yaml.dump(result, { noRefs: true }));
  })
  .parse(process.argv);
