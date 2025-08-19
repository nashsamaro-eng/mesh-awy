import { useState, useEffect } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useQuery } from "@tanstack/react-query";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { UploadModal } from "@/components/upload-modal";
import { NotesViewer } from "@/components/notes-viewer";
import { ArrowLeft, Plus, FlaskConical, Atom, Calculator, Dna, Globe, History, BookOpen, FileText } from "lucide-react";
import type { NotePackage } from "@shared/schema";
import { SUBJECTS } from "@shared/schema";

interface PreviewImageProps {
  src: string;
  alt: string;
  className?: string;
}

function PreviewImage({ src, alt, className }: PreviewImageProps) {
  const [actualUrl, setActualUrl] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const fetchFileUrl = async () => {
      try {
        setLoading(true);
        const messageId = src.split('/').pop();
        const response = await fetch(`/api/files/${messageId}`);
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

    if (src.includes('/api/files/')) {
      fetchFileUrl();
    } else {
      setActualUrl(src);
      setLoading(false);
    }
  }, [src]);

  if (loading) {
    return (
      <div className={`${className} flex items-center justify-center bg-slate-100`}>
        <LoadingSpinner size="sm" />
      </div>
    );
  }

  if (error) {
    return (
      <div className={`${className} flex items-center justify-center bg-slate-100`}>
        <FileText className="h-12 w-12 text-slate-400" />
      </div>
    );
  }

  return (
    <img
      src={actualUrl}
      alt={alt}
      className={className}
    />
  );
}

const subjectIcons: Record<string, React.ReactNode> = {
  chemistry: <FlaskConical className="w-4 h-4" />,
  physics: <Atom className="w-4 h-4" />,
  math: <Calculator className="w-4 h-4" />,
  biology: <Dna className="w-4 h-4" />,
  geography: <Globe className="w-4 h-4" />,
  history: <History className="w-4 h-4" />,
  arabic: <BookOpen className="w-4 h-4" />,
  english: <FileText className="w-4 h-4" />,
};

const subjectColors: Record<string, string> = {
  chemistry: "bg-green-100 text-green-800",
  physics: "bg-blue-100 text-blue-800",
  math: "bg-purple-100 text-purple-800",
  biology: "bg-emerald-100 text-emerald-800",
  geography: "bg-orange-100 text-orange-800",
  history: "bg-yellow-100 text-yellow-800",
  arabic: "bg-red-100 text-red-800",
  english: "bg-indigo-100 text-indigo-800",
};

const subjectLabels: Record<string, string> = {
  chemistry: "Chemistry",
  physics: "Physics", 
  arabic: "Arabic",
  english: "English",
  biology: "Biology",
  history: "History",
  geography: "Geography",
  math: "Mathematics"
};

