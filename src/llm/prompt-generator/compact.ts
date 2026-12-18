import z from 'zod'

interface JsonSchema {
  [key: string]: unknown
}

export function normalizeJsonSchema (schema: unknown): unknown {
  return compactSchema(schema)
}

export function schemaToJson (schema: z.ZodSchema): string {
  const jsonSchema = z.toJSONSchema(schema, { unrepresentable: 'any' })
  return JSON.stringify(normalizeJsonSchema(jsonSchema))
}

function compactSchema (value: unknown): unknown {
  if (Array.isArray(value)) return value.map(item => compactSchema(item))
  if (!isJsonSchema(value)) return value

  const legacySchema = convertLegacyZodSchema(value)
  if (legacySchema) return compactSchema(legacySchema)

  const schema = Object.fromEntries(Object.entries(value)
    .toSorted(([a], [b]) => {
      if (a < b) return -1
      if (a > b) return 1
      return 0
    })
    .filter(([key]) => key !== '$schema' && key !== 'title')
    .map(([key, child]) => [key, compactSchema(child)]))

  if (schema.additionalProperties !== false && isJsonSchema(schema.additionalProperties) &&
    Object.keys(schema.additionalProperties).length === 0) {
    delete schema.additionalProperties
  }
  if (Array.isArray(schema.required)) {
    if (schema.required.length === 0) {
      delete schema.required
    } else {
      schema.required = schema.required.toSorted()
    }
  }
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

function convertLegacyZodDefinition (wrapper: JsonSchema, definition: JsonSchema): JsonSchema {
  switch (definition.type) {
    case 'array': {
      return {
        items: convertLegacyZodNode(definition.element ?? wrapper.element),
        type: 'array'
      }
    }
    case 'boolean': {
      return { type: 'boolean' }
    }
    case 'enum': {
      return { enum: definition.entries ? Object.values(definition.entries) : wrapper.values, type: 'string' }
    }
    case 'literal': {
      const values = Array.isArray(definition.values)
        ? definition.values
        : (Array.isArray(wrapper.values) ? wrapper.values : [])
      return values.length === 1 ? { const: values[0] } : { enum: values }
    }
    case 'nullable': {
      const inner = convertLegacyZodNode(definition.innerType ?? wrapper.innerType)
      return { anyOf: [inner, { type: 'null' }] }
    }
    case 'number': {
      const schema: JsonSchema = { type: wrapper.isInt === true ? 'integer' : 'number' }
      if (typeof wrapper.minValue === 'number' &&
        (wrapper.isInt !== true || wrapper.minValue !== Number.MIN_SAFE_INTEGER)) {
        schema.minimum = wrapper.minValue
      }
      if (typeof wrapper.maxValue === 'number' &&
        (wrapper.isInt !== true || wrapper.maxValue !== Number.MAX_SAFE_INTEGER)) {
        schema.maximum = wrapper.maxValue
      }
      return withDescription(schema, wrapper)
    }
    case 'object': {
      const shape = isJsonSchema(definition.shape) ? definition.shape : {}
      const properties = Object.fromEntries(Object.entries(shape)
        .map(([name, child]) => [name, convertLegacyZodNode(child)]))
      const required = Object.entries(shape)
        .filter(([, child]) => !isLegacyOptional(child))
        .map(([name]) => name)
      return {
        additionalProperties: false,
        ...(Object.keys(properties).length > 0 ? { properties } : {}),
        ...(required.length > 0 ? { required } : {}),
        type: 'object'
      }
    }
    case 'optional': {
      return convertLegacyZodNode(definition.innerType ?? wrapper.innerType)
    }
    case 'string': {
      const schema: JsonSchema = { type: 'string' }
      if (typeof wrapper.minLength === 'number' && wrapper.minLength !== 0) {
        schema.minLength = wrapper.minLength
      }
      if (typeof wrapper.maxLength === 'number') schema.maxLength = wrapper.maxLength
      if (typeof wrapper.format === 'string') schema.format = wrapper.format
      return withDescription(schema, wrapper)
    }
    case 'union': {
      const options = Array.isArray(definition.options) ? definition.options : wrapper.options
      return { anyOf: Array.isArray(options) ? options.map(option => convertLegacyZodNode(option)) : [] }
    }
    default: {
      return {}
    }
  }
}

function convertLegacyZodNode (value: unknown): JsonSchema {
  if (!isJsonSchema(value)) return {}
  if (isJsonSchema(value.def)) return convertLegacyZodDefinition(value, value.def)
  return compactSchema(value) as JsonSchema
}

function convertLegacyZodSchema (value: JsonSchema): JsonSchema | undefined {
  if (!isJsonSchema(value.def) || typeof value.def.type !== 'string') return
  return convertLegacyZodDefinition(value, value.def)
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

function isLegacyOptional (value: unknown): boolean {
  return isJsonSchema(value) && (value.type === 'optional' ||
    (isJsonSchema(value.def) && value.def.type === 'optional'))
}

function withDescription (schema: JsonSchema, wrapper: JsonSchema): JsonSchema {
  if (typeof wrapper.description === 'string') schema.description = wrapper.description
  return schema
}
