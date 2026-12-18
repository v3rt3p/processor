import { Span, startSpan } from '@sentry/node'
import { ProcessorDirectiveFunctions } from '@v3rt3p/types/processor'
import z from 'zod'
import { JSONSchema } from 'zod/v4/core'

import { normalizeJsonSchema } from '../prompt-generator/compact'
import { Functions, FunctionServer } from './types'

export interface DirectiveResult {
  arguments: unknown
  name: string
}

export class DirectiveFunctionServer implements FunctionServer {
  constructor (private readonly directiveFunctions: ProcessorDirectiveFunctions) {}
  async callDirectiveFunction (sessionId: string, _metadata: object, functionName: string,
    arguments_: unknown, parentSpan: Span): Promise<DirectiveResult | null> {
    return startSpan({
      attributes: {
        parameters: JSON.stringify(arguments_, undefined, 2)
      },
      name: `Calling directive function ${sessionId}`,
      parentSpan
    }, async () => {
      const directiveFunction = this.directiveFunctions[functionName]
      if (!directiveFunction) {
        return null
      }
      return {
        arguments: arguments_,
        name: functionName
      }
    })
  }

  callFunction (): Promise<string> {
    throw new Error('no async calls supported')
  }

  async getFunctions (): Promise<Functions> {
    return {}
  }

  async getIndependentFunctions (): Promise<Functions> {
    return Object.fromEntries(Object.entries(this.directiveFunctions)
      .map(([name, function_]) => [name, {
        argumentsSchema: z.fromJSONSchema(
          normalizeJsonSchema(function_.arguments) as JSONSchema._JSONSchema
        ),
        description: function_.description,
        hasResponse: false
      }]))
  }

  getName (): string {
    return 'directive'
  }

  async initialize (): Promise<void> {}
}
