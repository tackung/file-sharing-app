import { useEffect, useMemo, useState } from "react";
import type { FileData } from "@/hooks/useHomePage";
import useImagePreview, { imageKey } from "@/hooks/useImagePreview";
import { isImage } from "@/libs/fileMeta";
import FileGrid, { type FileGridProps } from "./FileGrid";
import ImagePreviewModal from "./ImagePreviewModal";
import VideoPreviewModal from "./VideoPreviewModal";

type Props = Omit<FileGridProps, "imagePreview" | "onOpenVideo"> & { stopAudio: () => void };

// This component's key in home.tsx defines the lifetime of signed URLs.
export default function ImageFileBrowser({ currentPath, stopAudio, ...props }: Props) {
  const preview = useImagePreview(currentPath);
  const [video, setVideo] = useState<FileData | null>(null);
  const videoVisible = video && props.files.some((file) =>
    file.name === video.name && file.generation === video.generation
  );
  useEffect(() => {
    if (video && !videoVisible) setVideo(null);
  }, [video, videoVisible]);
  const images = useMemo(() => props.files.filter((file) => isImage(file.name)), [props.files]);
  const { selectedFile, closeImage } = preview;
  const currentIndex = selectedFile
    ? images.findIndex((file) => imageKey(file) === imageKey(selectedFile))
    : -1;

  useEffect(() => {
    if (selectedFile && currentIndex < 0) closeImage();
  }, [selectedFile, currentIndex, closeImage]);

  const navigate = (direction: -1 | 1) => {
    const nextFile = images[currentIndex + direction];
    if (currentIndex >= 0 && nextFile) preview.openImage(nextFile);
  };

  return (
    <>
      <FileGrid {...props} currentPath={currentPath} imagePreview={preview}
        onOpenVideo={(file) => {
          stopAudio();
          setVideo(file);
        }} />
      {video && videoVisible && (
        <VideoPreviewModal key={JSON.stringify([video.name, video.generation])}
          file={video} path={currentPath} onClose={() => setVideo(null)} />
      )}
      {selectedFile && currentIndex >= 0 && (
        <ImagePreviewModal
          file={selectedFile}
          preview={preview}
          currentIndex={currentIndex}
          imageCount={images.length}
          onNavigate={navigate}
        />
      )}
    </>
  );
}
