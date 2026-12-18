import { Span, startSpan } from '@sentry/node'
import { functions, functionStateServerCallFunctionResponse } from '@v3rt3p/types/function-state-server'
import z from 'zod'
import { JSONSchema } from 'zod/v4/core'

import { normalizeJsonSchema } from '../prompt-generator/compact'
import { Functions, FunctionServer } from './types'

export class RemoteFunctionServer implements FunctionServer {
  constructor (private readonly url: string) {}

  async callFunction (sessionId: string, metadata: object, name: string,
    arguments_: unknown, parentSpan: Span): Promise<string> {
    return startSpan({
      attributes: {
        parameters: JSON.stringify(arguments_, undefined, 2)
      },
      name: `Calling function ${name} on ${this.getName()}`,
      op: 'call-function',
      parentSpan
    }, async span => {
      const response = await fetch(this.url, {
        body: JSON.stringify({
          arguments: arguments_,
          metadata,
          name,
          sessionId
        }),
        headers: {
          'content-type': 'application/json'
        },
        method: 'POST'
      })
      const result = functionStateServerCallFunctionResponse.parse(await response.json())
      const callResponse = JSON.stringify(result.response)
      span.setAttribute('result', callResponse)
      return callResponse
    })
  }

  async getFunctions (sessionId: string, metadata: object, parentSpan: Span): Promise<Functions> {
    return startSpan({
      name: `Requesting functions from ${this.getName()}`,
      op: 'get-functions-server',
      parentSpan
    }, async () => {
      const response = await fetch(this.url, {
        body: JSON.stringify({
          metadata,
          sessionId
        }),
        headers: {
          'content-type': 'application/json',
        },
        method: 'PUT'
      })
      return Object.fromEntries(Object.entries(
        functions.parse(await response.json()))
        .map(([name, entry]) => ([name, ({
          argumentsSchema: z.fromJSONSchema(
            normalizeJsonSchema(entry.arguments) as JSONSchema._JSONSchema
          ),
          description: entry.description,
          hasResponse: entry.hasResponse
        })])))
    })
  }

  async getIndependentFunctions (parentSpan: Span): Promise<Functions> {
    return startSpan({
      name: `Requesting independent functions from ${this.getName()}`,
      op: 'get-independent-functions-server',
      parentSpan
    }, async () => {
      const response = await fetch(this.url)
      return Object.fromEntries(Object.entries(
        functions.parse(await response.json()))
        .map(([name, entry]) => ([name, ({
          argumentsSchema: z.fromJSONSchema(
            normalizeJsonSchema(entry.arguments) as JSONSchema._JSONSchema
          ),
          description: entry.description,
          hasResponse: entry.hasResponse
        })])))
    })
  }

  getName (): string {
    return `remote{${this.url}}`
  }

  async initialize (): Promise<void> {}
}
