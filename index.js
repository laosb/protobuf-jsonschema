import parseSchema from "protocol-buffers-schema";
import primitive from "./types.js";
import fs from "fs";
import path from "path";

class Compiler {
  constructor(filename) {
    this.messages = {};
    this.enums = {};
    this.schema = this.open(filename);
  }

  open(filename) {
    if (!/\.proto$/i.test(filename) && !fs.existsSync(filename)) {
      filename += ".proto";
    }

    const schema = parseSchema(fs.readFileSync(filename, "utf-8"));
    this.visit(schema, schema.package || "");

    schema.imports.forEach((i) => {
      this.open(path.resolve(path.dirname(filename), i));
    });

    return schema;
  }

  /**
   * Visits a schema in the tree, and assigns messages and enums to the lookup tables.
   */
  visit(schema, prefix) {
    if (schema.enums) {
      schema.enums.forEach((e) => {
        e.id = prefix + (prefix ? "." : "") + (e.id || e.name);
        this.enums[e.id] = e;
        this.visit(e, e.id);
      });
    }

    if (schema.messages) {
      schema.messages.forEach((m) => {
        m.id = prefix + (prefix ? "." : "") + (m.id || m.name);
        this.messages[m.id] = m;
        this.visit(m, m.id);
      });
    }
  }

  /**
   * Top level compile method. If a type name is provided,
   * compiles just that type and its dependencies. Otherwise,
   * compiles all types in the file.
   */
  compile(type) {
    this.root = {
      definitions: {},
      used: {},
    };

    if (type) {
      this.resolve(type, "");
    } else {
      this.schema.messages.forEach((message) => {
        this.resolve(message.id, "");
      });

      this.schema.enums.forEach((e) => {
        this.resolve(e.id, "");
      });
    }

    delete this.root.used;
    return this.root;
  }

  /**
   * Resolves a type name at the given path in the schema tree.
   * Returns a compiled JSON schema.
   */
  resolve(type, from, base, key) {
    if (primitive[type]) return primitive[type];

    const lookup = from.split(".");
    for (let i = lookup.length; i >= 0; i--) {
      const id = lookup.slice(0, i).concat(type).join(".");

      // If this type was used before, move it from inline to a reusable definition
      if (this.root.used[id] && !this.root.definitions[id]) {
        const k = this.root.used[id];
        this.root.definitions[id] = k[0][k[1]];
        k[0][k[1]] = { $ref: "#/definitions/" + id };
      }

      // If already defined, reuse
      if (this.root.definitions[id]) return { $ref: "#/definitions/" + id };

      // Compile the message or enum
      let res;
      if (this.messages[id]) res = this.compileMessage(this.messages[id]);

      if (this.enums[id]) res = this.compileEnum(this.enums[id]);

      if (res) {
        // If used, or at the root level, make a definition
        if (this.root.used[id] || !base) {
          this.root.definitions[id] = res;
          res = { $ref: "#/definitions/" + id };
        }

        // Mark as used if not an Enum
        if (base && !this.root.used[id] && !this.enums[id])
          this.root.used[id] = [base, key];

        return res;
      }
    }

    throw new Error("Could not resolve " + type);
  }

  /**
   * Compiles and assigns a type
   */
  build(type, from, base, key) {
    const res = this.resolve(type, from, base, key);
    if (base) base[key] = res;
  }

  /**
   * Compiles a protobuf enum to JSON schema
   */
  compileEnum(enumType) {
    const res = {
      title: enumType.name,
      type: "string",
      enum: Object.keys(enumType.values),
    };

    return res;
  }

  /**
   * Compiles a protobuf message to JSON schema
   */
  compileMessage(message) {
    const res = {
      title: message.name,
      type: "object",
      properties: {},
      required: [],
    };

    message.fields.forEach((field) => {
      if (field.map) {
        if (field.map.from !== "string")
          throw new Error(
            "Can only use strings as map keys at " +
              message.id +
              "." +
              field.name,
          );

        const f = (res.properties[field.name] = {
          type: "object",
          additionalProperties: null,
        });

        this.build(field.map.to, message.id, f, "additionalProperties");
      } else {
        if (field.repeated) {
          const f = (res.properties[field.name] = {
            type: "array",
            items: null,
          });

          this.build(field.type, message.id, f, "items");
        } else {
          this.build(field.type, message.id, res.properties, field.name);
        }
      }

      if (field.required) res.required.push(field.name);
    });

    if (res.required.length === 0) delete res.required;

    return res;
  }
}

export default function compile(filename, model) {
  const compiler = new Compiler(filename);
  return compiler.compile(model);
}

export { Compiler };
