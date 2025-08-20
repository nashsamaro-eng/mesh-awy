import { useState, useEffect } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useQuery } from "@tanstack/react-query";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { UploadModal } from "@/components/upload-modal";
import { YourNotesModal } from "@/components/your-notes-modal";
import { NotesViewer } from "@/components/notes-viewer";
import { ArrowLeft, Plus, FlaskConical, Atom, Calculator, Dna, Globe, History, BookOpen, FileText, Search } from "lucide-react";
import type { NotePackage } from "@shared/schema";
import { SUBJECTS } from "@shared/schema";
import { useAuth } from "@/hooks/useAuth";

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

const InstagramIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
  </svg>
);

export default function Study() {
  const { user } = useAuth();
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [yourNotesModalOpen, setYourNotesModalOpen] = useState(false);
  const [selectedPackage, setSelectedPackage] = useState<NotePackage | null>(null);
  const [notesViewerOpen, setNotesViewerOpen] = useState(false);
  const [subjectFilter, setSubjectFilter] = useState<string>("");
  const [sortBy, setSortBy] = useState<"newest" | "oldest">("newest");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const { data: allNotePackages, isLoading } = useQuery({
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

  // Filter notes based on search query
  const notePackages = allNotePackages?.filter(pkg => 
    searchQuery === "" || 
    pkg.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    pkg.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    pkg.authorName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    subjectLabels[pkg.subject]?.toLowerCase().includes(searchQuery.toLowerCase())
  );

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
            <div className="flex items-center gap-3">
              {user && (
                <Button
                  onClick={() => setYourNotesModalOpen(true)}
                  variant="outline"
                  className="flex items-center gap-2"
                  data-testid="button-your-notes"
                >
                  <FileText className="h-4 w-4" />
                  Your Notes
                </Button>
              )}
              <Button
                onClick={() => user ? setUploadModalOpen(true) : window.location.href = '/auth'}
                className="bg-blue-600 hover:bg-blue-700 flex items-center gap-2"
                data-testid="button-upload-notes"
              >
                <Plus className="h-4 w-4" />
                {user ? 'Upload Notes' : 'Login to Upload'}
              </Button>
            </div>
          </div>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Filters Section */}
        <Card className="mb-8">
          <CardContent className="pt-6">
            <h2 className="text-lg font-semibold text-slate-800 mb-4">Search & Filter</h2>
            <div className="flex flex-col gap-4">
              {/* Search Bar */}
              <div>
                <Label className="text-sm font-medium text-slate-700 mb-2 block">Search Notes</Label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 h-4 w-4" />
                  <Input
                    type="text"
                    placeholder="Search by title, description, author, or subject..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10"
                    data-testid="input-search"
                  />
                </div>
              </div>
              
              {/* Subject and Sort Filters */}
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
              {searchQuery ? "No notes match your search. Try different keywords." : 
               subjectFilter ? "Try adjusting your filters or upload some notes to get started." : 
               "Upload some notes to get started."}
            </p>
            <Button 
              onClick={() => user ? setUploadModalOpen(true) : window.location.href = '/auth'} 
              data-testid="button-upload-from-empty"
            >
              <Plus className="h-4 w-4 mr-2" />
              {user ? 'Upload Notes' : 'Login to Upload'}
            </Button>
          </div>
        )}

        {/* Contact Information */}
        <div className="mt-16 text-center">
          <div className="inline-flex items-center gap-2 text-sm text-slate-500 bg-slate-50 px-3 py-2 rounded-lg">
            <span>Contact:</span>
            <div className="flex items-center gap-1">
              <InstagramIcon />
              <span>Tane5y</span>
            </div>
          </div>
        </div>
      </div>

      {/* Modals */}
      <UploadModal 
        open={uploadModalOpen} 
        onOpenChange={setUploadModalOpen} 
      />
      
      <YourNotesModal
        open={yourNotesModalOpen}
        onOpenChange={setYourNotesModalOpen}
      />
      
      <NotesViewer
        open={notesViewerOpen}
        onOpenChange={setNotesViewerOpen}
        notePackage={selectedPackage}
      />
    </>
  );
}
