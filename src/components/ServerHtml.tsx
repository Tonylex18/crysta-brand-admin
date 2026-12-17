/**
 * Renders rich text exactly as the server stored it. The server's sanitiser (allow-list) is the
 * only authority on what HTML is safe: pass `html` straight from an API response, never from the
 * editor. Text typed in the editor is only shown here after it has been saved and returned.
 */
export function ServerHtml({ html, className = "" }: { html: string | null | undefined; className?: string }) {
  if (!html) return <p className="text-sm italic text-gray-400">Nothing saved yet.</p>;
  return <div className={`content-preview ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
}