export default function Study() {
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [selectedPackage, setSelectedPackage] = useState<NotePackage | null>(null);
  const [notesViewerOpen, setNotesViewerOpen] = useState(false);
  const [subjectFilter, setSubjectFilter] = useState<string>("");
  const [sortBy, setSortBy] = useState<"newest" | "oldest">("newest");

  const { data: notePackages, isLoading } = useQuery({
    queryKey: ['/api/note-packages', subjectFilter, sortBy],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (subjectFilter) params.set('subject', subjectFilter);
      if (sortBy) params.set('sortBy', sortBy);
      
      const response = await fetch(`/api/note-packages?${params.toString()}`);
      if (!response.ok) throw new Error('Failed to fetch note packages');
      return response.json() as Promise<NotePackage[]>;
    },
  });

  const openNotesViewer = (notePackage: NotePackage) => {
    setSelectedPackage(notePackage);
    setNotesViewerOpen(true);
  };

  const formatDate = (date: string | Date) => {
    const d = new Date(date);
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - d.getTime());
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return '1 day ago';
    if (diffDays < 7) return `${diffDays} days ago`;
    if (diffDays < 30) return `${Math.floor(diffDays / 7)} week${Math.floor(diffDays / 7) > 1 ? 's' : ''} ago`;
    return d.toLocaleDateString();
  };

  return (
    <>
      {/* Navigation Header */}
      <nav className="bg-white border-b border-slate-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center">
              <Link href="/">
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="text-blue-600 hover:text-blue-700 mr-4"
                  data-testid="button-back-home"
                >
                  <ArrowLeft className="h-5 w-5" />
                </Button>
              </Link>
              <h1 className="text-2xl font-bold text-slate-800">FahemYasta</h1>
            </div>
            <Button
              onClick={() => setUploadModalOpen(true)}
              className="bg-blue-600 hover:bg-blue-700 flex items-center gap-2"
              data-testid="button-upload-notes"
            >
              <Plus className="h-4 w-4" />
              Upload Notes
            </Button>
          </div>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Filters Section */}
        <Card className="mb-8">
          <CardContent className="pt-6">
            <h2 className="text-lg font-semibold text-slate-800 mb-4">Filter & Sort</h2>
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="flex-1">
                <Label className="text-sm font-medium text-slate-700 mb-2 block">Subject</Label>
                <Select value={subjectFilter || "all"} onValueChange={(value) => setSubjectFilter(value === "all" ? "" : value)} data-testid="select-subject-filter">
                  <SelectTrigger>
                    <SelectValue placeholder="All Subjects" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Subjects</SelectItem>
                    {SUBJECTS.map((subject) => (
                      <SelectItem key={subject} value={subject}>
                        {subjectLabels[subject]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              
              <div className="flex-1">
                <Label className="text-sm font-medium text-slate-700 mb-2 block">Sort By</Label>
                <Select value={sortBy} onValueChange={(value: "newest" | "oldest") => setSortBy(value)} data-testid="select-sort-by">
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="newest">Newest First</SelectItem>
                    <SelectItem value="oldest">Oldest First</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Loading State */}
        {isLoading && (
          <div className="flex justify-center py-16">
            <LoadingSpinner size="lg" />
          </div>
        )}

        {/* Notes Grid */}
        {!isLoading && notePackages && notePackages.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {notePackages.map((pkg) => (
              <Card 
                key={pkg.id} 
                className="overflow-hidden hover:shadow-lg transition-shadow duration-300 cursor-pointer"
                onClick={() => openNotesViewer(pkg)}
                data-testid={`card-note-package-${pkg.id}`}
              >
                {pkg.previewImage && (
                  <PreviewImage
                    src={pkg.previewImage}
                    alt={`${pkg.title} preview`}
                    className="w-full h-48 object-cover"
                  />
                )}
                <CardContent className="p-4">
                  <div className="flex items-center justify-between mb-2">
                    <Badge className={`text-xs font-medium ${subjectColors[pkg.subject] || 'bg-gray-100 text-gray-800'}`}>
                      {subjectIcons[pkg.subject]}
                      <span className="ml-1">{subjectLabels[pkg.subject] || pkg.subject}</span>
                    </Badge>
                    <span className="text-xs text-slate-500">{pkg.files.length} note{pkg.files.length !== 1 ? 's' : ''}</span>
                  </div>
                  <h3 className="font-semibold text-slate-800 mb-1 line-clamp-2" data-testid={`text-title-${pkg.id}`}>
                    {pkg.title}
                  </h3>
                  {pkg.description && (
                    <p className="text-sm text-slate-600 mb-2 line-clamp-2" data-testid={`text-description-${pkg.id}`}>
                      {pkg.description}
                    </p>
                  )}
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span data-testid={`text-author-${pkg.id}`}>{pkg.authorName}</span>
                    <span data-testid={`text-date-${pkg.id}`}>{formatDate(pkg.createdAt)}</span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Empty State */}
        {!isLoading && notePackages && notePackages.length === 0 && (
          <div className="text-center py-16" data-testid="empty-state">
            <BookOpen className="mx-auto h-16 w-16 text-slate-300 mb-4" />
            <h3 className="text-xl font-semibold text-slate-600 mb-2">No notes found</h3>
            <p className="text-slate-500 mb-4">
              {subjectFilter ? "Try adjusting your filters or" : ""}
              Upload some notes to get started.
            </p>
            <Button onClick={() => setUploadModalOpen(true)} data-testid="button-upload-from-empty">
              <Plus className="h-4 w-4 mr-2" />
              Upload Notes
            </Button>
          </div>
        )}
      </div>

      {/* Modals */}
      <UploadModal 
        open={uploadModalOpen} 
        onOpenChange={setUploadModalOpen} 
      />
      
      <NotesViewer
        open={notesViewerOpen}
        onOpenChange={setNotesViewerOpen}
        notePackage={selectedPackage}
      />
    </>
  );
}
