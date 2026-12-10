import { highlightSegments } from '@/utilities/highlightMatches'

/** Text with the words matching a free-text search marked; plain text without a search. */
export const Highlight = ({ text, query }: { text: string; query?: string | null }) => {
  if (!query) return <>{text}</>
  return (
    <>
      {highlightSegments(text, query).map((segment, i) =>
        segment.match ? (
          <mark key={i} className="rounded-sm bg-zinc-200 text-foreground">
            {segment.text}
          </mark>
        ) : (
          segment.text
        ),
      )}
    </>
  )
}
