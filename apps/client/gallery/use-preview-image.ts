import { useCallback, useEffect, useRef, useState } from "react";
import { readPreviewImage, type PreviewImages } from "./preview-picture";

const idle = { url: "", error: "", pending: false };
interface PreviewLease {
  readonly mayBuild: boolean;
  release?: () => void;
  url?: string;
}

/** Only this consumer owns its object URL. Reopening a passive heavy cover
 * checks the bounded cache instead of starting an evicted job again. */
export function usePreviewImage(
  source: PreviewImages,
  key: string,
  kind: "cover" | "spin",
  mode: "off" | "passive" | "auto",
) {
  const lease = useRef<PreviewLease | undefined>(undefined);
  const [image, setImage] = useState(idle);
  const retire = useCallback(() => {
    const previous = lease.current;
    lease.current = undefined;
    previous?.release?.();
    if (previous?.url) URL.revokeObjectURL(previous.url);
  }, []);
  const request = useCallback(
    (mayBuild: boolean) => {
      retire();
      const current: PreviewLease = { mayBuild };
      lease.current = current;
      setImage(mayBuild ? { ...idle, pending: true } : idle);
      current.release = readPreviewImage(source, { kind, key }, mayBuild, (reply) => {
        if (lease.current !== current) return;
        if (reply.kind === "error") {
          setImage({ ...idle, error: reply.error });
        } else if (reply.kind === kind) {
          current.url = URL.createObjectURL(reply.image);
          setImage({ ...idle, url: current.url });
        }
      });
    },
    [key, kind, retire, source],
  );
  useEffect(() => retire, [request, retire]);
  useEffect(() => {
    if (mode !== "off") {
      if (!lease.current || (mode === "auto" && !lease.current.mayBuild && !lease.current.url))
        request(mode === "auto");
    } else {
      retire();
      setImage(idle);
    }
  }, [mode, request, retire]);

  return {
    ...image,
    generate: () => {
      request(true);
    },
  };
}
