import { Github, MapPin } from "lucide-react";
import { site } from "../data/site.ts";

export default function ContactInfo() {
  return (
    <div className="max-w-prose space-y-6">
      {site.githubUrl && (
        <div className="flex items-center gap-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent-subtle text-accent">
            <Github size={18} />
          </div>
          <div>
            <p className="font-mono text-mono-label uppercase text-text-secondary">GitHub</p>
            <a
              href={site.githubUrl}
              target="_blank"
              rel="noreferrer"
              className="relative after:absolute after:inset-x-0 after:-top-3 after:-bottom-4 md:after:hidden text-body text-text-primary transition-colors duration-150 hover:text-accent"
            >
              {site.githubHandle}
            </a>
          </div>
        </div>
      )}

      {site.location && (
        <div className="flex items-center gap-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent-subtle text-accent">
            <MapPin size={18} />
          </div>
          <div>
            <p className="font-mono text-mono-label uppercase text-text-secondary">Location</p>
            <p className="text-body text-text-primary">{site.location}</p>
          </div>
        </div>
      )}
    </div>
  );
}
