import type { ReactNode } from 'react'

export interface CustomEmojiDef {
  code: string
  label: string
  src: string
}

export const CUSTOM_EMOJIS: CustomEmojiDef[] = [
  { code: 'love', label: 'Love', src: '/emojis/love.png' },
  { code: 'like', label: 'Like', src: '/emojis/like.png' },
  { code: 'haha', label: 'Haha', src: '/emojis/haha.png' },
  { code: 'sad', label: 'Sad', src: '/emojis/sad.png' },
  { code: 'angry', label: 'Angry', src: '/emojis/angry.png' },
  { code: 'thinking', label: 'Thinking', src: '/emojis/thinking.png' },
  { code: 'sob', label: 'Sob', src: '/emojis/sob.png' },
  { code: 'wow', label: 'Wow', src: '/emojis/wow.png' },
]

export const CUSTOM_EMOJI_MAP = new Map(CUSTOM_EMOJIS.map((e) => [e.code, e]))

const EMOJI_TOKEN_RE = /:([a-z]+):/gi

/**
 * Renders comment text with :code: tokens replaced by Hexel's custom emoji images.
 * If the entire comment is a single emoji token, renders it larger as a sticker.
 */
export function renderCommentWithEmojis(text: string): ReactNode {
  const trimmed = text.trim()
  const singleMatch = /^:([a-z]+):$/i.exec(trimmed)
  if (singleMatch) {
    const emoji = CUSTOM_EMOJI_MAP.get(singleMatch[1].toLowerCase())
    if (emoji) {
      return (
        <img
          src={emoji.src}
          alt={`:${emoji.code}:`}
          title={`:${emoji.code}:`}
          className="my-0.5 block h-14 w-14 object-contain"
          loading="lazy"
        />
      )
    }
  }

  const parts: ReactNode[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null
  EMOJI_TOKEN_RE.lastIndex = 0

  while ((match = EMOJI_TOKEN_RE.exec(text)) !== null) {
    const code = match[1].toLowerCase()
    const emoji = CUSTOM_EMOJI_MAP.get(code)
    if (!emoji) continue

    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index))
    }
    parts.push(
      <img
        key={`${match.index}-${code}`}
        src={emoji.src}
        alt={`:${emoji.code}:`}
        title={`:${emoji.code}:`}
        className="mx-0.5 inline-block h-6 w-6 align-middle object-contain"
        loading="lazy"
      />
    )
    lastIndex = match.index + match[0].length
  }

  if (parts.length === 0) return text
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex))
  }
  return parts
}
