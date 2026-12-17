import { useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import {
  Bold,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
} from "lucide-react";
import { toast } from "react-toastify";
import { contentAPI } from "../lib/api";

/**
 * TipTap editor limited to what the server's allow-list keeps (paragraphs, h2-h4, bold, italic,
 * underline, strike, lists, quotes, links, rules, uploaded images). Its HTML is only ever sent
 * to the server; it is never rendered elsewhere in the admin. After a save the parent remounts
 * the editor (via `key`) with the server's sanitised copy, so what you edit is what is stored.
 */

// Matches the server's link rule; the server still checks every link itself.
const isAllowedLink = (value: string) =>
  (value.startsWith("/") && !value.startsWith("//")) || /^https:\/\//i.test(value) || /^(mailto|tel):/i.test(value);

// Only images uploaded through the content manager (our Cloudinary crysta/content folder).
// Anything else pasted in is dropped while editing, so the admin's browser never loads an
// outside image (which would reveal the admin's IP to that site). The server applies its own,
// stricter check on save.
const isContentImage = (src: string) =>
  /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/(?:v[0-9]+\/)?crysta\/content\/[^/?#]+$/.test(src);

const ContentImage = Image.extend({
  parseHTML() {
    return [{ tag: "img[src]", getAttrs: (element) => (isContentImage((element as HTMLElement).getAttribute("src") ?? "") ? null : false) }];
  },
});

type Props = {
  initialHtml: string;
  onChange: (html: string) => void;
  label: string;
  describedBy?: string;
};

export function RichTextEditor({ initialHtml, onChange, label, describedBy }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        code: false,
        codeBlock: false,
        link: {
          openOnClick: false,
          autolink: false,
          protocols: ["mailto", "tel"],
          isAllowedUri: (url) => isAllowedLink(url),
          HTMLAttributes: { rel: null, target: null },
        },
      }),
      ContentImage.configure({ inline: false, allowBase64: false }),
    ],
    content: initialHtml,
    editorProps: {
      attributes: {
        class: "content-preview min-h-[180px] px-4 py-3 focus:outline-none",
        "aria-label": label,
        ...(describedBy ? { "aria-describedby": describedBy } : {}),
      },
    },
    onUpdate: ({ editor: current }) => onChange(current.getHTML()),
  });

  const active = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      bold: current?.isActive("bold") ?? false,
      italic: current?.isActive("italic") ?? false,
      underline: current?.isActive("underline") ?? false,
      strike: current?.isActive("strike") ?? false,
      h2: current?.isActive("heading", { level: 2 }) ?? false,
      h3: current?.isActive("heading", { level: 3 }) ?? false,
      bullet: current?.isActive("bulletList") ?? false,
      ordered: current?.isActive("orderedList") ?? false,
      quote: current?.isActive("blockquote") ?? false,
      link: current?.isActive("link") ?? false,
    }),
  });

  if (!editor) return null;

  const setLink = () => {
    const previous = (editor.getAttributes("link").href as string | undefined) ?? "";
    const value = window.prompt("Link address (/page, https://…, mailto: or tel:). Leave empty to remove.", previous);
    if (value === null) return;
    const href = value.trim();
    if (!href) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    if (!isAllowedLink(href)) {
      toast.error("Use a site path (/page), an https:// link, mailto: or tel:");
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
  };

  const uploadImage = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const url = await contentAPI.uploadImage(file);
      editor.chain().focus().setImage({ src: url, alt: "" }).run();
    } catch {
      toast.error("Image upload failed. Use a JPEG, PNG or WebP under 5 MB.");
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const button = (title: string, isActive: boolean, onClick: () => void, Icon: typeof Bold, disabled = false) => (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={isActive}
      disabled={disabled}
      onClick={onClick}
      className={`rounded p-1.5 transition ${isActive ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-100"} disabled:opacity-40`}
    >
      <Icon className="h-4 w-4" />
    </button>
  );

  return (
    <div className="rounded-lg border border-gray-300 bg-white focus-within:ring-2 focus-within:ring-green-400">
      <div className="flex flex-wrap gap-1 border-b border-gray-200 px-2 py-1.5" role="toolbar" aria-label={`${label} formatting`}>
        {button("Bold", active?.bold ?? false, () => editor.chain().focus().toggleBold().run(), Bold)}
        {button("Italic", active?.italic ?? false, () => editor.chain().focus().toggleItalic().run(), Italic)}
        {button("Underline", active?.underline ?? false, () => editor.chain().focus().toggleUnderline().run(), Underline)}
        {button("Strikethrough", active?.strike ?? false, () => editor.chain().focus().toggleStrike().run(), Strikethrough)}
        {button("Heading", active?.h2 ?? false, () => editor.chain().focus().toggleHeading({ level: 2 }).run(), Heading2)}
        {button("Subheading", active?.h3 ?? false, () => editor.chain().focus().toggleHeading({ level: 3 }).run(), Heading3)}
        {button("Bulleted list", active?.bullet ?? false, () => editor.chain().focus().toggleBulletList().run(), List)}
        {button("Numbered list", active?.ordered ?? false, () => editor.chain().focus().toggleOrderedList().run(), ListOrdered)}
        {button("Quote", active?.quote ?? false, () => editor.chain().focus().toggleBlockquote().run(), Quote)}
        {button("Divider", false, () => editor.chain().focus().setHorizontalRule().run(), Minus)}
        {button("Link", active?.link ?? false, setLink, Link2)}
        {button(uploading ? "Uploading image…" : "Insert image", false, () => fileInput.current?.click(), ImagePlus, uploading)}
        {button("Undo", false, () => editor.chain().focus().undo().run(), Undo2)}
        {button("Redo", false, () => editor.chain().focus().redo().run(), Redo2)}
        <input
          ref={fileInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(event) => uploadImage(event.target.files?.[0])}
        />
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
