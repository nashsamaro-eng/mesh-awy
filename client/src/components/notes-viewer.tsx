import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useState, useEffect } from "react";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import type { NotePackage } from "@shared/schema";

interface FileDisplayProps {
  fileUrl: string;
  alt: string;
  className?: string;
  'data-testid'?: string;
  messageId?: string;
  fileIndex?: number;
}

function FileDisplay({ fileUrl, alt, className, 'data-testid': testId, messageId, fileIndex }: FileDisplayProps) {
  const [actualUrl, setActualUrl] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const fetchFileUrl = async () => {
      try {
        setLoading(true);
        let apiUrl = '';
        
        if (fileUrl.includes('/api/files/')) {
          const urlMessageId = fileUrl.split('/').pop();
          if (fileIndex !== undefined) {
            apiUrl = `/api/files/${urlMessageId}?index=${fileIndex}`;
          } else {
            apiUrl = `/api/files/${urlMessageId}`;
          }
        } else if (messageId && fileIndex !== undefined) {
          apiUrl = `/api/files/${messageId}?index=${fileIndex}`;
        } else {
          setActualUrl(fileUrl);
          setLoading(false);
          return;
        }

        const response = await fetch(apiUrl);
        if (response.ok) {
          const data = await response.json();
          setActualUrl(data.url);
        } else {
          setError(true);
        }
      } catch (err) {
        setError(true);
      } finally {
        setLoading(false);
      }
    };

    fetchFileUrl();
  }, [fileUrl, messageId, fileIndex]);

  if (loading) {
    return (
      <div className={`${className} flex items-center justify-center bg-slate-100`}>
        <div className="text-slate-500 text-sm">Loading...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`${className} flex items-center justify-center bg-slate-100`}>
        <div className="text-slate-500 text-sm">Error loading image</div>
      </div>
    );
  }

  return (
    <img
      src={actualUrl}
      alt={alt}
      className={className}
      data-testid={testId}
    />
  );
}

interface NotesViewerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  notePackage: NotePackage | null;
}

export function NotesViewer({ open, onOpenChange, notePackage }: NotesViewerProps) {
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [allFiles, setAllFiles] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open && notePackage) {
      setCurrentImageIndex(0);
      fetchAllFiles();
    }
  }, [open, notePackage]);

  const fetchAllFiles = async () => {
    if (!notePackage) return;
    
    setLoading(true);
    try {
      // Get the Discord message ID from the first file URL
      const messageId = notePackage.files[0]?.split('/').pop();
      if (messageId) {
        const response = await fetch(`/api/files/${messageId}/all`);
        if (response.ok) {
          const data = await response.json();
          setAllFiles(data.files || []);
        } else {
          // Fallback to the original files array
          setAllFiles(notePackage.files || []);
        }
      } else {
        setAllFiles(notePackage.files || []);
      }
    } catch (error) {
      console.error('Error fetching all files:', error);
      setAllFiles(notePackage.files || []);
    } finally {
      setLoading(false);
    }
  };

  if (!notePackage) return null;

  const files = allFiles.length > 0 ? allFiles : notePackage.files || [];

  const nextImage = () => {
    setCurrentImageIndex((prev) => (prev + 1) % files.length);
  };

  const prevImage = () => {
    setCurrentImageIndex((prev) => (prev - 1 + files.length) % files.length);
  };

  const downloadFile = async (fileIndex: number, fileName: string) => {
    try {
      const messageId = notePackage.files[0]?.split('/').pop();
      if (messageId) {
        const downloadUrl = `/api/download/${messageId}?index=${fileIndex}`;
        
        const link = document.createElement('a');
        link.href = downloadUrl;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
    } catch (error) {
      console.error('Download failed:', error);
    }
  };

  const downloadAll = () => {
    files.forEach((_, index) => {
      setTimeout(() => {
        downloadFile(index, `${notePackage.title}_${index + 1}`);
      }, index * 500); // Stagger downloads
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden p-0">
        <DialogHeader className="p-4 border-b border-slate-200">
          <div className="flex justify-between items-center">
            <DialogTitle data-testid="text-notes-title">{notePackage.title}</DialogTitle>
            <div className="flex items-center gap-3">
              <Button
                onClick={downloadAll}
                className="flex items-center gap-2"
                data-testid="button-download-all"
              >
                <Download className="h-4 w-4" />
                Download All
              </Button>
            </div>
          </div>
        </DialogHeader>

        <div className="h-[calc(90vh-80px)] flex">
          {/* Main Image Display */}
          <div className="flex-1 overflow-hidden relative bg-slate-50">
            <div className="h-full flex items-center justify-center p-4">
              {loading ? (
                <div className="text-slate-500">Loading files...</div>
              ) : files.length > 0 ? (
                <FileDisplay 
                  fileUrl={files[currentImageIndex]}
                  alt={`Note ${currentImageIndex + 1}`}
                  className="max-w-full max-h-full object-contain"
                  data-testid="img-current-note"
                  messageId={notePackage.files[0]?.split('/').pop()}
                  fileIndex={currentImageIndex}
                />
              ) : (
                <div className="text-slate-500">No files available</div>
              )}
            </div>

            {/* Navigation Arrows */}
            {files.length > 1 && (
              <>
                <Button
                  variant="secondary"
                  size="icon"
                  className="absolute left-4 top-1/2 transform -translate-y-1/2"
                  onClick={prevImage}
                  data-testid="button-prev-image"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  variant="secondary"
                  size="icon"
                  className="absolute right-4 top-1/2 transform -translate-y-1/2"
                  onClick={nextImage}
                  data-testid="button-next-image"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </>
            )}

            {/* Image Counter */}
            {files.length > 1 && (
              <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 bg-black bg-opacity-50 text-white px-3 py-1 rounded-full text-sm">
                {currentImageIndex + 1} / {files.length}
              </div>
            )}
          </div>

          {/* Thumbnails Sidebar */}
          {files.length > 1 && (
            <div className="w-24 bg-slate-50 border-l border-slate-200 overflow-y-auto">
              <div className="p-2 space-y-2">
                {files.map((_, index) => (
                  <div
                    key={index}
                    className={`w-full h-16 bg-white border rounded cursor-pointer hover:border-blue-400 transition-colors ${
                      index === currentImageIndex ? 'border-blue-500' : 'border-slate-200'
                    }`}
                    onClick={() => setCurrentImageIndex(index)}
                    data-testid={`thumbnail-${index}`}
                  >
                    <FileDisplay
                      fileUrl=""
                      alt={`Thumbnail ${index + 1}`}
                      className="w-full h-full object-cover rounded"
                      messageId={notePackage.files[0]?.split('/').pop()}
                      fileIndex={index}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
