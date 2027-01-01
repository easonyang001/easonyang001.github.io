import { useRef, useState } from "react";
import { X } from "lucide-react";
import { FOCUS_RING, useFieldProps } from "./ui/fieldContext.ts";

interface TagInputProps {
  value: string[];
  onChange: (tags: string[]) => void;
}

/** Goes inside a Field, whose label names the text input. */
export default function TagInput({ value, onChange }: TagInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const fieldProps = useFieldProps({});

  const commit = () => {
    const tag = draft.trim();
    if (tag && !value.includes(tag)) onChange([...value, tag]);
    setDraft("");
  };

  const remove = (tag: string) => onChange(value.filter((t) => t !== tag));

  return (
    <div
      className={`flex min-h-11 flex-wrap items-center gap-2 rounded-md border bg-surface px-3 py-1 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent md:min-h-0 ${
        fieldProps["aria-invalid"] ? "border-danger" : "border-border"
      }`}
    >
      {value.map((tag) => (
        <span
          key={tag}
          className="flex min-w-0 max-w-full items-center rounded-md bg-accent-subtle pl-2 text-small text-accent-hover"
        >
          <span className="min-w-0 break-words">{tag}</span>
          <button
            type="button"
            onClick={() => {
              remove(tag);
              // This button is about to disappear; keep the focus in the field.
              inputRef.current?.focus();
            }}
            aria-label={`移除 ${tag}`}
            className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md hover:text-text-primary md:h-7 md:w-7 ${FOCUS_RING}`}
          >
            <X size={12} aria-hidden="true" />
          </button>
        </span>
      ))}
      <input
        ref={inputRef}
        type="text"
        autoComplete="off"
        {...fieldProps}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          // Enter also confirms a Chinese input method's candidate.
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            commit();
          } else if (e.key === "Backspace" && draft === "" && value.length > 0) {
            remove(value[value.length - 1]);
          }
        }}
        onBlur={commit}
        className="min-h-11 min-w-[8rem] flex-1 bg-transparent text-body text-text-primary outline-none md:min-h-7 md:text-small"
      />
    </div>
  );
}
