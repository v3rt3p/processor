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
    if (Object.keys(schema).length !== 1) break
    const items = schema[key]
    if (Array.isArray(items) && items.length === 1 && isJsonSchema(items[0])) return items[0]
  }

  const literals = getUnionLiterals(schema.anyOf) ?? getUnionLiterals(schema.oneOf)
  if (literals) {
    const union = Array.isArray(schema.anyOf) ? schema.anyOf : schema.oneOf
    const unionKey = Array.isArray(schema.anyOf) ? 'anyOf' : 'oneOf'
    const type = getUnionType(union)
    schema[unionKey] = undefined
    schema.enum = literals
    if (type) schema.type = type
  }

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

function getUnionType (value: unknown): string | undefined {
  if (!Array.isArray(value) || value.length === 0) return
  const types = value.map(item => isJsonSchema(item) && typeof item.type === 'string' ? item.type : undefined)
  return types.every(type => type === types[0]) ? types[0] : undefined
}

function isJsonSchema (value: unknown): value is JsonSchema {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
