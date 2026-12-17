import z from 'zod'

interface JsonSchema {
  [key: string]: unknown
}

export function schemaToJson (schema: z.ZodSchema): string {
  const jsonSchema = z.toJSONSchema(schema, { unrepresentable: 'any' })
  return JSON.stringify(compactSchema(jsonSchema))
}

function compactSchema (value: unknown): unknown {
  if (Array.isArray(value)) return value.map(item => compactSchema(item))
  if (!isJsonSchema(value)) return value

  const schema = Object.fromEntries(Object.entries(value)
    .filter(([key]) => key !== '$schema' && key !== 'title')
    .map(([key, child]) => [key, compactSchema(child)]))

  if (schema.additionalProperties !== false && isJsonSchema(schema.additionalProperties) &&
    Object.keys(schema.additionalProperties).length === 0) {
    delete schema.additionalProperties
  }
  if (Array.isArray(schema.required) && schema.required.length === 0) delete schema.required
  if (isJsonSchema(schema.properties) && Object.keys(schema.properties).length === 0) delete schema.properties

  for (const key of ['allOf', 'anyOf', 'oneOf']) {
    if (Array.isArray(schema[key]) && schema[key].length === 1 && isJsonSchema(schema[key][0])) {
      Object.assign(schema, schema[key][0])
      schema[key] = undefined
    }
  }

  const literals = getUnionLiterals(schema.anyOf) ?? getUnionLiterals(schema.oneOf)
  if (literals) {
    const unionKey = Array.isArray(schema.anyOf) ? 'anyOf' : 'oneOf'
    schema[unionKey] = undefined
    schema.enum = literals
    delete schema.type
  }
  if (Object.hasOwn(schema, 'const') || Array.isArray(schema.enum)) {
    delete schema.type
  }
  if (typeof schema.format === 'string') delete schema.pattern

  return schema
}

function getUnionLiterals (value: unknown): undefined | unknown[] {
  if (!Array.isArray(value) || value.length === 0) return
  const literals = value.map(item => isJsonSchema(item) &&
    Object.hasOwn(item, 'const') &&
    Object.keys(item).every(key => key === 'const' || key === 'type')
    ? item.const
    : undefined)
  return literals.includes(undefined) ? undefined : [...new Set(literals)]
}

function isJsonSchema (value: unknown): value is JsonSchema {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
