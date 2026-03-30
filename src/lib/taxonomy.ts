import yaml from 'js-yaml'
import taxonomyRaw from '../../itskill.yml?raw'
import type { ChapterGroup, Topic } from '../types'
import { humanizeLabel } from './utils'

function walkTaxonomy(node: unknown, path: string[], leaves: string[][]): void {
  if (Array.isArray(node)) {
    node.forEach((item) => walkTaxonomy(item, path, leaves))
    return
  }

  if (node && typeof node === 'object') {
    Object.entries(node as Record<string, unknown>).forEach(([key, value]) => {
      walkTaxonomy(value, [...path, key], leaves)
    })
    return
  }

  if (typeof node === 'string') {
    leaves.push([...path, node])
  }
}

export function parseBuiltInTaxonomy(): Topic[] {
  const parsed = yaml.load(taxonomyRaw) as Record<string, unknown>
  const leaves: string[][] = []
  walkTaxonomy(parsed, [], leaves)

  return leaves.map((path) => {
    const label = path.at(-1) ?? 'topic'
    const macroArea = path[1] ?? path[0] ?? 'general'
    const chapter = path[2] ?? label
    const midPath = path.slice(3, -1)

    return {
      id: path.slice(1).join('.'),
      label,
      macroArea,
      chapter,
      subchapter: midPath.length > 0 ? midPath.join(' > ') : null,
      path,
      displayPath: path.slice(1).map(humanizeLabel),
    }
  })
}

export function buildChapterGroups(topics: Topic[]): ChapterGroup[] {
  const groups = new Map<string, Topic[]>()

  topics.forEach((topic) => {
    const key = `${topic.macroArea}::${topic.chapter}`
    const existing = groups.get(key) ?? []
    existing.push(topic)
    groups.set(key, existing)
  })

  return Array.from(groups.entries())
    .map(([key, groupTopics]) => {
      const [macroArea, chapter] = key.split('::')
      return {
        id: key,
        macroArea,
        chapter,
        title: `${humanizeLabel(macroArea)} / ${humanizeLabel(chapter)}`,
        topicCount: groupTopics.length,
        topics: groupTopics.sort((a, b) => a.id.localeCompare(b.id)),
      }
    })
    .sort((a, b) => a.title.localeCompare(b.title))
}
