import Handlebars from 'handlebars'

import { Diff } from '../../differ'
import { FunctionInfo } from '../function/types'
import { State } from '../state/types'
import { schemaToJson } from './compact'
import { PromptGenerator } from './types'

export class HandlebarsPromptGenerator implements PromptGenerator {
  private readonly functionsTemplate: HandlebarsTemplateDelegate
  private readonly stateTemplate: HandlebarsTemplateDelegate
  private readonly template: HandlebarsTemplateDelegate

  constructor (rawTemplate: string, rawStateTemplate: string, rawFunctionsTemplate: string) {
    this.template = Handlebars.compile(rawTemplate, {
      noEscape: true
    })
    this.stateTemplate = Handlebars.compile(rawStateTemplate, {
      noEscape: true
    })
    this.functionsTemplate = Handlebars.compile(rawFunctionsTemplate, {
      noEscape: true,
    })
  }

  generate (): string {
    return this.template({})
  }

  generateFunctions (functionsDiff: Diff<FunctionInfo>): string {
    return this.functionsTemplate({
      added: sortRecord(functionsDiff.added),
      changed: sortRecord(functionsDiff.changed),
      removed: functionsDiff.removed.toSorted()
    }, {
      allowProtoMethodsByDefault: true,
      allowProtoPropertiesByDefault: true,
      helpers: {
        isEmpty: (data: unknown) => Array.isArray(data)
          ? data.length === 0
          : (typeof data === 'object' ? Object.keys(data as object).length === 0 : false),
        schemaToJson
      }
    })
  }

  generateState (stateDiff: Diff<State[string]>): string {
    return this.stateTemplate({
      added: sortStateRecord(stateDiff.added),
      changed: sortStateRecord(stateDiff.changed),
      removed: stateDiff.removed.toSorted()
    }, {
      allowProtoMethodsByDefault: true,
      allowProtoPropertiesByDefault: true,
      helpers: {
        isEmpty: (data: unknown) => Array.isArray(data)
          ? data.length === 0
          : (typeof data === 'object' ? Object.keys(data as object).length === 0 : false)
      }
    })
  }
}

function sortRecord<T> (data: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.keys(data).toSorted().map(key => [key, data[key] as T]))
}

function sortStateRecord<T> (data: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.keys(data).toSorted((a, b) => {
    if (a === 'date_time') return 1
    if (b === 'date_time') return -1
    if (a < b) return -1
    if (a > b) return 1
    return 0
  }).map(key => [key, data[key] as T]))
}
