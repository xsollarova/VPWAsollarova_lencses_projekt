type MentionableMember = {
  id: number
  nickName: string
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function resolveMentionedUserIds(text: string, members: MentionableMember[]) {
  const mentionedIds = new Set<number>()
  const memberIdsByNickname = new Map<string, number>()

  for (const member of members) {
    const key = member.nickName.toLowerCase()
    if (!memberIdsByNickname.has(key)) memberIdsByNickname.set(key, member.id)
  }

  if (!memberIdsByNickname.size) return []

  const nicknames = [...memberIdsByNickname.keys()]
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
  const mentions = new RegExp(
    `(^|[^\\p{L}\\p{N}_])@(${nicknames.join('|')})(?=$|[^\\p{L}\\p{N}_])`,
    'giu'
  )

  for (const match of text.matchAll(mentions)) {
    const memberId = memberIdsByNickname.get(match[2].toLowerCase())
    if (memberId !== undefined) mentionedIds.add(memberId)
  }

  return [...mentionedIds]
}
