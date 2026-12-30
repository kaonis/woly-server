import { copyFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import openapiTS, { astToString } from 'openapi-typescript';
import ts from 'typescript';

const packageRoot = fileURLToPath(new URL('../', import.meta.url));
const runtimeRoot = join(packageRoot, 'scripts', 'compat-runtime');
const generatedHeader = '// Generated from the OpenAPI spec. Do not edit.\n';
const methods = new Set(['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace']);
const requestFields = new Map([
  ['path', 'path'],
  ['query', 'query'],
  ['header', 'headers'],
]);

const literal = JSON.stringify;

function identifier(value) {
  if (!/^[A-Za-z_$][\w$]*$/.test(value)) {
    throw new Error(`Invalid generated identifier: ${value}`);
  }
  return value;
}

function pascalCase(value) {
  const words = value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
    .match(/[a-z0-9]+/gi);
  return (words ?? []).map((word) => word[0].toUpperCase() + word.slice(1).toLowerCase()).join('');
}

function camelCase(value) {
  const name = pascalCase(value);
  return identifier(name.charAt(0).toLowerCase() + name.slice(1));
}

function resolve(spec, entry) {
  if (!entry.$ref) return entry;
  if (!entry.$ref.startsWith('#/')) throw new Error(`Expected local reference: ${entry.$ref}`);
  return entry.$ref
    .slice(2)
    .split('/')
    .map((key) => key.replaceAll('~1', '/').replaceAll('~0', '~'))
    .reduce((object, key) => object[key], spec);
}

function formatMethod(name, method, path, operation, pathItem, spec) {
  const operationType = `paths[${literal(path)}][${literal(method)}]`;
  const parameters = new Map();
  for (const entry of [...(pathItem.parameters ?? []), ...(operation.parameters ?? [])]) {
    const parameter = resolve(spec, entry);
    parameters.set(`${parameter.in}:${parameter.name}`, parameter);
  }

  const args = [];
  const fields = [`method: ${literal(method.toUpperCase())}`, `url: ${literal(path)}`];
  const groupedFields = new Map();
  for (const parameter of parameters.values()) {
    const { in: location, name: key, required, schema } = parameter;
    const field = requestFields.get(location);
    if (!field) throw new Error(`Unsupported parameter location: ${location}`);
    const localName = camelCase(key);
    const group = `NonNullable<${operationType}["parameters"][${literal(location)}]>`;
    const type = `Required<${group}>[${literal(key)}]`;
    const defaultValue = schema?.default;
    const defaultCode = defaultValue === undefined ? '' : ` = ${literal(defaultValue)}`;
    const optional = required || defaultCode ? '' : '?';
    args.push({ required, code: `${localName}${optional}: ${type}${defaultCode}` });
    if (!groupedFields.has(field)) groupedFields.set(field, []);
    groupedFields.get(field).push(`[${literal(key)}]: ${localName}`);
  }
  for (const [field, entries] of groupedFields) fields.push(`${field}: { ${entries.join(', ')} }`);

  if (operation.requestBody) {
    const requestBody = resolve(spec, operation.requestBody);
    const mediaTypes = Object.keys(requestBody.content);
    if (mediaTypes.length !== 1 || mediaTypes[0] !== 'application/json') {
      throw new Error(`Expected a JSON request body for ${method.toUpperCase()} ${path}`);
    }
    const type = `NonNullable<${operationType}["requestBody"]>["content"]["application/json"]`;
    args.push({
      required: requestBody.required,
      code: `requestBody${requestBody.required ? '' : '?'}: ${type}`,
    });
    fields.push('body: requestBody', 'mediaType: "application/json"');
  }

  const responses = Object.entries(operation.responses).map(([code, entry]) => [
    code,
    resolve(spec, entry),
  ]);
  const resultTypes = new Set();
  const errors = [];
  for (const [code, response] of responses) {
    if (/^2\d\d$/.test(code)) {
      if (response.content?.['application/json']?.schema) {
        resultTypes.add(`${operationType}["responses"][${code}]["content"]["application/json"]`);
      } else if (response.content) {
        throw new Error(`Expected a JSON response for ${method.toUpperCase()} ${path}`);
      }
    } else if (/^\d{3}$/.test(code)) {
      errors.push(`${code}: ${literal(response.description)}`);
    }
  }
  if (errors.length) fields.push(`errors: { ${errors.join(', ')} }`);

  // Required arguments precede optional ones, preserving OpenAPI order within each group.
  args.sort((left, right) => Number(Boolean(right.required)) - Number(Boolean(left.required)));
  const signature = args.map(({ code }) => code).join(', ');
  const result = [...resultTypes].join(' | ') || 'any';
  const description = [operation.summary, operation.description]
    .filter(Boolean)
    .join('\n')
    .replaceAll('*/', '* /')
    .split('\n')
    .map((line) => `   * ${line}`.trimEnd())
    .join('\n');
  return `  /**\n${description}\n   */\n  public static ${name}(${signature}): CancelablePromise<${result}> {\n    return request(OpenAPI, {\n      ${fields.join(',\n      ')},\n    });\n  }`;
}

function serviceSources(spec) {
  const services = new Map();
  for (const [path, pathItem] of Object.entries(spec.paths)) {
    for (const [method, operation] of Object.entries(pathItem)) {
      if (!methods.has(method)) continue;
      const baseName = camelCase(
        operation.operationId ?? method + pascalCase(path.replace(/\{[^}]*\}/g, '')),
      );
      for (const tag of operation.tags ?? ['Default']) {
        const name = identifier(pascalCase(tag) + 'Service');
        if (!services.has(name)) services.set(name, new Map());
        const members = services.get(name);
        let member = baseName;
        for (let suffix = 1; members.has(member); suffix += 1) member = baseName + suffix;
        members.set(member, formatMethod(member, method, path, operation, pathItem, spec));
      }
    }
  }
  return services;
}

