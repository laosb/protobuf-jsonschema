import { describe, it, expect } from "vitest";
import compile from "../index.js";
import { createRequire } from "module";
import { fileURLToPath } from "url";
import { dirname } from "path";

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

describe("protobuf-jsonschema", function () {
  it("should generate a json schema for all messages", function () {
    expect(compile(__dirname + "/test.proto")).toEqual(require("./test.json"));
  });

  it("should generate a json schema for a single message", function () {
    const defs = require("./test.json").definitions;
    expect(compile(__dirname + "/test.proto", "Parent")).toEqual({
      definitions: {
        Parent: defs.Parent,
        "Parent.Child": defs["Parent.Child"],
      },
    });
  });
});
