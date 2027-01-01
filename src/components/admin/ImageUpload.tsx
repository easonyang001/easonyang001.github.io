import { useContext, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { uploadImageFile, type UploadImageType } from "../../lib/admin/uploadImage.ts";
import Button from "./ui/Button.tsx";
import { FieldContext } from "./ui/fieldContext.ts";

interface ImageUploadProps {
  type: UploadImageType;
  token: string;
  currentUrl?: string;
  onUpload: (url: string, path: string) => void;
  /** The image was taken off the form. Its file stays until the form is saved (useImageCleanup). */
  onRemove: () => void;
}

/** Goes inside a Field with `nativeLabel={false}`: clicking a label must not remove the image. */
export default function ImageUpload({ type, token, currentUrl, onUpload, onRemove }: ImageUploadProps) {
  const field = useContext(FieldContext);
  const inputRef = useRef<HTMLInputElement>(null);
  /** Upload percentage, or null when nothing is uploading. */
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const upload = async (file: File) => {
    setError(null);
    setProgress(0);
    try {
      const uploaded = await uploadImageFile(token, type, file, setProgress);
      onUpload(uploaded.publicUrl, uploaded.path);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setProgress(null);
    }
  };

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        aria-label="選擇圖片檔案"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          // Cleared so that choosing the same file again still counts as a change.
          e.target.value = "";
          if (file) void upload(file);
        }}
      />
      <div className="flex items-center gap-4">
        {currentUrl && (
          <img src={currentUrl} alt="" className="h-20 w-20 rounded-md border border-border object-cover" />
        )}
        {/* One button for both actions, so the focus survives the switch. */}
        <Button
          variant="secondary"
          id={field?.id}
          aria-labelledby={field ? `${field.labelId} ${field.id}` : undefined}
          aria-describedby={field?.describedBy}
          aria-invalid={field?.invalid}
          onClick={currentUrl ? onRemove : () => inputRef.current?.click()}
          busy={progress !== null}
          busyLabel={`上傳中… ${progress}%`}
        >
          {currentUrl ? <X size={14} aria-hidden="true" /> : <ImagePlus size={14} aria-hidden="true" />}
          {currentUrl ? "移除圖片" : "上傳圖片"}
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-small text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