function preserveOpenObject(schema) {
  // Existing telemetry models accept arbitrary keys for unspecified object properties.
  if (
    schema.type === 'object' &&
    !schema.properties &&
    schema.additionalProperties === undefined &&
    !schema.allOf &&
    !schema.anyOf &&
    !schema.oneOf
  ) {
    return ts.factory.createTypeReferenceNode('Record', [
      ts.factory.createKeywordTypeNode(ts.SyntaxKind.StringKeyword),
      ts.factory.createKeywordTypeNode(ts.SyntaxKind.AnyKeyword),
    ]);
  }
}

async function generate(name) {
  const input = join(packageRoot, 'openapi', name + '.json');
  const spec = JSON.parse(await readFile(input, 'utf8'));
  const output = join(packageRoot, 'src', 'generated', name);
  const schema = astToString(
    await openapiTS(spec, { defaultNonNullable: false, transform: preserveOpenObject }),
  );
  const services = serviceSources(spec);
  const modelNames = Object.keys(spec.components?.schemas ?? {}).sort();
  const modelExports = modelNames.map(
    (model) => `export type ${identifier(model)} = components["schemas"][${literal(model)}];`,
  );
  const serviceExports = [...services.keys()]
    .sort()
    .map((service) => `export { ${service} } from './services/${service}';`);
  const barrel = [
    "import type { components } from './schema';",
    "export { ApiError } from './core/ApiError';",
    "export { CancelablePromise, CancelError } from './core/CancelablePromise';",
    "export { OpenAPI } from './core/OpenAPI';",
    "export type { OpenAPIConfig } from './core/OpenAPI';",
    ...modelExports,
    ...serviceExports,
  ].join('\n');

  await rm(output, { recursive: true, force: true });
  await mkdir(join(output, 'core'), { recursive: true });
  await mkdir(join(output, 'services'), { recursive: true });
  for (const template of await readdir(runtimeRoot)) {
    const filename = template.replace(/\.txt$/, '');
    const destination = join(output, 'core', filename);
    if (filename === 'OpenAPI.ts') {
      const content = await readFile(join(runtimeRoot, template), 'utf8');
      await writeFile(
        destination,
        generatedHeader +
          content.replace(/\{\{(BASE|VERSION)\}\}/g, (_, field) =>
            literal(field === 'BASE' ? (spec.servers?.[0]?.url ?? '') : spec.info.version),
          ),
      );
    } else {
      await copyFile(join(runtimeRoot, template), destination);
    }
  }
  await writeFile(
    join(output, 'schema.ts'),
    '// Generated by openapi-typescript. Do not edit.\n' + schema,
  );
  await writeFile(join(output, 'index.ts'), generatedHeader + barrel + '\n');

  for (const [name, members] of services) {
    const imports = [
      "import type { paths } from '../schema';",
      "import type { CancelablePromise } from '../core/CancelablePromise';",
      "import { OpenAPI } from '../core/OpenAPI';",
      "import { request } from '../core/request';",
    ].join('\n');
    const body = [...members.values()].join('\n\n');
    await writeFile(
      join(output, 'services', name + '.ts'),
      generatedHeader + imports + `\n\nexport class ${name} {\n${body}\n}\n`,
    );
  }
}

for (const name of ['cnc', 'node-agent']) await generate(name);
