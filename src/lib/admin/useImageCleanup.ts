import { useEffect, useRef } from "react";
import { deleteImageFile } from "./uploadImage.ts";

/**
 * Deletes the image files an edit leaves unused, but only once that is certain:
 * after a save, or when the edit is abandoned. Best effort: a file that cannot
 * be deleted stays in storage, unused.
 */
export function useImageCleanup(token: string) {
  const latestToken = useRef(token);
  latestToken.current = token;
  /** Uploaded during this edit and in no successful save yet. */
  const uploads = useRef(new Set<string>());
  /** Sent in a save that the backend has not refused, so the saved item may refer to them. */
  const sent = useRef(new Set<string>());
  const left = useRef(false);

  const remove = (path: string) => {
    uploads.current.delete(path);
    deleteImageFile(latestToken.current, path).catch(() => {});
  };
  const removeUnsent = () => [...uploads.current].filter((path) => !sent.current.has(path)).forEach(remove);

  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
      removeUnsent();
    };
  }, []);

  return {
    uploaded(path: string) {
      uploads.current.add(path);
      // The upload finished after the form was closed.
      if (left.current) remove(path);
    },

    /**
     * Call when a save is sent, with the image paths before and after it.
     * Returns what to call with its outcome.
     */
    saving(before: string[], after: string[]) {
      after.forEach((path) => sent.current.add(path));
      // Listed now: an image uploaded while the save is on its way is not part of it.
      const unused = [...uploads.current].filter((path) => !after.includes(path));
      const replaced = before.filter((path) => !after.includes(path) && !unused.includes(path));
      return {
        /** `deleteReplaced`: whether nothing else can still be showing the images that were saved before. */
        saved(deleteReplaced: boolean) {
          after.forEach((path) => uploads.current.delete(path));
          unused.filter((path) => uploads.current.has(path)).forEach(remove);
          if (deleteReplaced) replaced.forEach(remove);
        },
        /** The backend answered that it saved nothing. */
        refused() {
          after.forEach((path) => sent.current.delete(path));
          if (left.current) removeUnsent();
        },
      };
    },
  };
}
