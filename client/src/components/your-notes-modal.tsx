
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useQuery } from "@tanstack/react-query";
import { LoadingSpinner } from "./ui/loading-spinner";
import { CheckCircle, XCircle, Clock, Eye, FileText } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";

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

interface YourNotesModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function YourNotesModal({ open, onOpenChange }: YourNotesModalProps) {
  const { user } = useAuth();

  const { data: userNotes, isLoading } = useQuery({
    queryKey: ['/api/user/notes'],
    queryFn: async () => {
      const response = await fetch('/api/user/notes', { credentials: 'include' });
      if (!response.ok) throw new Error('Failed to fetch user notes');
      return response.json();
    },
    enabled: open && !!user,
  });

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'approved':
        return <CheckCircle className="h-4 w-4 text-green-600" />;
      case 'rejected':
        return <XCircle className="h-4 w-4 text-red-600" />;
      case 'pending':
        return <Clock className="h-4 w-4 text-yellow-600" />;
      default:
        return <Clock className="h-4 w-4 text-gray-600" />;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'approved':
        return <Badge className="bg-green-100 text-green-800">Approved</Badge>;
      case 'rejected':
        return <Badge className="bg-red-100 text-red-800">Rejected</Badge>;
      case 'pending':
        return <Badge className="bg-yellow-100 text-yellow-800">Pending Review</Badge>;
      default:
        return <Badge className="bg-gray-100 text-gray-800">Unknown</Badge>;
    }
  };

  const formatDate = (date: string | Date) => {
    const d = new Date(date);
    return d.toLocaleDateString() + ' at ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Your Uploaded Notes
          </DialogTitle>
        </DialogHeader>

        {isLoading && (
          <div className="flex justify-center py-16">
            <LoadingSpinner size="lg" />
          </div>
        )}

        {!isLoading && userNotes && (
          <div className="space-y-6">
            {/* Approved Notes */}
            {userNotes.approved && userNotes.approved.length > 0 && (
              <div>
                <h3 className="text-lg font-semibold text-green-800 mb-3 flex items-center gap-2">
                  <CheckCircle className="h-5 w-5" />
                  Approved Notes ({userNotes.approved.length})
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {userNotes.approved.map((note: any) => (
                    <Card key={note.id} className="border-green-200">
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between mb-2">
                          <h4 className="font-medium text-slate-800 line-clamp-1">{note.title}</h4>
                          {getStatusIcon('approved')}
                        </div>
                        <div className="flex items-center gap-2 mb-2">
                          <Badge className={`text-xs ${subjectColors[note.subject] || 'bg-gray-100 text-gray-800'}`}>
                            {subjectLabels[note.subject] || note.subject}
                          </Badge>
                          {getStatusBadge('approved')}
                        </div>
                        {note.description && (
                          <p className="text-sm text-slate-600 mb-2 line-clamp-2">{note.description}</p>
                        )}
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span>{note.files?.length || 1} file{(note.files?.length || 1) !== 1 ? 's' : ''}</span>
                          <span>{formatDate(note.createdAt)}</span>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {/* Pending Notes */}
            {userNotes.pending && userNotes.pending.length > 0 && (
              <div>
                <h3 className="text-lg font-semibold text-yellow-800 mb-3 flex items-center gap-2">
                  <Clock className="h-5 w-5" />
                  Pending Review ({userNotes.pending.length})
                </h3>
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-4">
                  <div className="flex items-center gap-2 text-yellow-800">
                    <Clock className="h-4 w-4" />
                    <span className="text-sm font-medium">
                      Your notes are currently being reviewed by our team and will be approved shortly.
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {userNotes.pending.map((note: any) => (
                    <Card key={note.id} className="border-yellow-200">
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between mb-2">
                          <h4 className="font-medium text-slate-800 line-clamp-1">{note.title}</h4>
                          {getStatusIcon('pending')}
                        </div>
                        <div className="flex items-center gap-2 mb-2">
                          <Badge className={`text-xs ${subjectColors[note.subject] || 'bg-gray-100 text-gray-800'}`}>
                            {subjectLabels[note.subject] || note.subject}
                          </Badge>
                          {getStatusBadge('pending')}
                        </div>
                        {note.description && (
                          <p className="text-sm text-slate-600 mb-2 line-clamp-2">{note.description}</p>
                        )}
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span>{note.files?.length || 1} file{(note.files?.length || 1) !== 1 ? 's' : ''}</span>
                          <span>{formatDate(note.createdAt)}</span>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {/* Rejected Notes */}
            {userNotes.rejected && userNotes.rejected.length > 0 && (
              <div>
                <h3 className="text-lg font-semibold text-red-800 mb-3 flex items-center gap-2">
                  <XCircle className="h-5 w-5" />
                  Rejected Notes ({userNotes.rejected.length})
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {userNotes.rejected.map((note: any) => (
                    <Card key={note.id} className="border-red-200">
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between mb-2">
                          <h4 className="font-medium text-slate-800 line-clamp-1">{note.title}</h4>
                          {getStatusIcon('rejected')}
                        </div>
                        <div className="flex items-center gap-2 mb-2">
                          <Badge className={`text-xs ${subjectColors[note.subject] || 'bg-gray-100 text-gray-800'}`}>
                            {subjectLabels[note.subject] || note.subject}
                          </Badge>
                          {getStatusBadge('rejected')}
                        </div>
                        {note.description && (
                          <p className="text-sm text-slate-600 mb-2 line-clamp-2">{note.description}</p>
                        )}
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span>{note.files?.length || 1} file{(note.files?.length || 1) !== 1 ? 's' : ''}</span>
                          <span>{formatDate(note.createdAt)}</span>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {/* Empty State */}
            {(!userNotes.approved || userNotes.approved.length === 0) &&
             (!userNotes.pending || userNotes.pending.length === 0) &&
             (!userNotes.rejected || userNotes.rejected.length === 0) && (
              <div className="text-center py-12">
                <FileText className="mx-auto h-16 w-16 text-slate-300 mb-4" />
                <h3 className="text-xl font-semibold text-slate-600 mb-2">No notes uploaded yet</h3>
                <p className="text-slate-500 mb-4">
                  You haven't uploaded any notes yet. Start sharing your knowledge with others!
                </p>
                <Button onClick={() => onOpenChange(false)} variant="outline">
                  Upload Your First Notes
                </Button>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end pt-4 border-t">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
